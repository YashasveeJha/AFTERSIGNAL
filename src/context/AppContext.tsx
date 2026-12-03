import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from 'react'
import {
  StoredIncident,
  StoredAck,
  AppSettings,
  SOSPacket,
  ACKPacket,
  IncidentStatus,
} from '../types/protocol'
import {
  getSettings,
  saveSettings,
  getAllIncidents,
  getIncident,
  saveIncident,
  getAllAcks,
  saveAck,
  hasProcessedPacket,
  markPacketProcessed,
  updateIncidentStatus,
  clearAllData,
  exportAllData,
  getStorageStats,
} from '../lib/storage'
import { validateSOSPacket, validateACKPacket } from '../lib/protocol'
import { encodePacket } from '../lib/protocol'

export type Page =
  | 'dashboard'
  | 'compose'
  | 'relay'
  | 'command'
  | 'acks'
  | 'inspector'
  | 'settings'

interface AppContextValue {
  // Navigation
  currentPage: Page
  setCurrentPage: (page: Page) => void

  // Settings
  settings: AppSettings | null
  updateSettings: (settings: AppSettings) => Promise<void>

  // Incidents
  incidents: StoredIncident[]
  refreshIncidents: () => Promise<void>
  addIncidentFromPacket: (
    packet: SOSPacket,
    raw: string
  ) => Promise<{ success: boolean; error?: string; isDuplicate?: boolean }>
  updateStatus: (incidentId: string, status: IncidentStatus) => Promise<void>

  // Acknowledgements
  acks: StoredAck[]
  refreshAcks: () => Promise<void>
  addAckFromPacket: (
    packet: ACKPacket,
    raw: string
  ) => Promise<{ success: boolean; error?: string }>

  // Online status
  isOnline: boolean

  // Data management
  exportData: () => Promise<string>
  clearData: () => Promise<void>
  storageStats: { incidents: number; acks: number; packets: number; estimatedBytes?: number } | null
  refreshStorageStats: () => Promise<void>

  // Loading state
  isLoading: boolean
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentPage, setCurrentPage] = useState<Page>('dashboard')
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [incidents, setIncidents] = useState<StoredIncident[]>([])
  const [acks, setAcks] = useState<StoredAck[]>([])
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [isLoading, setIsLoading] = useState(true)
  const [storageStats, setStorageStats] = useState<{
    incidents: number
    acks: number
    packets: number
    estimatedBytes?: number
  } | null>(null)

  // Bootstrap
  useEffect(() => {
    const init = async () => {
      try {
        const [s, i, a] = await Promise.all([
          getSettings(),
          getAllIncidents(),
          getAllAcks(),
        ])
        setSettings(s)
        setIncidents(i)
        setAcks(a)
      } catch (err) {
        console.error('Failed to initialise storage:', err)
      } finally {
        setIsLoading(false)
      }
    }
    init()
  }, [])

  // Online/offline listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const refreshIncidents = useCallback(async () => {
    const all = await getAllIncidents()
    setIncidents(all)
  }, [])

  const refreshAcks = useCallback(async () => {
    const all = await getAllAcks()
    setAcks(all)
  }, [])

  const refreshStorageStats = useCallback(async () => {
    const stats = await getStorageStats()
    setStorageStats(stats)
  }, [])

  const updateSettings = useCallback(async (s: AppSettings) => {
    await saveSettings(s)
    setSettings(s)
  }, [])

  const addIncidentFromPacket = useCallback(
    async (packet: SOSPacket, raw: string) => {
      // Validate packet
      const result = validateSOSPacket(packet)
      if (!result.valid) {
        return { success: false, error: result.errors.join(' ') }
      }

      // Check expiry
      if (new Date(packet.expiresAt) <= new Date()) {
        return { success: false, error: 'Packet has expired.' }
      }

      // Check duplicate packet (same packetId processed before)
      const alreadyProcessed = await hasProcessedPacket(packet.packetId)
      if (alreadyProcessed) {
        return { success: false, error: 'Duplicate packet — already processed.', isDuplicate: true }
      }

      // Mark packet processed
      await markPacketProcessed(packet.packetId, packet.incidentId, raw)

      // Check if incident already exists (different packet, same incident)
      const existing = await getIncident(packet.incidentId)

      if (existing) {
        // Update the incident with new relay info if this packet is fresher
        const updated: StoredIncident = {
          ...existing,
          latestPacketId: packet.packetId,
          relayHistory: packet.relayHistory,
          hopsRemaining: packet.hopsRemaining,
        }
        await saveIncident(updated)
        await refreshIncidents()
        return { success: true, isDuplicate: false }
      }

      // New incident
      const incident: StoredIncident = {
        incidentId: packet.incidentId,
        category: packet.category,
        priority: packet.priority,
        description: packet.description,
        location: packet.location,
        contact: packet.contact,
        createdAt: packet.createdAt,
        expiresAt: packet.expiresAt,
        receivedAt: new Date().toISOString(),
        status: 'received',
        latestPacketId: packet.packetId,
        relayHistory: packet.relayHistory,
        hopsRemaining: packet.hopsRemaining,
        isOrigin: false,
      }

      await saveIncident(incident)
      await refreshIncidents()
      return { success: true }
    },
    [refreshIncidents]
  )

  const addAckFromPacket = useCallback(
    async (packet: ACKPacket, raw: string) => {
      const result = validateACKPacket(packet)
      if (!result.valid) {
        return { success: false, error: result.errors.join(' ') }
      }

      if (new Date(packet.expiresAt) <= new Date()) {
        return { success: false, error: 'ACK packet has expired.' }
      }

      const alreadyProcessed = await hasProcessedPacket(packet.ackId)
      if (alreadyProcessed) {
        return { success: false, error: 'Duplicate ACK — already processed.' }
      }

      await markPacketProcessed(packet.ackId, packet.incidentId, raw)

      const ack: StoredAck = {
        ackId: packet.ackId,
        incidentId: packet.incidentId,
        originalPacketId: packet.originalPacketId,
        issuedAt: packet.issuedAt,
        expiresAt: packet.expiresAt,
        issuedBy: packet.issuedBy,
        notes: packet.notes,
        receivedAt: new Date().toISOString(),
        status: 'delivered',
        relayHistory: packet.relayHistory,
      }

      await saveAck(ack)
      await refreshAcks()

      // Update incident status if this device holds it
      const incident = await getIncident(packet.incidentId)
      if (incident) {
        await updateIncidentStatus(packet.incidentId, 'acknowledged')
        await refreshIncidents()
      }

      return { success: true }
    },
    [refreshAcks, refreshIncidents]
  )

  const updateStatus = useCallback(
    async (incidentId: string, status: IncidentStatus) => {
      await updateIncidentStatus(incidentId, status)
      await refreshIncidents()
    },
    [refreshIncidents]
  )

  const exportData = useCallback(async () => {
    return exportAllData()
  }, [])

  const clearData = useCallback(async () => {
    await clearAllData()
    await refreshIncidents()
    await refreshAcks()
  }, [refreshIncidents, refreshAcks])

  return (
    <AppContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        settings,
        updateSettings,
        incidents,
        refreshIncidents,
        addIncidentFromPacket,
        updateStatus,
        acks,
        refreshAcks,
        addAckFromPacket,
        isOnline,
        exportData,
        clearData,
        storageStats,
        refreshStorageStats,
        isLoading,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

// Re-export encodePacket for use in components
export { encodePacket }
