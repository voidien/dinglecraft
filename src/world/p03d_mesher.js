/* ----- mesher ----- */
function buildFaces(){
  const defs=[
    {n:[0,1,0], u:[0,0,1],  v:[1,0,0], o:[0,1,0], sh:1.0},
    {n:[0,-1,0],u:[1,0,0],  v:[0,0,1], o:[0,0,0], sh:0.55},
    {n:[1,0,0], u:[0,0,-1], v:[0,1,0], o:[1,0,1], sh:0.8},
    {n:[-1,0,0],u:[0,0,1],  v:[0,1,0], o:[0,0,0], sh:0.8},
    {n:[0,0,1], u:[1,0,0],  v:[0,1,0], o:[0,0,1], sh:0.65},
    {n:[0,0,-1],u:[-1,0,0], v:[0,1,0], o:[1,0,0], sh:0.65}];
  return defs.map(d=>{
    const verts=[],ao=[],uvc=[[0,0],[1,0],[1,1],[0,1]];
    const na=d.n[0]!==0?0:(d.n[1]!==0?1:2);
    const t=[0,1,2].filter(a=>a!==na);
    for(const c of uvc){
      const p=[d.o[0]+d.u[0]*c[0]+d.v[0]*c[1],
               d.o[1]+d.u[1]*c[0]+d.v[1]*c[1],
               d.o[2]+d.u[2]*c[0]+d.v[2]*c[1]];
      verts.push(p);
      const s1=[0,0,0],s2=[0,0,0],cc=[0,0,0];
      s1[na]=s2[na]=cc[na]=d.n[na];
      s1[t[0]]=p[t[0]]===1?1:-1;
      s2[t[1]]=p[t[1]]===1?1:-1;
      cc[t[0]]=s1[t[0]];cc[t[1]]=s2[t[1]];
      ao.push([s1,s2,cc]);
    }
    return {n:d.n,verts,ao,sh:d.sh};
  });
}
const FACES=buildFaces();
/* meshChunk's fast path: the chunk plus a one-block border of its eight neighbours, copied into one padded array (x, z from -1 to
   CH, y from -1 to WH), so every neighbour a face or its corner shading looks at is one array read. Same blocks as gb() returns:
   bedrock below the world, air above it and where no chunk is loaded. A block source (WORLD_SRC, p03c) gives the neighbours
   instead of the world's chunk map when one is passed; its get() must agree with its chunk() there. Block flags are read
   from DEFS at each call. */
const MESH_SY=CH+2,MESH_SX=(WH+2)*(CH+2);
const MESH_PAD=new Uint8Array((CH+2)*MESH_SX);
const MESH_OPQ=new Uint8Array(256),MESH_CULL=new Uint8Array(256),MESH_WAT=new Uint8Array(256),MESH_PLAIN=new Uint8Array(256);
for(const F of FACES){F.pd=F.n[0]*MESH_SX+F.n[1]*MESH_SY+F.n[2];F.pa=F.ao.map(A=>A.map(o=>o[0]*MESH_SX+o[1]*MESH_SY+o[2]));}
function meshFlags(){
  for(let i=0;i<256;i++){const d=DEFS[i];
    MESH_OPQ[i]=d&&d.opq?1:0;MESH_CULL[i]=d&&d.cullSame?1:0;MESH_WAT[i]=d&&d.bucket==='wat'?1:0;
    MESH_PLAIN[i]=d&&!(d.bed||d.crm||d.pcord||d.rail||d.railup||d.ramp||d.door||d.wt||d.cross)?1:0;}
}
function meshPad(ch,bs){
  const pad=MESH_PAD,nb=[];
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const n=bs?bs.chunk(ch.cx+dx,ch.cz+dz):chunks.get(ckey(ch.cx+dx,ch.cz+dz));nb.push(dx===0&&dz===0?ch.bl:(n?n.bl:null));}
  for(let px=-1;px<=CH;px++)for(let pz=-1;pz<=CH;pz++){
    const dx=px<0?-1:(px>=CH?1:0),dz=pz<0?-1:(pz>=CH?1:0),src=nb[(dx+1)*3+dz+1],sx=px-dx*CH,sz=pz-dz*CH;
    const o=(px+1)*MESH_SX+pz+1;
    pad[o]=B.BEDROCK;
    if(src)for(let y=0;y<WH;y++)pad[o+(y+1)*MESH_SY]=src[bidx(sx,y,sz)];
    else for(let y=0;y<WH;y++)pad[o+(y+1)*MESH_SY]=B.AIR;
    pad[o+(WH+1)*MESH_SY]=B.AIR;
  }
}
function faceVisible(id,nid){
  const d=DEFS[id],nd=DEFS[nid];
  if(id===nid&&d.cullSame)return false;
  if(nd.opq)return false;
  if(d.bucket==='wat'&&nid===B.WATER)return false;
  return true;
}
function newBuf(){return {p:[],n:[],u:[],c:[],ix:[],vc:0};}
/* meshChunk's vertex arrays: growable typed arrays. push() keeps every custom mesher (beds, rails, doors, creativity, Purgatory
   cords) working unchanged; addQuad, the cube faces that are most of a chunk, writes in place (b.fast). meshDone hands applyMesh
   exact-length Float32Arrays. The index stays a plain array: setIndex picks its 16- or 32-bit type from it, as before. */
