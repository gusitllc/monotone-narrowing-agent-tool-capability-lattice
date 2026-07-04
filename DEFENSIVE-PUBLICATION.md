# Monotone-Narrowing Multi-Layer Tool-Capability Downgrade at the Agent-SDK Boundary

### A fail-closed capability lattice that only ever narrows an LLM agent's toolset across three trust boundaries — exploiting the availability-vs-approval split at the agent-SDK query call

| Field | Value |
|---|---|
| Document type | Technical Defensive Publication (public prior art) |
| Title | Monotone-Narrowing Multi-Layer Tool-Capability Downgrade at the Agent-SDK Boundary |
| Author | Gustavo Assuncao, PhD |
| Publisher | Gus IT LLC (Florida, USA) |
| Publication date | 2026-07-03 |
| Version | 1.0 |
| Classification | Public |
| License | AGPL-3.0-or-later + commercial (dual) — contact gus@gusit.de |
| Deposit channel | Public Git repository + defensive-publication registry; archived with timestamp |
| Field | Agent-runtime security / untrusted-channel invocation of tool-using LLM agents |

## Abstract

Modern LLM "agent" runtimes expose a set of powerful tools — shell execution, file writes, edits, notebook mutation, sub-agent spawning — to a model that decides, from natural language, which tools to invoke. When such a runtime is reachable from an *untrusted channel* (an inbound email address, a public webhook, a chat integration), the tool surface becomes an attack surface: a single misconfiguration that leaves a mutating tool reachable converts a "read-only diagnostics" feature into remote code execution. This publication discloses a concrete, enabling mechanism that makes such a misconfiguration structurally impossible for the restricted channel: a **monotone-narrowing multi-layer tool-capability downgrade**. The capability set can only ever *narrow* as a request travels across three trust boundaries — (1) an immutable, frozen read-only *floor* intersected with operator configuration; (2) a mid-path *assertion* that fails closed on an empty or forbidden set; and (3) an agent-SDK *dual gate* that distinguishes the auto-approve list from the real availability gate and simultaneously installs the availability gate, a defensive deny list, a hard programmatic deny closure, and a coerced non-mutating permission mode. A fourth practice pins boundary tests to the *actual* options object handed to the SDK, catching the specific defect where a restriction expressed only on the approval channel leaves mutating tools live. The novelty claimed is the *composed invariant*, not any individual allowlist. This document establishes dated, public, enabling prior art.

## 1. Executive Summary

### 1.1 Thesis

Allowlisting a tool-using agent is common. What is *not* common — and what this document discloses and dedicates to the public — is a **composed invariant** that makes the restriction hold under partial failure: a lattice in which *every* transformation of the toolset, across *every* trust boundary between operator intent and the model's toolbox, is **monotone-narrowing** (it can only remove capability) and **fail-closed** (its degenerate case denies, never permits). The key insight is that agent SDKs expose two properties that are trivially conflated — an **auto-approve list** and a **real availability gate** — and that a security control written against the wrong one produces a system that *looks* locked while mutating tools remain reachable by the model. The mechanism disclosed here closes that gap and hardens it against single-point misconfiguration.

### 1.2 The problem in one sentence

*A read-only agent channel is only as safe as its weakest configuration layer; if any single layer can widen the toolset — or silently no-op — a mutating tool re-arms and the "read-only" promise is false.*

### 1.3 Contributions (each is disclosed in enabling detail below)

