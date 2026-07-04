/**
 * example.js — offline, runnable demonstration of the monotone-narrowing gate.
 * =================================================================================
 * Run:  node example.js
 *
 * No network, no credentials, no live agent SDK. A FAKE sdk.query is injected
 * that simply RECORDS the options object handed to it and returns a terminal
 * result — exactly the seam the disclosure describes for pinning boundary tests
 * to the real query object. See DEFENSIVE-PUBLICATION.md §5 (worked example).
 */

'use strict';

import {
  READONLY_FLOOR,
  buildQueryOptions,
  resolveConfiguredTools,
  assertNarrowed,
} from './core.js';

// ── An injectable FAKE agent SDK ────────────────────────────────────────
// It captures the options it was called with so we can assert on the REAL
// boundary object — not on the caller's intent.
function makeFakeSdk() {
  let captured = null;
  const sdk = {
    async *query({ prompt, options }) {
      captured = options;
      // A real availability gate would omit non-`tools` tools from the toolbox.
      // We emulate that: the model can only ever "use" a tool in options.tools
      // (or, when unrestricted, in options.allowedTools).
      const reachable = options.tools || options.allowedTools || [];
      yield { type: 'toolbox', reachable };
      yield { type: 'result', result: `handled: ${prompt}`, usage: { input_tokens: 1, output_tokens: 1 } };
    },
    _captured: () => captured,
  };
  return sdk;
}

// A tiny agent runner that mirrors the real executeWithClaudeSdk shape: it builds
// query options via the monotone-narrowing core, then hands them to sdk.query.
async function runAgent(sdk, { prompt, opts = {}, session = {} }) {
  const options = buildQueryOptions(opts, session);
  const messages = [];
  for await (const msg of sdk.query({ prompt, options })) messages.push(msg);
  return { options, messages };
}

function line(label) { console.log(`\n=== ${label} ===`); }

async function main() {
  // 1) UNRESTRICTED interactive run — the lattice is inert, defaults preserved.
  line('1. Unrestricted run (no opts.tools, no session.tools)');
  {
    const sdk = makeFakeSdk();
    const { options } = await runAgent(sdk, {
      prompt: 'refactor this module',
      opts: { allowedTools: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'], permissionMode: 'acceptEdits' },
    });
    console.log('tools (availability gate):', options.tools);             // undefined
    console.log('canUseTool present?      :', typeof options.canUseTool); // undefined
    console.log('permissionMode           :', options.permissionMode);    // acceptEdits
    console.log('reachable toolbox        :', sdk._captured().tools || options.allowedTools);
  }

  // 2) RESTRICTED run via opts.tools — three hard controls engage together.
  line('2. Restricted run (opts.tools = Read,Glob,Grep)');
  {
    const sdk = makeFakeSdk();
    const { options } = await runAgent(sdk, {
      prompt: 'show git status',
      opts: { tools: ['Read', 'Glob', 'Grep'], allowedTools: ['Read', 'Glob', 'Grep'], permissionMode: 'acceptEdits' },
    });
    console.log('tools (availability gate):', options.tools);
    console.log('disallowedTools has Bash?:', options.disallowedTools.includes('Bash'));
    console.log('canUseTool present?      :', typeof options.canUseTool);
    console.log('permissionMode coerced   :', options.permissionMode, '(never acceptEdits)');
    // The hard deny closure denies a mutating tool even if asked at call time:
    console.log('canUseTool(Bash)         :', await options.canUseTool('Bash', {}));
    console.log('canUseTool(Read)         :', await options.canUseTool('Read', { path: '/x' }));
  }

  // 3) The RESTRICTION lives on the SESSION (opts.tools absent) — still enforced.
  line('3. Restriction stored on session (opts.tools absent)');
  {
    const sdk = makeFakeSdk();
    const { options } = await runAgent(sdk, {
      prompt: 'read a file',
      session: { tools: ['Read', 'Glob', 'Grep'] },
      opts: { permissionMode: 'default' },
    });
    console.log('tools (availability gate):', options.tools);
    console.log('canUseTool present?      :', typeof options.canUseTool);
  }

  // 4) MISCONFIGURATION attempts — each can only NARROW, never re-arm.
  line('4. Misconfiguration attempts (monotone narrowing holds)');
  {
    // 4a) Operator asks for a mutating tool via config — intersection drops it.
    console.log('config "Read,Bash,Write" ->', resolveConfiguredTools('Read,Bash,Write'));   // [ 'Read' ]
    // 4b) Operator asks for ONLY mutating tools — intersection empty → floor.
    console.log('config "Bash,Write"      ->', resolveConfiguredTools('Bash,Write'));         // full floor
    // 4c) Operator asks for nothing — floor, not an open gate.
    console.log('config "" (unset)        ->', resolveConfiguredTools(''));                    // full floor
    // 4d) A set carrying a forbidden tool trips the fail-closed assertion.
    try { assertNarrowed(['Read', 'Bash']); }
    catch (e) { console.log('assertNarrowed([Read,Bash]) threw:', e.message); }               // forbidden-tool:Bash
    // 4e) An empty set is a FAILURE, not "allow everything".
    try { assertNarrowed([]); }
    catch (e) { console.log('assertNarrowed([]) threw     :', e.message); }                    // empty-toolset
  }

  line('Floor is frozen (immutable)');
  console.log('Object.isFrozen(READONLY_FLOOR):', Object.isFrozen(READONLY_FLOOR));
  try { READONLY_FLOOR.push('Bash'); } catch (e) { console.log('push(Bash) rejected:', e.message); }
  console.log('floor after tamper attempt     :', READONLY_FLOOR);

  console.log('\nAll demonstrations completed — no mutating tool was ever reachable on a restricted run.');
}

main().catch((e) => { console.error(e); process.exit(1); });
