// r_names: no two top-level functions in the game share a name.
// node tests/repo/r_names.js
// The game is one classic script, so a second top-level function with a name already in use silently replaces the
// first, wherever it sits in src/ORDER.txt: no error, no warning, and the first one's callers run the wrong code
// (CLAUDE.md section 4). This suite joins src/ in ORDER.txt order, as the build does, finds every function declared at
// the top level with a small tokenizer (strings, templates, comments and regex literals are skipped, so a brace in
// them does not count), and fails on a name declared twice, or declared both as a function and with var, let, const
// or class. Functions inside the cast loaders' wrappers are local to them and do not count. Reads only repo files;
// last line "N passed, M failed".
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../lib/paths.js');

let pass = 0, fail = 0;
function ok(n, c) { if (c) pass++; else { fail++; console.log('FAIL ' + n); } return !!c; }

// scan(s): a small JS tokenizer that tracks brace depth through strings, templates, comments and regex literals,
// and lists the function declarations and var/let/const names at depth 0. Returns {fns, vars, depth, bad}.
const KW_BEFORE_RE = new Set(['return','typeof','instanceof','in','of','new','delete','void','throw','case','do','else','yield','await']);
const NOT_DECL = new Set(['=','(',',',':','?','!','&','|','+','-','*','/','%','<','>','^','~','.','[']);
function scan(s, marks) {
  const fns=[],vars=[],at=[];let depth=0,bad=null,i=0,line=1,mi=0;const n=s.length;marks=marks||[];
  let prev='';
  const stack=[];
  const idStart=c=>/[A-Za-z_$]/.test(c), idPart=c=>/[\w$]/.test(c);
  function regexAllowed(){ if(prev==='')return true; if(prev==='v'||prev===')'||prev===']'||prev==='}')return false;
    if(/^[A-Za-z_$]/.test(prev))return KW_BEFORE_RE.has(prev); return true; }
  function skipTemplate(){
    while(i<n){const c=s[i];
      if(c==='\\'){i+=2;continue;}
      if(c==='\n')line++;
      if(c==='`'){i++;return;}
      if(c==='$'&&s[i+1]==='{'){i+=2;stack.push('${');return;}
      i++;}
    bad=bad||'unterminated template';}
  while(i<n){while(mi<marks.length&&marks[mi]<=i){at.push(depth);mi++;}const c=s[i];
    if(c==='\n'){line++;i++;continue;}
    if(c===' '||c==='\t'||c==='\r'){i++;continue;}
    if(c==='/'&&s[i+1]==='/'){while(i<n&&s[i]!=='\n')i++;continue;}
    if(c==='/'&&s[i+1]==='*'){const e=s.indexOf('*/',i+2);const end=e<0?n:e+2;line+=(s.slice(i,end).match(/\n/g)||[]).length;i=end;continue;}
    if(c==='"'||c==="'"){i++;while(i<n&&s[i]!==c){if(s[i]==='\\')i++;else if(s[i]==='\n')bad=bad||'newline in a string at line '+line;i++;}i++;prev='v';continue;}
    if(c==='`'){i++;skipTemplate();prev='v';continue;}
    if(c==='/'&&regexAllowed()){i++;let cls=false;while(i<n){const d=s[i];if(d==='\\'){i+=2;continue;}if(d==='\n'){bad=bad||'newline in a regex at line '+line;break;}if(cls){if(d===']')cls=false;}else if(d==='[')cls=true;else if(d==='/')break;i++;}i++;while(i<n&&idPart(s[i]))i++;prev='v';continue;}
    if(idStart(c)){let j=i;while(j<n&&idPart(s[j]))j++;const w=s.slice(i,j);
      if(depth===0&&!NOT_DECL.has(prev)&&!(prev==='return'||prev==='typeof'||prev==='new'||prev==='export'||prev==='default')){
        if(w==='function'){let k=j;while(/\s/.test(s[k]||''))k++;if(s[k]==='*'){k++;while(/\s/.test(s[k]||''))k++;}
          let m=k;while(m<n&&idPart(s[m]))m++;if(m>k)fns.push({name:s.slice(k,m),line});}
        if(w==='var'||w==='let'||w==='const'||w==='class'){let k=j;while(/\s/.test(s[k]||''))k++;let m=k;while(m<n&&idPart(s[m]))m++;if(m>k)vars.push({name:s.slice(k,m),line,kind:w});}
      }
      prev=w;i=j;continue;}
    if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(s[i+1]||''))){while(i<n&&/[\w.]/.test(s[i]))i++;prev='v';continue;}
    if(c==='{'){depth++;stack.push('{');prev='{';i++;continue;}
    if(c==='}'){const t=stack.pop();if(t==='${'){i++;skipTemplate();prev='v';continue;}depth--;if(depth<0)bad=bad||'a stray } at line '+line;prev='}';i++;continue;}
    prev=c;i++;}
  if(stack.length)bad=bad||'unclosed {';
  return {fns,vars,depth,bad,at};
}