1. **An immutable, frozen capability floor** (`Object.freeze`d) that is the *ceiling* of what a restricted channel may ever expose, tamper-resistant at runtime.
2. **Intersection-only configuration resolution**: operator/config-supplied toolsets are intersected with the floor, so config can only remove, and an empty or unset config resolves to the *full floor* — never to an open gate.
3. **A mid-path fail-closed assertion** that throws (aborting the run) on an empty toolset or any forbidden/off-floor tool, so degradation is a hard failure rather than a silent fallthrough to permissive defaults.
4. **An availability-vs-approval dual gate at the SDK boundary** that, when a restriction is present, sets the real availability gate *and* a defensive deny list *and* a hard programmatic per-invocation deny closure *and* coerces the permission mode off auto-accept — four controls installed together and atomically.
5. **Permission-mode coercion** that structurally forbids the one mode that auto-approves mutations on a restricted path.
6. **Boundary tests pinned to the actual SDK options object**, which detect the specific regression of asserting on the approval channel while the availability channel is unguarded.
7. **The composed invariant**: the mathematical property that the union of exposed tools across all layers is a subset of the floor and disjoint from the forbidden set — provably preserved under any single-layer misconfiguration.

### 1.4 What is deliberately withheld

Empirically-tuned operational constants (rate-limit windows, penalty durations, replay/staleness windows, output-truncation caps, per-role risk ceilings) are **[WITHHELD — trade secret]** throughout. They are not necessary to practice or understand the disclosed mechanism; the mechanism is fully enabling without them.

## 2. Problem and the Inadequacy of Prior Art

### 2.1 The untrusted-channel agent hazard

Consider an agent runtime `R` that integrates a general agent SDK. `R` accepts a natural-language task and streams the model's tool invocations. By default `R` is generous: the model may Read, Glob, Grep, Edit, Write, and run Bash, and the permission mode auto-accepts edits so the run does not stall waiting for a human. This is appropriate for an authenticated developer at an interactive terminal.

Now expose `R` to an *untrusted or semi-trusted channel*: an inbound mailbox `terminal@example.com` that turns an email body into an agent task. Even with sender authentication (DMARC), rate limits, and capability checks upstream, the *tool surface itself* is the last line of defense. If the model can reach `Bash` or `Write`, a crafted email is remote code execution or data exfiltration. The requirement is therefore a **read-only diagnostics** posture: the agent may inspect (Read/Glob/Grep) but never mutate (no Bash/Write/Edit/NotebookEdit/shell/sub-agent/web).

### 2.2 Why naive allowlisting is insufficient

Four failure modes recur in real implementations, and *any one of them* defeats a naive allowlist:

