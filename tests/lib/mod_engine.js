// mod_engine.js: a small stand-in for Claude Code's mod engine, so a suite can run a mod's real register.ts in node.
// loadRegister(tsFile, links) strips the TypeScript types (node's module.stripTypeScriptTypes), points the relative imports
// at real files and imports the module from a data: URL: nothing is written. It returns null when this Node cannot strip.
// makeEngine(opts) gives on() to hand to register(), and fire() to send an event through the hooks, in the order they
// were added, each with ($, e, next). The $ it passes has only what a fake can answer: process.run (from opts.run),
// store, clock, fs.read (opts.files), session.cwd, env.get, ui.log and command.register. Any other member of $ throws,
// so a mod that starts using a new engine call fails its suite here instead of passing by accident.
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { pathToFileURL } = require('url');

async function loadRegister(tsFile, links = {}) {
  const strip = Module.stripTypeScriptTypes;
  if (typeof strip !== 'function') return null;
  const js = strip(fs.readFileSync(tsFile, 'utf8')).replace(/\bfrom '(\.{1,2}\/[^']+)'/g, (m, rel) => {
    const abs = links[rel] || path.join(path.dirname(tsFile), rel);
    return "from '" + pathToFileURL(abs).href + "'";
  });
  const mod = await import('data:text/javascript,' + encodeURIComponent(js));
  return mod.register;
}

// A $ whose unknown members throw: strict({a: {b: f}}).a.c throws 'fake engine has no $.a.c'.
function strict(obj, name = '$') {
  return new Proxy(obj, {
    get(t, k) {
      if (typeof k === 'symbol' || k === 'then') return t[k];
      if (!(k in t)) throw new Error('fake engine has no ' + name + '.' + String(k));
      const v = t[k];
      return v && typeof v === 'object' && !Array.isArray(v) ? strict(v, name + '.' + String(k)) : v;
    },
  });
}

// opts: cwd, env {}, files {path: text}, now (ms), run(argv, opts) -> {exitCode, stdout} (or undefined: the call throws).
function makeEngine(opts = {}) {
  const hooks = [];
  const st = {
    now: opts.now ?? 1_700_000_000_000, cwd: opts.cwd ?? '/r', env: { ...(opts.env || {}) }, files: { ...(opts.files || {}) },
    store: new Map(), logs: [], commands: [], runs: [], errors: [],
  };
  const $ = strict({
    process: {
      run: async (argv, o) => {
        st.runs.push(argv.join(' '));
        const r = opts.run ? opts.run(argv, o) : undefined;
        if (!r) throw new Error('fake engine: no answer for ' + argv.join(' '));
        return { exitCode: r.exitCode ?? 0, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
      },
    },
    store: {
      get: async (k) => st.store.get(k),
      set: async (k, v) => { st.store.set(k, v); },
      delete: async (k) => { st.store.delete(k); },
    },
    clock: { now: async () => st.now },
    fs: { read: async (p) => { if (Object.prototype.hasOwnProperty.call(st.files, p)) return st.files[p]; throw new Error('ENOENT ' + p); } },
    session: { cwd: async () => st.cwd },
    env: { get: async (k) => st.env[k] },
    ui: { log: (s) => { st.logs.push(String(s)); } },
    command: { register: async (c) => { st.commands.push(c); } },
  });

  // on(event, [filter], handler): returns {catch(handler)}, the handler that runs when this one throws.
  function on(event, a, b) {
    const h = { event, filter: typeof a === 'function' ? {} : (a || {}), fn: typeof a === 'function' ? a : b, onError: null };
    hooks.push(h);
    const chain = { catch(f) { h.onError = f; return chain; } };
    return chain;
  }

  // fire(event, e, tool): runs the matching hooks; tool(e) stands for the call itself (default: {output: 'ran'}).
  // Resolves {result, ran}: what the hooks returned and whether the call itself ran.
  async function fire(event, e, tool) {
    const chain = hooks.filter((h) => h.event === event && Object.entries(h.filter).every(([k, v]) => e[k] === v));
    let ran = false;
    const step = async (i, ev) => {
      if (i >= chain.length) { ran = true; return tool ? tool(ev) : { output: 'ran' }; }
      const h = chain[i];
      const next = (ev2) => step(i + 1, ev2 === undefined ? ev : ev2);
      try { return await h.fn($, ev, next); } catch (err) {
        st.errors.push(err);
        if (!h.onError) throw err;
        return h.onError($, ev, next);
      }
    };
    const result = await step(0, e);
    return { result, ran };
  }

  return { on, fire, st, hooks };
}

module.exports = { loadRegister, makeEngine };
