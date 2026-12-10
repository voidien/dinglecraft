/* e_mobfree.js (core group): a dead mob gives back the GPU memory its body held. Every OG mob body is boxes: new geometries,
   materials and face textures per mob. They were only taken out of the scene, never disposed, so each kill of ordinary play
   left them in three.js's memory (the soak, docs/progress/soak.md: about 85 geometries and 10 textures per 30 mobs).
   removeEnt now disposes what the body owns (entOwn lists it when the body is built). Checked here on the stub THREE,
   counted: every geometry, material and texture made while mobs spawn is tracked until its dispose().
   Covers: three rounds of 30 mobs of every OG body kind, killed (hurtMob) or removed (despawn, a world reload), leave
   nothing alive; the kegs' shared camo texture is never disposed; a snake's grown segments go too; a mob's ghost frees its
   own body; XP orbs share one geometry and material (one each per orb stayed alive before); what another system hangs
   on a mob stays; Purgatory bodies (shared rigs) are not listed; Hyperreal: the OG
   body stashed under a live swap and the OG body a mob born in Hyperreal gets are freed too; the twin (an undocumented event)
   frees its boxes when it goes, by time or on a new world. */
'use strict';
const P=require('../lib/paths.js');
require(P.STUBS);require('../lib/stubs_C.js');
/* ---- count live objects: subclasses of every geometry, material and texture class that track dispose() ---- */
const LIVE=new Set(),DISPOSED=new Set(),KIND=new Map();let TAG=false;
for(const k of Object.keys(THREE)){const C=THREE[k];const kind=/Geometry$/.test(k)?'geo':/Material$/.test(k)?'mat':/Texture$/.test(k)?'tex':null;
  if(!kind||typeof C!=='function')continue;
  THREE[k]={[k]:class extends C{constructor(...a){super(...a);KIND.set(this,kind);if(TAG)LIVE.add(this);}
    dispose(){DISPOSED.add(this);LIVE.delete(this);if(super.dispose)super.dispose();}}}[k];}
const boot=require('../lib/hr_boot.js'),{ok}=boot;
const V=boot({stubs:['C'],models:'fake',seed:7});
const step=boot.stepper(500000);
/* a drop's icon material and its texture are made once per item id and cached for every later drop (ICONTEX): shared, so not
   counted. Which item first drops inside a counted kill depends on the loot roll, which made this suite flaky before. */
const iconCache=()=>{const s=new Set(),IC=V.crCore().ICONTEX;for(const id in IC){const m=IC[id];if(!m)continue;s.add(m);if(m.map)s.add(m.map);}return s;};
const live=k=>{const ic=iconCache();return [...LIVE].filter(o=>KIND.get(o)===k&&!ic.has(o)).length;};
const tagged=fn=>{TAG=true;try{return fn();}finally{TAG=false;}};
/* a body's resources, as three.js would upload them */
const resOf=G=>{const s=new Set();G.traverse(o=>{if(o.geometry)s.add(o.geometry);for(const m of [].concat(o.material||[])){if(!m)continue;s.add(m);if(m.map)s.add(m.map);}});return s;};
const near=(dx,dz)=>[V.P.x+dx,V.P.y+0.2,V.P.z+dz];
const newest=()=>V.entities[V.entities.length-1];

