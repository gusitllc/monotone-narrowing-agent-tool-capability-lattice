# Prior Art and Novelty Delta

This disclosure situates itself honestly: tool allowlisting for LLM agents is widespread, and the *individual* ingredients here are not novel. The claimed contribution is the **composed, monotone, multi-boundary, fail-closed construction** with an explicit **availability-vs-approval** resolution, verified at the real SDK boundary.

## Reference points (representative, non-exhaustive)

1. **Agent-SDK tool permissioning (Anthropic Claude Agent SDK and comparable frameworks).** Contemporary agent SDKs expose distinct options for the set of *available* tools, an *auto-approve* list, an explicit *deny* list, a *permission mode*, and a programmatic per-invocation permission callback. The existence of these controls is public API. What is *not* codified as a pattern is the discipline that a security restriction must bind the *availability* property (not the approve list) and must install the callback and mode coercion *together* — precisely because conflating approve with available is an easy, silent defect.

2. **Principle of least privilege / capability-based security (Saltzer & Schroeder, 1975; the object-capability literature, e.g., Miller's work on capability security).** Foundational doctrine that a component should hold only the capabilities it needs, and that capabilities should be unforgeable and attenuable. This disclosure operationalizes *attenuation-only* (monotone narrowing) for the specific artifact of an LLM agent's toolset across multiple configuration boundaries — an application, not a reinvention, of the principle.

3. **Fail-safe/fail-closed defaults (Saltzer & Schroeder's "fail-safe defaults"; standard secure-design guidance from OWASP and NIST).** The doctrine that access decisions should default to denial. Here it is specialized: an *empty* toolset is treated as a failure (deny the run) rather than as "no restriction" (permit everything) — the exact inversion that naive implementations get wrong.

4. **Sandboxing and syscall/tool filtering (seccomp-bpf, gVisor, container capability dropping such as `--cap-drop`).** These narrow a process's kernel-level capabilities and are conceptually analogous (drop-only, allowlist syscalls). The disclosed mechanism operates one level up — on the *semantic tool surface a model may invoke* — and adds the availability-vs-approval distinction that has no direct analogue in syscall filtering.

5. **Prompt-injection and untrusted-content defenses for agents (Greshake et al. on indirect prompt injection, 2023; the broader agent-security literature).** This work targets the complementary surface: not "can the model be tricked into wanting to run Bash," but "can Bash be reachable *at all* on this channel." Tool-availability minimization is a recommended mitigation in that literature; the disclosure provides a concrete, multi-boundary, fail-closed construction for achieving it robustly.

6. **RBAC / capability gating on API mutations (ubiquitous in web frameworks).** Requiring a capability for a mutating action is standard. The novelty here is not the capability check but that the *tool the model could use to perform a mutation* is removed from availability, so no capability check is even reachable.

## Delta table

| Aspect | Prior art | This disclosure |
|---|---|---|
| Restriction target | The allowlist / approve list | The **availability gate**, explicitly distinguished from approve |
| Config direction | Replace (can widen) | **Intersection-only** with a frozen floor (narrow-only) |
| Empty/degenerate set | Often "no restriction" (permit) | **Fail-closed** (deny the run) at mid-path; floor at config |
| Number of SDK controls | Typically one | **Four together**: availability + deny list + hard closure + mode coercion |
| Immutability | Mutable config list | **Frozen floor** — a runtime-immutable ceiling |
| Boundaries | Single point of enforcement | **Three trust boundaries**, redundant and monotone |
| Verification | Assert on caller intent | **Pinned to the real query-options object** |
| Failure composition | Single point defeats it | **No single misconfiguration re-arms a mutating tool** |

## The honest novelty nub

Strip away everything that is prior art and what remains is a single, defensible idea:

> A *monotone-narrowing capability lattice* for an LLM agent's toolset, enforced at three distinct trust boundaries with per-layer fail-closed assertions, in which the SDK boundary resolves the availability-vs-approval ambiguity by binding the restriction to the availability gate and installing a defensive deny list, a default-closed per-call deny closure, and a coerced non-mutating permission mode together — verified against the actual options object handed to the SDK — such that the model-reachable toolset is provably a subset of an immutable floor under any single-layer misconfiguration.

No surveyed framework ships this composition. Allowlisting is moderate prior art; the *layered, monotone, availability-aware composition* is the disclosed contribution, now dated public prior art (2026-07-03).