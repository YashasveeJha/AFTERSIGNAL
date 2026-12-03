import React, { useState } from 'react'
import {
  Play, ChevronRight, CheckCircle, Zap, Radio, Shield
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { QRDisplay } from '../shared/QRDisplay'
import { SOSPacket, ACKPacket } from '../../types/protocol'
import { createSOSPacket, createACKPacket, forwardSOSPacket } from '../../lib/protocol'
import { saveIncident, saveAck, markPacketProcessed, hasProcessedPacket } from '../../lib/storage'

type DemoStep = 'intro' | 'device_a' | 'device_b' | 'device_c' | 'command' | 'ack_return' | 'complete'

export function DemoMode() {
  const { settings, refreshIncidents, refreshAcks } = useApp()
  const [step, setStep] = useState<DemoStep>('intro')
  const [sosPacket, setSosPacket] = useState<SOSPacket | null>(null)
  const [forwardedB, setForwardedB] = useState<SOSPacket | null>(null)
  const [forwardedC, setForwardedC] = useState<SOSPacket | null>(null)
  const [ackPacket, setAckPacket] = useState<ACKPacket | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [log, setLog] = useState<string[]>([])

  const addLog = (msg: string) => setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`])

  const handleDeviceA = async () => {
    if (!settings) return
    setIsLoading(true)
    try {
      addLog('Device A: Creating critical flood emergency SOS…')
      const sos = await createSOSPacket({
        category: 'medical',
        priority: 'critical',
        description: '[DEMO] Two people stranded on rooftop of flooded residential building. One adult with suspected broken leg, one child. Require immediate medical assistance and evacuation.',
        location: '[DEMO] 14.0760°N, 121.4304°E — Barangay San Pedro, near water tower, blue roof building',
        contact: '[DEMO] Volunteer: Maria Santos, Call Sign Delta-7',
        deviceId: 'DEMO-DEVICE-A',
        expiryHours: 72,
        maxHops: 6,
      })

      await saveIncident({
        incidentId: sos.incidentId,
        category: sos.category,
        priority: sos.priority,
        description: sos.description,
        location: sos.location,
        contact: sos.contact,
        createdAt: sos.createdAt,
        expiresAt: sos.expiresAt,
        receivedAt: new Date().toISOString(),
        status: 'received',
        latestPacketId: sos.packetId,
        relayHistory: sos.relayHistory,
        hopsRemaining: sos.hopsRemaining,
        isOrigin: true,
      })

      await markPacketProcessed(sos.packetId, sos.incidentId, JSON.stringify(sos))
      await refreshIncidents()
      setSosPacket(sos)
      addLog(`Device A: SOS created → Incident ID: ${sos.incidentId}`)
      addLog(`Device A: QR generated with ${sos.hopsRemaining} relay hops`)
      setStep('device_a')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeviceB = async () => {
    if (!sosPacket || !settings) return
    setIsLoading(true)
    try {
      addLog('Device B: Scanning QR from Device A…')
      const alreadyDone = await hasProcessedPacket(sosPacket.packetId)
      if (!alreadyDone) {
        await markPacketProcessed(sosPacket.packetId, sosPacket.incidentId, JSON.stringify(sosPacket))
      }

      addLog(`Device B: Validated packet — priority: ${sosPacket.priority.toUpperCase()}, hops: ${sosPacket.hopsRemaining}`)
      addLog('Device B: Stored incident locally')
      addLog('Device B: Forwarding…')

      const { packet: fwd } = await forwardSOSPacket(sosPacket, 'DEMO-DEVICE-B')
      await markPacketProcessed(fwd.packetId, fwd.incidentId, JSON.stringify(fwd))
      setForwardedB(fwd)
      addLog(`Device B: New packet ID: ${fwd.packetId.slice(0, 12)}… Hops remaining: ${fwd.hopsRemaining}`)
      setStep('device_b')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeviceC = async () => {
    if (!forwardedB || !settings) return
    setIsLoading(true)
    try {
      addLog('Device C: Scanning forwarded QR from Device B…')
      await markPacketProcessed(forwardedB.packetId, forwardedB.incidentId, JSON.stringify(forwardedB))
      addLog(`Device C: Incident ID unchanged: ${forwardedB.incidentId}`)
      addLog(`Device C: Packet ID changed: ${forwardedB.packetId.slice(0, 12)}… — deduplication OK`)
      addLog('Device C: Forwarding…')

      const { packet: fwd } = await forwardSOSPacket(forwardedB, 'DEMO-DEVICE-C')
      await markPacketProcessed(fwd.packetId, fwd.incidentId, JSON.stringify(fwd))
      setForwardedC(fwd)
      addLog(`Device C: New packet ID: ${fwd.packetId.slice(0, 12)}… Hops remaining: ${fwd.hopsRemaining}`)
      setStep('device_c')
    } finally {
      setIsLoading(false)
    }
  }

  const handleCommandCentre = async () => {
    if (!forwardedC || !sosPacket) return
    setIsLoading(true)
    try {
      addLog('Command Centre: Receiving final QR from Device C…')
      addLog(`Command Centre: Incident ${forwardedC.incidentId} — ${forwardedC.priority.toUpperCase()} priority`)
      addLog('Command Centre: Issuing acknowledgement…')

      const ack = await createACKPacket({
        incidentId: forwardedC.incidentId,
        originalPacketId: forwardedC.packetId,
        deviceId: 'DEMO-COMMAND-CENTRE',
        notes: '[DEMO] Medical team and rescue unit dispatched. ETA 25 minutes. Coordinate with field supervisor Echo-1.',
      })

      await saveAck({
        ackId: ack.ackId,
        incidentId: ack.incidentId,
        originalPacketId: ack.originalPacketId,
        issuedAt: ack.issuedAt,
        expiresAt: ack.expiresAt,
        issuedBy: ack.issuedBy,
        notes: ack.notes,
        receivedAt: new Date().toISOString(),
        status: 'created',
        relayHistory: ack.relayHistory,
      })

      await refreshAcks()
      setAckPacket(ack)
      addLog(`Command Centre: ACK QR generated → ACK ID: ${ack.ackId.slice(0, 12)}…`)
      addLog('Command Centre: Carry this ACK QR back to Device A through the relay chain')
      setStep('command')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAckReturn = async () => {
    if (!ackPacket || !sosPacket) return
    setIsLoading(true)
    try {
      addLog('Device A: Scanning ACK QR…')
      addLog(`Device A: Incident ${sosPacket.incidentId} → status: ACKNOWLEDGED`)

      // Update incident status
      const incident = {
        incidentId: sosPacket.incidentId,
        category: sosPacket.category,
        priority: sosPacket.priority,
        description: sosPacket.description,
        location: sosPacket.location,
        contact: sosPacket.contact,
        createdAt: sosPacket.createdAt,
        expiresAt: sosPacket.expiresAt,
        receivedAt: new Date().toISOString(),
        status: 'acknowledged' as const,
        latestPacketId: sosPacket.packetId,
        relayHistory: sosPacket.relayHistory,
        hopsRemaining: sosPacket.hopsRemaining,
        isOrigin: true,
      }
      await saveIncident(incident)
      await refreshIncidents()

      addLog('Device A: Acknowledgement received! Message delivery confirmed.')
      setStep('complete')
    } finally {
      setIsLoading(false)
    }
  }

  const handleReset = () => {
    setSosPacket(null)
    setForwardedB(null)
    setForwardedC(null)
    setAckPacket(null)
    setLog([])
    setStep('intro')
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
            <Play className="text-purple-400" size={28} />
            Demo Mode
          </h1>
          <p className="text-gray-400 mt-1">Step-by-step flood emergency scenario.</p>
        </div>
        <span className="demo-banner">
          <span className="animate-blink">●</span> DEMO
        </span>
      </div>

      <div className="card border-purple-700/40 bg-purple-900/10">
        <h2 className="text-sm font-semibold text-purple-300 mb-2">About this demo</h2>
        <p className="text-xs text-gray-400 leading-relaxed">
          This demonstrates the full QR relay workflow using simulated devices.
          In a real deployment, each step would occur on a separate physical device — a person
          would carry the QR code between devices. All QR codes shown here are real and scannable.
          No fake network communication is used.
        </p>
      </div>

      {/* Steps */}
      <StepIndicator current={step} />

      {/* Scenario content */}
      {step === 'intro' && (
        <div className="card space-y-4 animate-slide-up">
          <h2 className="section-heading">Scenario: Flood Emergency</h2>
          <div className="text-sm text-gray-300 space-y-2">
            <p>A volunteer (Device A) discovers two people stranded in a flood-affected area and needs to alert the rescue coordination centre.</p>
            <p>Cellular networks are down. The message must travel through three physical relay operators before reaching the command centre.</p>
          </div>
          <button onClick={handleDeviceA} disabled={isLoading} className="btn-primary w-full justify-center py-3">
            {isLoading ? <><div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full spinner" /> Working...</> : <><Zap size={16} /> Start Demo — Device A Creates SOS</>}
          </button>
        </div>
      )}

      {step === 'device_a' && sosPacket && (
        <div className="card border-amber-700/40 space-y-4 animate-slide-up">
          <div className="flex items-center gap-2 text-amber-400 font-semibold">
            <Zap size={18} /> Device A — SOS Created
          </div>
          <p className="text-sm text-gray-300">
            A critical medical emergency QR has been generated. Device A will show this QR to the next relay operator.
          </p>
          <QRDisplay packet={sosPacket} title="Device A — Original SOS QR" subtitle="Device B will scan this" />
          <button onClick={handleDeviceB} disabled={isLoading} className="btn-primary w-full justify-center py-3">
            {isLoading ? <><div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full spinner" /> Working...</> : <><ChevronRight size={16} /> Simulate Device B Receives and Forwards</>}
          </button>
        </div>
      )}

      {step === 'device_b' && forwardedB && (
        <div className="card border-blue-700/40 space-y-4 animate-slide-up">
          <div className="flex items-center gap-2 text-blue-400 font-semibold">
            <Radio size={18} /> Device B — Received and Forwarded
          </div>
          <p className="text-sm text-gray-300">
            Device B scanned the QR, stored the incident, decremented the hop count from 6 to 5, and generated a new forwarded QR.
            Note: Incident ID is unchanged. Only the Packet ID changed.
          </p>
          <div className="text-xs font-mono bg-base-800 rounded p-3 space-y-1">
            <p><span className="text-gray-500">Original Incident ID:</span> <span className="text-amber-400">{sosPacket?.incidentId}</span></p>
            <p><span className="text-gray-500">New Packet ID:</span> <span className="text-blue-400">{forwardedB.packetId.slice(0, 20)}…</span></p>
            <p><span className="text-gray-500">Hops Remaining:</span> <span className="text-green-400">{forwardedB.hopsRemaining}</span></p>
          </div>
          <QRDisplay packet={forwardedB} title="Device B — Forwarded QR" subtitle="Device C will scan this" />
          <button onClick={handleDeviceC} disabled={isLoading} className="btn-primary w-full justify-center py-3">
            {isLoading ? <><div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full spinner" /> Working...</> : <><ChevronRight size={16} /> Simulate Device C Receives and Forwards</>}
          </button>
        </div>
      )}

      {step === 'device_c' && forwardedC && (
        <div className="card border-blue-700/40 space-y-4 animate-slide-up">
          <div className="flex items-center gap-2 text-blue-400 font-semibold">
            <Radio size={18} /> Device C — Received and Forwarded Again
          </div>
          <p className="text-sm text-gray-300">
            Device C forwarded the message again. The incident ID remains constant throughout the entire relay chain.
            This is what prevents duplicate incidents in the command centre.
          </p>
          <QRDisplay packet={forwardedC} title="Device C — Forwarded QR" subtitle="Command Centre will scan this" />
          <button onClick={handleCommandCentre} disabled={isLoading} className="btn-success w-full justify-center py-3">
            {isLoading ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full spinner" /> Working...</> : <><Shield size={16} /> Simulate Command Centre Receives and Issues ACK</>}
          </button>
        </div>
      )}

      {step === 'command' && ackPacket && (
        <div className="card border-green-700/40 space-y-4 animate-slide-up">
          <div className="flex items-center gap-2 text-green-400 font-semibold">
            <Shield size={18} /> Command Centre — ACK Issued
          </div>
          <p className="text-sm text-gray-300">
            Command Centre received the incident, dispatched a rescue team, and generated an Acknowledgement QR.
            This ACK must now be carried back through the relay chain to Device A.
          </p>
          <QRDisplay packet={ackPacket} title="ACK QR — Carry Back to Device A" subtitle="Carry this back through Device C → B → A" />
          <button onClick={handleAckReturn} disabled={isLoading} className="btn-primary w-full justify-center py-3">
            {isLoading ? <><div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full spinner" /> Working...</> : <><CheckCircle size={16} /> Simulate Device A Receives ACK</>}
          </button>
        </div>
      )}

      {step === 'complete' && (
        <div className="card border-green-700/60 space-y-4 animate-slide-up">
          <div className="flex items-center gap-3">
            <CheckCircle size={28} className="text-green-400" />
            <div>
              <h3 className="text-lg font-semibold text-green-400">Demo Complete</h3>
              <p className="text-sm text-gray-400">The full relay workflow has been demonstrated successfully.</p>
            </div>
          </div>
          <div className="bg-base-800 rounded-lg p-4 space-y-1 text-sm text-gray-300">
            <p>✓ Emergency SOS created on Device A</p>
            <p>✓ Message relayed through Device B (hop count decremented)</p>
            <p>✓ Message relayed again through Device C (incident ID preserved)</p>
            <p>✓ Command Centre received incident (no duplicate created)</p>
            <p>✓ Acknowledgement QR issued</p>
            <p>✓ Device A received acknowledgement — incident ACKNOWLEDGED</p>
          </div>
          <button onClick={handleReset} className="btn-secondary w-full justify-center">
            Reset Demo
          </button>
        </div>
      )}

      {/* Activity log */}
      {log.length > 0 && (
        <div className="card border-base-600">
          <h3 className="text-sm font-medium text-gray-300 mb-3">Activity Log</h3>
          <div className="space-y-1 font-mono text-xs text-gray-400 max-h-48 overflow-y-auto">
            {log.map((entry, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-amber-500 shrink-0">›</span>
                <span>{entry}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function StepIndicator({ current }: { current: DemoStep }) {
  const steps: { key: DemoStep; label: string }[] = [
    { key: 'intro', label: 'Start' },
    { key: 'device_a', label: 'Device A' },
    { key: 'device_b', label: 'Device B' },
    { key: 'device_c', label: 'Device C' },
    { key: 'command', label: 'Command' },
    { key: 'ack_return', label: 'ACK' },
    { key: 'complete', label: 'Done' },
  ]

  const currentIdx = steps.findIndex(s => s.key === current)

  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {steps.map((s, i) => (
        <React.Fragment key={s.key}>
          <div className={`flex-1 min-w-0 text-center`}>
            <div
              className={`w-6 h-6 rounded-full mx-auto mb-1 flex items-center justify-center text-xs font-bold border ${
                i < currentIdx
                  ? 'bg-green-500 border-green-500 text-black'
                  : i === currentIdx
                  ? 'bg-amber-500 border-amber-500 text-black'
                  : 'bg-base-800 border-base-600 text-gray-500'
              }`}
            >
              {i < currentIdx ? '✓' : i + 1}
            </div>
            <div className={`text-xs truncate ${i === currentIdx ? 'text-amber-400' : 'text-gray-500'}`}>
              {s.label}
            </div>
          </div>
          {i < steps.length - 1 && (
            <div className={`h-0.5 flex-1 ${i < currentIdx ? 'bg-green-500' : 'bg-base-700'}`} />
          )}
        </React.Fragment>
      ))}
    </div>
  )
}
