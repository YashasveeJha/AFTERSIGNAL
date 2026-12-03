import { describe, it, expect } from 'vitest'
import {
  createSOSPacket,
  createACKPacket,
  forwardSOSPacket,
  validateSOSPacket,
  validateACKPacket,
  parsePacket,
  encodePacket,
} from '../protocol'
import { SCHEMA_VERSION } from '../../types/protocol'

describe('createSOSPacket', () => {
  it('generates a valid SOS packet with all required fields', async () => {
    const packet = await createSOSPacket({
      category: 'rescue',
      priority: 'critical',
      description: 'Two people stranded',
      location: '14.0760, 121.4304',
      deviceId: 'test-device',
    })

    expect(packet.messageType).toBe('SOS')
    expect(packet.schemaVersion).toBe(SCHEMA_VERSION)
    expect(packet.incidentId).toMatch(/^AS-\d{8}-[A-Z0-9]{5}$/)
    expect(packet.packetId).toMatch(/^[a-f0-9-]{36}$/)
    expect(packet.category).toBe('rescue')
    expect(packet.priority).toBe('critical')
    expect(packet.description).toBe('Two people stranded')
    expect(packet.location).toBe('14.0760, 121.4304')
    expect(packet.hopsRemaining).toBe(6)
    expect(packet.relayHistory).toHaveLength(1)
    expect(packet.relayHistory[0].deviceId).toBe('test-device')
    expect(packet.relayHistory[0].hopNumber).toBe(0)
    expect(packet.checksum).toBeDefined()
  })

  it('respects custom expiry hours', async () => {
    const packet = await createSOSPacket({
      category: 'flood',
      priority: 'high',
      description: 'Rising water',
      location: 'Main St',
      deviceId: 'test',
      expiryHours: 24,
    })

    const created = new Date(packet.createdAt)
    const expires = new Date(packet.expiresAt)
    const diff = (expires.getTime() - created.getTime()) / 1000 / 3600
    expect(diff).toBeCloseTo(24, 0)
  })

  it('includes optional contact when provided', async () => {
    const packet = await createSOSPacket({
      category: 'medical',
      priority: 'critical',
      description: 'Injury',
      location: 'Here',
      contact: 'John Doe',
      deviceId: 'test',
    })

    expect(packet.contact).toBe('John Doe')
  })
})

describe('forwardSOSPacket', () => {
  it('creates a new packet with decremented hops and preserved incident ID', async () => {
    const original = await createSOSPacket({
      category: 'rescue',
      priority: 'high',
      description: 'Need help',
      location: 'Location A',
      deviceId: 'device-1',
    })

    const { packet: forwarded } = await forwardSOSPacket(original, 'device-2')

    expect(forwarded.incidentId).toBe(original.incidentId)
    expect(forwarded.packetId).not.toBe(original.packetId)
    expect(forwarded.hopsRemaining).toBe(original.hopsRemaining - 1)
    expect(forwarded.relayHistory).toHaveLength(original.relayHistory.length + 1)
    expect(forwarded.relayHistory[1].deviceId).toBe('device-2')
    expect(forwarded.relayHistory[1].hopNumber).toBe(1)
  })

  it('rejects forwarding when hopsRemaining is 0', async () => {
    const original = await createSOSPacket({
      category: 'fire',
      priority: 'medium',
      description: 'Smoke',
      location: 'Here',
      deviceId: 'device-1',
      maxHops: 1,
    })

    const { packet: relay1 } = await forwardSOSPacket(original, 'device-2')
    expect(relay1.hopsRemaining).toBe(0)

    const { error } = await forwardSOSPacket(relay1, 'device-3')
    expect(error).toMatch(/no hops remaining/i)
  })

  it('rejects forwarding expired packets', async () => {
    const now = new Date()
    const expired = {
      schemaVersion: '1.0' as const,
      messageType: 'SOS' as const,
      incidentId: 'AS-20200101-TEST1',
      packetId: 'test-packet-id',
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
      expiresAt: new Date(now.getTime() - 3600000).toISOString(),
      category: 'other' as const,
      priority: 'low' as const,
      description: 'Old',
      location: 'Past',
      hopsRemaining: 3,
      relayHistory: [],
    }

    const { error } = await forwardSOSPacket(expired, 'device-2')
    expect(error).toMatch(/expired/i)
  })

  it('preserves all original fields except packetId and hopsRemaining', async () => {
    const original = await createSOSPacket({
      category: 'rescue',
      priority: 'critical',
      description: 'Emergency description',
      location: 'GPS: 1.234, 5.678',
      contact: 'Contact Name',
      deviceId: 'device-1',
    })

    const { packet: fwd } = await forwardSOSPacket(original, 'device-2')

    expect(fwd.category).toBe(original.category)
    expect(fwd.priority).toBe(original.priority)
    expect(fwd.description).toBe(original.description)
    expect(fwd.location).toBe(original.location)
    expect(fwd.contact).toBe(original.contact)
    expect(fwd.expiresAt).toBe(original.expiresAt)
  })
})

