// scenarios.mjs: what tools/bench/bench.mjs measures, as in-page code. Each scenario starts a fresh page (no leaks from
// the last one), runs HARNESS, then its setup, waits for every chunk in render distance to be built (settle), and is
// measured twice over the same number of frames: once with the frame loop's systems timed, once under the CPU profiler.
//
// stable: true when the scene is settled and seeded, so its counts (draw calls, triangles, chunks, geometries, textures)
// are the same on any machine; those counts are compared with tools/bench/baseline.json. Timings are this machine's only.

// The in-page harness: window.__bench. A fixed clock (40 ms a frame, strictly increasing), a seeded Math.random, the
// frame loop's direct callees wrapped from outside (no game code changes: a top-level function of the classic script is a
// writable global), and the chunk work timed per call.
export const HARNESS = `window.__bench=(function(){
  const V=__vox;let T=700000;const B={};
  B.seed=function(s){let a=s>>>0;Math.random=function(){a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
  B.onFrame=null;
  B.step=function(n){for(let i=0;i<(n||1);i++){if(paused&&playing)resumeGame();if(B.onFrame)B.onFrame();T+=40;V.frameStep(T);}};
  /* The software renderer runs behind the page: frames stepped back to back fill its queue and the game's thread stalls in a
     WebGL call. gl.finish() between frames, outside the timed part, drains it, so a frame's time is the game's own CPU work. */
  let gpuWait=0;B.drain=function(){const t0=performance.now();renderer.getContext().finish();gpuWait+=performance.now()-t0;};
  B.paced=function(n){const t0=performance.now();let i=0;for(;i<(n||1);i++){B.drain();B.step(1);if(over(t0)){i++;break;}}B.drain();return i;};
  B.missing=function(){const R=V.getRD(),pcx=Math.floor(V.P.x/16),pcz=Math.floor(V.P.z/16);let m=0;
    for(let dx=-R;dx<=R;dx++)for(let dz=-R;dz<=R;dz++){const c=V.chunks.get(ckey(pcx+dx,pcz+dz));if(!c||c.dirty)m++;}return m;};
  /* Every loop stops at B.capMs of wall time (the software renderer can take seconds a frame) and says how far it got. */
  B.capMs=60000;const over=(t0)=>performance.now()-t0>B.capMs;
  B.settle=function(max){const t0=performance.now();for(let i=0;i<(max||900);i++){B.step(1);if(!B.missing())return i+1;if(over(t0))return -(i+1);}return -1;};
  const SKIP=new Set(['frame','function','requestAnimationFrame','$','clamp']);
  B.callees=function(){const src=frame.toString(),out=[],re=/(?:^|[^.\\w$])([A-Za-z_$][\\w$]*)\\s*\\(/g;let m;
    while((m=re.exec(src))){const n=m[1];if(SKIP.has(n)||out.includes(n))continue;if(typeof window[n]==='function')out.push(n);}return out;};
  let depth=0;const acc={},calls={},orig={},chunk={};
  B.acc=acc;
  const timed=function(n,f){const w=function(){if(depth)return f.apply(this,arguments);depth++;const t0=performance.now();
      try{return f.apply(this,arguments);}finally{acc[n]=(acc[n]||0)+performance.now()-t0;calls[n]=(calls[n]||0)+1;depth--;}};w.__bw=1;return w;};
  const perCall=function(n,f){const w=function(){const t0=performance.now();try{return f.apply(this,arguments);}finally{(chunk[n]=chunk[n]||[]).push(performance.now()-t0);}};w.__bw=1;return w;};
  B.wrap=function(){B.unwrap();for(const n of B.callees()){orig[n]=window[n];window[n]=timed(n,window[n]);}
    if(!renderer.render.__bw){orig['renderer.render']=renderer.render;renderer.render=timed('renderer.render',renderer.render);}
    for(const n of ['createChunk','meshChunk','applyMesh'])if(typeof window[n]==='function'&&!window[n].__bw&&!(n in orig)){orig['chunk:'+n]=window[n];window[n]=perCall(n,window[n]);}};
  B.unwrap=function(){for(const k of Object.keys(orig)){if(k==='renderer.render'){if(renderer.render.__bw)renderer.render=orig[k];}
      else{const n=k.replace(/^chunk:/,'');if(window[n]&&window[n].__bw)window[n]=orig[k];}delete orig[k];}};
  const q=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return +s[Math.min(s.length-1,Math.floor(s.length*p))].toFixed(3);};
  B.measure=function(frames){const I=renderer.info;I.autoReset=false;for(const o of [acc,calls,chunk])for(const k in o)delete o[k];
    const ms=[],all=[],dc=[],tri=[],stalls=[],kept={};gpuWait=0;
    /* A software-renderer stall: a frame over 250 ms spent mostly (80%) inside rendering. The software renderer builds a GPU
       pipeline the first time a new render state is drawn, which takes seconds; a GPU takes milliseconds. Such a frame is
       listed and left out of the timings. A slow frame in game code stays in: that is a real hitch. Counts are taken on every
       frame, and the full timings (stalls kept) come back too: when most frames stall, the scene is renderer-bound here. */
    const tm=performance.now();
    for(let i=0;i<frames&&!over(tm);i++){B.drain();I.reset();const pre=Object.assign({},acc);const t0=performance.now();B.step(1);const dt=performance.now()-t0;
      all.push(dt);dc.push(I.render.calls);tri.push(I.render.triangles);
      const rend=['renderer.render','hrRender'].reduce((a,k)=>a+(acc[k]||0)-(pre[k]||0),0);
      if(dt>250&&rend>0.8*dt){stalls.push([i,+dt.toFixed(0)]);continue;}
      ms.push(dt);for(const k in acc)kept[k]=(kept[k]||0)+acc[k]-(pre[k]||0);}
    B.drain();
    I.autoReset=true;
    const ch={};for(const k in chunk)ch[k]={n:chunk[k].length,med:q(chunk[k],0.5),p95:q(chunk[k],0.95),total:+chunk[k].reduce((a,b)=>a+b,0).toFixed(2)};
    return {frameMs:ms,frameMsAll:all,sysMs:kept,sysMsAll:Object.assign({},acc),sysCalls:Object.assign({},calls),chunk:ch,drawCalls:q(dc,0.5),triangles:q(tri,0.5),
      chunks:V.chunks.size,entities:V.entities?V.entities.length:null,geometries:I.memory.geometries,textures:I.memory.textures,
      heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(1):null,missing:B.missing(),tp:V.getTP().id,q:V.getTP().q,swGpuMsPerFrame:+(gpuWait/frames).toFixed(2),stalls};};
  B.warm=function(n){const out=[],t0=performance.now();for(let i=0;i<n&&!over(t0);i++){B.drain();const t0=performance.now();B.step(1);const dt=performance.now()-t0;if(dt>250)out.push([i,+dt.toFixed(0)]);}B.drain();return out;};
  B.world=function(mode){V.startNewWorld('bench','1337',mode||'s');V.GR.mobSpawn=false;V.GR.dayCycle=false;
    if('mobGriefing' in V.GR)V.GR.mobGriefing=false;V.GR.god=true;V.setTime(0.3);V.P.yaw=0;V.P.pitch=-0.15;};
  return B;})();`;

