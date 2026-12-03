# AFTERSIGNAL — Implementation Tasks

## Phase 1 — Foundation ✅

- [x] Inspect workspace
- [x] Create Kiro steering and spec documents
- [x] Scaffold Vite + React + TypeScript project
- [x] Install dependencies
- [x] Configure Tailwind CSS
- [x] Configure Vite PWA plugin
- [x] Define protocol types (`src/types/protocol.ts`)
- [x] Build design system (CSS utilities in `index.css`)

## Phase 2 — Core Protocol ✅

- [x] Implement `generateId()` and `generateIncidentId()`
- [x] Implement `computeChecksum()` using SubtleCrypto
- [x] Implement `createSOSPacket()`
- [x] Implement `createACKPacket()`
- [x] Implement `forwardSOSPacket()` with hop decrement
- [x] Implement `forwardACKPacket()`
- [x] Implement `validateSOSPacket()` with all field checks
- [x] Implement `validateACKPacket()`
- [x] Implement `parsePacket()` with error handling
- [x] Implement `generateQRDataURL()` and `generateQRToCanvas()`
- [x] Implement `downloadQR()`
- [x] Implement `checkPayloadSize()`

## Phase 3 — Storage ✅

- [x] Define IndexedDB schema (incidents, packets, acks, settings)
- [x] Implement `getSettings()` with device ID generation
- [x] Implement `saveIncident()` and `getAllIncidents()`
- [x] Implement `hasProcessedPacket()` and `markPacketProcessed()` for deduplication
- [x] Implement `saveAck()` and `getAllAcks()`
- [x] Implement `exportAllData()` as JSON
- [x] Implement `clearAllData()`
- [x] Implement `getStorageStats()`

## Phase 4 — Application ✅

- [x] Build AppContext with incident and ACK workflows
- [x] Build Layout with desktop sidebar and mobile nav
- [x] Build Overview Dashboard with stats and quick actions
- [x] Build SOS Composer with form validation and QR display
- [x] Build Relay Station with ZXing camera scanner
- [x] Build Incident Command Centre with filtering and ACK workflow
- [x] Build Acknowledgements page with status tracking
- [x] Build Protocol Inspector with 6 test scenarios
- [x] Build Settings page with data management
- [x] Build Demo Mode with step-by-step flood scenario

## Phase 5 — Offline + PWA ✅

- [x] PWA manifest configured
- [x] Service Worker with Workbox pre-caching
- [x] Offline status indicator in nav
- [x] IndexedDB persists across browser sessions
- [x] All relay operations work without network

## Phase 6 — Testing ✅

- [x] 20 protocol unit tests covering all required behaviors
- [x] All 20 tests passing

## Phase 7 — Documentation ✅

- [x] README.md with Mermaid architecture diagram
- [x] CONTRIBUTING.md
- [x] LICENSE (MIT)
- [x] .kiro steering documents
- [x] .kiro spec documents
- [x] Custom agents created

## Remaining / Future Work

- [ ] Additional storage tests (IndexedDB requires a browser environment)
- [ ] E2E tests with Playwright
- [ ] GitHub Actions CI/CD pipeline
- [ ] Real device camera testing on iOS Safari
- [ ] End-to-end encryption of packet payload
- [ ] Bluetooth Low Energy discovery for nearby relay operators
