# AFTERSIGNAL — Coding Standards

## TypeScript

- Strict mode enabled. No `any` unless absolutely unavoidable.
- Prefer `unknown` over `any` for external data, then narrow with type guards.
- Explicit return types on exported functions.
- Interfaces for data shapes, types for unions.

## React

- Functional components only.
- `useCallback` and `useMemo` only where there is a measured performance reason.
- No prop drilling beyond two levels — use context.
- Side effects in `useEffect` with correct dependencies.
- Never mutate state directly.

## Protocol Layer (`src/lib/protocol.ts`)

- All functions must be pure (no I/O, no global state).
- Async only where cryptographic operations require it.
- Validation functions return `ValidationResult` — never throw.
- Forward functions return `ForwardResult` with an error field — never throw.

## Storage Layer (`src/lib/storage.ts`)

- Never call storage from protocol functions.
- Storage functions may throw on IndexedDB errors — callers must handle.
- Use transactions when multiple stores are written together.

## QR Layer (`src/lib/qr.ts`)

- QR functions accept `Packet` — not raw strings.
- Always run `checkPayloadSize` before generating a production QR.
- Download functions use `URL.createObjectURL` — always revoke after use.

## Naming Conventions

| Thing | Convention |
|-------|-----------|
| Components | PascalCase |
| Hooks | camelCase with `use` prefix |
| Types/Interfaces | PascalCase |
| Constants | SCREAMING_SNAKE_CASE |
| File names | camelCase for modules, PascalCase for components |

## Error Handling

- User-visible errors use in-page UI, not `alert()` (exception: destructive confirmation).
- Protocol errors are returned in result objects, not thrown.
- Storage errors bubble up and are caught at the context layer.
- Camera errors show friendly copy (not raw browser error messages).

## Testing

- Test file: `src/lib/__tests__/<module>.test.ts`
- Test naming: describe the behavior, not the implementation.
- Protocol tests must be synchronous where possible (mock crypto is fine).
- Never test implementation details of React components in unit tests.
