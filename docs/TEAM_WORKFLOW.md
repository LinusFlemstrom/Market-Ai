# Who does what

| Part | Owner | Files |
| --- | --- | --- |
| 1. Discover page | Friend | `frontend/features/discovery/`, `frontend/tests/discover.test.ts` |
| 2. Saved products page | Friend | `frontend/features/saved/`, `frontend/tests/saved.test.ts` |
| 3. Everything else | Us | scanner, product page, calculator, shared frontend code, server, contracts |

No file has two owners, so the parts can be built at the same time.

## Putting it together

1. Each part arrives as a pull request into `main`: `feature/discover` and `feature/saved`.
2. Make the shared changes asked for in the pull request, if we agree with them.
3. Run the checks in [START-HERE.md](../START-HERE.md), then the full flow: scan, save, compare, discover.

A change to `shared/contracts/` needs both sides to agree first, because the server and website follow it.
