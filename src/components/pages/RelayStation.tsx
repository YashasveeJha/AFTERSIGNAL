import React, { useState, useRef, useEffect, useCallback } from 'react'
import {
  Camera, CameraOff, CheckCircle, AlertTriangle, XCircle,
  ArrowRight, RefreshCw, Loader, Radio, Info
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { QRDisplay } from '../shared/QRDisplay'
import { PriorityBadge, StatusBadge, CategoryBadge, HopBadge } from '../shared/StatusBadge'
import {
  SOSPacket, ACKPacket, Packet,
  CATEGORY_LABELS, PRIORITY_LABELS
} from '../../types/protocol'
import {
  parsePacket, validateSOSPacket, validateACKPacket,
  forwardSOSPacket, forwardACKPacket, isSOSPacket, isACKPacket
} from '../../lib/protocol'

type ScanState =
  | 'idle'
  | 'requesting'
  | 'scanning'
  | 'processing'
  | 'success'
  | 'error'
  | 'forwarding'

interface ScanResult {
  packet: Packet
  raw: string
  error?: string
  isDuplicate?: boolean
}

export function RelayStation() {
  const { settings, addIncidentFromPacket, addAckFromPacket } = useApp()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scannerRef = useRef<{ stop: () => void } | null>(null)
  const isScanningRef = useRef(false)

  const [scanState, setScanState] = useState<ScanState>('idle')
  const [result, setResult] = useState<ScanResult | null>(null)
  const [forwardedPacket, setForwardedPacket] = useState<Packet | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [cameraError, setCameraError] = useState('')
  const [manualInput, setManualInput] = useState('')
  const [showManual, setShowManual] = useState(false)

  const stopCamera = useCallback(() => {
    if (scannerRef.current) {
      try { scannerRef.current.stop() } catch {}
      scannerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    isScanningRef.current = false
  }, [])

  useEffect(() => {
    return () => { stopCamera() }
  }, [stopCamera])

  const processDecodedText = useCallback(async (text: string) => {
    if (!settings) return
    if (isScanningRef.current === false) return

    isScanningRef.current = false
    stopCamera()
    setScanState('processing')

    const { packet, error: parseError } = parsePacket(text)
    if (!packet) {
      setErrorMessage(parseError ?? 'Failed to decode QR payload.')
      setScanState('error')
      return
    }

    if (isSOSPacket(packet)) {
      const validation = validateSOSPacket(packet)
      if (!validation.valid) {
        setErrorMessage(validation.errors.join(' '))
        setScanState('error')
        return
      }

      const { success, error, isDuplicate } = await addIncidentFromPacket(packet, text)
      if (!success) {
        if (isDuplicate) {
          setResult({ packet, raw: text, isDuplicate: true })
          setScanState('success')
        } else {
          setErrorMessage(error ?? 'Failed to store incident.')
          setScanState('error')
        }
        return
      }

      setResult({ packet, raw: text })
      setScanState('success')
    } else if (isACKPacket(packet)) {
      const validation = validateACKPacket(packet)
      if (!validation.valid) {
        setErrorMessage(validation.errors.join(' '))
        setScanState('error')
        return
      }

      const { success, error } = await addAckFromPacket(packet, text)
      if (!success) {
        setErrorMessage(error ?? 'Failed to store acknowledgement.')
        setScanState('error')
        return
      }

      setResult({ packet, raw: text })
      setScanState('success')
    } else {
      setErrorMessage('Unknown message type.')
      setScanState('error')
    }
  }, [settings, addIncidentFromPacket, addAckFromPacket, stopCamera])

  const startScanner = useCallback(async () => {
    setCameraError('')
    setScanState('requesting')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream

      if (!videoRef.current) {
        stopCamera()
        setScanState('idle')
        return
      }

      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setScanState('scanning')
      isScanningRef.current = true

      // Dynamically import ZXing to avoid heavy bundle at startup
      const { BrowserQRCodeReader } = await import('@zxing/browser')
      const reader = new BrowserQRCodeReader()

      const controls = await reader.decodeFromVideoElement(
        videoRef.current,
        async (result, error) => {
          if (result && isScanningRef.current) {
            await processDecodedText(result.getText())
          }
          if (error) {
            // ZXing throws NotFoundException continuously while scanning — ignore it
          }
        }
      )
      scannerRef.current = controls
    } catch (err: unknown) {
      stopCamera()
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.includes('Permission') || msg.includes('NotAllowed')) {
        setCameraError('Camera permission denied. Please allow camera access and try again.')
      } else if (msg.includes('NotFound') || msg.includes('DevicesNotFound')) {
        setCameraError('No camera found on this device.')
      } else {
        setCameraError(`Camera error: ${msg}`)
      }
      setScanState('idle')
    }
  }, [processDecodedText, stopCamera])

  const handleManualSubmit = async () => {
    if (!manualInput.trim()) return
    await processDecodedText(manualInput.trim())
  }

  const handleForward = async () => {
    if (!result?.packet || !settings) return
    if (!isSOSPacket(result.packet)) return

    setScanState('forwarding')
    const { packet: fwd, error } = await forwardSOSPacket(result.packet, settings.deviceId)
    if (error) {
      setErrorMessage(error)
      setScanState('error')
      return
    }

    setForwardedPacket(fwd)
    setScanState('forwarding')
  }

  const handleReset = () => {
    stopCamera()
    setResult(null)
    setForwardedPacket(null)
    setErrorMessage('')
    setCameraError('')
    setManualInput('')
    setScanState('idle')
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-3">
          <Radio className="text-amber-400" size={28} />
          Relay Station
        </h1>
        <p className="text-gray-400 mt-1">
          Scan an incoming QR code to receive and forward emergency messages.
        </p>
      </div>

      {/* Scanner */}
      {(scanState === 'idle' || scanState === 'requesting' || scanState === 'scanning') && !result && (
        <div className="card space-y-4 animate-slide-up">
          <h2 className="section-heading">
            <Camera size={18} className="text-amber-400" />
            QR Scanner
          </h2>

          {/* Video element */}
          <div
            className={`relative bg-black rounded-xl overflow-hidden ${
              scanState === 'scanning' ? 'border-2 border-amber-500/60' : 'border border-base-600'
            }`}
            style={{ aspectRatio: '4/3', maxHeight: 360 }}
          >
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
              autoPlay
            />

            {scanState !== 'scanning' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80">
                {scanState === 'requesting' ? (
                  <>
                    <Loader size={32} className="text-amber-400 spinner" />
                    <span className="text-sm text-gray-300">Requesting camera access…</span>
                  </>
                ) : (
                  <>
                    <CameraOff size={40} className="text-gray-500" />
                    <span className="text-sm text-gray-400">Camera not active</span>
                  </>
                )}
              </div>
            )}

            {scanState === 'scanning' && (
              <>
                {/* Scanner overlay corners */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="relative w-56 h-56">
                    <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-amber-400 rounded-tl" />
                    <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-amber-400 rounded-tr" />
                    <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-amber-400 rounded-bl" />
                    <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-amber-400 rounded-br" />
                    {/* Scan line */}
                    <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-400/80 shadow-amber" style={{animation: 'scan 1.5s linear infinite'}} />
                  </div>
                </div>
                <div className="absolute bottom-3 left-0 right-0 text-center">
                  <span className="text-xs text-amber-400 bg-black/60 px-3 py-1 rounded-full">
                    Align QR code within frame
                  </span>
                </div>
              </>
            )}
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 text-sm text-red-400 bg-red-900/20 border border-red-700/40 rounded-lg p-3">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex gap-3">
            {scanState === 'idle' && (
              <button onClick={startScanner} className="btn-primary flex-1 justify-center py-3">
                <Camera size={18} />
                Start Scanner
              </button>
            )}
            {scanState === 'scanning' && (
              <button onClick={() => { stopCamera(); setScanState('idle') }} className="btn-danger flex-1 justify-center py-3">
                <CameraOff size={18} />
                Stop Scanner
              </button>
            )}
          </div>

          {/* Manual input fallback */}
          <div>
            <button
              onClick={() => setShowManual(v => !v)}
              className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1 transition-colors"
            >
              <Info size={12} />
              {showManual ? 'Hide' : 'Paste QR payload manually (testing)'}
            </button>
            {showManual && (
              <div className="mt-3 space-y-2">
                <textarea
                  className="textarea-field font-mono text-xs"
                  rows={5}
                  placeholder='{"schemaVersion":"1.0","messageType":"SOS",...}'
                  value={manualInput}
                  onChange={e => setManualInput(e.target.value)}
                />
                <button onClick={handleManualSubmit} className="btn-secondary w-full justify-center">
                  Process Payload
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Processing */}
      {scanState === 'processing' && (
        <div className="card flex flex-col items-center gap-4 py-10 animate-slide-up">
          <Loader size={40} className="text-amber-400 spinner" />
          <span className="text-gray-300">Processing packet…</span>
        </div>
      )}

      {/* Error */}
      {scanState === 'error' && (
        <div className="card border-red-700/40 animate-slide-up">
          <div className="flex items-start gap-3 mb-4">
            <XCircle size={24} className="text-red-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-400">Scan Failed</h3>
              <p className="text-sm text-red-300 mt-1">{errorMessage}</p>
            </div>
          </div>
          <button onClick={handleReset} className="btn-secondary w-full justify-center">
            <RefreshCw size={16} /> Try Again
          </button>
        </div>
      )}

      {/* Success — SOS received */}
      {scanState === 'success' && result && isSOSPacket(result.packet) && !result.isDuplicate && !forwardedPacket && (
        <ScanSuccessPanel
          packet={result.packet}
          onForward={handleForward}
          onReset={handleReset}
        />
      )}

      {/* Duplicate packet */}
      {scanState === 'success' && result?.isDuplicate && (
        <div className="card border-yellow-700/40 animate-slide-up">
          <div className="flex items-start gap-3 mb-4">
            <AlertTriangle size={24} className="text-yellow-400 shrink-0" />
            <div>
              <h3 className="font-semibold text-yellow-400">Duplicate Packet</h3>
              <p className="text-sm text-gray-300 mt-1">
                This packet has already been processed on this device. The incident is already stored.
              </p>
            </div>
          </div>
          <button onClick={handleReset} className="btn-secondary w-full justify-center">
            <RefreshCw size={16} /> Scan Another
          </button>
        </div>
      )}

      {/* ACK received */}
      {scanState === 'success' && result && isACKPacket(result.packet) && (
        <AckSuccessPanel packet={result.packet} onReset={handleReset} />
      )}

      {/* Forwarded QR */}
      {scanState === 'forwarding' && forwardedPacket && (
        <ForwardedPanel packet={forwardedPacket} onReset={handleReset} />
      )}
    </div>
  )
}

function ScanSuccessPanel({
  packet,
  onForward,
  onReset,
}: {
  packet: SOSPacket
  onForward: () => void
  onReset: () => void
}) {
  const isExpired = new Date(packet.expiresAt) <= new Date()
  const canForward = packet.hopsRemaining > 0 && !isExpired

  return (
    <div className="card border-green-700/40 space-y-4 animate-slide-up">
      <div className="flex items-center gap-3">
        <CheckCircle size={24} className="text-green-400" />
        <div>
          <h3 className="font-semibold text-green-400">Message Received</h3>
          <p className="text-sm text-gray-400">Emergency packet stored locally.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-base-700 pt-4">
        <InfoPair label="Incident ID" value={packet.incidentId} mono />
        <InfoPair label="Packet ID" value={packet.packetId.slice(0, 12) + '…'} mono />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Priority</span>
          <PriorityBadge priority={packet.priority} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Category</span>
          <CategoryBadge category={packet.category} />
        </div>
        <InfoPair label="Location" value={packet.location} />
        <InfoPair label="Received at" value={new Date().toLocaleTimeString()} />
        <InfoPair label="Expires" value={new Date(packet.expiresAt).toLocaleString()} />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Hops Remaining</span>
          <HopBadge hopsRemaining={packet.hopsRemaining} />
        </div>
      </div>

      <div className="border-t border-base-700 pt-3">
        <p className="text-sm font-medium text-gray-300 mb-2">Description</p>
        <p className="text-sm text-gray-200 bg-base-800 rounded-lg p-3">{packet.description}</p>
      </div>

      {packet.relayHistory.length > 0 && (
        <div className="border-t border-base-700 pt-3">
          <p className="text-sm font-medium text-gray-300 mb-2">
            Relay History ({packet.relayHistory.length} hop{packet.relayHistory.length !== 1 ? 's' : ''})
          </p>
          <div className="space-y-1">
            {packet.relayHistory.map((entry, i) => (
              <div key={i} className="flex items-center gap-2 text-xs text-gray-400 font-mono">
                <span className="text-amber-400 w-4">{entry.hopNumber}</span>
                <span className="truncate">{entry.deviceId.slice(0, 16)}…</span>
                <span className="ml-auto shrink-0">{new Date(entry.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        {canForward ? (
          <button onClick={onForward} className="btn-primary flex-1 justify-center py-3">
            <ArrowRight size={18} />
            Forward Message
          </button>
        ) : (
          <div className="flex-1 bg-base-800 border border-base-600 rounded-lg p-3 text-center">
            <span className="text-sm text-gray-500">
              {isExpired ? '⏰ Message expired — cannot forward.' : '🚫 No hops remaining — cannot forward.'}
            </span>
          </div>
        )}
        <button onClick={onReset} className="btn-secondary px-4">
          <RefreshCw size={16} />
        </button>
      </div>
    </div>
  )
}

function ForwardedPanel({ packet, onReset }: { packet: Packet; onReset: () => void }) {
  if (!isSOSPacket(packet)) return null

  return (
    <div className="card border-amber-700/40 animate-slide-up space-y-4">
      <div className="flex items-center gap-3">
        <ArrowRight size={24} className="text-amber-400" />
        <div>
          <h3 className="font-semibold text-amber-400">Message Forwarded</h3>
          <p className="text-sm text-gray-400">New QR generated with decremented hop count.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-base-700 pt-3">
        <InfoPair label="Incident ID" value={packet.incidentId} mono />
        <InfoPair label="New Packet ID" value={packet.packetId.slice(0, 12) + '…'} mono />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Hops Remaining</span>
          <HopBadge hopsRemaining={packet.hopsRemaining} />
        </div>
        <InfoPair label="Total Hops" value={`${packet.relayHistory.length}`} />
      </div>

      <QRDisplay
        packet={packet}
        title="Forward This QR"
        subtitle="Show this to the next relay operator"
        copyIdValue={packet.incidentId}
        copyIdLabel="Copy Incident ID"
      />

      <button onClick={onReset} className="btn-secondary w-full justify-center">
        <RefreshCw size={16} />
        Scan Another
      </button>
    </div>
  )
}

function AckSuccessPanel({ packet, onReset }: { packet: ACKPacket; onReset: () => void }) {
  return (
    <div className="card border-green-700/40 animate-slide-up space-y-4">
      <div className="flex items-center gap-3">
        <CheckCircle size={24} className="text-green-400" />
        <div>
          <h3 className="font-semibold text-green-400">Acknowledgement Received</h3>
          <p className="text-sm text-gray-400">The incident has been acknowledged.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-base-700 pt-4">
        <InfoPair label="ACK ID" value={packet.ackId.slice(0, 12) + '…'} mono />
        <InfoPair label="Incident ID" value={packet.incidentId} mono />
        <InfoPair label="Issued At" value={new Date(packet.issuedAt).toLocaleString()} />
        <InfoPair label="Issued By" value={packet.issuedBy.slice(0, 12) + '…'} mono />
      </div>

      {packet.notes && (
        <div className="border-t border-base-700 pt-3">
          <p className="text-sm font-medium text-gray-300 mb-1">Notes from Command</p>
          <p className="text-sm text-gray-200 bg-base-800 rounded-lg p-3">{packet.notes}</p>
        </div>
      )}

      <button onClick={onReset} className="btn-secondary w-full justify-center">
        <RefreshCw size={16} />
        Scan Another
      </button>
    </div>
  )
}

function InfoPair({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-gray-500">{label}</span>
      <span className={`text-sm text-gray-200 truncate ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  )
}
