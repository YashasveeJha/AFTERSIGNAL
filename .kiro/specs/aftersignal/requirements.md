# AFTERSIGNAL — Requirements

## Functional Requirements

### FR-01 SOS Composer

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-01-1 | User can create an SOS message | Form accepts category, priority, description, location, optional contact and expiry |
| FR-01-2 | Location can be entered manually | Text field accepts free-form location |
| FR-01-3 | Location can be retrieved via GPS | Browser geolocation API used with explicit permission; graceful degradation if denied |
| FR-01-4 | Packet contains unique incidentId | Format: `AS-YYYYMMDD-XXXXX` |
| FR-01-5 | Packet contains unique packetId | UUID v4 format |
| FR-01-6 | QR code is generated from full packet JSON | No URL — QR contains the JSON payload directly |
| FR-01-7 | QR can be downloaded as PNG | Download button saves file to device |
| FR-01-8 | Form validates before submission | Required fields enforced; error messages shown inline |
| FR-01-9 | Contact information carries a privacy warning | Warning shown when contact field is focused |

### FR-02 QR Relay Station

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-02-1 | Camera scanner starts on user request | Permission requested; graceful error if denied |
| FR-02-2 | Scanner decodes QR payload | ZXing decodes from live camera stream |
| FR-02-3 | Packet schema is validated after decode | Invalid packets are rejected with error message |
| FR-02-4 | Expired packets are rejected | expiresAt in the past → rejection with reason |
| FR-02-5 | Duplicate packets are detected | Same packetId stored in IndexedDB → rejection without double-processing |
| FR-02-6 | Accepted packets are saved to IndexedDB | Incident record created or updated |
| FR-02-7 | Relay history is displayed | All relay hops shown in expanded view |
| FR-02-8 | Forward button generates new packet | packetId changes; incidentId unchanged; hopsRemaining decremented by 1 |
| FR-02-9 | Forward is blocked at 0 hops | Button hidden or disabled; reason shown |
| FR-02-10 | Manual JSON paste available as fallback | Hidden input for testing without camera |

### FR-03 Incident Command Centre

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-03-1 | All stored incidents are displayed | List shows all incidents from IndexedDB |
| FR-03-2 | Search filters incidents by text | Matches incidentId, description, location |
| FR-03-3 | Priority, category and status filters work | Dropdown filters update list in real time |
| FR-03-4 | Incidents can be sorted by priority and time | Sort buttons toggle ascending/descending |
| FR-03-5 | Incident details expand in-panel | No navigation — expand/collapse in list |
| FR-03-6 | Acknowledgement can be issued | Button in expanded panel; generates ACK packet + QR |
| FR-03-7 | Summary statistics are shown | Counters for total, critical, active, acknowledged |

### FR-04 Acknowledgement System

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-04-1 | ACK packet is generated with unique ackId | UUID v4 |
| FR-04-2 | ACK references original incidentId | Preserved from SOS |
| FR-04-3 | ACK QR can be displayed and downloaded | Full ACK JSON encoded in QR |
| FR-04-4 | Receiving device can scan ACK QR | Relay Station scanner handles ACK messageType |
| FR-04-5 | Incident updates to ACKNOWLEDGED on ACK scan | Only after the ACK is scanned, not on generation |
| FR-04-6 | ACK status distinguishes created vs delivered | Status field in StoredAck |

### FR-05 Offline Operation

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-05-1 | App loads from cache after first visit | Service worker caches app shell |
| FR-05-2 | QR generation works offline | No network calls during QR encode |
| FR-05-3 | QR scanning works offline | ZXing runs locally; no server call |
| FR-05-4 | Incidents persist across browser restart | IndexedDB survives page close |
| FR-05-5 | Offline status indicator shown | Shows online/offline in nav |

### FR-06 Protocol Inspector

| ID | Requirement | Acceptance Criteria |
|----|-------------|---------------------|
| FR-06-1 | Six test scenarios available | valid SOS, malformed, expired, duplicate, zero-hops, valid ACK |
| FR-06-2 | JSON editor accepts manual input | Textarea with syntax preserved |
| FR-06-3 | Validation result shown with specific errors | Errors listed per field |
| FR-06-4 | Payload size shown in bytes | Computed from UTF-8 encoded JSON |
| FR-06-5 | Live QR generated from inspector | Real scannable QR from live-generated packet |

## Non-Functional Requirements

| ID | Requirement |
|----|-------------|
| NFR-01 | App works on Chrome, Safari, Firefox (latest 2 versions) |
| NFR-02 | Responsive layout on mobile (360px+) and desktop (1024px+) |
| NFR-03 | QR payload under 1500 bytes for typical incidents |
| NFR-04 | No external API calls during core relay workflow |
| NFR-05 | Service Worker registered; app cached for offline |
| NFR-06 | All 20 protocol unit tests pass |
| NFR-07 | TypeScript strict mode — zero type errors in production build |
