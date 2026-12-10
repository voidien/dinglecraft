/* ---- Void Mode ships: ships in the world (the grid, lifting a region, drawing, the tick) ---- */
/* sh_ships.js: Phase 4 stage 2 (docs/VOID_MODE.md). A ship is a block grid of its own, a block source (get/set/chunk, as
   WORLD_SRC is), plus one rigid body in its dimension's SHP_WORLD world. shipLift(x0,y0,z0,x1,y1,z1) takes the blocks of a
   box out of the world and makes them a ship: the grid keeps every lifted block (what is drawn), and the body is made of the
   solid ones (what collides). Grid cells start at y 1, since the mesher reads y < 0 as bedrock; grid point p is the world
   point (x0, y0-1, z0) + p at the moment of the lift, and toWorld(body, p) after it. Each grid chunk is meshed with the
   game's own meshChunk, into one THREE.Group per ship that follows the body. shipTick steps the current dimension's ships at
   a fixed 1/60 s (at most 4 steps a frame) under the dimension's gravity, registered with frameTickAdd only while a ship exists; ships in other dimensions wait, hidden. A ship
   with no Helm falls; one with a Helm hovers and steers (sh_helm.js). Saved with the world (save.ships, only while ships exist: shipSaveFields, shipLoad); resetWorld clears them. */
const SHIP_MAX=4096, SHIP_SIDE=64, SHIP_DT=1/60;
const SHIPS={list:[],worlds:{},acc:0,next:1,opts:{g:-24},aboard:null};   /* aboard: the player in a Floor Magnet's field (sh_magnet.js) */
const SHIP_SOLID=(x,y,z)=>solidAt(x,y,z);
/* the grid: chunk-like {bl,cx,cz,dirty,meshes} by 'cx,cz', created on the first block set in it */
function shipGrid(){
  const m=new Map(),key=(cx,cz)=>cx+','+cz;
  const chunk=(cx,cz)=>m.get(key(cx,cz))||null;
  const get=(x,y,z)=>{if(y<0||y>=WH)return B.AIR;const c=chunk(Math.floor(x/CH),Math.floor(z/CH));return c?c.bl[bidx(x-c.cx*CH,y,z-c.cz*CH)]:B.AIR;};
  const set=(x,y,z,id)=>{if(y<0||y>=WH)return;const cx=Math.floor(x/CH),cz=Math.floor(z/CH);let c=chunk(cx,cz);
    if(!c){if(id===B.AIR)return;c={bl:new Uint8Array(CH*WH*CH),cx,cz,dirty:true,meshes:null};m.set(key(cx,cz),c);}
    const lx=x-cx*CH,lz=z-cz*CH;c.bl[bidx(lx,y,lz)]=id;c.dirty=true;
    if(lx===0||lx===CH-1||lz===0||lz===CH-1)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=chunk(cx+dx,cz+dz);if(n)n.dirty=true;}};
  return {get,set,chunk,chunks:m};
}
/* what a lift leaves behind: air, fluids, and every unbreakable block (hard < 0: bedrock, the portals, the Stage Door and
   its Masking Black, Puppet Purgatory's protected set), so a box never carries off what a player could not mine */
function shipLiftable(id){return id!==B.AIR&&id!==B.WATER&&id!==B.LAVA&&id!==B.BEDROCK&&!(DEFS[id]&&DEFS[id].hard<0);}
/* lift the box's blocks into a new ship. Returns {ok:true,ship} or {ok:false,why} with why one of 'side' (an axis over
   SHIP_SIDE, or outside 0..WH-1), 'unloaded', 'empty' (no solid block), 'count' (over SHIP_MAX), 'container' (a chest,
   furnace or other block with contents: moving those is a later stage). The world keeps nothing it lifted: each block is set
   to air from the top down (so nothing above falls into a cell before it goes), and a block the world refused to clear
   (a protected one) stays in the world and out of the ship. */