const FLY = `const V=__vox;__bench.onFrame=function(){const P=V.P;P.x-=Math.sin(P.yaw)*0.4;P.z-=Math.cos(P.yaw)*0.4;P.y=72;P.vy=0;};`;

export const SCENARIOS = [
  { id: 'idle', title: 'Idle at spawn, day, OG', stable: true,
    setup: `__bench.world('s');` },
  { id: 'walk', title: 'Flying into new terrain at 10 blocks/s, OG (chunk generation and meshing)', stable: false,
    setup: `__bench.world('c');`, during: FLY },
  { id: 'crowd', title: 'A crowd of 40 mobs around the player, OG', stable: false,
    setup: `__bench.world('s');const V=__vox,P=V.P;
      const want=['zombie','boomer','spider','pig','cow','sheep','chicken','skeleton'];
      let kinds=want.filter(k=>V.MOBT[k]&&!V.MOBT[k].boss);
      if(kinds.length<3)kinds=Object.keys(V.MOBT).filter(k=>!V.MOBT[k].boss&&!V.MOBT[k].pmob).slice(0,8);
      for(let i=0;i<40;i++){const a=i/40*Math.PI*2,d=6+(i%5)*3;V.spawnMob(kinds[i%kinds.length],P.x+Math.cos(a)*d,P.y+1,P.z+Math.sin(a)*d);}
      __bench.step(30);` },
  { id: 'night', title: 'Midnight with 24 torches in view, OG', stable: true,
    setup: `__bench.world('s');const V=__vox,P=V.P;V.setTime(0.75);
      const tid=V.B&&V.B.TORCH;if(tid==null)throw new Error('no torch block id in __vox.B');
      for(let i=0;i<24;i++){const x=Math.floor(P.x-12+(i%6)*4),z=Math.floor(P.z-6-Math.floor(i/6)*4),y=V.surfaceTop(x,z)+1;V.setBlock(x,y,z,tid);}` },
  { id: 'hr_q0', frames: 120, warm: 60, title: 'Idle at spawn, Hyperreal, tier 0 (lowest)', stable: true,
    setup: `__bench.world('s');__bench.settle(900);await __vox.setQuality(0);await __vox.setPack('hr');__bench.step(20);` },
  { id: 'hr_q1', frames: 120, warm: 60, title: 'Idle at spawn, Hyperreal, tier 1', stable: true,
    setup: `__bench.world('s');__bench.settle(900);await __vox.setQuality(1);await __vox.setPack('hr');__bench.step(20);` },
  { id: 'hr_q2', frames: 120, warm: 60, title: 'Idle at spawn, Hyperreal, tier 2', stable: true,
    setup: `__bench.world('s');__bench.settle(900);await __vox.setQuality(2);await __vox.setPack('hr');__bench.step(20);` },
  { id: 'hr_q3', frames: 120, warm: 60, title: 'Idle at spawn, Hyperreal, tier 3 (highest)', stable: true,
    setup: `__bench.world('s');__bench.settle(900);await __vox.setQuality(3);await __vox.setPack('hr');__bench.step(20);` },
  { id: 'purgatory', title: 'Inside Puppet Purgatory, OG', stable: false,
    setup: `__bench.world('s');if(typeof __vox.mpEnterNow!=='function')throw new Error('no __vox.mpEnterNow');__vox.mpEnterNow();__bench.step(80);` },
];

