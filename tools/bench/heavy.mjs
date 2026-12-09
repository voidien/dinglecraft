/* heavy.mjs: what every heavy browser tool under tools/bench/ shares. One heavy job per machine (the lock tools/verify.sh
   takes), its cleanup on exit or a signal, and --launch: your own Chrome (tools/qa/chrome.sh, binary from $CHROME) on a port
   and the no-store game server on port+100.
     const job = heavy('soak');            // exits 2 if another heavy job holds the lock
     await job.launch(port, server);       // only with --launch; a 4th argument adds env for chrome.sh (DC_GL, DC_HEADED)
   Children started by launch() are stopped and the lock released when the process ends. */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { REPO } from '../qa/lib/cdp.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function heavy(tool) {
  const common = execFileSync('git', ['-C', REPO, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
  const LOCK = path.resolve(REPO, common, 'dinglecraft-verify.lock');
  try { fs.mkdirSync(LOCK); } catch (e) {
    let pid = 0; try { pid = +fs.readFileSync(path.join(LOCK, 'pid'), 'utf8'); } catch (e2) {}
    let alive = false; try { if (pid) { process.kill(pid, 0); alive = true; } } catch (e3) {}
    if (alive) { console.error(`${tool}: another heavy job is running (pid ${pid}); one heavy job per machine`); process.exit(2); }
    fs.rmSync(LOCK, { recursive: true, force: true }); fs.mkdirSync(LOCK);
  }
  fs.writeFileSync(path.join(LOCK, 'pid'), String(process.pid));
  const kids = [];
  const cleanup = () => { for (const k of kids) { try { process.kill(k, 'SIGTERM'); } catch (e) {} } try { fs.rmSync(LOCK, { recursive: true, force: true }); } catch (e) {} };
  process.on('exit', cleanup); for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { cleanup(); process.exit(130); });
  async function launch(port, server, profile, env) {
    const prof = path.resolve(profile || path.join(REPO, 'out', 'qa', 'chrome_' + port));
    kids.push(+execFileSync(path.join(REPO, 'tools', 'qa', 'chrome.sh'), [String(port), prof], { encoding: 'utf8', env: Object.assign({}, process.env, env || {}) }).trim());
    const srv = spawn(process.execPath, [path.join(REPO, 'scripts', 'serve.mjs'), '--port', String(server)], { cwd: REPO, stdio: 'ignore' });
    kids.push(srv.pid);
    for (let i = 0; i < 50; i++) { try { if (await fetch(`http://127.0.0.1:${server}/`)) break; } catch (e) {} await sleep(100); }
  }
  return { launch, kids };
}