function shipLift(x0,y0,z0,x1,y1,z1){
  const ax=Math.min(x0,x1),bx=Math.max(x0,x1),ay=Math.min(y0,y1),by=Math.max(y0,y1),az=Math.min(z0,z1),bz=Math.max(z0,z1);
  if(bx-ax+1>SHIP_SIDE||by-ay+1>SHIP_SIDE||bz-az+1>SHIP_SIDE||ay<0||by>=WH)return {ok:false,why:'side'};
  for(let cx=Math.floor(ax/CH);cx<=Math.floor(bx/CH);cx++)for(let cz=Math.floor(az/CH);cz<=Math.floor(bz/CH);cz++)
    if(!chunks.has(ckey(cx,cz)))return {ok:false,why:'unloaded'};
  const got=[];let solid=0;
  for(let x=ax;x<=bx;x++)for(let y=ay;y<=by;y++)for(let z=az;z<=bz;z++){const id=getBlock(x,y,z);if(!shipLiftable(id))continue;
    if(blockEnts.has(bkey(x,y,z)))return {ok:false,why:'container'};
    got.push(x,y,z,id);if(DEFS[id].solid!==false)solid++;}
  if(!solid)return {ok:false,why:'empty'};
  if(got.length/4>SHIP_MAX)return {ok:false,why:'count'};
  const grid=shipGrid(),cells=[];
  for(let y=by;y>=ay;y--)for(let n=0;n<got.length;n+=4)if(got[n+1]===y){const x=got[n],z=got[n+2],id=got[n+3];
    setBlock(x,y,z,B.AIR);if(getBlock(x,y,z)!==B.AIR)continue;
    const i=x-ax,j=y-ay+1,k=z-az;grid.set(i,j,k,id);if(DEFS[id].solid!==false)cells.push([i,j,k]);}
  if(!cells.length){for(let n=0;n<got.length;n+=4)if(getBlock(got[n],got[n+1],got[n+2])===B.AIR&&grid.get(got[n]-ax,got[n+1]-ay+1,got[n+2]-az)===got[n+3])setBlock(got[n],got[n+1],got[n+2],got[n+3]);
    return {ok:false,why:'empty'};}
  const R=SHP_RIGID,sh=R.shape(cells);
  return {ok:true,ship:shipAdd(DIM,grid,R.body(sh,R.v3(ax+sh.com.x,ay-1+sh.com.y,az+sh.com.z)))};
}
/* a new ship from its grid and body, in dimension dim: drawn, placed and in that dimension's world */
function shipAdd(dim,grid,b){
  const s={id:SHIPS.next++,dim,grid,body:b,n:0,helms:0,group:new THREE.Group()};
  for(const c of grid.chunks.values())for(let i=0;i<c.bl.length;i++)if(c.bl[i]!==B.AIR){s.n++;if(c.bl[i]===B.SHIP_HELM)s.helms++;}   /* helms: sh_helm.js */
  scene.add(s.group);
  SHIPS.list.push(s);shipWorld(s.dim).bodies.push(b);
  frameTickAdd('ships',shipTick,0);   /* registered while ships exist, so a world without one runs the frames it ran before */
  shipRemesh(s);shipPlace(s);
  return s;
}
function shipWorld(dim){return SHIPS.worlds[dim]||(SHIPS.worlds[dim]=SHP_WORLD.world([]));}
/* mesh every dirty grid chunk into the ship's group, as applyMesh builds the world's (the same materials, shadows and render order) */
function shipRemesh(s){
  const mats={op:matOp,cut:matCut,wat:matWat};
  for(const ch of s.grid.chunks.values()){if(!ch.dirty)continue;
    if(ch.meshes)for(const m of ch.meshes){s.group.remove(m);m.geometry.dispose();}
    ch.meshes=[];const bufs=meshChunk(ch,s.grid);
    for(const k in bufs){const b=bufs[k];if(!b.vc)continue;
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
      g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));
      g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
      g.setIndex(b.ix);
      const m=new THREE.Mesh(g,mats[k]);
      if(shadowsOn()&&k!=='wat'){m.castShadow=true;m.receiveShadow=true;}else if(shadowsOn())m.receiveShadow=true;
      if(typeof TP!=='undefined'&&TP.hr&&k==='cut'&&typeof HRW!=='undefined'&&HRW.on&&HRW.cutDepth)m.customDepthMaterial=HRW.cutDepth;
      m.position.set(ch.cx*CH,0,ch.cz*CH);
      if(k==='cut')m.renderOrder=1;
      if(k==='wat')m.renderOrder=2;
      s.group.add(m);ch.meshes.push(m);}
    ch.dirty=false;}
}
/* the body's turn as three's default Euler order (XYZ), from its rotation matrix as three's setFromRotationMatrix does it;
   set through rotation, which every Object3D has (the headless stub has no quaternion) */
