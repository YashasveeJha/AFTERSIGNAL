---
name: Protocol Change Hook
description: Run tests and check for missing test coverage when protocol files change
trigger:
  event: file_save
  match: "src/lib/protocol.ts|src/types/protocol.ts|src/lib/crypto.ts"
---

A protocol file was saved. Run the following checks:

1. Run `npm test` and report results.
2. If any test fails, identify which test and suggest a fix.
3. Check whether the change introduces new behaviors that are not covered by existing tests.
4. If new behaviors exist, list the test cases that should be added.

Report your findings clearly.