class MeshArr{
  constructor(n){this.a=new Float32Array(n);this.length=0;}
  need(k){const L=this.length+k;if(L<=this.a.length)return;let n=this.a.length*2;while(n<L)n*=2;const a=new Float32Array(n);a.set(this.a.subarray(0,this.length));this.a=a;}
  push(){const k=arguments.length;this.need(k);const a=this.a;let L=this.length;for(let i=0;i<k;i++)a[L++]=arguments[i];this.length=L;return L;}
}
function meshBuf(){return {p:new MeshArr(6144),n:new MeshArr(6144),u:new MeshArr(4096),c:new MeshArr(6144),ix:[],vc:0,fast:true};}
function meshDone(b){return {p:b.p.a.slice(0,b.p.length),n:b.n.a.slice(0,b.n.length),u:b.u.a.slice(0,b.u.length),c:b.c.a.slice(0,b.c.length),ix:b.ix,vc:b.vc};}
function addQuad(b,x,y,z,F,uvr,br,lower){
  const u0=uvr[0],v0=uvr[1],u1=uvr[2],v1=uvr[3];
  if(b.fast){
    const P=b.p,N=b.n,U=b.u,C=b.c;P.need(12);N.need(12);U.need(8);C.need(12);
    const pa=P.a,na=N.a,ua=U.a,ca=C.a,nx=F.n[0],ny=F.n[1],nz=F.n[2];let pl=P.length,nl=N.length,cl=C.length,ul=U.length;
    for(let i=0;i<4;i++){
      const V=F.verts[i],c=br[i];
      pa[pl++]=x+V[0];pa[pl++]=y+V[1]-(V[1]===1?lower:0);pa[pl++]=z+V[2];
      na[nl++]=nx;na[nl++]=ny;na[nl++]=nz;
      ca[cl++]=c;ca[cl++]=c;ca[cl++]=c;
    }
    ua[ul++]=u0;ua[ul++]=v0;ua[ul++]=u1;ua[ul++]=v0;ua[ul++]=u1;ua[ul++]=v1;ua[ul++]=u0;ua[ul++]=v1;
    P.length=pl;N.length=nl;C.length=cl;U.length=ul;
    const s=b.vc;
    if(br[0]+br[2]<=br[1]+br[3])b.ix.push(s,s+1,s+2,s,s+2,s+3);
    else b.ix.push(s+1,s+2,s+3,s+1,s+3,s);
    b.vc+=4;
    return;
  }
  const uvs=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
  for(let i=0;i<4;i++){
    const V=F.verts[i];
    b.p.push(x+V[0],y+V[1]-(V[1]===1?lower:0),z+V[2]);
    b.n.push(F.n[0],F.n[1],F.n[2]);
    b.u.push(uvs[i][0],uvs[i][1]);
    b.c.push(br[i],br[i],br[i]);
  }
  const s=b.vc;
  if(br[0]+br[2]<=br[1]+br[3])b.ix.push(s,s+1,s+2,s,s+2,s+3);
  else b.ix.push(s+1,s+2,s+3,s+1,s+3,s);
  b.vc+=4;
}
function addCross(b,x,y,z,d){
  const uvr=tileUV(d._t.side);
  const u0=uvr[0],v0=uvr[1],u1=uvr[2],v1=uvr[3];
  const quads=[
    [[x+.12,y,z+.12],[x+.88,y,z+.88],[x+.88,y+1,z+.88],[x+.12,y+1,z+.12]],
    [[x+.88,y,z+.12],[x+.12,y,z+.88],[x+.12,y+1,z+.88],[x+.88,y+1,z+.12]]];
  for(const q of quads){
    const uvs=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
    for(let i=0;i<4;i++){
      b.p.push(q[i][0],q[i][1],q[i][2]);
      b.n.push(0,1,0);
      b.u.push(uvs[i][0],uvs[i][1]);
      b.c.push(.92,.92,.92);
    }
    const s=b.vc;
    b.ix.push(s,s+1,s+2,s,s+2,s+3);
    b.vc+=4;
  }
}
function meshChunk(ch,bs){
  const bl=ch.bl,x0=ch.cx*CH,z0=ch.cz*CH;
  const bufs={op:meshBuf(),cut:meshBuf(),wat:meshBuf()};
  const gb=(x,y,z)=>{
    if(y<0)return B.BEDROCK;
    if(y>=WH)return B.AIR;
    if(x>=0&&x<CH&&z>=0&&z<CH)return bl[bidx(x,y,z)];
    return bs?bs.get(x0+x,y,z0+z):getBlock(x0+x,y,z0+z);
  };
  meshFlags();meshPad(ch,bs);
  const pad=MESH_PAD,OPQ=MESH_OPQ;
  for(let lx=0;lx<CH;lx++)for(let lz=0;lz<CH;lz++)for(let y=0;y<WH;y++){
    const id=bl[bidx(lx,y,lz)];
    if(id===B.AIR)continue;
    const d=DEFS[id];
    if(!MESH_PLAIN[id]){
    if(d.bed){addBed(bufs.cut,lx,y,lz);continue;}
    if(d.crm&&crMesh(bufs,lx,y,lz,d,gb,ch))continue;
    if(d.pcord){piCordMesh(bufs.cut,lx,y,lz,gb,d);continue;}
    if(d.rail){addRail(bufs.cut,lx,y,lz,gb);continue;}
    if(d.railup){addRailUp(bufs.cut,lx,y,lz,d);continue;}
    if(d.ramp){addRamp(bufs.cut,lx,y,lz,d);continue;}
    if(d.door){addDoor(bufs.cut,lx,y,lz,d);continue;}
    if(d.wt){addWallTorch(bufs.cut,lx,y,lz,d);continue;}
    if(d.cross){addCross(bufs.cut,lx,y,lz,d);continue;}
    }
    const pi=(lx+1)*MESH_SX+(y+1)*MESH_SY+lz+1,isOp=d.bucket==='op',cull=MESH_CULL[id],wat=MESH_WAT[id];
    for(let f=0;f<6;f++){
      const F=FACES[f];
      const nid=pad[pi+F.pd];
      if((id===nid&&cull)||OPQ[nid]||(wat&&nid===B.WATER))continue;   /* faceVisible(id,nid), from the flags */
      const ti=f===0?d._t.top:(f===1?d._t.bot:d._t.side);
      const br=[0,0,0,0];
      for(let v=0;v<4;v++){
        let ao=3;
        if(isOp){
          const A=F.pa[v];
          const s1=OPQ[pad[pi+A[0]]],s2=OPQ[pad[pi+A[1]]],cc=OPQ[pad[pi+A[2]]];
          ao=(s1&&s2)?0:3-(s1+s2+cc);
        }
        br[v]=F.sh*(.45+.55*(ao/3));
      }
      const lower=(id===B.WATER&&f===0&&pad[pi+MESH_SY]!==B.WATER)?.12:0;
      addQuad(bufs[d.bucket],lx,y,lz,F,tileUV(ti),br,lower);
    }
  }
  return {op:meshDone(bufs.op),cut:meshDone(bufs.cut),wat:meshDone(bufs.wat)};
}
function disposeChunkMeshes(ch){
  if(ch.meshes)for(const m of ch.meshes){scene.remove(m);m.geometry.dispose();}
  ch.meshes=null;
}
function applyMesh(ch,bufs){
  disposeChunkMeshes(ch);
  ch.meshes=[];
  const mats={op:matOp,cut:matCut,wat:matWat};
  for(const k in bufs){
    const b=bufs[k];
    if(!b.vc)continue;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
    g.setIndex(b.ix);
    const m=new THREE.Mesh(g,mats[k]);
    if(shadowsOn()&&k!=='wat'){m.castShadow=true;m.receiveShadow=true;}
    else if(shadowsOn())m.receiveShadow=true;
    if(TP.hr&&k==='cut'&&HRW.on&&HRW.cutDepth)m.customDepthMaterial=HRW.cutDepth;
    m.position.set(ch.cx*CH,0,ch.cz*CH);
    if(k==='cut')m.renderOrder=1;
    if(k==='wat')m.renderOrder=2;
    scene.add(m);
    ch.meshes.push(m);
  }
  ch.dirty=false;
  if(TP.hr)tpEmit('mesh',ch);
}
let RD=8;
/* A chunk is meshed only once all eight chunks around it hold their blocks, so its faces and corner shading on the chunk edge are
   final the first time: block data is generated one ring beyond the render distance, and that ring is never meshed until the player
   comes closer. (Before, a chunk was meshed as soon as it existed and again as each neighbour arrived, about three times each.)
   createChunk still marks its four neighbours dirty, so a chunk that loses a neighbour to eviction and gets it back is remeshed. */