const names = (src) => scan(src).fns.map((f) => f.name).join(',');

// the tokenizer, on small inputs
ok('finds a top-level function', names('function a(){}\n') === 'a');
ok('finds an async function and a generator', names('async function a(){}\nfunction* b(){}\n') === 'a,b');
ok('reports the same name twice', names('function a(){}\nfunction a(){return 1}\n') === 'a,a');
ok('skips a function inside another', names('function a(){function b(){}}\n') === 'a');
ok('skips a function expression', names('const f=function g(){};x(function h(){});\n') === '');
ok('skips a method in an object literal', names('const o={m:function(){},n(){}};function c(){}\n') === 'c');
ok('skips a function in a comment', names('// function z(){}\n/* function y(){} */function c(){}\n') === 'c');
ok('a brace in a string does not count', names("var s='{',t=" + '"}{";' + 'function c(){}\n') === 'c');
ok('a brace in a template does not count', names('var s=' + '\x60{$' + '{"}"}{\x60;function c(){}\n') === 'c');
ok('a brace in a nested template does not count', names('var s=\x60a$' + '{\x60{$' + '{1}\x60}b\x60;function c(){}\n') === 'c');
ok('a brace in a regex does not count', names('var r=/[{]/g,q=x.replace(/}/,1);function c(){}\n') === 'c');
ok('a division is not a regex', names('var d=a/b/c;function c(){}\nvar e=(1)/2;function f(){}\n') === 'c,f');
ok('a regex after return is a regex', names('function a(){return /}/.test(s)}function b(){}\n') === 'a,b');
ok('an unclosed brace is reported', scan('function a(){\n').bad === 'unclosed {');
ok('a stray brace is reported', /stray/.test(scan('}\n').bad || ''));
ok('finds var, let, const and class names', scan('var a=1;let b;const c=2;class D{}\n').vars.map((v) => v.name).join(',') === 'a,b,c,D');

// the game
const order = fs.readFileSync(path.join(P.SRC.root, 'ORDER.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
let all = '';
const files = [];
for (const f of order) {
  files.push({ f, off: all.length, line: all.split('\n').length });
  all += fs.readFileSync(path.join(P.SRC.root, f), 'utf8');
  if (!all.endsWith('\n')) all += '\n';
}
const r = scan(all, files.map((x) => x.off));
ok('the joined source tokenizes cleanly (' + order.length + ' files)', !r.bad && r.depth === 0);
if (r.bad) console.log('  ' + r.bad);
const where = (line) => { let k = 0; for (let j = 0; j < files.length; j++) if (files[j].line <= line) k = j; return files[k].f + ':' + (line - files[k].line + 1); };
ok('finds the top-level functions (' + r.fns.length + ')', r.fns.length > 2000 && r.fns.some((x) => x.name === 'frame') && r.fns.some((x) => x.name === 'snapshot'));

// cross-check against a plain line match: in every file that starts at the top level, each function declared at the
// start of a line is one the tokenizer found
const found = new Set(r.fns.map((x) => x.name));
const missed = [];
files.forEach((x, k) => {
  if (r.at[k] !== 0) return;
  const s = fs.readFileSync(path.join(P.SRC.root, x.f), 'utf8');
  for (const m of s.matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) if (!found.has(m[1])) missed.push(x.f + ' ' + m[1]);
});
ok('every function declared at the start of a line in a top-level file is found' + (missed.length ? ': ' + missed.slice(0, 5).join(', ') : ''), missed.length === 0);
ok('the cast loaders wrap their files (some files start inside a wrapper)', r.at.some((d) => d > 0));

const fnAt = new Map();
for (const x of r.fns) { if (!fnAt.has(x.name)) fnAt.set(x.name, []); fnAt.get(x.name).push(where(x.line)); }
const dups = [...fnAt].filter(([, v]) => v.length > 1);
for (const [k, v] of dups) console.log('  ' + k + ': ' + v.join(', '));
ok('no top-level function name is declared twice (' + dups.length + ' found)', dups.length === 0);
const both = r.vars.filter((v) => fnAt.has(v.name));
for (const v of both) console.log('  ' + v.name + ': function at ' + fnAt.get(v.name)[0] + ', ' + v.kind + ' at ' + where(v.line));
ok('no top-level function shares its name with a var, let, const or class (' + both.length + ' found)', both.length === 0);

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
