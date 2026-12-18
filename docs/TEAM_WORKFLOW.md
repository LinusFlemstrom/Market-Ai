# Who does what

| Part | Owner | Files |
| --- | --- | --- |
| 1. Discover page | Friend | `frontend/features/discovery/`, `frontend/tests/discover.test.ts` |
| 2. Saved products page | Friend | `frontend/features/saved/`, `frontend/tests/saved.test.ts` |
| 3. Everything else | Us | scanner, product page, calculator, shared frontend code, server, contracts |

No file has two owners, so the parts can be built at the same time.

## Putting it together

1. Copy the two folders and the two test files into the project. They replace the placeholders.
2. Make the shared changes asked for in the friend's notes, if we agree with them.
3. Run the checks in [START-HERE.md](../START-HERE.md), then the full flow: scan, save, compare, discover.

A change to `shared/contracts/` needs both sides to agree first, because the server and website follow it.
