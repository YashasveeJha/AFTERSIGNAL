/**
 * AFTERSIGNAL Protocol Engine
 * Core packet creation, validation and forwarding logic.
 *
 * This module has NO side effects — it does not write to IndexedDB or
 * interact with the camera. Keep it pure for testability.
 */

import {
  SOSPacket,
  ACKPacket,
  Packet,
  IncidentCategory,
  IncidentPriority,
  SCHEMA_VERSION,
  MAX_HOPS,
  MAX_DESCRIPTION_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_CONTACT_LENGTH,
  DEFAULT_EXPIRY_HOURS,
} from '../types/protocol'
import { generateId, generateIncidentId, computeChecksum } from './crypto'

// ─── Validation Result ─────────────────────────────────────────────────────

export interface ValidationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
}

function valid(warnings: string[] = []): ValidationResult {
  return { valid: true, errors: [], warnings }
}

function invalid(errors: string[], warnings: string[] = []): ValidationResult {
  return { valid: false, errors, warnings }
}

// ─── SOS Packet Creation ───────────────────────────────────────────────────

export interface CreateSOSOptions {
  category: IncidentCategory
  priority: IncidentPriority
  description: string
  location: string
  contact?: string
  expiryHours?: number
  maxHops?: number
  deviceId: string
}

export async function createSOSPacket(options: CreateSOSOptions): Promise<SOSPacket> {
  const {
    category,
    priority,
    description,
    location,
    contact,
    expiryHours = DEFAULT_EXPIRY_HOURS,
    maxHops = MAX_HOPS,
    deviceId,
  } = options

  const now = new Date()
  const incidentId = generateIncidentId()
  const packetId = generateId()
  const createdAt = now.toISOString()
  const expiresAt = new Date(now.getTime() + expiryHours * 60 * 60 * 1000).toISOString()

  const packet: Omit<SOSPacket, 'checksum'> = {
    schemaVersion: SCHEMA_VERSION,
    messageType: 'SOS',
    incidentId,
    packetId,
    createdAt,
    expiresAt,
    category,
    priority,
    description: description.trim(),
    location: location.trim(),
    ...(contact ? { contact: contact.trim() } : {}),
    hopsRemaining: maxHops,
    relayHistory: [
      {
        packetId,
        deviceId,
        timestamp: createdAt,
        hopNumber: 0,
      },
    ],
  }

  const checksum = await computeChecksum(
    JSON.stringify({ ...packet, checksum: undefined })
  )

  return { ...packet, checksum }
}

// ─── ACK Packet Creation ───────────────────────────────────────────────────

export interface CreateACKOptions {
  incidentId: string
  originalPacketId: string
  deviceId: string
  notes?: string
  expiryHours?: number
}

export async function createACKPacket(options: CreateACKOptions): Promise<ACKPacket> {
  const {
    incidentId,
    originalPacketId,
    deviceId,
    notes,
    expiryHours = DEFAULT_EXPIRY_HOURS,
  } = options

  const now = new Date()
  const ackId = generateId()
  const issuedAt = now.toISOString()
  const expiresAt = new Date(now.getTime() + expiryHours * 60 * 60 * 1000).toISOString()

  const packet: Omit<ACKPacket, 'checksum'> = {
    schemaVersion: SCHEMA_VERSION,
    messageType: 'ACK',
    ackId,
    incidentId,
    originalPacketId,
    status: 'ACKNOWLEDGED',
    issuedAt,
    expiresAt,
    issuedBy: deviceId,
    ...(notes ? { notes } : {}),
    relayHistory: [
      {
        packetId: ackId,
        deviceId,
        timestamp: issuedAt,
        hopNumber: 0,
      },
    ],
  }

  const checksum = await computeChecksum(
    JSON.stringify({ ...packet, checksum: undefined })
  )

  return { ...packet, checksum }
}

// ─── Forwarding ────────────────────────────────────────────────────────────

export interface ForwardResult {
  packet: SOSPacket
  error?: string
}

export async function forwardSOSPacket(
  original: SOSPacket,
  deviceId: string
): Promise<ForwardResult> {
  if (original.hopsRemaining <= 0) {
    return { packet: original, error: 'No hops remaining — cannot forward.' }
  }

  const isExpired = new Date(original.expiresAt) <= new Date()
  if (isExpired) {
    return { packet: original, error: 'Packet is expired — cannot forward.' }
  }

  const newPacketId = generateId()
  const now = new Date().toISOString()
  const newHopsRemaining = original.hopsRemaining - 1

  const newPacket: Omit<SOSPacket, 'checksum'> = {
    ...original,
    packetId: newPacketId,
    hopsRemaining: newHopsRemaining,
    relayHistory: [
      ...original.relayHistory,
      {
        packetId: newPacketId,
        deviceId,
        timestamp: now,
        hopNumber: original.relayHistory.length,
      },
    ],
  }

  const checksum = await computeChecksum(
    JSON.stringify({ ...newPacket, checksum: undefined })
  )

  return { packet: { ...newPacket, checksum } }
}

export async function forwardACKPacket(
  original: ACKPacket,
  deviceId: string
): Promise<ACKPacket> {
  const newPacketId = generateId()
  const now = new Date().toISOString()

  const newPacket: Omit<ACKPacket, 'checksum'> = {
    ...original,
    relayHistory: [
      ...original.relayHistory,
      {
        packetId: newPacketId,
        deviceId,
        timestamp: now,
        hopNumber: original.relayHistory.length,
      },
    ],
  }

  const checksum = await computeChecksum(
    JSON.stringify({ ...newPacket, checksum: undefined })
  )

  return { ...newPacket, checksum }
}

// ─── Validation ────────────────────────────────────────────────────────────