/* The soak round (tools/bench/soak.mjs), on one page that is never reloaded: the same seeded round again and again, so
   anything the game keeps after a round shows up as growth. Each phase uses the game's own entry points, and a phase that
   throws is recorded and skipped, never fatal:
     fly    20 chunks out along +z and back (chunks created, meshed and evicted, the same ground every round)
     dims   the Nether and the Aether through their portal travel, and Puppet Purgatory in and out
     hr     Hyperreal tier 0 on, a few frames, then back to OG
     mobs   30 mobs spawned around the player and killed (their drops despawn on their own, a few rounds later)
     save   the world saved to storage and loaded back
   __soak.read(names) returns the counts after a round: three.js memory, scene nodes, entities, chunks, DOM nodes, and the
   size of every top-level collection named (soak.mjs lists them from src/). */
export const SOAK = `window.__soak=(function(){
  const V=__vox,Bn=__bench,S={errors:[]};
  const phase=async function(name,fn){try{await fn();}catch(e){S.errors.push(name+': '+String(e&&e.message||e).slice(0,160));}};
  const flags=function(){V.GR.mobSpawn=false;V.GR.dayCycle=false;if('mobGriefing' in V.GR)V.GR.mobGriefing=false;V.GR.god=true;};
  const fly=function(n,yaw){V.P.yaw=yaw;Bn.onFrame=function(){const P=V.P;P.x-=Math.sin(P.yaw)*0.8;P.z-=Math.cos(P.yaw)*0.8;P.y=72;P.vy=0;};
    Bn.paced(n);Bn.onFrame=null;};
  S.start=function(){Bn.seed(1337);Bn.world('c');flags();return Bn.settle(900);};
  S.round=async function(i){const t0=performance.now(),e0=S.errors.length;
    await phase('fly',function(){fly(400,Math.PI);fly(400,0);Bn.settle(900);});
    await phase('nether',function(){V.travelNether();Bn.paced(60);V.travelNether();Bn.settle(900);});
    await phase('aether',function(){V.travelAether();Bn.paced(60);V.travelAether();Bn.settle(900);});
    await phase('purgatory',function(){if(typeof V.mpEnterNow!=='function')throw new Error('no __vox.mpEnterNow');V.mpEnterNow();Bn.paced(80);
      V.mpExitNow();flags();Bn.settle(900);});
    await phase('hr',async function(){await V.setQuality(0);await V.setPack('hr');Bn.paced(40);await V.setPack('og');Bn.paced(10);});
    await phase('mobs',function(){const P=V.P,kinds=['zombie','pig','cow','sheep','chicken','spider'].filter(k=>V.MOBT[k]);const mine=[];
      for(let k=0;k<30;k++){const a=k/30*Math.PI*2,d=5+(k%4)*2;const n=V.entities.length;V.spawnMob(kinds[k%kinds.length],P.x+Math.cos(a)*d,P.y+1,P.z+Math.sin(a)*d);
        if(V.entities.length>n)mine.push(V.entities[V.entities.length-1]);}
      Bn.paced(20);for(const e of mine)if(!e.dead){e.hurtT=0;V.hurtMob(e,99999,0,0);}Bn.paced(40);});
    await phase('save',async function(){if(!(await V.saveToStorage('soak',true)))throw new Error('save failed');await V.loadWorldByName('soak');flags();Bn.settle(900);Bn.paced(10);});
    return {seconds:+((performance.now()-t0)/1000).toFixed(1),errors:S.errors.slice(e0)};};
  S.read=function(names){const I=renderer.info,M={geometries:I.memory.geometries,textures:I.memory.textures,programs:I.programs?I.programs.length:null,
      entities:V.entities.length,chunks:V.chunks.size,domNodes:document.getElementsByTagName('*').length};
    let n=0;scene.traverse(function(){n++;});M.sceneNodes=n;
    for(const k of names){try{const v=(0,eval)(k);M['coll:'+k]=v instanceof Map||v instanceof Set?v.size:Array.isArray(v)?v.length:null;}catch(e){}}
    for(const k in M)if(M[k]==null)delete M[k];return M;};
  return S;})();`;
