# Reference Implementation — clean-room, illustrative

**This directory contains clean-room, illustrative reference code** for the mechanism disclosed in [`../DEFENSIVE-PUBLICATION.md`](../DEFENSIVE-PUBLICATION.md). It is written from the *description* of the mechanism, not copied from any production system. It contains:

- **no proprietary code** from any product;
- **no credentials, keys, tokens, or secrets** of any kind;
- **no network calls** and **no live LLM / agent-SDK** — the SDK is represented by an injectable stub that records the options it receives;
- **no runtime dependencies** — pure Node.js (ESM), standard library only.

All empirically-tuned operational constants appear as `[WITHHELD — trade secret]` placeholders and are **not required** to run or understand the reference.

## Files

| File | Purpose |
|---|---|
| `core.js` | The security core: the frozen `READONLY_FLOOR`, `narrowIntersect` (intersection-only config resolution), `assertNarrowed` (fail-closed mid-path assertion), `coercePermissionMode`, `makeHardDenyClosure` (default-closed `canUseTool`), and `buildQueryOptions` (the availability-vs-approval dual gate). Fully commented to map each function to a trust boundary. |
| `example.js` | Offline, runnable demonstration. Injects a fake SDK whose `query()` records the options object, then shows: (1) an unrestricted run (lattice inert), (2) a restricted run via `opts.tools`, (3) a restricted run via `session.tools`, and (4) four misconfiguration attempts — each of which only narrows or fails closed. Ends by proving the frozen floor rejects runtime tampering. |
| `boundary.test.js` | `node:test` suite (9 tests) pinned to the **actual** options object handed to `sdk.query` — the disclosure's Layer 4. Verifies the availability gate, deny list, hard closure, mode coercion, session-stored restriction, no-regression for unrestricted callers, and the monotone-narrowing invariants. |
| `schema.sql` | Vendor-neutral audit schema: `agent.restricted_run` (with a storage-layer `CHECK` forbidding the auto-accept permission mode) and `agent.tool_decision`, so the read-only promise is provable per run and per call. |

## Run

```bash
node example.js                 # demonstration (no deps, offline)
node --test boundary.test.js    # 9 boundary + invariant tests
```

Requires only a recent Node.js (ESM + `node:test`). Nothing else.

## License

AGPL-3.0-or-later OR commercial (Gus IT LLC, gus@gusit.de). © 2026 Gus IT LLC.