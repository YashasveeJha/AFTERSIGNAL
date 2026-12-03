import React, { useState } from 'react'
import { Code2, CheckCircle, XCircle, AlertTriangle, Play, Zap } from 'lucide-react'
import { QRDisplay } from '../shared/QRDisplay'
import { SOSPacket, ACKPacket } from '../../types/protocol'
import {
  validateSOSPacket,
  validateACKPacket,
  parsePacket,
  createSOSPacket,
  createACKPacket,
} from '../../lib/protocol'
import { checkPayloadSize } from '../../lib/qr'

type ScenarioKey =
  | 'valid_sos'
  | 'malformed'
  | 'expired'
  | 'duplicate'
  | 'zero_hops'
  | 'valid_ack'

const SCENARIOS: Record<ScenarioKey, { label: string; description: string }> = {
  valid_sos: { label: 'Valid SOS Packet', description: 'A well-formed SOS packet that passes all validation checks.' },
  malformed: { label: 'Malformed Packet', description: 'Missing required fields — validation should reject this.' },
  expired: { label: 'Expired Packet', description: 'The expiresAt timestamp is in the past.' },
  duplicate: { label: 'Duplicate Packet', description: 'Same packetId — would be rejected if previously processed.' },
  zero_hops: { label: 'Zero Hops Remaining', description: 'hopsRemaining is 0 — forwarding must be blocked.' },
  valid_ack: { label: 'Valid ACK Packet', description: 'A well-formed acknowledgement packet.' },
}

function buildScenarioPayload(key: ScenarioKey): string {
  const base = {
    schemaVersion: '1.0',
    messageType: 'SOS',
    incidentId: 'AS-20261203-DEMO1',
    packetId: '550e8400-e29b-41d4-a716-446655440000',
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 72 * 3600000).toISOString(),
    category: 'rescue',
    priority: 'critical',
    description: 'Two people stranded on roof of flooded building, one with leg injury.',
    location: '14.0760, 121.4304',
    hopsRemaining: 4,
    relayHistory: [
      { packetId: '550e8400-e29b-41d4-a716-446655440000', deviceId: 'device-origin', timestamp: new Date(Date.now() - 3600000).toISOString(), hopNumber: 0 },
      { packetId: '550e8400-e29b-41d4-a716-446655440001', deviceId: 'device-relay-1', timestamp: new Date(Date.now() - 1800000).toISOString(), hopNumber: 1 },
    ],
  }

  switch (key) {
    case 'valid_sos':
      return JSON.stringify(base, null, 2)

    case 'malformed':
      return JSON.stringify({
        schemaVersion: '1.0',
        messageType: 'SOS',
        // Missing: incidentId, packetId, category, priority, description, location
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        hopsRemaining: 3,
        relayHistory: [],
      }, null, 2)

    case 'expired':
      return JSON.stringify({
        ...base,
        expiresAt: new Date(Date.now() - 3600000).toISOString(),
      }, null, 2)

    case 'duplicate':
      return JSON.stringify({
        ...base,
        packetId: '550e8400-e29b-41d4-a716-446655440000', // same packetId as valid_sos
      }, null, 2)

    case 'zero_hops':
      return JSON.stringify({
        ...base,
        hopsRemaining: 0,
      }, null, 2)

    case 'valid_ack':
      return JSON.stringify({
        schemaVersion: '1.0',
        messageType: 'ACK',
        ackId: '660e8400-e29b-41d4-a716-446655440000',
        incidentId: 'AS-20261203-DEMO1',
        originalPacketId: '550e8400-e29b-41d4-a716-446655440000',
        status: 'ACKNOWLEDGED',
        issuedAt: new Date(Date.now() - 900000).toISOString(),
        expiresAt: new Date(Date.now() + 72 * 3600000).toISOString(),
        issuedBy: 'command-centre-device',
        notes: 'Rescue team dispatched. ETA 45 minutes.',
        relayHistory: [
          { packetId: '660e8400-e29b-41d4-a716-446655440000', deviceId: 'command-centre-device', timestamp: new Date(Date.now() - 900000).toISOString(), hopNumber: 0 },
        ],
      }, null, 2)

    default:
      return '{}'
  }
}