function shipEuler(q){
  const {w,x,y,z}=q,m11=1-2*(y*y+z*z),m12=2*(x*y-w*z),m13=2*(x*z+w*y),m22=1-2*(x*x+z*z),m23=2*(y*z-w*x),m32=2*(y*z+w*x),m33=1-2*(x*x+y*y);
  const ry=Math.asin(Math.max(-1,Math.min(1,m13)));
  return Math.abs(m13)<0.9999999?[Math.atan2(-m23,m33),ry,Math.atan2(-m12,m11)]:[Math.atan2(m32,m22),ry,0];
}
/* the group follows the body: grid point p is drawn at toWorld(body,p); shown only in the ship's own dimension */
function shipPlace(s){
  const b=s.body,o=SHP_RIGID.toWorld(b,SHP_RIGID.v3(0,0,0)),e=shipEuler(b.q);
  s.group.position.set(o.x,o.y,o.z);s.group.rotation.set(e[0],e[1],e[2]);s.group.visible=s.dim===DIM;
}
function shipTick(dt){
  if(!SHIPS.list.length)return;
  const w=SHIPS.worlds[DIM];
  if(w&&w.bodies.length&&!w.bodies.some(b=>!b.asleep&&!chunks.has(ckey(Math.floor(b.x.x/CH),Math.floor(b.x.z/CH))))){   /* held while an awake ship is over a chunk not loaded yet (after a load) */
    SHIPS.opts.g=-GRAV*((DIMS[DIM]&&DIMS[DIM].grav)||1);
    SHIPS.acc+=Math.min(dt,0.25);let n=0;
    while(SHIPS.acc>=SHIP_DT&&n<4){shipHelmDrive(SHIP_DT);SHP_WORLD.worldStep(w,SHIP_SOLID,SHIP_DT,SHIPS.opts);SHIPS.acc-=SHIP_DT;n++;}
    if(n===4)SHIPS.acc=0;
  }
  for(const s of SHIPS.list){if(s.dim===DIM)shipRemesh(s);shipPlace(s);}
  shipHelmSeat();   /* the pilot rides along (sh_helm.js) */
  shipAboardSeat();   /* and the player standing aboard (sh_magnet.js) */
}
/* saving (stage 5): save.ships, written only while ships exist, so a world without one saves exactly as before and every
   older save (Dan's 6.9 worlds included) loads with none. Each ship: its dimension (d), the body's centre (x), turn (q,
   w first), velocity (v) and spin (w) at full precision, z (0 awake, else the number of its sleeping island), and its blocks (b) as 4-byte records i,j,k,id of
   its grid (i and k 0..63, j 1..64), base64. A ship whose entry does not read is skipped, never thrown on. */
const SHIP_B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function shipB64(a){let s='';for(let i=0;i<a.length;i+=3){const r=a.length-i,n=(a[i]<<16)|((r>1?a[i+1]:0)<<8)|(r>2?a[i+2]:0);
  s+=SHIP_B64[n>>18&63]+SHIP_B64[n>>12&63]+(r>1?SHIP_B64[n>>6&63]:'=')+(r>2?SHIP_B64[n&63]:'=');}return s;}
