/**
 * boundary.test.js — boundary tests pinned to the ACTUAL sdk.query options.
 * =================================================================================
 * Run:  node --test boundary.test.js
 *
 * WHY THIS FILE MATTERS (the disclosure's Layer 4): a prior test asserted on
 * `allowedTools` — the auto-APPROVE list — which looked locked while `Bash`,
 * `Write`, and `Edit` were still AVAILABLE to the model. These tests assert at
 * the REAL boundary: the options object actually handed to sdk.query. The
 * restriction must surface as `tools` (availability gate) + `disallowedTools` +
 * a hard `canUseTool` deny, with `permissionMode` never left at `acceptEdits`.
 *
 * A fake SDK is injected via the runner seam — no live SDK, no network, no LLM.
 */

'use strict';

import { describe, it } from 'node:test';
import assert from 'node:assert';

import {
  READONLY_FLOOR,
  buildQueryOptions,
  resolveRestriction,
  makeHardDenyClosure,
  narrowIntersect,
  assertNarrowed,
} from './core.js';

const READONLY = ['Read', 'Glob', 'Grep'];

// Emulate the SDK boundary: capture the options object handed to query().
function stubSdk() {
  let captured = null;
  const sdk = {
    async *query({ options }) {
      captured = options;
      yield { type: 'result', result: 'ok', usage: { input_tokens: 1, output_tokens: 1 } };
    },
    captured: () => captured,
  };
  return sdk;
}

async function drive(sdk, opts, session) {
  const options = buildQueryOptions(opts, session);
  // eslint-disable-next-line no-unused-vars
  for await (const _ of sdk.query({ prompt: 'x', options })) { /* consume */ }
  return options;
}

describe('restricted path reaches the boundary with a REAL deny', () => {
  it('sets tools + disallowedTools + canUseTool and coerces permissionMode', async () => {
    const sdk = stubSdk();
    const opts = await drive(sdk, { tools: READONLY, allowedTools: READONLY, permissionMode: 'acceptEdits' }, {});
    assert.deepStrictEqual([...opts.tools].sort(), ['Glob', 'Grep', 'Read']);
    for (const f of ['Bash', 'Write', 'Edit', 'NotebookEdit']) {
      assert.ok(opts.disallowedTools.includes(f), `${f} must be in disallowedTools`);
    }
    assert.strictEqual(typeof opts.canUseTool, 'function');
    assert.notStrictEqual(opts.permissionMode, 'acceptEdits');
  });

  it('honours a restriction stored on the SESSION when opts.tools is absent', async () => {
    const sdk = stubSdk();
    const opts = await drive(sdk, { permissionMode: 'default' }, { tools: READONLY });
    assert.deepStrictEqual([...opts.tools].sort(), ['Glob', 'Grep', 'Read']);
    assert.strictEqual(typeof opts.canUseTool, 'function');
  });
});

describe('canUseTool is a hard programmatic deny', () => {
  it('denies mutating/shell tools, allows only the floor', async () => {
    const canUse = makeHardDenyClosure(READONLY);
    for (const bad of ['Bash', 'Write', 'Edit', 'NotebookEdit', 'MultiEdit']) {
      const r = await canUse(bad, { any: 'input' });
      assert.strictEqual(r.behavior, 'deny', `${bad} must be denied`);
    }
    for (const good of READONLY) {
      const input = { path: '/x' };
      const r = await canUse(good, input);
      assert.strictEqual(r.behavior, 'allow', `${good} must be allowed`);
      assert.strictEqual(r.updatedInput, input);
    }
  });
});

describe('non-restricted callers are UNAFFECTED (no regression)', () => {
  it('an unrestricted call gets NO tools/disallowedTools/canUseTool', async () => {
    const sdk = stubSdk();
    const opts = await drive(sdk, {
      allowedTools: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'],
      permissionMode: 'acceptEdits', maxTurns: 25,
    }, {});
    assert.strictEqual(opts.tools, undefined);
    assert.strictEqual(opts.disallowedTools, undefined);
    assert.strictEqual(opts.canUseTool, undefined);
    assert.ok(opts.allowedTools.includes('Bash'));
    assert.strictEqual(opts.permissionMode, 'acceptEdits');
  });

  it('treats an empty tools array as unrestricted', () => {
    const opts = buildQueryOptions({ tools: [] }, { tools: [] });
    assert.strictEqual(opts.tools, undefined);
    assert.strictEqual(opts.canUseTool, undefined);
  });
});

describe('monotone narrowing invariants', () => {
  it('resolveRestriction: opts.tools wins, then session.tools, else null', () => {
    assert.deepStrictEqual(resolveRestriction({ tools: ['Read'] }, { tools: ['Bash'] }), ['Read']);
    assert.deepStrictEqual(resolveRestriction({}, { tools: ['Grep'] }), ['Grep']);
    assert.strictEqual(resolveRestriction({}, {}), null);
  });

  it('narrowIntersect can only remove from the floor', () => {
    assert.deepStrictEqual(narrowIntersect(['Read', 'Bash', 'Write']), ['Read']);
    assert.deepStrictEqual(narrowIntersect(['Bash', 'Write']).sort(), ['Glob', 'Grep', 'Read']); // empty ∩ → floor
    assert.deepStrictEqual(narrowIntersect([]).sort(), ['Glob', 'Grep', 'Read']);
  });

  it('assertNarrowed fails closed on empty or forbidden sets', () => {
    assert.throws(() => assertNarrowed([]), /empty-toolset/);
    assert.throws(() => assertNarrowed(['Read', 'Bash']), /forbidden-tool:Bash/);
    assert.deepStrictEqual(assertNarrowed(['Read', 'Grep']), ['Read', 'Grep']);
  });

  it('the floor is frozen (cannot be widened at runtime)', () => {
    assert.ok(Object.isFrozen(READONLY_FLOOR));
    assert.throws(() => { READONLY_FLOOR.push('Bash'); });
  });
});
