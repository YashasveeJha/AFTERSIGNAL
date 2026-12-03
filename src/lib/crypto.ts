/**
 * Lightweight cryptographic utilities for AFTERSIGNAL.
 *
 * NOTE: The checksum here is a client-side data-integrity check only.
 * It detects accidental corruption, NOT malicious tampering.
 * It does NOT provide sender authentication.
 */

/**
 * Compute SHA-256 of a string and return a 16-char hex prefix.
 * Falls back to a simple FNV-1a hash if SubtleCrypto is unavailable.
 */
export async function computeChecksum(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload)
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
  }
  return fnv1a(payload).toString(16).padStart(8, '0')
}

function fnv1a(str: string): number {
  let hash = 2166136261
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = (hash * 16777619) >>> 0
  }
  return hash
}

/**
 * Generate a UUID v4-like ID using the Web Crypto API when available.
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  // Fallback for environments without randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    const v = c === 'x' ? r : (r & 0x3 | 0x8)
    return v.toString(16)
  })
}

/**
 * Generate a short human-readable incident ID: AS-YYYYMMDD-XXXXX
 */
export function generateIncidentId(): string {
  const now = new Date()
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '')
  const random = Math.random().toString(36).substring(2, 7).toUpperCase()
  return `AS-${datePart}-${random}`
}
