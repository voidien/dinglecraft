/* e_soak.js (core group): the browser soak's leak check, headless, in the gate. tools/bench/soak.mjs finds leaks in a real
   browser, but only when someone runs it; this suite runs the same kinds of rounds on the stub THREE and fails when anything
   a round makes stays alive (docs/progress/soak.md). Every geometry, material and texture made during the rounds is tracked
   until its dispose(), with the place it was made (three stack frames), so a failure names what grew.
   A round: 30 mobs of six kinds (zombie, pig, cow, sheep, spider, skeleton) spawned and killed (XP orbs, drops, Guilt Ghosts), a Puppet Purgatory visit, a Nether and
   an Aether round trip, a save and reload; then every drop, orb and ghost is aged out, as their lifetimes would. Two
   warm-up rounds build what is made once (shared orb geometry, a Purgatory door tag); after them the live geometries,
   materials, textures and entities are the same after every round, and the scene's nodes stay within 2. Chunk geometry
   (applyMesh) is left out of the count, and chunk meshes out of the nodes: how many chunks are loaded depends on the real
   clock. After each Nether and Aether trip, no empty chunkEdits entry is left for a chunk that is not loaded. Seen to
   fail on the leaks it was built after: one orb geometry per XP orb, mob bodies never freed, and an empty edit map kept
   for every chunk ever made. */
'use strict';
const P=require('../lib/paths.js');
require(P.STUBS);
const LIVE=new Set(),DISPOSED=new WeakSet(),KIND=new WeakMap(),WHERE=new WeakMap(),CHUNK=new WeakSet();let TAG=false;
for(const k of Object.keys(THREE)){const C=THREE[k];const kind=/Geometry$/.test(k)?'geo':/Material$/.test(k)?'mat':/Texture$/.test(k)?'tex':null;
  if(!kind||typeof C!=='function')continue;
  THREE[k]={[k]:class extends C{constructor(...a){super(...a);KIND.set(this,kind);if(!TAG)return;const st=new Error().stack;
      if(kind==='geo'&&/\bapplyMesh\b/.test(st)){CHUNK.add(this);return;}
      LIVE.add(this);WHERE.set(this,k+' from '+st.split('\n').slice(2,5).map(s=>s.trim().replace(/^at /,'').split(' (')[0]).join(' < '));}
    dispose(){DISPOSED.add(this);LIVE.delete(this);if(super.dispose)super.dispose();}}}[k];}
const boot=require('../lib/pg_boot.js'),{ok}=boot;
const V=boot({seed:7});
const sc=require('../lib/hr_boot.js').scene();
const step=boot.stepper(500000);
/* a drop's icon material and its texture are made once per item id and cached for every later drop (ICONTEX): shared, so not
   counted. Which item first drops in a round depends on the loot rolls, which shift with the real clock (e_mobfree's flake). */
const iconCache=()=>{const s=new Set(),IC=V.crCore().ICONTEX;for(const id in IC){const m=IC[id];if(!m)continue;s.add(m);if(m.map)s.add(m.map);}return s;};
const live=k=>{const ic=iconCache();return [...LIVE].filter(o=>KIND.get(o)===k&&!ic.has(o)).length;};
const sites=k=>{const c=new Map(),ic=iconCache();for(const o of LIVE){if(KIND.get(o)!==k||ic.has(o))continue;const w=WHERE.get(o);c.set(w,(c.get(w)||0)+1);}return c;};
const grew=(a,b)=>{const out=[];for(const [w,n] of b)if(n>(a.get(w)||0))out.push('+'+(n-(a.get(w)||0))+' '+w);return out.slice(0,4).join('; ');};
const KINDS=['zombie','pig','cow','sheep','spider','skel'];

