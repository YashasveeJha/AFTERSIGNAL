# Contributing to AFTERSIGNAL

## Development Setup

```bash
git clone https://github.com/YOUR_USERNAME/AFTERSIGNAL.git
cd AFTERSIGNAL
npm install
npm run dev
```

## Contribution Guidelines

### Protocol Changes

Any change to `src/lib/protocol.ts`, `src/types/protocol.ts` or `src/lib/crypto.ts` must:

1. Keep all 20 existing tests passing (`npm test`).
2. Add new tests for any new behavior.
3. Preserve the `incidentId` stability invariant.
4. Never mutate packet objects.
5. Keep validation functions returning `ValidationResult` (never throw).

### UI Changes

- Follow the design system in `src/index.css` and `tailwind.config.js`.
- Test responsive layout at 360px, 768px and 1280px.
- Provide loading and empty states for all data-driven views.

### Storage Changes

- Run the full test suite before submitting.
- Storage functions must not be called from the protocol layer.
- Use transactions when writing to multiple IndexedDB stores.

## Commit Messages

```
feat: add Bluetooth relay discovery
fix: prevent hop decrement on re-render
test: add ACK validation coverage
docs: update relay protocol diagram
```

## Pull Request Checklist

- [ ] `npm test` passes (20/20)
- [ ] `npm run type-check` passes
- [ ] `npm run build` succeeds
- [ ] No console errors in dev mode
- [ ] Responsive layout tested on mobile width
- [ ] Loading and error states tested