- **F1 — Wrong-property restriction.** The SDK distinguishes an *auto-approve list* (skip the human/policy prompt for these tools) from a *tools availability list* (the model's actual toolbox). A restriction written only against the auto-approve list removes the *prompt*, not the *tool*: mutating tools remain reachable and, because they are auto-approved elsewhere or the permission mode is permissive, they *execute*. The channel looks locked and is not.
- **F2 — Silent no-op degradation.** When the runtime is misconfigured or the restriction array is empty, a permissive implementation falls through to defaults ("no restriction requested → use the generous default toolset"). Empty is treated as "all," the opposite of least privilege.
- **F3 — Single-layer widening.** A configuration knob intended to let operators *narrow* the toolset is implemented as a *replacement*, so a bad value can *widen* it — or an operator can add `Bash` back "temporarily."
- **F4 — Untested boundary.** Tests assert on the caller's *intent* (the arguments passed in) rather than on the *options object actually handed to the SDK*, so a control that is silently dropped or overwritten downstream still shows green.

### 2.3 What existing art does and does not cover

Tool allowlisting is ubiquitous; per-tool permission callbacks exist in several agent frameworks; capability-based security and the principle of least privilege are decades old; fail-closed design is standard security doctrine. **None of these, individually, is claimed as novel here.** What the surveyed art does *not* provide is a *composed, monotone, multi-boundary* construction in which (a) the floor is immutable, (b) every configuration transform is intersection-only, (c) a mid-path assertion fails closed, (d) the SDK boundary resolves the availability-vs-approval ambiguity by installing four controls together, and (e) the whole is verified against the real boundary object — such that **no single misconfiguration at any layer re-arms a mutating tool.** That composition is the subject of this disclosure. See the accompanying PRIOR-ART.md for the reference survey and delta table.

## 3. The Mechanism in Detail

### 3.1 Trust boundaries and the direction of narrowing

The mechanism partitions the path from operator intent to the model's toolbox into three trust boundaries. Capability flows in one direction only — *downward* — across all of them.

```mermaid
flowchart TD
  subgraph B1["Boundary 1 — Configuration"]
    FLOOR["Immutable frozen FLOOR<br/>Read, Glob, Grep"]
    CFG["Operator/env config<br/>(CSV, Helm value)"]
    NARROW["narrowIntersect(config, FLOOR)<br/>= config ∩ FLOOR"]
    FLOOR --> NARROW
    CFG --> NARROW
  end
  subgraph B2["Boundary 2 — Mid-path exec"]
    ASSERT["assertNarrowed(set)<br/>fail-closed: empty OR forbidden ⇒ throw"]
  end
  subgraph B3["Boundary 3 — Agent-SDK query"]
    DUAL["buildQueryOptions()<br/>availability gate + deny list<br/>+ hard deny closure + mode coercion"]
    SDK["sdk.query({ options })"]
    DUAL --> SDK
  end
  NARROW --> ASSERT --> DUAL
  SDK --> MODEL["Model toolbox<br/>(only the narrowed floor is reachable)"]
```

The invariant maintained across the whole path: let `E` be the set of tools *actually reachable by the model* on a restricted run, `Floor` the immutable floor, and `Forbidden` the deny set. Then at all times `E ⊆ Floor` and `E ∩ Forbidden = ∅`. Each boundary is a function that can only shrink `E` (or fail closed), so the property is preserved compositionally.

### 3.2 Boundary 1 — Immutable floor and intersection-only resolution

The floor is declared once as a frozen array. Freezing matters: a later layer (a plugin, a bug, a malicious import) cannot `push` a mutating tool onto it at runtime.

```
READONLY_FLOOR = Object.freeze(['Read', 'Glob', 'Grep'])
FORBIDDEN_TOOLS = Object.freeze(['Bash','Write','Edit','NotebookEdit','MultiEdit',
                                 'WebFetch','WebSearch','Task','KillShell','BashOutput'])
```

Operator configuration is *resolved by intersection*, never by replacement:

```
narrowIntersect(requested, floor):
    if requested is empty or unset: return copy(floor)      # safe default = full floor
    narrowed = [t for t in requested if t in floor]         # intersection only
    return narrowed if narrowed nonempty else copy(floor)   # empty ∩ ⇒ floor, never open
```

Three properties follow directly, and each defeats one of the naive failure modes from §2.2:

- **Config can only narrow (defeats F3).** `narrowIntersect(['Read','Bash','Write']) = ['Read']`. There is no code path by which a configuration value *adds* a tool absent from the floor.
- **Empty is the floor, not "all" (defeats F2 at this layer).** An unset or all-forbidden config yields the full floor — the safest *non-empty* restricted set — not the generous default.
- **The floor is a hard ceiling.** Because the floor is frozen and every widening operation is an intersection with it, the union of everything this layer can emit is exactly the floor.

Alongside the toolset, a **permission-mode coercion** lives at this boundary: any request for the auto-accept-edits mode is downgraded to the interactive/allowlist-gated default. This is the structural kill of the "auto-approve a mutation" hazard — the mode that would rubber-stamp a mutating tool is unreachable on the restricted path.

```
coercePermissionMode(mode):
    return 'default' if mode == 'acceptEdits' else mode
```

### 3.3 Boundary 2 — Mid-path fail-closed assertion

Between configuration and the SDK sits the execution path (in the reference architecture, an email-order executor and the terminal module both assert). Its job is to *refuse to proceed* on any set that is not a strict, non-empty subset of the floor:

```
assertNarrowed(tools):
    list = compact(tools)
    if list is empty: throw 'empty-toolset'                 # fail closed
    bad = first t in list where (t in FORBIDDEN) or (t not in FLOOR)
    if bad: throw 'forbidden-tool:' + bad                   # fail closed
    return list
```

This is deliberately redundant with Boundary 1 — that redundancy *is* the defense. If a future refactor breaks the intersection, or a new caller reaches this path with a hand-built toolset, the assertion still throws. Critically, the throw is treated by callers as a **run failure with a clear reason** (`toolset-invalid:...`), never as "no restriction, use defaults." This is the antidote to F2: degradation is a closed door, not an open one.

```mermaid
sequenceDiagram
  participant Cfg as Config (Boundary 1)
  participant Exec as Executor (Boundary 2)
  participant SDKb as buildQueryOptions (Boundary 3)
  participant Q as sdk.query
  Cfg->>Exec: narrowed = config ∩ FLOOR
  Exec->>Exec: assertNarrowed(narrowed)
  alt empty or forbidden
    Exec-->>Cfg: throw → run fails closed (toolset-invalid)
  else valid subset of FLOOR
    Exec->>SDKb: executeTask(tools=narrowed, permissionMode=coerced)
    SDKb->>SDKb: restriction present ⇒ set tools + disallowedTools + canUseTool + mode
    SDKb->>Q: query({ options })
    Q-->>SDKb: only floor tools reachable
  end
```

### 3.4 Boundary 3 — The availability-vs-approval dual gate

This is the crux. The agent SDK exposes (at least) these query options:

- `allowedTools` — the **auto-approve** list. Tools here skip the permission prompt. *Setting it does not remove any tool from the model's reach.*
- `tools` — the **availability** gate. A tool absent from this list is **not in the model's toolbox at all**.
- `disallowedTools` — an explicit deny list (defensive).
- `canUseTool` — a **programmatic permission callback** invoked per tool use; returning a deny blocks the call regardless of the lists.
- `permissionMode` — the global approval posture (e.g., auto-accept edits vs. interactive).

The failure mode F1 is precisely the conflation of `allowedTools` (approve) with `tools` (available). The disclosed builder resolves it by, **when and only when a restriction is present**, installing four controls together:

```
buildQueryOptions(opts, session):
    queryOpts = {
        allowedTools:   opts.allowedTools or DEFAULT_ALLOW,   # approval list (unchanged default)
        permissionMode: opts.permissionMode or 'acceptEdits',
        maxTurns:       opts.maxTurns or [WITHHELD — trade secret],
    }
    restriction = resolveRestriction(opts, session)           # opts.tools, else session.tools, else null
    if restriction:
        narrowed = assertNarrowed(narrowIntersect(restriction, FLOOR))
        queryOpts.tools           = narrowed                  # (1) AVAILABILITY gate — the real deny
        queryOpts.disallowedTools = copy(FORBIDDEN)           # (2) defensive deny list
        queryOpts.canUseTool      = hardDenyClosure(narrowed) # (3) programmatic default-closed deny
        queryOpts.permissionMode  = coercePermissionMode(...) # (4) never auto-accept on restricted path
    return queryOpts
```

The `resolveRestriction` helper is where the availability-vs-approval discipline is encoded: **`allowedTools` is intentionally NOT a restriction source.** The restriction comes from `opts.tools` (explicit) or `session.tools` (stored on the session by the upstream read-only path), never from the approval list. This single design decision is what makes the difference between a channel that looks locked and one that is.

The **hard-deny closure** is a default-closed set membership test built as a `canUseTool` callback:

```
hardDenyClosure(allowlist):
    allow = Set(allowlist)
    return async (toolName, input):
        return { behavior:'allow', updatedInput: input } if toolName in allow
               else { behavior:'deny', message:'read-only channel' }
```

Even if — through a downstream bug — a mutating tool were present in `tools`, the closure denies it at the moment of invocation. Four independent controls must *all* fail simultaneously for a single mutating call to execute; the mechanism is designed so that no single misconfiguration achieves that.

```mermaid
flowchart LR
  R{restriction<br/>present?}
  R -- no --> U["queryOpts:<br/>allowedTools=default<br/>permissionMode=acceptEdits<br/>(lattice inert — no regression)"]
  R -- yes --> G1["tools = narrowed<br/>(availability gate)"]
  G1 --> G2["disallowedTools = FORBIDDEN<br/>(defensive)"]
  G2 --> G3["canUseTool = hard deny<br/>(per-call, default-closed)"]
  G3 --> G4["permissionMode ≠ acceptEdits<br/>(coerced)"]
  G4 --> OUT["sdk.query({ options })"]
  U --> OUT
```

### 3.5 The no-regression guarantee

A subtle but important property: when *no* restriction is supplied — the interactive developer terminal, other agent runs — the builder adds *none* of `tools`, `disallowedTools`, or `canUseTool`, and leaves the permission mode at its permissive default. The monotone-narrowing lattice is therefore **inert for unrestricted callers**: it neither weakens nor changes their behavior. Security controls that break existing flows get disabled; this one does not, which is why it can ship enabled.

### 3.6 Boundary-4 practice — pinning tests to the real SDK object

The mechanism is completed by a *verification discipline* that is itself part of the disclosure. Boundary tests inject a fake SDK whose `query()` **records the options object it actually received**, and assert on that captured object — not on the arguments the caller passed. Concretely, the tests assert:

- the restriction surfaces as `tools` (availability), *and* `disallowedTools` includes each forbidden tool, *and* `canUseTool` is a function, *and* `permissionMode` is not the auto-accept mode;
- the restriction is honored when stored on the *session* even if the per-call `tools` is absent;
- the hard-deny closure denies each mutating/shell tool and allows only the floor;
- unrestricted callers receive *no* `tools`/`disallowedTools`/`canUseTool` (no regression);
- an empty tools array is treated as unrestricted at the builder but as a *failure* at the assertion.

The historical defect this catches: a prior test asserted on `allowedTools` alone, so the read-only channel *looked* locked while `Bash`/`Write`/`Edit` were live at the availability layer. Pinning the assertion to the real query object is what converts "we think it's restricted" into "the object handed to the SDK provably restricts it."

## 4. Data Model

The mechanism is primarily runtime, but an auditable deployment records, per restricted run, the toolset that *actually reached the SDK boundary* and the decision trail — so a reviewer can prove after the fact that no mutating tool was available. The illustrative schema (see `src/schema.sql`) is vendor-neutral and secret-free:

- **`agent.restricted_run`** — one row per restricted run: `requested_tools` (pre-narrow config), `floor_tools` (the immutable floor at run time), `narrowed_tools` (`requested ∩ floor`, the availability gate), `disallowed_tools`, `permission_mode` (with a table-level `CHECK (permission_mode <> 'acceptEdits')` enforcing the coercion at the storage layer too), `had_can_use_tool`, and `assert_result` (`ok` / `empty-toolset` / `forbidden-tool:*`). The row is the tamper-evident proof that `narrowed ⊆ floor` and `narrowed ∩ forbidden = ∅`.
- **`agent.tool_decision`** — one row per tool-invocation decision taken by the hard-deny closure (`allow`/`deny`, `reason`), so the default-closed behavior is provable per call.

The storage-layer `CHECK` constraint is deliberate defense-in-depth: even a bug that tried to persist an auto-accept mode on a restricted run is rejected by the database.

## 5. Worked Example

**Scenario.** An inbound email to `terminal@example.com` from a verified sender carries the order *"show git status and list changed files."* The channel is configured read-only.

1. **Boundary 1.** The channel's configured toolset (operator CSV, possibly unset) is resolved: `narrowIntersect(config, FLOOR)`. With config unset, the result is the full floor `['Read','Glob','Grep']`. Had an operator sneaked `Bash` into the CSV, the intersection would drop it. The permission mode is coerced to the interactive default.
2. **Boundary 2.** The executor calls `assertNarrowed(['Read','Glob','Grep'])` → passes (non-empty subset of the floor). Had the config resolved to `[]` (impossible via Boundary 1, but reachable by a hand-built caller), the assertion throws `empty-toolset` and the run fails closed with reason `toolset-invalid:empty-toolset` — no fallthrough to defaults.
3. **Boundary 3.** `buildQueryOptions` sees a restriction and sets `tools=['Read','Glob','Grep']`, `disallowedTools=[Bash,Write,Edit,…]`, `canUseTool=hardDeny(['Read','Glob','Grep'])`, `permissionMode≠acceptEdits`. The options object is handed to `sdk.query`.
4. **Execution.** The model, seeing only Read/Glob/Grep in its toolbox, inspects the repository and answers. Suppose the model nonetheless attempts `Bash` (hallucinated tool): it is absent from `tools` (unavailable), listed in `disallowedTools` (denied), and the `canUseTool` closure returns `{behavior:'deny', message:'read-only channel'}`. Three independent controls deny the same call.
5. **Audit.** A `restricted_run` row records `narrowed_tools=['Read','Glob','Grep']`, `permission_mode='default'`, `had_can_use_tool=true`, `assert_result='ok'`. Any surfaced blocked-path content is scrubbed before the reply.

The reference `example.js` reproduces every step offline with an injected fake SDK, including the four misconfiguration attempts, each of which only narrows or fails closed.

## 6. Prior-Art Delta

| Dimension | Common prior art | This disclosure |
|---|---|---|
| Tool allowlist | Single list on the agent | Immutable frozen **floor** that is the ceiling; config **intersected** with it |
| Config semantics | Replace/override (can widen) | **Intersection-only** (can only narrow); empty ⇒ floor, never open |
| Degenerate case | Empty ⇒ permissive default (F2) | Empty ⇒ **fail-closed throw** at mid-path; floor at config layer |
| Approve vs. available | Conflated; restriction on approve list (F1) | **Dual gate**: approval list ≠ availability gate; restriction only via availability source |
| SDK controls | One of {allowlist \| deny \| callback} | **All four together**: availability + deny list + hard closure + mode coercion |
| Permission mode | Left at auto-accept | **Coerced** off auto-accept on restricted path; DB `CHECK` too |
| Verification | Assert on caller intent (F4) | **Pinned to the real query-options object** handed to the SDK |
| Failure composition | Single point defeats it | **No single misconfiguration re-arms a mutating tool** (composed invariant) |

The honest novelty nub: not the allowlist, not the callback, not least privilege — but the **monotone, multi-boundary, fail-closed composition** and the explicit **availability-vs-approval** resolution, verified at the real boundary.

## 7. Claims

The following are stated as prose claims to frame the disclosed subject matter for prior-art purposes. They are **not** patent claims; this document dedicates the mechanism to the public.

**Independent claim.** A method for constraining the tool capabilities of a language-model agent invoked from an untrusted channel, comprising: maintaining an immutable read-only floor set of tools; resolving an operator-configured toolset by intersecting it with the floor such that the resolved set is always a subset of the floor and a degenerate configuration resolves to the floor rather than to a permissive default; asserting, at an execution boundary distinct from the configuration boundary, that the resolved set is non-empty and contains no forbidden tool, and failing the run closed otherwise; and, at an agent-SDK invocation boundary distinct from the prior two, when a restriction is present, configuring the SDK query with (i) a real availability gate set to the resolved set, (ii) a defensive deny list of forbidden tools, (iii) a programmatic default-closed per-invocation deny callback admitting only the resolved set, and (iv) a permission mode coerced away from any auto-approval-of-mutation mode; whereby the set of tools reachable by the model is, under any single-layer misconfiguration, a subset of the floor and disjoint from the forbidden set.

1. The method of the independent claim wherein the floor is rendered structurally immutable at runtime such that no subsequent code path can add a tool to it.
2. The method wherein the resolution of the configured toolset is strictly intersection-based, whereby no configuration value can introduce a tool absent from the floor.
3. The method wherein an empty or unset configuration resolves to the full floor at the configuration boundary and to a fail-closed run abort at the execution boundary.
4. The method wherein the availability gate and an auto-approval list are distinct SDK properties, and the restriction is derived exclusively from an availability source and never from the auto-approval list.
5. The method wherein the restriction source is resolved in priority order from an explicit per-invocation toolset and, absent that, from a toolset stored on the agent session.
6. The method wherein the programmatic per-invocation deny callback returns an allow decision only for tools in the resolved set and a deny decision with a fixed reason for all other tools.
7. The method wherein the permission mode is coerced from an auto-accept-mutations mode to an interactive or allowlist-gated mode on the restricted path.
8. The method wherein, for callers that supply no restriction, none of the availability gate, defensive deny list, or programmatic deny callback are configured, leaving unrestricted behavior unchanged.
9. The method wherein the execution-boundary assertion is redundant with the configuration-boundary intersection, such that failure of either alone still yields a subset-of-floor guarantee.
10. The method wherein a defensive deny list of mutating and shell tools is supplied to the SDK in addition to the availability gate.
11. The method wherein a verification harness injects a substitute SDK that records the options object actually passed to the SDK query, and asserts the presence of the availability gate, the deny list, the deny callback, and the coerced permission mode on that recorded object.
12. The method of claim 11 wherein the harness additionally asserts that unrestricted callers receive none of those controls.
13. The method wherein the resolved toolset, the floor, the deny list, the coerced permission mode, and the assertion result are persisted per run as a tamper-evident audit record.
14. The method of claim 13 wherein a storage-layer constraint rejects persistence of an auto-accept-mutations permission mode on a restricted run.
15. The method wherein content surfaced by the read-only tools that resolves under a configured set of blocked secret paths is scrubbed before being returned to the untrusted channel.
16. The method wherein the untrusted channel is an inbound email address whose orders are executed only after sender authentication and only in a read-only diagnostic posture governed by the said lattice.
17. The method wherein the floor set, forbidden set, deny message, and permission-mode mapping are configuration-driven values read at invocation time, with fail-safe defaults, while the monotone-narrowing and fail-closed properties are invariant of configuration.

## Appendix A — Reference Implementation Notes

A clean-room, dependency-free, offline-runnable Node.js (ESM) reference accompanies this disclosure (`src/core.js`, `src/example.js`, `src/boundary.test.js`, `src/schema.sql`). It contains no proprietary code, no credentials, and no live provider integration; the SDK is represented by an injectable stub. `node example.js` demonstrates unrestricted, restricted-via-options, restricted-via-session, and four misconfiguration paths; `node --test boundary.test.js` verifies the boundary and invariant properties. All empirically-tuned constants are shown as `[WITHHELD — trade secret]` placeholders and are not required to practice the mechanism.

## Appendix B — Threat Model Summary

- **In scope:** a model that may request any tool from natural language; an operator who may misconfigure one layer; a downstream refactor that breaks one control; a test suite that asserts on the wrong property.
- **Out of scope (handled by orthogonal controls):** channel authentication (DMARC/allowlist), rate limiting, replay/staleness windows, per-role risk ceilings, secret-path blocking — all present in the source system but governed by separate mechanisms and here left as `[WITHHELD — trade secret]` where numeric.
- **Guarantee:** under any single-layer misconfiguration within scope, the set of tools reachable by the model on a restricted run remains a subset of the immutable floor and disjoint from the forbidden set.

## Appendix C — Glossary

- **Floor** — the immutable maximal read-only toolset; a hard ceiling for a restricted channel.
- **Availability gate** — the SDK property (`tools`) determining which tools exist in the model's toolbox.
- **Approval list** — the SDK property (`allowedTools`) that only auto-approves already-available tools.
- **Hard-deny closure** — a default-closed `canUseTool` callback admitting only the resolved set.
- **Monotone-narrowing** — the property that every transform of the toolset can only remove capability.
- **Fail-closed** — the property that a degenerate/error case denies rather than permits.

---

*Copyright © 2026 Gus IT LLC. This defensive publication is released under AGPL-3.0-or-later; a commercial license is available from Gus IT LLC (gus@gusit.de). Published 2026-07-03 as dated public prior art. Author: Gustavo Assuncao, PhD.*