/**
 * AFTERSIGNAL Protocol Types
 * Version 1.0 — QR store-carry-forward message schema
 */

export const SCHEMA_VERSION = '1.0'
export const MAX_HOPS = 6
export const MAX_DESCRIPTION_LENGTH = 500
export const MAX_LOCATION_LENGTH = 200
export const MAX_CONTACT_LENGTH = 200
export const DEFAULT_EXPIRY_HOURS = 72

export type IncidentCategory =
  | 'medical'
  | 'flood'
  | 'fire'
  | 'rescue'
  | 'food_water'
  | 'evacuation'
  | 'other'

export type IncidentPriority = 'critical' | 'high' | 'medium' | 'low'

export type MessageType = 'SOS' | 'ACK'

export type IncidentStatus =
  | 'received'
  | 'forwarded'
  | 'ack_issued'
  | 'acknowledged'
  | 'expired'

export interface RelayEntry {
  packetId: string
  deviceId: string
  timestamp: string
  hopNumber: number
}

export interface SOSPacket {
  schemaVersion: string
  messageType: 'SOS'
  incidentId: string
  packetId: string
  createdAt: string
  expiresAt: string
  category: IncidentCategory
  priority: IncidentPriority
  description: string
  location: string
  contact?: string
  hopsRemaining: number
  relayHistory: RelayEntry[]
  checksum?: string
}

export interface ACKPacket {
  schemaVersion: string
  messageType: 'ACK'
  ackId: string
  incidentId: string
  originalPacketId: string
  status: 'ACKNOWLEDGED'
  issuedAt: string
  expiresAt: string
  issuedBy: string
  notes?: string
  relayHistory: RelayEntry[]
  checksum?: string
}

export type Packet = SOSPacket | ACKPacket

export interface StoredIncident {
  incidentId: string
  category: IncidentCategory
  priority: IncidentPriority
  description: string
  location: string
  contact?: string
  createdAt: string
  expiresAt: string
  receivedAt: string
  status: IncidentStatus
  latestPacketId: string
  relayHistory: RelayEntry[]
  hopsRemaining: number
  isOrigin: boolean
}

export interface StoredAck {
  ackId: string
  incidentId: string
  originalPacketId: string
  issuedAt: string
  expiresAt: string
  issuedBy: string
  notes?: string
  receivedAt: string
  status: 'created' | 'in_transit' | 'delivered'
  relayHistory: RelayEntry[]
}

export interface AppSettings {
  deviceId: string
  deviceName: string
  demoMode: boolean
  defaultExpiry: number
  defaultMaxHops: number
  createdAt: string
}

export const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  medical: 'Medical Emergency',
  flood: 'Flood',
  fire: 'Fire',
  rescue: 'Rescue Required',
  food_water: 'Food & Water',
  evacuation: 'Evacuation',
  other: 'Other',
}

export const PRIORITY_LABELS: Record<IncidentPriority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const CATEGORY_ICONS: Record<IncidentCategory, string> = {
  medical: '🏥',
  flood: '🌊',
  fire: '🔥',
  rescue: '🆘',
  food_water: '💧',
  evacuation: '🚨',
  other: '⚠️',
}
