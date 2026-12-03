/**
 * QR Code generation and decoding utilities for AFTERSIGNAL.
 * Uses 'qrcode' for generation and '@zxing/browser' for camera scanning.
 */

import QRCode from 'qrcode'
import { Packet } from '../types/protocol'
import { encodePacket } from './protocol'

// ─── Generation ────────────────────────────────────────────────────────────

export interface QRGenerateOptions {
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'
  width?: number
  darkColor?: string
  lightColor?: string
}

const DEFAULT_QR_OPTIONS: QRGenerateOptions = {
  errorCorrectionLevel: 'M',
  width: 300,
  darkColor: '#f59e0b',
  lightColor: '#0d1017',
}

/**
 * Generate a QR code as a data URL (PNG).
 * The QR contains the full JSON packet — no URLs, no server required.
 */
export async function generateQRDataURL(
  packet: Packet,
  options: QRGenerateOptions = {}
): Promise<string> {
  const payload = encodePacket(packet)
  const opts = { ...DEFAULT_QR_OPTIONS, ...options }

  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: opts.errorCorrectionLevel,
    width: opts.width,
    color: {
      dark: opts.darkColor!,
      light: opts.lightColor!,
    },
    margin: 2,
  })
}

/**
 * Generate a QR code onto a Canvas element.
 */
export async function generateQRToCanvas(
  packet: Packet,
  canvas: HTMLCanvasElement,
  options: QRGenerateOptions = {}
): Promise<void> {
  const payload = encodePacket(packet)
  const opts = { ...DEFAULT_QR_OPTIONS, ...options }

  await QRCode.toCanvas(canvas, payload, {
    errorCorrectionLevel: opts.errorCorrectionLevel,
    width: opts.width,
    color: {
      dark: opts.darkColor!,
      light: opts.lightColor!,
    },
    margin: 2,
  })
}

/**
 * Download a QR code as a PNG file.
 */
export async function downloadQR(
  packet: Packet,
  filename?: string
): Promise<void> {
  const dataUrl = await generateQRDataURL(packet, { width: 600 })
  const a = document.createElement('a')
  const packetId = 'packetId' in packet ? packet.packetId : (packet as { ackId?: string }).ackId ?? 'packet'
  a.href = dataUrl
  a.download = filename ?? `aftersignal-${packet.messageType}-${packetId.slice(0, 8)}.png`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

// ─── Payload size check ────────────────────────────────────────────────────

/**
 * QR codes have a payload limit. Version 40 with error correction L
 * can hold ~7089 numeric or ~4296 alphanumeric chars.
 * JSON payloads for AFTERSIGNAL should stay well under 2000 bytes.
 */
export const MAX_QR_PAYLOAD_BYTES = 2953 // QR v40 binary at error correction M

export function checkPayloadSize(packet: Packet): {
  bytes: number
  fits: boolean
  warning?: string
} {
  const payload = encodePacket(packet)
  const bytes = new TextEncoder().encode(payload).length

  return {
    bytes,
    fits: bytes <= MAX_QR_PAYLOAD_BYTES,
    warning:
      bytes > MAX_QR_PAYLOAD_BYTES
        ? `Payload is ${bytes} bytes, exceeds QR limit of ${MAX_QR_PAYLOAD_BYTES} bytes.`
        : bytes > 1500
        ? `Payload is ${bytes} bytes — approaching QR capacity.`
        : undefined,
  }
}