const MESH_RING=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function updateChunks(){
  const t0=performance.now();
  const pcx=Math.floor(P.x/CH),pcz=Math.floor(P.z/CH);
  const need=[];
  for(let dx=-RD;dx<=RD;dx++)for(let dz=-RD;dz<=RD;dz++){
    const ch=chunks.get(ckey(pcx+dx,pcz+dz));
    if(!ch||ch.dirty)need.push([dx*dx+dz*dz,pcx+dx,pcz+dz]);
  }
  need.sort((a,b)=>a[0]-b[0]);
  for(const nd of need){
    if(performance.now()-t0>8)break;
    let ch=chunks.get(ckey(nd[1],nd[2]));
    if(!ch)ch=createChunk(nd[1],nd[2]);
    for(const o of MESH_RING)if(!chunks.has(ckey(nd[1]+o[0],nd[2]+o[1])))createChunk(nd[1]+o[0],nd[2]+o[1]);
    if(ch.dirty)applyMesh(ch,meshChunk(ch));
  }
  if(frameCount%180===0){
    for(const [k,ch] of chunks){
      if(Math.max(Math.abs(ch.cx-pcx),Math.abs(ch.cz-pcz))>RD+2){
        if(AG_ACTIVE&&ticketHeld(k)){if(ch.meshes){disposeChunkMeshes(ch);}ch.dirty=true;continue;}
        disposeChunkMeshes(ch);
        chunks.delete(k);dropEmptyEdits(k);
      }
    }
  }
}

