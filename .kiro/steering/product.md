# AFTERSIGNAL — Product Steering

## Product Overview

AFTERSIGNAL is an offline-first emergency communication PWA that uses QR codes as a physical store-carry-forward medium.

**Tagline:** The network dies. The message doesn't.

**Category:** Kiroween 2026 — Resurrection

## Core Value Proposition

During disasters, cellular infrastructure often fails. AFTERSIGNAL enables emergency message delivery by encoding messages as QR codes that people physically carry between locations.

## Critical Constraints

- The app MUST work without internet after initial load.
- Messages travel via QR codes, NOT via Bluetooth, Wi-Fi Direct, or cellular.
- No backend server is required for the core relay workflow.
- The app must be deployable on GitHub Pages.

## User Roles

| Role | Description |
|------|-------------|
| Reporter | Creates SOS on Device A, generates QR |
| Relay Operator | Scans, stores and forwards QR to next operator |
| Command Centre | Receives incident, issues acknowledgement QR |

## Key User Journeys

1. **Create SOS** → Fill form → Generate QR → Show to relay operator
2. **Relay** → Scan QR → Validate → Store → Display forwarded QR → Show to next operator
3. **Acknowledge** → Command Centre receives incident → Issues ACK QR → Relay chain carries ACK back to reporter
4. **Confirm** → Reporter scans ACK QR → Incident marked ACKNOWLEDGED

## Out of Scope

- Real-time automatic wireless communication
- Server-side storage or APIs
- User authentication
- End-to-end encryption (noted as future work)