export function ProtocolInspector() {
  const [selectedScenario, setSelectedScenario] = useState<ScenarioKey>('valid_sos')
  const [inputJson, setInputJson] = useState(buildScenarioPayload('valid_sos'))
  const [validationResult, setValidationResult] = useState<null | {
    valid: boolean
    errors: string[]
    warnings: string[]
    packetType?: string
    parsed?: unknown
    payloadInfo?: { bytes: number; fits: boolean; warning?: string }
  }>(null)
  const [livePacket, setLivePacket] = useState<SOSPacket | ACKPacket | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)

  const handleScenarioChange = (key: ScenarioKey) => {
    setSelectedScenario(key)
    setInputJson(buildScenarioPayload(key))
    setValidationResult(null)
    setLivePacket(null)
  }

  const handleValidate = () => {
    const { packet, error } = parsePacket(inputJson)
    if (!packet) {
      setValidationResult({
        valid: false,
        errors: [error ?? 'Failed to parse JSON.'],
        warnings: [],
      })
      setLivePacket(null)
      return
    }

    let result
    if (packet.messageType === 'SOS') {
      result = validateSOSPacket(packet)
      const payloadInfo = checkPayloadSize(packet)
      setValidationResult({
        ...result,
        packetType: 'SOS',
        parsed: packet,
        payloadInfo,
      })
    } else {
      result = validateACKPacket(packet)
      const payloadInfo = checkPayloadSize(packet)
      setValidationResult({
        ...result,
        packetType: 'ACK',
        parsed: packet,
        payloadInfo,
      })
    }
  }

  const handleGenerateLive = async () => {
    setIsGenerating(true)
    try {
      const sos = await createSOSPacket({
        category: 'rescue',
        priority: 'critical',
        description: 'Live demo: two people stranded, one injured. Medical assistance required.',
        location: '14.0760, 121.4304 — Barangay San Pedro, Flood Zone 3',
        deviceId: 'inspector-demo-device',
      })
      setLivePacket(sos)
      setInputJson(JSON.stringify(sos, null, 2))
      setValidationResult(null)
    } finally {
      setIsGenerating(false)
    }
  }

  const handleGenerateLiveAck = async () => {
    setIsGenerating(true)
    try {
      const ack = await createACKPacket({
        incidentId: 'AS-20261203-DEMO1',
        originalPacketId: '550e8400-e29b-41d4-a716-446655440000',
        deviceId: 'inspector-demo-device',
        notes: 'Rescue team dispatched — ETA 30 minutes.',
      })
      setLivePacket(ack)
      setInputJson(JSON.stringify(ack, null, 2))
      setValidationResult(null)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
          <Code2 className="text-amber-400" size={28} />
          Protocol Inspector
        </h1>
        <p className="text-gray-400 mt-1">
          Examine the AFTERSIGNAL packet format, validation logic and QR encoding.
        </p>
      </div>

      {/* Quick generate */}
      <div className="card">
        <h2 className="section-heading mb-3">
          <Zap size={16} className="text-amber-400" />
          Generate Live Packet
        </h2>
        <div className="flex gap-3 flex-wrap">
          <button onClick={handleGenerateLive} disabled={isGenerating} className="btn-primary text-sm">
            <Zap size={14} />
            Generate SOS
          </button>
          <button onClick={handleGenerateLiveAck} disabled={isGenerating} className="btn-secondary text-sm">
            <CheckCircle size={14} />
            Generate ACK
          </button>
        </div>
        {livePacket && (
          <div className="mt-4 p-3 bg-green-900/20 border border-green-700/40 rounded-lg text-xs text-green-400 flex items-center gap-2">
            <CheckCircle size={14} />
            Packet generated — JSON loaded into inspector below. Scroll down to see the QR.
          </div>
        )}
      </div>

      {/* Scenario selector */}
      <div className="card">
        <h2 className="section-heading mb-3">
          <Play size={16} className="text-amber-400" />
          Test Scenarios
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {(Object.entries(SCENARIOS) as [ScenarioKey, typeof SCENARIOS[ScenarioKey]][]).map(([key, { label, description }]) => (
            <button
              key={key}
              onClick={() => handleScenarioChange(key)}
              className={`p-3 rounded-lg border text-left transition-colors text-sm ${
                selectedScenario === key
                  ? 'border-amber-500 bg-amber-900/20 text-amber-300'
                  : 'border-base-600 bg-base-800 text-gray-300 hover:border-base-500'
              }`}
            >
              <div className="font-medium mb-0.5">{label}</div>
              <div className="text-xs text-gray-500 leading-tight">{description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* JSON editor */}
      <div className="card space-y-3">
        <h2 className="section-heading">
          <Code2 size={16} className="text-amber-400" />
          Packet Payload
        </h2>
        <textarea
          className="textarea-field font-mono text-xs"
          rows={18}
          value={inputJson}
          onChange={e => { setInputJson(e.target.value); setValidationResult(null) }}
          spellCheck={false}
        />
        <button onClick={handleValidate} className="btn-primary w-full justify-center">
          <Play size={16} />
          Run Validation
        </button>
      </div>

      {/* Validation result */}
      {validationResult && (
        <div className={`card border animate-slide-up ${
          validationResult.valid ? 'border-green-700/60' : 'border-red-700/60'
        }`}>
          <div className="flex items-center gap-3 mb-4">
            {validationResult.valid ? (
              <CheckCircle size={24} className="text-green-400" />
            ) : (
              <XCircle size={24} className="text-red-400" />
            )}
            <div>
              <h3 className={`font-semibold ${validationResult.valid ? 'text-green-400' : 'text-red-400'}`}>
                Validation {validationResult.valid ? 'Passed' : 'Failed'}
              </h3>
              {validationResult.packetType && (
                <p className="text-sm text-gray-400">Message type: {validationResult.packetType}</p>
              )}
            </div>
          </div>

          {validationResult.errors.length > 0 && (
            <div className="space-y-1 mb-3">
              {validationResult.errors.map((e, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-red-300">
                  <XCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{e}</span>
                </div>
              ))}
            </div>
          )}

          {validationResult.warnings.length > 0 && (
            <div className="space-y-1 mb-3">
              {validationResult.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-yellow-300">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {validationResult.payloadInfo && (
            <div className="text-xs text-gray-400 font-mono border-t border-base-700 pt-3 space-y-1">
              <p>Payload size: {validationResult.payloadInfo.bytes} bytes</p>
              <p>Fits in QR v40: {validationResult.payloadInfo.fits ? '✓ Yes' : '✗ No'}</p>
              {validationResult.payloadInfo.warning && (
                <p className="text-orange-400">{validationResult.payloadInfo.warning}</p>
              )}
            </div>
          )}

          {validationResult.valid && validationResult.parsed != null && (
            <div className="mt-3 border-t border-base-700 pt-3">
              <p className="text-xs text-gray-500 mb-2">Decoded fields</p>
              <pre className="text-xs text-gray-300 bg-base-800 rounded-lg p-3 overflow-auto max-h-60">
                {String(JSON.stringify(validationResult.parsed as Record<string, unknown>, null, 2))}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Live QR */}
      {livePacket && (
        <div className="card border-amber-700/40 animate-slide-up">
          <h2 className="section-heading mb-4">
            <Code2 size={16} className="text-amber-400" />
            Live QR Code
          </h2>
          <QRDisplay
            packet={livePacket}
            title="Scannable QR — Full Packet Encoded"
            subtitle="This QR contains the actual JSON payload above"
          />
        </div>
      )}

      {/* Protocol documentation */}
      <div className="card border-base-700">
        <h2 className="section-heading mb-4">
          <Code2 size={16} className="text-amber-400" />
          Protocol Reference
        </h2>
        <div className="space-y-4 text-sm">
          <ProtocolField name="schemaVersion" type="string" desc='Always "1.0" in this release. Used for forward compatibility.' />
          <ProtocolField name="messageType" type='"SOS" | "ACK"' desc="Distinguishes emergency messages from acknowledgements." />
          <ProtocolField name="incidentId" type="string" desc='Human-readable ID: "AS-YYYYMMDD-XXXXX". Stable across all forwarded packets for the same emergency.' />
          <ProtocolField name="packetId" type="UUID v4" desc="Changes with every forward. Identifies this specific transmission, not the emergency." />
          <ProtocolField name="hopsRemaining" type="number 0–6" desc="Decremented by one on each forward. Forwarding is blocked at zero." />
          <ProtocolField name="relayHistory" type="RelayEntry[]" desc="Append-only log. Each forward adds an entry with deviceId, timestamp and hopNumber." />
          <ProtocolField name="checksum" type="SHA-256 (16 hex chars)" desc="Client-side integrity check only. Does NOT authenticate the sender or prevent tampering." />
        </div>
      </div>
    </div>
  )
}

function ProtocolField({ name, type, desc }: { name: string; type: string; desc: string }) {
  return (
    <div className="border-b border-base-700/50 pb-3">
      <div className="flex items-baseline gap-3 mb-1">
        <code className="text-amber-400 font-mono text-sm">{name}</code>
        <code className="text-blue-400 font-mono text-xs">{type}</code>
      </div>
      <p className="text-gray-400 text-xs">{desc}</p>
    </div>
  )
}
