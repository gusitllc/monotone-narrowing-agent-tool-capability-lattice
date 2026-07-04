/**
 * core.js — Monotone-Narrowing Multi-Layer Tool-Capability Downgrade
 * =================================================================================
 * Clean-room, dependency-free reference implementation of the mechanism disclosed
 * in DEFENSIVE-PUBLICATION.md (Gus IT LLC, 2026-07-03). Illustrative only — no
 * proprietary code, no credentials, no network, no live agent SDK.
 *
 * The mechanism enforces a capability LATTICE that can only ever NARROW as a tool
 * request travels across three trust boundaries toward an agent SDK:
 *
 *   Boundary 1 (config):   immutable frozen FLOOR  ∩  operator-supplied set
 *   Boundary 2 (mid-path): fail-closed assertion on the narrowed set
 *   Boundary 3 (SDK):      availability-vs-approval dual gate at sdk.query(...)
 *
 * The composed invariant: no single misconfiguration at any one layer can re-arm a
 * mutating tool, because each layer only removes capability and each layer fails
 * closed. See DEFENSIVE-PUBLICATION.md §3.
 *
 * License: AGPL-3.0-or-later OR commercial (Gus IT LLC). Contact gus@gusit.de.
 */

'use strict';

// ── The immutable safe FLOOR ────────────────────────────────────────────
// Object.freeze makes the array structurally immutable at runtime: a later layer
// cannot push a mutating tool onto the floor. The floor is the CEILING of what
// the channel may ever expose — the union of exposed tools may not exceed it.
export const READONLY_FLOOR = Object.freeze(['Read', 'Glob', 'Grep']);

// Tools that must NEVER appear on a restricted run. Defense-in-depth: these are
// denied even if — through a bug — one slipped past the intersection.
export const FORBIDDEN_TOOLS = Object.freeze([
  'Bash', 'Write', 'Edit', 'NotebookEdit', 'MultiEdit',
  'WebFetch', 'WebSearch', 'Task', 'KillShell', 'BashOutput',
]);

// The one permission mode that auto-approves mutations. It is coerced away on any
// restricted path so a stray config can never re-arm auto-accept of edits.
const AUTO_APPROVE_MODE = 'acceptEdits';

/**
 * LAYER 1 — narrowIntersect(requested, floor)
 * The heart of monotone narrowing. Whatever the operator asks for, the result is
 * (requested ∩ floor): the config can only ever REMOVE from the floor, never add.
 * An empty/unset request yields the FULL floor (safe default, not an open gate).
 */
export function narrowIntersect(requested, floor = READONLY_FLOOR) {
  const floorSet = new Set(floor);
  if (!Array.isArray(requested) || requested.length === 0) {
    return [...floor];
  }
  const narrowed = requested
    .map((t) => String(t).trim())
    .filter(Boolean)
    .filter((t) => floorSet.has(t)); // intersection — the only direction is DOWN
  // Never widen back to a mutating tool; empty intersection falls back to floor.
  return narrowed.length ? [...new Set(narrowed)] : [...floor];
}

/**
 * Parse an operator CSV (env / Helm value) into a requested toolset, then narrow.
 * Kept separate so the intersection is testable without env plumbing.
 */
export function resolveConfiguredTools(csv, floor = READONLY_FLOOR) {
  const requested = typeof csv === 'string' && csv.trim()
    ? csv.split(',').map((s) => s.trim()).filter(Boolean)
    : null;
  return narrowIntersect(requested, floor);
}

/**
 * Coerce the SDK permission mode to a non-mutating value. `acceptEdits`
 * auto-approves mutations; on a restricted path it is downgraded to `default`
 * (interactive / allowlist-gated). Any other value passes through unchanged.
 */
export function coercePermissionMode(mode) {
  const v = String(mode || 'default').trim();
  return v === AUTO_APPROVE_MODE ? 'default' : v;
}

/**
 * LAYER 2 — assertNarrowed(tools, {floor, forbidden})
 * Fail-CLOSED gate. Throws (never silently widens) when the narrowed set is
 * empty, contains a forbidden tool, or contains anything outside the floor. A
 * throw here aborts the run — the caller treats it as a failure, not a
 * fallthrough to an unrestricted default.
 */
