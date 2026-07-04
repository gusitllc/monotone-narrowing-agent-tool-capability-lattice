# From Reference Mechanism to an Open-Source Application

This document sketches how the clean-room reference in `src/` maps onto a deployable open-source application and a container/Kubernetes deployment, without disclosing any proprietary code or secrets.

## The application: a fail-closed read-only agent channel

The reference mechanism is the security core of a small service — call it **`readonly-agent-gateway`** — that accepts natural-language orders from an untrusted or semi-trusted channel (an inbound mailbox, a webhook, a chat bridge) and answers them by running a tool-using LLM agent in a *read-only diagnostic* posture. The three-boundary lattice guarantees the agent can inspect but never mutate.

### Component map

| Reference file | Application component | Role |
|---|---|---|
| `src/core.js` | `lib/capability-lattice.js` | The immutable floor, intersection resolver, fail-closed assertion, dual-gate builder, hard-deny closure. The security core; imported everywhere a restricted run is launched. |
| `src/example.js` | `bin/demo` + integration harness | Exercises the lattice against an injected fake SDK; doubles as living documentation. |
| `src/boundary.test.js` | `test/boundary.test.js` (CI gate) | Pins assertions to the real query-options object; a required check that fails the build if a control is dropped. |
| `src/schema.sql` | `migrations/001_restricted_run.sql` | The tamper-evident audit tables with the storage-layer `CHECK` forbidding auto-accept mode. |

### Request flow in the app

1. **Ingress + authentication.** The channel authenticates the sender (for a mailbox, a stamped authentication verdict from a trusted relay; for a webhook, a signed payload). This is orthogonal to the lattice and uses its own configuration — numeric thresholds `[WITHHELD — trade secret]`.
2. **Session creation as the resolved principal.** A per-sender agent session is created with the restriction stored on the session (`session.tools = floor`), enforcing data isolation.
3. **Boundary 1–3.** The order text is run through the capability lattice exactly as in `core.js`: config intersected with the frozen floor, asserted, and handed to the SDK as `tools` + `disallowedTools` + `canUseTool` + coerced `permissionMode`.
4. **Execution + scrubbing.** The agent answers using only Read/Glob/Grep; results referencing blocked secret paths are scrubbed before reply.
5. **Audit.** A `restricted_run` row and per-call `tool_decision` rows are written.

### Configuration surface (all fail-safe by default)

Every behavior-controlling value is read at call time from environment/Helm, defaulting to the safe posture (channel disabled, shadow mode, empty sender allowlist, full floor). The lattice's *properties* (monotone, fail-closed) are invariant of configuration — only the specific floor contents, deny message, and mode mapping are configurable. Empirically-tuned numeric knobs (rate windows, penalties, staleness) are `[WITHHELD — trade secret]`.

## Deployment sketch (container + AKS)

The service is a stateless Node.js (ESM) process; state lives in PostgreSQL (the audit tables) and the agent SDK's own session store.

```
# Dockerfile (sketch)
FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
CMD ["node", "src/server.js"]
```

```yaml
# k8s deployment (sketch) — the security posture is in env, defaulting safe
apiVersion: apps/v1
kind: Deployment
metadata: { name: readonly-agent-gateway, namespace: agents }
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: gateway
          image: registry.example/readonly-agent-gateway:1.0.0
          env:
            - { name: CHANNEL_ENABLED,        value: "false" }   # master gate, off
            - { name: CHANNEL_MODE,           value: "shadow" }  # any != live ⇒ shadow
            - { name: READONLY_FLOOR,         value: "Read,Glob,Grep" }
            - { name: FORBIDDEN_TOOLS,        value: "Bash,Write,Edit,NotebookEdit,MultiEdit,WebFetch,WebSearch,Task,KillShell,BashOutput" }
            - { name: PERMISSION_MODE,        value: "default" } # never acceptEdits on this path
          resources: { requests: { cpu: 100m, memory: 128Mi } }
          securityContext:
            readOnlyRootFilesystem: true
            allowPrivilegeEscalation: false
            capabilities: { drop: ["ALL"] }
```

The container itself drops all Linux capabilities and runs a read-only root filesystem — a deliberate echo, at the OS layer, of the same *narrow-only* discipline the lattice enforces at the tool layer: defense-in-depth across two levels of the stack. A CI job runs `node --test` (the pinned boundary tests) as a required check; a merge that silently drops the availability gate, the deny closure, or the mode coercion turns the build red before it can ship.

## Why open-source the mechanism

Publishing the mechanism and a runnable reference (a) establishes dated public prior art, (b) lets other agent-platform authors adopt a robust pattern rather than rediscover the availability-vs-approval defect the hard way, and (c) is dual-licensed (AGPL-3.0-or-later + commercial) so downstream services either share improvements back or license commercially from Gus IT LLC.