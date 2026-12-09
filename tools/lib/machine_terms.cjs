/* machine_terms.cjs: the privacy rules only the machine running a scan can know, read at run time and never printed: the
   current user's name inside a path, this machine's host name, and on macOS its ComputerName ("X's MacBook Pro") and
   Bonjour LocalHostName ("Xs-MacBook-Pro"). tools/scan_secrets.mjs applies them with its own rules, so npm run scan, the
   pre-commit hook and the pre-push history scan (tools/scan_history.mjs) all run them; tests/repo/r_privacy.js too.

   A user name matches only inside a path ('/name/', a backslash on each side, '~name'): a bare word would fire on ordinary
   code when the name is a common word. A name too short or too generic to search for (COMMON) gives no rule and a skip
   instead. Other machines' names, a tailnet name and private folders go in the owner's local list (private_terms.cjs).

   const M = require('./machine_terms.cjs');
   M.load()           -> { rules: [[name, RegExp]], skips: [[rule, why]] } for this machine
   M.compile(facts)   -> the same for given facts: { user, host, macNames: [['ComputerName' | 'LocalHostName', value]], platform }
   Rule names: 'user-name-path', 'host-name', 'computer-name', 'local-host-name'. Nothing here prints a value. */
'use strict';
const os = require('os');
const { execFileSync } = require('child_process');

const COMMON = /^(mac|macbook|imac|pc|desktop|laptop|localhost|runner|ubuntu|linux|host|computer|server|workstation|admin|user|root|node|test|dev|build|ci)$/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* "Dan's Mac" ~ "Dans-Mac" ~ "Dan's%20Mac" */
const nameRe = (v) => v.split(/[\s_-]+/).filter(Boolean).map(esc).join('(?:[\\s_-]|%20)*');

function compile(facts) {
  const rules = [], skips = [];
  const user = String(facts.user || ''), host = String(facts.host || '').replace(/\.(local|lan|home|localdomain)$/i, '');
  if (user.length >= 2 && !COMMON.test(user)) rules.push(['user-name-path', new RegExp('(?:[/\\\\]' + esc(user) + '[/\\\\]|~' + esc(user) + '(?![A-Za-z0-9_.-]))')]);
  else skips.push(['user-name-path', 'no usable user name on this machine']);
  if (host.length >= 5 && !COMMON.test(host)) rules.push(['host-name', new RegExp('\\b' + esc(host) + '\\b', 'i')]);
  else skips.push(['host-name', 'this host name is too generic to search for']);
  for (const [k, v] of facts.macNames || []) {
    const rule = k === 'ComputerName' ? 'computer-name' : 'local-host-name';
    const loose = v.replace(/['’]/g, ''), bare = loose.replace(/[\s_-]/g, '');
    if (bare.length >= 5 && !COMMON.test(bare)) rules.push([rule, new RegExp('\\b(?:' + nameRe(v) + '|' + nameRe(loose) + ')\\b', 'i')]);
    else skips.push([rule, 'too generic to search for']);
  }
  if (facts.platform === 'darwin' && !(facts.macNames || []).length) skips.push(['computer-name and local-host-name', 'scutil returned nothing']);
  return { rules, skips };
}

function facts() {
  let user = '';
  try { user = String(os.userInfo().username || ''); } catch (e) { user = ''; }
  const macNames = [];
  if (process.platform === 'darwin') for (const k of ['ComputerName', 'LocalHostName']) {
    try { const v = execFileSync('scutil', ['--get', k], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (v) macNames.push([k, v]); } catch (e) { /* not set */ }
  }
  return { user, host: String(os.hostname() || ''), macNames, platform: process.platform };
}

function load() { return compile(facts()); }

module.exports = { load, compile, COMMON };