describe('validateSOSPacket', () => {
  it('passes validation for a well-formed packet', async () => {
    const packet = await createSOSPacket({
      category: 'flood',
      priority: 'high',
      description: 'Valid',
      location: 'Valid location',
      deviceId: 'device',
    })

    const result = validateSOSPacket(packet)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('rejects packet missing required fields', () => {
    const invalid = {
      messageType: 'SOS',
      incidentId: 'AS-20261203-TEST1',
      // Missing: packetId, category, priority, description, location, etc.
    }

    const result = validateSOSPacket(invalid)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('rejects expired packet', () => {
    const expired = {
      schemaVersion: '1.0',
      messageType: 'SOS',
      incidentId: 'AS-20261203-TEST1',
      packetId: 'test-id',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      expiresAt: new Date(Date.now() - 3600000).toISOString(),
      category: 'other',
      priority: 'low',
      description: 'Old message',
      location: 'Past',
      hopsRemaining: 2,
      relayHistory: [],
    }

    const result = validateSOSPacket(expired)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.match(/expired/i))).toBe(true)
  })

  it('rejects invalid category', async () => {
    const packet = await createSOSPacket({
      category: 'rescue',
      priority: 'high',
      description: 'Valid',
      location: 'Valid',
      deviceId: 'test',
    })

    const invalid = { ...packet, category: 'invalid_category' }
    const result = validateSOSPacket(invalid)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.match(/invalid category/i))).toBe(true)
  })

  it('rejects negative hopsRemaining', async () => {
    const packet = await createSOSPacket({
      category: 'rescue',
      priority: 'high',
      description: 'Valid',
      location: 'Valid',
      deviceId: 'test',
    })

    const invalid = { ...packet, hopsRemaining: -1 }
    const result = validateSOSPacket(invalid)
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.match(/hopsremaining cannot be negative/i))).toBe(true)
  })
})

describe('createACKPacket', () => {
  it('generates a valid ACK packet', async () => {
    const ack = await createACKPacket({
      incidentId: 'AS-20261203-TEST1',
      originalPacketId: 'original-packet-id',
      deviceId: 'command-device',
    })

    expect(ack.messageType).toBe('ACK')
    expect(ack.schemaVersion).toBe(SCHEMA_VERSION)
    expect(ack.ackId).toMatch(/^[a-f0-9-]{36}$/)
    expect(ack.incidentId).toBe('AS-20261203-TEST1')
    expect(ack.originalPacketId).toBe('original-packet-id')
    expect(ack.status).toBe('ACKNOWLEDGED')
    expect(ack.issuedBy).toBe('command-device')
    expect(ack.relayHistory).toHaveLength(1)
    expect(ack.checksum).toBeDefined()
  })

  it('includes optional notes when provided', async () => {
    const ack = await createACKPacket({
      incidentId: 'AS-20261203-TEST1',
      originalPacketId: 'test',
      deviceId: 'cmd',
      notes: 'Team dispatched',
    })

    expect(ack.notes).toBe('Team dispatched')
  })
})

describe('validateACKPacket', () => {
  it('passes validation for a well-formed ACK', async () => {
    const ack = await createACKPacket({
      incidentId: 'AS-20261203-TEST1',
      originalPacketId: 'test',
      deviceId: 'cmd',
    })

    const result = validateACKPacket(ack)
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('rejects ACK with missing fields', () => {
    const invalid = {
      messageType: 'ACK',
      incidentId: 'AS-20261203-TEST1',
      // Missing: ackId, originalPacketId, status, etc.
    }

    const result = validateACKPacket(invalid)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })
})

describe('parsePacket', () => {
  it('parses valid JSON into a packet object', async () => {
    const packet = await createSOSPacket({
      category: 'rescue',
      priority: 'high',
      description: 'Test',
      location: 'Here',
      deviceId: 'test',
    })

    const json = encodePacket(packet)
    const { packet: parsed, error } = parsePacket(json)

    expect(parsed).toBeDefined()
    expect(parsed?.incidentId).toBe(packet.incidentId)
    expect(error).toBeUndefined()
  })

  it('returns error for malformed JSON', () => {
    const { packet, error } = parsePacket('not valid json')
    expect(packet).toBeNull()
    expect(error).toMatch(/failed to parse json/i)
  })

  it('returns error for unknown message type', () => {
    const json = JSON.stringify({ messageType: 'UNKNOWN' })
    const { packet, error } = parsePacket(json)
    expect(packet).toBeNull()
    expect(error).toMatch(/unknown messagetype/i)
  })
})

describe('Idempotent forwarding', () => {
  it('does not decrement hops on repeated calls to the same packet object', async () => {
    const original = await createSOSPacket({
      category: 'rescue',
      priority: 'high',
      description: 'Test',
      location: 'Here',
      deviceId: 'device-1',
    })

    const { packet: fwd1 } = await forwardSOSPacket(original, 'device-2')
    const { packet: fwd2 } = await forwardSOSPacket(original, 'device-2')

    // Both forwards should have the same number of remaining hops
    // because they are forwarding the original, not each other
    expect(fwd1.hopsRemaining).toBe(original.hopsRemaining - 1)
    expect(fwd2.hopsRemaining).toBe(original.hopsRemaining - 1)
    expect(fwd1.hopsRemaining).toBe(fwd2.hopsRemaining)
  })
})