function shipUnB64(s){if(typeof s!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(s)||s.length%4)return null;
  const L=s.replace(/=+$/,''),out=new Uint8Array(Math.floor(L.length*3/4)),c=k=>k<L.length?SHIP_B64.indexOf(L[k]):0;let o=0;
  for(let i=0;i<L.length;i+=4){const n=(c(i)<<18)|(c(i+1)<<12)|(c(i+2)<<6)|c(i+3);
    if(o<out.length)out[o++]=n>>16&255;if(o<out.length)out[o++]=n>>8&255;if(o<out.length)out[o++]=n&255;}return out;}
function shipSaveFields(){
  if(!SHIPS.list.length)return {};
  const isles=new Map();   /* each sleeping island gets a number, 1 up, so ships asleep together wake together after a load */
  return {ships:SHIPS.list.map(s=>{const b=s.body,a=[],k=b.asleep?(b.isle||b):null;if(k&&!isles.has(k))isles.set(k,isles.size+1);
    for(const c of s.grid.chunks.values())for(let lx=0;lx<CH;lx++)for(let y=0;y<WH;y++)for(let lz=0;lz<CH;lz++){const id=c.bl[bidx(lx,y,lz)];
      if(id!==B.AIR)a.push(c.cx*CH+lx,y,c.cz*CH+lz,id);}
    return {d:s.dim,x:[b.x.x,b.x.y,b.x.z],q:[b.q.w,b.q.x,b.q.y,b.q.z],v:[b.v.x,b.v.y,b.v.z],w:[b.w.x,b.w.y,b.w.z],z:k?isles.get(k):0,b:shipB64(Uint8Array.from(a))};})};
}
function shipLoad(d){
  if(!d||!Array.isArray(d.ships))return 0;
  const R=SHP_RIGID,num=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite),isles=new Map();let n=0;
  for(const e of d.ships){
    if(!e||!num(e.x,3)||!num(e.q,4)||!num(e.v,3)||!num(e.w,3)||!DIMS[e.d])continue;
    const a=shipUnB64(e.b);if(!a||!a.length||a.length%4||a.length/4>SHIP_MAX)continue;
    const grid=shipGrid(),cells=[];let bad=false;
    for(let k=0;k<a.length;k+=4){const i=a[k],j=a[k+1],z=a[k+2],id=a[k+3];
      if(i>=SHIP_SIDE||j<1||j>SHIP_SIDE||z>=SHIP_SIDE||!DEFS[id]||id===B.AIR){bad=true;break;}
      grid.set(i,j,z,id);if(DEFS[id].solid!==false)cells.push([i,j,z]);}
    if(bad||!cells.length)continue;
    const b=R.body(R.shape(cells),R.v3(e.x[0],e.x[1],e.x[2]),{w:e.q[0],x:e.q[1],y:e.q[2],z:e.q[3]});
    b.v=R.v3(e.v[0],e.v[1],e.v[2]);b.w=R.v3(e.w[0],e.w[1],e.w[2]);if(e.z>0){b.asleep=true;b.still=R.SLEEP_FRAMES;if(!isles.has(e.z))isles.set(e.z,new Set());b.isle=isles.get(e.z);b.isle.add(b);}
    shipAdd(e.d,grid,b);n++;
  }
  return n;
}
function shipClearAll(){
  for(const s of SHIPS.list){for(const ch of s.grid.chunks.values())if(ch.meshes)for(const m of ch.meshes)m.geometry.dispose();scene.remove(s.group);}
  SHIPS.list.length=0;for(const k in SHIPS.worlds)delete SHIPS.worlds[k];SHIPS.acc=0;SHIPS.next=1;
  frameTickRemove('ships');
  shipSelClear();   /* the Ship Wand's box (sh_wand.js) */
  shipHelmDrop();   /* nobody stays at a Helm that is gone */
  SHIPS.aboard=null;   /* nor aboard one (sh_magnet.js) */
}
VOX_EX.push({SHIPS,SHIP_MAX,SHIP_SIDE,SHIP_DT,shipGrid,shipLift,shipAdd,shipB64,shipUnB64,shipSaveFields,shipLoad,shipRemesh,shipEuler,shipPlace,shipTick,shipClearAll});
