# AFTERSIGNAL — Architecture Steering

## Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 18 + Vite |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 3 |
| Storage | IndexedDB via idb |
| QR Generation | qrcode |
| QR Scanning | @zxing/browser |
| Offline | Vite PWA plugin (Workbox) |
| Testing | Vitest |

## Module Structure

```
src/
  types/      Protocol type definitions (pure TypeScript, no I/O)
  lib/        Protocol engine, storage layer, QR utilities
  context/    React context — wires storage to UI
  components/
    shared/   Reusable UI atoms (badges, QR display, indicators)
    pages/    Full-page views
```

## Data Flow

1. UI collects form input.
2. `lib/protocol.ts` creates/validates/forwards packets (pure, no side effects).
3. `lib/storage.ts` persists to IndexedDB.
4. `context/AppContext.tsx` connects storage to React state.
5. `lib/qr.ts` encodes packets to QR data URLs using `qrcode`.
6. `@zxing/browser` decodes QR from camera stream.

## Key Invariants

- **incidentId** is stable across all forwarded packets for one emergency.
- **packetId** is unique per transmission — changes on every forward.
- Hop count is decremented exactly once per forward call, not on render.
- Duplicate detection uses `packetId` stored in IndexedDB `packets` store.
- Acknowledgements do not auto-deliver. The ACK QR must be physically scanned.

## Offline Strategy

- Vite PWA plugin generates a Service Worker with Workbox `generateSW`.
- App shell (HTML, CSS, JS, assets) is pre-cached at install time.
- IndexedDB persists all data locally.
- No network calls during core relay workflow.

## QR Payload Format

```json
{
  "schemaVersion": "1.0",
  "messageType": "SOS",
  "incidentId": "AS-20261203-XXXXX",
  "packetId": "<uuid>",
  "createdAt": "<ISO8601>",
  "expiresAt": "<ISO8601>",
  "category": "rescue",
  "priority": "critical",
  "description": "...",
  "location": "...",
  "hopsRemaining": 5,
  "relayHistory": [...],
  "checksum": "<sha256-16hex>"
}
```

Payload target: under 1500 bytes. QR capacity limit at error correction M: 2953 bytes.

## State Management

Simple React Context — no Redux or Zustand needed. IndexedDB is the source of truth; React state is a cache.