boot.run(async()=>{
  V.startNewWorld('mobfree','1337','s');Object.assign(V.GR,{mobSpawn:false,dayCycle:false,ghosts:false,snail:false,jsc:0});V.setTime(0.3);
  step(160);
  const KINDS=['zombie','skel','boomer','spider','pig','cow','sheep','alien','creep','nuker','snake','blockling','imp','hellhog','cherub','dragon']
    .filter(k=>V.MOBT[k]&&!V.MOBT[k].pmob&&!V.MOBT[k].mg);
  ok('the rounds cover the OG body kinds (biped, quad, spider, keg, snake, blockling, dragon)',KINDS.length>=14);

  /* ---- three rounds: spawn 30, kill or remove them, nothing they made stays alive ---- */
  const after=[];let camo=null;
  for(let r=0;r<3;r++){
    const mine=tagged(()=>{const a=[];for(let k=0;k<30;k++){const t=KINDS[k%KINDS.length];V.spawnMob(t,...near(Math.cos(k)*(5+k%4),Math.sin(k)*(5+k%4)));a.push(newest());}return a;});
    if(!camo){const kegs=mine.filter(e=>e.mt==='creep'||e.mt==='nuker');const maps=kegs.map(e=>[...resOf(e.mesh)].filter(o=>KIND.get(o)==='tex'));
      camo=maps.length>1?maps[0].find(t=>maps.every(m=>m.includes(t))):null;}
    step(10);
    mine.forEach((e,i)=>{if(e.dead)return;if(r===1&&i%2)V.removeEnt(e);else{e.hurtT=0;V.hurtMob(e,99999,0,0);}});
    step(5);
    after.push({geo:live('geo'),mat:live('mat'),tex:live('tex'),gone:mine.every(e=>e.dead&&!V.entities.includes(e))});
  }
  ok('every mob of every round died and was pruned',after.every(a=>a.gone));
  ok('killed or removed, no geometry of a mob body stays alive (rounds: '+after.map(a=>a.geo).join(',')+')',after.every(a=>a.geo===0));
  ok('no material of a mob body stays alive (rounds: '+after.map(a=>a.mat).join(',')+')',after.every(a=>a.mat===0));
  ok('the only texture left is the kegs\' shared camo, every round (rounds: '+after.map(a=>a.tex).join(',')+')',!!camo&&after.every(a=>a.tex===1)&&LIVE.has(camo));
  ok('the shared camo texture was never disposed',!!camo&&!DISPOSED.has(camo));

  /* ---- XP orbs: every orb shares one geometry and one material, so kills leave no orb geometry behind ---- */
  {const xpOrbs=()=>V.entities.filter(e=>e.t==='xp'&&!e.dead);let orbs=0,shared=true,geo0=null;
    for(let r=0;r<3;r++){const ms=[];for(let k=0;k<10;k++){V.spawnMob(KINDS[k%KINDS.length],...near(Math.cos(k)*6,Math.sin(k)*6));ms.push(newest());}
      step(5);
      const before=new Set(xpOrbs());
      tagged(()=>{for(const e of ms)if(!e.dead){e.hurtT=0;V.hurtMob(e,99999,0,0);}});
      const fresh=xpOrbs().filter(e=>!before.has(e));orbs+=fresh.length;
      for(const e of fresh){geo0=geo0||e.mesh.geometry;if(e.mesh.geometry!==geo0)shared=false;}
      for(const e of xpOrbs())V.removeEnt(e);step(5);}
    if(!orbs)boot.skip('the XP orbs','no kill dropped XP');
    else{ok('the kills dropped XP orbs ('+orbs+')',orbs>=10);
      ok('every XP orb shares one geometry',shared);
      ok('the XP orbs left no geometry of their own alive ('+live('geo')+')',live('geo')===0);
      ok('the shared orb geometry is never disposed',!DISPOSED.has(geo0));}}

  /* ---- a world reload (resetWorld) frees the bodies too ---- */
  tagged(()=>{for(let k=0;k<6;k++)V.spawnMob(KINDS[k],...near(3+k,2));});
  const s=V.snapshot('mobfree');V.applySave(JSON.parse(JSON.stringify(s)));step(25);
  ok('a world reload frees the bodies it drops (respawned mobs get new ones; geo '+live('geo')+', mat '+live('mat')+', tex '+live('tex')+')',live('geo')===0&&live('mat')===0&&live('tex')<=1);
  for(const e of V.entities)if(e.t==='mob'&&!e.dead)V.removeEnt(e);step(2);

  /* ---- a snake's grown segments ---- */
  const sn=tagged(()=>{V.spawnMob('snake',...near(3,0));return newest();});
  sn.mode='idle';V.spawnDrop(sn.x,sn.y+0.3,sn.z,{id:V.IT.APPLE,count:3},0,0,0);
  for(let i=0;i<40&&!(sn.segMeshes&&sn.segMeshes.length);i++)step(1);
  const segs=(sn.segMeshes||[]).slice();
  if(!segs.length)boot.skip('the snake segments','the snake never ate the apple');
  else{const own=resOf(sn.mesh);sn.hurtT=0;V.hurtMob(sn,99999,0,0);step(2);
    ok('a grown snake frees its segments with its body',segs.every(g=>DISPOSED.has(g.geometry)&&DISPOSED.has(g.material))&&[...own].every(o=>o===camo||DISPOSED.has(o)));}

  /* ---- a ghost frees its own body when it fades ---- */
  {V.GR.ghosts=true;const rnd=Math.random;const z=tagged(()=>{V.spawnMob('zombie',...near(-3,0));return newest();});
    Math.random=()=>0;try{z.hurtT=0;V.hurtMob(z,99999,0,0);}finally{Math.random=rnd;}V.GR.ghosts=false;
    const g=V.entities.find(e=>e.t==='ghost'&&!e.dead);
    if(!g)boot.skip('the ghost','no ghost rose');
    else{const own=resOf(g.mesh);for(let i=0;i<1600&&!g.dead;i++)step(1);
      ok('a ghost frees its body when it fades ('+own.size+' objects)',g.dead&&own.size>0&&[...own].every(o=>DISPOSED.has(o)));}}

  /* ---- what another system hangs on a mob stays; Purgatory bodies are not listed ---- */
  {const c=tagged(()=>{V.spawnMob('cow',...near(4,4));return newest();});
    const hat=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial({}));c.mesh.add(hat);
    c.hurtT=0;V.hurtMob(c,99999,0,0);step(2);
    ok('an object another system hung on a mob is not disposed with it',!DISPOSED.has(hat.geometry)&&!DISPOSED.has(hat.material));
    const pm=Object.keys(V.MOBT).find(k=>V.MOBT[k].pmob);let pe=null;
    try{V.spawnMob(pm,...near(6,6));pe=newest();}catch(err){pe=null;}
    if(!pe||pe.mt!==pm)boot.skip('a Purgatory body','it does not spawn outside Puppet Purgatory');
    else{ok('a Purgatory body (a shared rig) is not listed for freeing',pe.own===null);V.removeEnt(pe);step(2);}}

  /* ---- Hyperreal: the stashed OG body, and the OG body of a mob born in Hyperreal ---- */
  {const cow=tagged(()=>{V.spawnMob('cow',...near(4,-4));return newest();});const cowOG=resOf(cow.mesh);
    await V.setQuality(1);
    ok('Hyperreal is on (fake cast)',await V.setPack('hr',{only:['ents']})===true&&!!cow.hrM);
    cow.hurtT=0;V.hurtMob(cow,99999,0,0);step(2);
    ok('a mob that died in Hyperreal frees its stashed OG body',[...cowOG].every(o=>DISPOSED.has(o)));
    V.spawnMob('zombie',...near(-4,-4));const z=newest();step(1);
    ok('a mob born in Hyperreal has no OG body to free',!!z.hrM&&!z.own);
    ok('back to OG',await V.setPack('og')===true&&!z.hrM);
    const zOG=resOf(z.mesh);z.hurtT=0;V.hurtMob(z,99999,0,0);step(2);
    ok('the OG body a mob born in Hyperreal got is freed at its death ('+zOG.size+' objects)',zOG.size>0&&[...zOG].every(o=>o===camo||DISPOSED.has(o)));}

  /* ---- the twin (an undocumented event) frees its boxes when it goes, and a new world starts without it ---- */
  {const own=g=>resOf(g);const H=V.getHRR();
    const t1=tagged(()=>V.horrorTwinSpawn());const r1=own(t1);V.horrorTwinFree();
    ok('a freed twin gives back its boxes ('+r1.size+' objects)',r1.size>0&&[...r1].every(o=>DISPOSED.has(o))&&H.twin===null);
    const t2=tagged(()=>V.horrorTwinSpawn());const r2=own(t2);for(let i=0;i<200&&H.twin;i++)step(1);
    ok('a twin that times out gives back its boxes',H.twin===null&&r2.size>0&&[...r2].every(o=>DISPOSED.has(o)));
    const t3=tagged(()=>V.horrorTwinSpawn());const r3=own(t3);H.muteT=5;
    V.startNewWorld('mobfree2','1337','s');Object.assign(V.GR,{mobSpawn:false,dayCycle:false,ghosts:false,snail:false,jsc:0});
    ok('a new world starts with no twin, its boxes freed, the torches lit',H.twin===null&&H.muteT===0&&[...r3].every(o=>DISPOSED.has(o)));}
});