const VALID_CATEGORIES = new Set([
  'medical', 'flood', 'fire', 'rescue', 'food_water', 'evacuation', 'other',
])
const VALID_PRIORITIES = new Set(['critical', 'high', 'medium', 'low'])
const VALID_MESSAGE_TYPES = new Set(['SOS', 'ACK'])

export function validateSOSPacket(packet: unknown): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (typeof packet !== 'object' || packet === null) {
    return invalid(['Packet is not an object.'])
  }

  const p = packet as Record<string, unknown>

  if (p.schemaVersion !== SCHEMA_VERSION) {
    warnings.push(`Schema version '${p.schemaVersion}' may differ from supported '${SCHEMA_VERSION}'.`)
  }

  if (p.messageType !== 'SOS') {
    errors.push(`Expected messageType 'SOS', got '${p.messageType}'.`)
  }

  if (typeof p.incidentId !== 'string' || !p.incidentId) {
    errors.push('Missing or invalid incidentId.')
  }

  if (typeof p.packetId !== 'string' || !p.packetId) {
    errors.push('Missing or invalid packetId.')
  }

  if (typeof p.createdAt !== 'string' || isNaN(Date.parse(p.createdAt as string))) {
    errors.push('Missing or invalid createdAt timestamp.')
  }

  if (typeof p.expiresAt !== 'string' || isNaN(Date.parse(p.expiresAt as string))) {
    errors.push('Missing or invalid expiresAt timestamp.')
  } else if (new Date(p.expiresAt as string) <= new Date()) {
    errors.push('Packet has expired.')
  }

  if (!VALID_CATEGORIES.has(p.category as string)) {
    errors.push(`Invalid category: '${p.category}'.`)
  }

  if (!VALID_PRIORITIES.has(p.priority as string)) {
    errors.push(`Invalid priority: '${p.priority}'.`)
  }

  if (typeof p.description !== 'string' || !p.description.trim()) {
    errors.push('Missing or empty description.')
  } else if ((p.description as string).length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`Description exceeds maximum length of ${MAX_DESCRIPTION_LENGTH} characters.`)
  }

  if (typeof p.location !== 'string' || !p.location.trim()) {
    errors.push('Missing or empty location.')
  } else if ((p.location as string).length > MAX_LOCATION_LENGTH) {
    errors.push(`Location exceeds maximum length of ${MAX_LOCATION_LENGTH} characters.`)
  }

  if (p.contact !== undefined && (p.contact as string).length > MAX_CONTACT_LENGTH) {
    errors.push(`Contact exceeds maximum length of ${MAX_CONTACT_LENGTH} characters.`)
  }

  if (typeof p.hopsRemaining !== 'number') {
    errors.push('Missing or invalid hopsRemaining.')
  } else if (p.hopsRemaining < 0) {
    errors.push('hopsRemaining cannot be negative.')
  }

  if (!Array.isArray(p.relayHistory)) {
    errors.push('Missing or invalid relayHistory.')
  }

  if (errors.length > 0) return invalid(errors, warnings)
  return valid(warnings)
}

export function validateACKPacket(packet: unknown): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (typeof packet !== 'object' || packet === null) {
    return invalid(['Packet is not an object.'])
  }

  const p = packet as Record<string, unknown>

  if (p.schemaVersion !== SCHEMA_VERSION) {
    warnings.push(`Schema version mismatch: '${p.schemaVersion}'.`)
  }

  if (p.messageType !== 'ACK') {
    errors.push(`Expected messageType 'ACK', got '${p.messageType}'.`)
  }

  if (typeof p.ackId !== 'string' || !p.ackId) {
    errors.push('Missing or invalid ackId.')
  }

  if (typeof p.incidentId !== 'string' || !p.incidentId) {
    errors.push('Missing or invalid incidentId.')
  }

  if (typeof p.originalPacketId !== 'string' || !p.originalPacketId) {
    errors.push('Missing or invalid originalPacketId.')
  }

  if (p.status !== 'ACKNOWLEDGED') {
    errors.push(`Invalid ACK status: '${p.status}'.`)
  }

  if (typeof p.issuedAt !== 'string' || isNaN(Date.parse(p.issuedAt as string))) {
    errors.push('Missing or invalid issuedAt timestamp.')
  }

  if (typeof p.expiresAt !== 'string' || isNaN(Date.parse(p.expiresAt as string))) {
    errors.push('Missing or invalid expiresAt timestamp.')
  } else if (new Date(p.expiresAt as string) <= new Date()) {
    errors.push('ACK packet has expired.')
  }

  if (!Array.isArray(p.relayHistory)) {
    errors.push('Missing or invalid relayHistory.')
  }

  if (errors.length > 0) return invalid(errors, warnings)
  return valid(warnings)
}

export function parsePacket(raw: string): { packet: Packet | null; error?: string } {
  try {
    const parsed = JSON.parse(raw)
    if (!VALID_MESSAGE_TYPES.has(parsed.messageType)) {
      return { packet: null, error: `Unknown messageType: '${parsed.messageType}'.` }
    }
    return { packet: parsed as Packet }
  } catch {
    return { packet: null, error: 'Failed to parse JSON payload.' }
  }
}

export function isSOSPacket(packet: Packet): packet is SOSPacket {
  return packet.messageType === 'SOS'
}

export function isACKPacket(packet: Packet): packet is ACKPacket {
  return packet.messageType === 'ACK'
}

export function isExpired(packet: Packet): boolean {
  return new Date((packet as SOSPacket).expiresAt || (packet as ACKPacket).expiresAt) <= new Date()
}

export function encodePacket(packet: Packet): string {
  return JSON.stringify(packet)
}
