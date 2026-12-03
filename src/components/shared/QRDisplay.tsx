import React, { useEffect, useRef, useState } from 'react'
import { Download, Printer, Copy, CheckCircle, AlertTriangle } from 'lucide-react'
import { Packet } from '../../types/protocol'
import { generateQRToCanvas, downloadQR, checkPayloadSize } from '../../lib/qr'

interface QRDisplayProps {
  packet: Packet
  title?: string
  subtitle?: string
  onCopyId?: () => void
  copyIdLabel?: string
  copyIdValue?: string
}

export function QRDisplay({
  packet,
  title,
  subtitle,
  onCopyId,
  copyIdLabel,
  copyIdValue,
}: QRDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isGenerating, setIsGenerating] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const payloadCheck = checkPayloadSize(packet)

  useEffect(() => {
    if (!canvasRef.current) return
    setIsGenerating(true)
    setError(null)

    generateQRToCanvas(packet, canvasRef.current, { width: 300 })
      .then(() => setIsGenerating(false))
      .catch(err => {
        setError(err.message ?? 'Failed to generate QR code.')
        setIsGenerating(false)
      })
  }, [packet])

  const handleDownload = async () => {
    try {
      await downloadQR(packet)
    } catch (err) {
      console.error('QR download failed:', err)
    }
  }

  const handlePrint = () => {
    if (!canvasRef.current) return
    const dataUrl = canvasRef.current.toDataURL('image/png')
    const win = window.open('', '_blank')
    if (!win) return
    const incId = 'incidentId' in packet ? packet.incidentId : 'ACK'
    win.document.write(`
      <html><head><title>AFTERSIGNAL QR — ${incId}</title>
      <style>
        body { margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: white; }
        h2 { margin-bottom: 8px; font-size: 14px; }
        p { font-size: 11px; color: #555; margin: 4px 0; }
        img { width: 300px; height: 300px; }
      </style></head>
      <body>
        <h2>AFTERSIGNAL — ${packet.messageType} MESSAGE</h2>
        <img src="${dataUrl}" alt="QR Code" />
        <p>Incident: ${incId}</p>
        <p>Generated: ${new Date().toLocaleString()}</p>
        <p style="color:red;font-weight:bold;">SCAN TO RECEIVE EMERGENCY MESSAGE</p>
      </body></html>
    `)
    win.document.close()
    win.print()
  }

  const handleCopyId = () => {
    if (!copyIdValue) return
    navigator.clipboard.writeText(copyIdValue).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {title && (
        <div className="text-center">
          <h3 className="text-lg font-semibold text-amber-400">{title}</h3>
          {subtitle && <p className="text-sm text-gray-400 mt-1">{subtitle}</p>}
        </div>
      )}

      {payloadCheck.warning && (
        <div className="flex items-center gap-2 text-xs text-orange-400 bg-orange-900/20 border border-orange-700/40 rounded-lg px-3 py-2">
          <AlertTriangle size={14} />
          <span>{payloadCheck.warning}</span>
        </div>
      )}

      <div className="relative bg-base-800 rounded-xl p-3 border border-base-600">
        {isGenerating && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-base-800 z-10">
            <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full spinner" />
          </div>
        )}
        {error ? (
          <div className="w-[300px] h-[300px] flex flex-col items-center justify-center gap-2 text-red-400">
            <AlertTriangle size={32} />
            <span className="text-sm text-center">{error}</span>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className={`rounded-lg transition-opacity duration-300 ${isGenerating ? 'opacity-0' : 'opacity-100'}`}
            aria-label="QR code for emergency message"
          />
        )}
      </div>

      <div className="text-center">
        <p className="text-xs text-gray-500 font-mono">
          Payload: {payloadCheck.bytes} bytes
        </p>
      </div>

      <div className="flex gap-2 flex-wrap justify-center">
        <button onClick={handleDownload} className="btn-primary text-sm py-2">
          <Download size={15} />
          Download QR
        </button>
        <button onClick={handlePrint} className="btn-secondary text-sm py-2">
          <Printer size={15} />
          Print
        </button>
        {copyIdValue && (
          <button onClick={handleCopyId} className="btn-secondary text-sm py-2">
            {copied ? <CheckCircle size={15} className="text-green-400" /> : <Copy size={15} />}
            {copied ? 'Copied!' : (copyIdLabel ?? 'Copy ID')}
          </button>
        )}
      </div>
    </div>
  )
}
