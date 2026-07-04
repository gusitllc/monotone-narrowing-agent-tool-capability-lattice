# Figures

Four diagrams illustrating the monotone-narrowing multi-layer tool-capability downgrade. All are vendor-neutral and secret-free.

## Figure 1 — The three trust boundaries and the direction of narrowing

Capability flows one way only — downward — from operator intent to the model's toolbox. Each boundary is a function that can only shrink the reachable set or fail closed.

```mermaid
flowchart TD
  CFG["Operator/env config (CSV)"] --> N["Boundary 1: narrowIntersect<br/>config ∩ FLOOR"]
  FLOOR["Immutable frozen FLOOR<br/>Read, Glob, Grep"] --> N
  N --> A["Boundary 2: assertNarrowed<br/>empty OR forbidden ⇒ throw (fail-closed)"]
  A --> D["Boundary 3: buildQueryOptions<br/>availability + deny + hard-closure + mode"]
  D --> Q["sdk.query({ options })"]
  Q --> M["Model toolbox<br/>reachable ⊆ FLOOR, disjoint from FORBIDDEN"]
```

**Caption.** The invariant `E ⊆ Floor ∧ E ∩ Forbidden = ∅` (where `E` is the model-reachable set) is preserved compositionally: each boundary either narrows `E` or aborts. No boundary can widen it.

## Figure 2 — The availability-vs-approval dual gate

The single most consequential design decision: the restriction is derived from the availability source, never from the approval list, and four controls install together when a restriction is present.

```mermaid
flowchart LR
  R{restriction present?}
  R -- no --> U["allowedTools=default<br/>permissionMode=acceptEdits<br/>lattice inert (no regression)"]
  R -- yes --> T["tools = narrowed (AVAILABILITY)"]
  T --> DL["disallowedTools = FORBIDDEN"]
  DL --> CC["canUseTool = hard deny (default-closed)"]
  CC --> PM["permissionMode ≠ acceptEdits"]
  PM --> OUT["sdk.query"]
  U --> OUT
```

**Caption.** `allowedTools` (approve) and `tools` (available) are distinct. A restriction on `allowedTools` alone removes the prompt, not the tool. This builder sets the availability gate plus three reinforcing controls, so three independent mechanisms deny any mutating call.

## Figure 3 — Fail-closed decision at the mid-path assertion

Degradation is a closed door, not an open one. An empty or forbidden set aborts the run with a clear reason rather than falling through to permissive defaults.

```mermaid
sequenceDiagram
  participant Cfg
  participant Exec
  participant SDK
  Cfg->>Exec: narrowed = config ∩ FLOOR
  Exec->>Exec: assertNarrowed(narrowed)
  alt empty or forbidden tool
    Exec-->>Cfg: throw ⇒ run fails (toolset-invalid) — NO defaults
  else valid subset of FLOOR
    Exec->>SDK: buildQueryOptions(tools=narrowed)
    SDK-->>Exec: only floor reachable
  end
```

**Caption.** The assertion is deliberately redundant with the Boundary-1 intersection. Redundancy is the defense: if a refactor breaks the intersection, the assertion still throws.

## Figure 4 — Three independent denials of a single mutating call

Even a hallucinated `Bash` invocation on a restricted run is denied three times over.

```mermaid
flowchart TD
  M["Model attempts Bash"] --> C1{"in tools<br/>(availability)?"}
  C1 -- no --> X1["unavailable — not in toolbox"]
  C1 -- "(if bug widened tools)" --> C2{"in disallowedTools?"}
  C2 -- yes --> X2["denied by deny list"]
  C2 -- no --> C3{"canUseTool allows?"}
  C3 -- no --> X3["denied by hard closure<br/>(default-closed)"]
  C3 -- yes --> X4["would execute — requires ALL three to fail"]
```

**Caption.** For a single mutating call to execute on a restricted run, the availability gate, the deny list, and the hard-deny closure must *all* fail simultaneously — the concrete meaning of "no single misconfiguration re-arms a mutating tool."

## Figure 5 — Audit record as tamper-evident proof

```mermaid
flowchart LR
  RUN["restricted run"] --> ROW["agent.restricted_run<br/>requested / floor / narrowed / disallowed<br/>permission_mode (CHECK ≠ acceptEdits)<br/>assert_result"]
  RUN --> DEC["agent.tool_decision (per call)<br/>allow | deny + reason"]
  ROW --> PROOF["Provable: narrowed ⊆ floor ∧ narrowed ∩ forbidden = ∅"]
  DEC --> PROOF
```

**Caption.** Persisting the resolved set, the floor, the deny list, and the coerced mode — with a storage-layer `CHECK` forbidding the auto-accept mode — lets a reviewer prove after the fact that the read-only promise held for every run.