boot.run(async()=>{
  boot.world(V,'soak','1337',step);V.GR.dayCycle=false;V.GR.ghosts=true;V.setTime(0.3);step(160);
  const kinds=KINDS.filter(k=>V.MOBT[k]);
  ok('the six mob kinds exist ('+kinds.join(',')+')',kinds.length===KINDS.length);
  const ROUNDS=5,WARM=2,rows=[],did={xp:[],killed:[],pg:[],dims:[],save:[],stray:[]};let base=null;
  /* chunkEdits entries with no edits for a chunk not loaded: each chunk made one, and kept it after it was gone */
  const strayEdits=()=>{let n=0;for(const [k,m] of V.chunkEdits())if(!m.size&&!V.chunks.has(k))n++;return n;};
  for(let r=0;r<ROUNDS;r++){
    TAG=true;
    /* mobs: 30 around Dan, killed */
    {const P=V.P,mine=[];
      for(let k=0;k<30;k++){const a=k/30*Math.PI*2,d=5+(k%4)*2,n=V.entities.length;
        V.spawnMob(kinds[k%kinds.length],P.x+Math.cos(a)*d,P.y+1,P.z+Math.sin(a)*d);if(V.entities.length>n)mine.push(V.entities[V.entities.length-1]);}
      step(20);for(const e of mine)if(!e.dead){e.hurtT=0;V.hurtMob(e,99999,0,0);}
      did.xp.push(V.entities.filter(e=>e.t==='xp'&&!e.dead).length);did.killed.push(mine.length===30&&mine.every(e=>e.dead));step(40);}
    /* a Purgatory visit */
    {const a=V.mpEnterNow()===true;step(80);const b=V.mpExitNow()===true;V.GR.mobSpawn=false;step(120);did.pg.push(a&&b&&V.getDim()==='over');}
    /* the Nether and the Aether, there and back */
    {const seen=[];V.travelNether();step(60);seen.push(V.getDim());V.travelNether();step(60);seen.push(V.getDim());
      V.travelAether();step(60);seen.push(V.getDim());V.travelAether();step(60);seen.push(V.getDim());did.dims.push(seen.join(','));
      did.stray.push(strayEdits());}
    /* a save and reload */
    {const s=V.snapshot('soak');const n=JSON.stringify(s).length;V.applySave(JSON.parse(JSON.stringify(s)));V.GR.mobSpawn=false;V.GR.ghosts=true;step(60);
      did.save.push(n>1000&&V.getDim()==='over');}
    /* lifetimes run out: drops 300 s, orbs 120 s, ghosts 60 s */
    for(const e of V.entities){if(e.t==='drop'||e.t==='xp')e.age=1e9;if(e.t==='ghost')e.life=0.001;}
    step(5);TAG=false;
    let nodes=0;sc.traverse(o=>{if(!(o.geometry&&CHUNK.has(o.geometry)))nodes++;});
    rows.push({geo:live('geo'),mat:live('mat'),tex:live('tex'),ents:V.entities.length,nodes});
    if(r===WARM)base={geo:sites('geo'),mat:sites('mat'),tex:sites('tex')};
  }
  ok('every round killed its 30 mobs',did.killed.every(Boolean));
  ok('every round\'s kills dropped XP orbs (orbs: '+did.xp.join(',')+')',did.xp.every(n=>n>=10));
  ok('every round entered Puppet Purgatory and came back',did.pg.every(Boolean));
  ok('every round went to the Nether and the Aether and back ('+did.dims[0]+')',did.dims.every(s=>s==='nether,over,aether,over'));
  ok('every round saved and reloaded',did.save.every(Boolean));
  ok('no empty chunkEdits entry outlives its chunk (after each trip: '+did.stray.join(',')+')',did.stray.every(n=>n===0));
  const after=rows.slice(WARM),show=k=>rows.map(x=>x[k]).join(',');
  const flat=k=>after.every(x=>x[k]===after[0][k]);
  ok('no geometry stays behind a round (live after each: '+show('geo')+')'+(flat('geo')?'':'; grew: '+grew(base.geo,sites('geo'))),flat('geo'));
  ok('no material stays behind a round (live after each: '+show('mat')+')'+(flat('mat')?'':'; grew: '+grew(base.mat,sites('mat'))),flat('mat'));
  ok('no texture stays behind a round (live after each: '+show('tex')+')'+(flat('tex')?'':'; grew: '+grew(base.tex,sites('tex'))),flat('tex'));
  ok('the entities are back to the same count after every round (after each: '+show('ents')+')',flat('ents'));
  ok('the scene\'s nodes outside the chunks stay within 2 (after each: '+show('nodes')+')',Math.max(...after.map(x=>x.nodes))-after[0].nodes<=2&&Math.min(...after.map(x=>x.nodes))>=after[0].nodes-2);
});