export function assertNarrowed(tools, { floor = READONLY_FLOOR, forbidden = FORBIDDEN_TOOLS } = {}) {
  const list = Array.isArray(tools) ? tools.filter(Boolean) : [];
  if (list.length === 0) {
    throw new Error('empty-toolset'); // fail closed: no tools ≠ all tools
  }
  const floorSet = new Set(floor);
  const forbiddenSet = new Set(forbidden);
  const bad = list.find((t) => forbiddenSet.has(t) || !floorSet.has(t));
  if (bad) {
    throw new Error(`forbidden-tool:${bad}`);
  }
  return list;
}

/**
 * LAYER 3a — makeHardDenyClosure(allowlist)
 * Returns a `canUseTool`-shaped callback (the agent SDK's programmatic permission
 * hook). It is a HARD, default-closed deny: anything not explicitly on the
 * allowlist is denied at the moment of invocation — the last line of defense even
 * if the availability list were somehow bypassed.
 */
export function makeHardDenyClosure(allowlist, denyMessage = 'read-only channel') {
  const allow = new Set(allowlist);
  return async function canUseTool(toolName, input) {
    return allow.has(toolName)
      ? { behavior: 'allow', updatedInput: input }
      : { behavior: 'deny', message: denyMessage };
  };
}

/**
 * LAYER 3b — buildQueryOptions(opts, session, cfg)
 * The availability-vs-approval DUAL GATE at the SDK boundary. This is the subtle
 * novelty: the agent SDK exposes TWO distinct properties that are easy to
 * conflate —
 *
 *   • allowedTools    — the AUTO-APPROVE list (skip the human / policy prompt).
 *                       Setting it does NOT remove a tool from the model's reach.
 *   • tools           — the real AVAILABILITY gate: the tool is not in the
 *                       model's toolbox at all unless it is here.
 *
 * A restriction expressed ONLY via allowedTools looks locked but leaves mutating
 * tools live. This function, when a restriction is present, sets ALL THREE hard
 * controls together and coerces the permission mode:
 *
 *   tools            = narrowed set           (availability gate — real deny)
 *   disallowedTools  = forbidden set          (belt-and-suspenders)
 *   canUseTool       = hard-deny closure      (programmatic default-closed deny)
 *   permissionMode   = coerced off acceptEdits
 *
 * When NO restriction is supplied (an unrestricted interactive run), behavior is
 * unchanged: none of tools/disallowedTools/canUseTool are added, so the monotone
 * lattice is inert for callers that never opted into the restricted channel.
 */
export function buildQueryOptions(opts = {}, session = {}, cfg = {}) {
  const floor = cfg.floor || READONLY_FLOOR;
  const forbidden = cfg.forbidden || FORBIDDEN_TOOLS;
  const defaultAllow = cfg.defaultAllow || ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'];

  const queryOpts = {
    allowedTools: opts.allowedTools || defaultAllow,     // auto-approve list only
    permissionMode: opts.permissionMode || AUTO_APPROVE_MODE,
    maxTurns: opts.maxTurns || 25, // [WITHHELD — trade secret] tuned per channel
  };

  const restriction = resolveRestriction(opts, session);
  if (restriction) {
    // A restriction is present → engage all three hard controls, monotonically.
    const narrowed = assertNarrowed(narrowIntersect(restriction, floor), { floor, forbidden });
    queryOpts.tools = narrowed;                                   // availability
    queryOpts.disallowedTools = [...forbidden];                   // defensive
    queryOpts.canUseTool = makeHardDenyClosure(narrowed);         // hard deny
    queryOpts.permissionMode = coercePermissionMode(opts.permissionMode); // no auto-accept
  }
  return queryOpts;
}

/**
 * Resolve the restriction source in priority order: explicit opts.tools, else the
 * restriction stored on the session (how the upstream read-only path forwards
 * it). Returns a non-empty array when restricted, else null (unrestricted).
 *
 * CRITICAL: allowedTools is intentionally NOT a restriction source — it is only
 * the auto-approve list. Treating it as a restriction is the exact bug the
 * boundary test in boundary.test.js was written to catch.
 */
export function resolveRestriction(opts = {}, session = {}) {
  const src = Array.isArray(opts.tools) ? opts.tools
    : (Array.isArray(session.tools) ? session.tools : null);
  if (!Array.isArray(src)) return null;
  const list = src.filter(Boolean);
  return list.length ? list : null;
}

export default {
  READONLY_FLOOR,
  FORBIDDEN_TOOLS,
  narrowIntersect,
  resolveConfiguredTools,
  coercePermissionMode,
  assertNarrowed,
  makeHardDenyClosure,
  buildQueryOptions,
  resolveRestriction,
};
