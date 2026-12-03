/**
 * AFTERSIGNAL IndexedDB Storage Layer
 * Uses the 'idb' wrapper for a clean, promise-based API.
 */

import { openDB, IDBPDatabase, DBSchema } from 'idb'
import {
  StoredIncident,
  StoredAck,
  AppSettings,
  IncidentStatus,
} from '../types/protocol'
import { generateId } from './crypto'

// ─── Schema ────────────────────────────────────────────────────────────────

interface AftersignalDB extends DBSchema {
  incidents: {
    key: string
    value: StoredIncident
    indexes: {
      'by-priority': string
      'by-status': string
      'by-category': string
      'by-received': string
    }
  }
  packets: {
    key: string
    value: { packetId: string; incidentId: string; raw: string; processedAt: string }
    indexes: { 'by-incident': string }
  }
  acks: {
    key: string
    value: StoredAck
    indexes: { 'by-incident': string }
  }
  settings: {
    key: string
    value: AppSettings
  }
}

const DB_NAME = 'aftersignal-v1'
const DB_VERSION = 1

let dbInstance: IDBPDatabase<AftersignalDB> | null = null

async function getDB(): Promise<IDBPDatabase<AftersignalDB>> {
  if (dbInstance) return dbInstance

  dbInstance = await openDB<AftersignalDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      // Incidents store
      const incidentStore = db.createObjectStore('incidents', { keyPath: 'incidentId' })
      incidentStore.createIndex('by-priority', 'priority')
      incidentStore.createIndex('by-status', 'status')
      incidentStore.createIndex('by-category', 'category')
      incidentStore.createIndex('by-received', 'receivedAt')

      // Processed packets (for deduplication)
      const packetStore = db.createObjectStore('packets', { keyPath: 'packetId' })
      packetStore.createIndex('by-incident', 'incidentId')

      // Acknowledgements
      const ackStore = db.createObjectStore('acks', { keyPath: 'ackId' })
      ackStore.createIndex('by-incident', 'incidentId')

      // Settings (single record)
      db.createObjectStore('settings', { keyPath: 'deviceId' })
    },
  })

  return dbInstance
}

// ─── Settings ──────────────────────────────────────────────────────────────

export async function getSettings(): Promise<AppSettings> {
  const db = await getDB()
  const all = await db.getAll('settings')
  if (all.length > 0) return all[0]

  const deviceId = generateId()
  const settings: AppSettings = {
    deviceId,
    deviceName: `Relay-${deviceId.slice(0, 6).toUpperCase()}`,
    demoMode: false,
    defaultExpiry: 72,
    defaultMaxHops: 6,
    createdAt: new Date().toISOString(),
  }

  await db.put('settings', settings)
  return settings
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB()
  await db.put('settings', settings)
}

// ─── Incidents ─────────────────────────────────────────────────────────────

export async function getAllIncidents(): Promise<StoredIncident[]> {
  const db = await getDB()
  return db.getAll('incidents')
}

export async function getIncident(incidentId: string): Promise<StoredIncident | undefined> {
  const db = await getDB()
  return db.get('incidents', incidentId)
}

export async function saveIncident(incident: StoredIncident): Promise<void> {
  const db = await getDB()
  await db.put('incidents', incident)
}

export async function updateIncidentStatus(
  incidentId: string,
  status: IncidentStatus
): Promise<void> {
  const db = await getDB()
  const incident = await db.get('incidents', incidentId)
  if (!incident) throw new Error(`Incident ${incidentId} not found.`)
  await db.put('incidents', { ...incident, status })
}

export async function deleteIncident(incidentId: string): Promise<void> {
  const db = await getDB()
  await db.delete('incidents', incidentId)
}

// ─── Packet Deduplication ──────────────────────────────────────────────────

export async function hasProcessedPacket(packetId: string): Promise<boolean> {
  const db = await getDB()
  const record = await db.get('packets', packetId)
  return !!record
}

export async function markPacketProcessed(
  packetId: string,
  incidentId: string,
  raw: string
): Promise<void> {
  const db = await getDB()
  await db.put('packets', {
    packetId,
    incidentId,
    raw,
    processedAt: new Date().toISOString(),
  })
}

// ─── Acknowledgements ──────────────────────────────────────────────────────

export async function getAllAcks(): Promise<StoredAck[]> {
  const db = await getDB()
  return db.getAll('acks')
}

export async function getAcksForIncident(incidentId: string): Promise<StoredAck[]> {
  const db = await getDB()
  return db.getAllFromIndex('acks', 'by-incident', incidentId)
}

export async function saveAck(ack: StoredAck): Promise<void> {
  const db = await getDB()
  await db.put('acks', ack)
}

// ─── Data Export ───────────────────────────────────────────────────────────

export async function exportAllData(): Promise<string> {
  const db = await getDB()
  const [incidents, acks, settings] = await Promise.all([
    db.getAll('incidents'),
    db.getAll('acks'),
    db.getAll('settings'),
  ])

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      schemaVersion: '1.0',
      incidents,
      acks,
      settings: settings.map(s => ({ ...s, deviceId: '[REDACTED]' })),
    },
    null,
    2
  )
}

// ─── Clear Data ────────────────────────────────────────────────────────────

export async function clearAllData(): Promise<void> {
  const db = await getDB()
  const settings = await getSettings()
  const tx = db.transaction(['incidents', 'packets', 'acks'], 'readwrite')
  await Promise.all([
    tx.objectStore('incidents').clear(),
    tx.objectStore('packets').clear(),
    tx.objectStore('acks').clear(),
    tx.done,
  ])
  // Preserve device ID but reset other state
  await saveSettings(settings)
}

// ─── Storage Stats ─────────────────────────────────────────────────────────

export async function getStorageStats(): Promise<{
  incidents: number
  acks: number
  packets: number
  estimatedBytes?: number
}> {
  const db = await getDB()
  const [incidents, acks, packets] = await Promise.all([
    db.count('incidents'),
    db.count('acks'),
    db.count('packets'),
  ])

  let estimatedBytes: number | undefined
  if (navigator.storage && navigator.storage.estimate) {
    const estimate = await navigator.storage.estimate()
    estimatedBytes = estimate.usage
  }

  return { incidents, acks, packets, estimatedBytes }
}
