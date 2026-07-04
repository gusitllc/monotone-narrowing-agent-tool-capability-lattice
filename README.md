# Monotone-Narrowing Agent Tool-Capability Lattice

**A fail-closed capability lattice that only ever narrows an LLM agent's toolset across three trust boundaries — exploiting the availability-vs-approval split at the agent-SDK query call.**

> **Defensive publication / public prior art.** This repository exists to place a specific mechanism into the public domain of *prior art*, in enabling detail, with a verifiable date. It bars others from patenting the disclosed mechanism. See [`DEFENSIVE-PUBLICATION.md`](./DEFENSIVE-PUBLICATION.md).

---

## What this is

When you run a tool-using LLM agent from an **untrusted channel** — an inbound email address, a public webhook, a chat bridge — the agent's *tool surface* is your attack surface. If a single misconfiguration leaves a mutating tool (shell, file write, edit) reachable by the model, a "read-only diagnostics" feature becomes remote code execution.

This repository discloses and demonstrates a mechanism that makes that misconfiguration **structurally impossible for the restricted channel**: a **monotone-narrowing multi-layer tool-capability downgrade**. The toolset can only ever *narrow* as a request crosses three trust boundaries:

1. **Configuration boundary** — an immutable, `Object.freeze`d **read-only floor** is *intersected* with operator config, so config can only remove tools, never add them; an empty/unset config resolves to the full floor, never to an open gate.
2. **Mid-path execution boundary** — a **fail-closed assertion** throws (aborting the run) on an empty toolset or any forbidden/off-floor tool. Degradation is a closed door, not a permissive default.
3. **Agent-SDK boundary** — an **availability-vs-approval dual gate**: the restriction binds the SDK's real *availability* property (not the auto-*approve* list), and installs a defensive deny list, a hard **default-closed per-call deny closure**, and a **coerced non-mutating permission mode** — all together.

A fourth practice completes it: **boundary tests pinned to the actual options object handed to the SDK**, catching the exact defect where a restriction expressed only on the approve list leaves `Bash`/`Write`/`Edit` live.

**The composed invariant:** under *any single-layer misconfiguration*, the set of tools reachable by the model on a restricted run is provably a subset of the immutable floor and disjoint from the forbidden set. *No single misconfiguration re-arms a mutating tool.*

## Why publish it

Tool allowlisting is everywhere; the robust, layered, availability-aware *composition* is not. Publishing this — dated, enabling, with runnable reference code — (a) establishes public prior art over the mechanism, (b) helps other agent-platform authors avoid the availability-vs-approval trap, and (c) is offered under a dual license.

## What's inside

| Path | Contents |
|---|---|
| [`DEFENSIVE-PUBLICATION.md`](./DEFENSIVE-PUBLICATION.md) | The full ~5,000-word disclosure: mechanism, data model, worked example, prior-art delta, one independent + 17 prose claims, appendices. |
| [`docs/FIGURES.md`](./docs/FIGURES.md) | Mermaid diagrams of the three boundaries, the dual gate, and the fail-closed decision. |
| [`docs/PRIOR-ART.md`](./docs/PRIOR-ART.md) | Reference survey, delta table, and the honest novelty nub. |
| [`docs/OPEN-SOURCE-APP.md`](./docs/OPEN-SOURCE-APP.md) | How the reference maps to a deployable service + an AKS/container sketch. |
| [`src/`](./src) | Clean-room, dependency-free, **offline-runnable** Node.js (ESM) reference implementation. |

## Run the reference

No dependencies, no network, no credentials, no live LLM — the agent SDK is an injectable stub.

```bash
cd src
node example.js            # demonstrates unrestricted, restricted, and 4 misconfig paths
node --test boundary.test.js   # verifies the boundary + invariant properties (9 tests)
```

Expected: on every restricted run, no mutating tool is ever reachable; each misconfiguration attempt only narrows or fails closed; the frozen floor rejects runtime tampering.

## License

**Dual-licensed:** [AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.html) **OR** a commercial license from **Gus IT LLC** (Florida, USA).

- Under AGPL-3.0-or-later you may use, study, modify, and redistribute this work, including over a network, provided you comply with the AGPL's source-availability obligations.
- For use without AGPL obligations, a commercial license is available. Contact **gus@gusit.de**.

Copyright © 2026 **Gus IT LLC**. Author: **Gustavo Assuncao, PhD**. Published **2026-07-03** as dated public prior art.

## Citation

> Assuncao, G. (2026). *Monotone-Narrowing Multi-Layer Tool-Capability Downgrade at the Agent-SDK Boundary.* Defensive Publication, Gus IT LLC. 2026-07-03.

## Disclaimer

This is a **defensive publication**, not a security guarantee for any particular deployment. The reference code is illustrative. Operational constants are withheld as trade secrets and are not required to practice the disclosed mechanism.