/* ---- Void Mode ships: the Helm (a block that steers its ship) ---- */
/* sh_helm.js: Phase 4 stage 4, second half (docs/VOID_MODE.md), the owner's answer: a Helm block steers the ship. Block 217
   (B.SHIP_HELM). A ship with a Helm aboard hovers: before each step its velocity eases toward the pilot's wish, the step's
   gravity is cancelled, and its spin eases toward upright, so with nobody at the Helm it stops, rights itself and
   sleeps in the air. Right-click the Helm (on a ship) to take it: W and S move the ship along the way the pilot looks, A
   and D turn it, Space rises and Shift sinks. Right-click again to let go, which is refused while no ground lies within
   3 blocks under the pilot, unless a Floor Magnet aboard gives a deck to stand on (sh_magnet.js). The pilot rides as P.ride, a {t:'helm'} ride,
   kept at its place in ship space and turned with the ship. No recipe yet: creative only. Its three tiles register at
   boot after every other (shipTiles, from buildAtlas, right after crTiles), seeded by name, so no older slot moves. */
B.SHIP_HELM=217;
const SHIP_HELM={fwd:10,up:5,turn:0.8,right:4,ease:2.5,land:3,tiled:0,
  tiles:['sh_helm_t','sh_helm_s','sh_helm_b']};
function shipTiles(){if(SHIP_HELM.tiled)return;SHIP_HELM.tiled=1;for(const n of [...SHIP_HELM.tiles,...SHIP_MAG.tiles])tile(n,c=>shipTilePaint(n,c));}
function shipTilePaint(n,c){const f=SHIP_TDEF[n];if(f)f(c,mulberry32(crHash(n)));}
function shipPlank(c,R){fillN(c,R,'#6e4826',.08);c.fillStyle=shade('#6e4826',-.25);for(let y=3;y<16;y+=4)c.fillRect(0,y,16,1);}
const SHIP_TDEF={
  sh_helm_b:(c,R)=>shipPlank(c,R),
  sh_helm_s:(c,R)=>{shipPlank(c,R);const W='#d9a54a',D='#4a2e14';
    for(let a=0;a<8;a++){const co=Math.cos(a*Math.PI/4),si=Math.sin(a*Math.PI/4);
      for(let r=2;r<=7;r++)px(c,Math.round(7.5+co*r),Math.round(7.5+si*r),r===7?D:W);}
    for(let a=0;a<40;a++){const t=a/40*Math.PI*2;px(c,Math.round(7.5+Math.cos(t)*4.5),Math.round(7.5+Math.sin(t)*4.5),W);}
    c.fillStyle=D;c.fillRect(6,6,4,4);c.fillStyle='#f2cf7a';c.fillRect(7,7,2,2);},
  sh_helm_t:(c,R)=>{shipPlank(c,R);c.fillStyle='#8a6a2a';c.beginPath();c.arc(8,8,6,0,7);c.fill();
    c.fillStyle='#e9e2c8';c.beginPath();c.arc(8,8,5,0,7);c.fill();
    c.fillStyle='#b03028';c.fillRect(7,3,2,5);c.fillStyle='#2a2a30';c.fillRect(7,8,2,5);c.fillStyle='#d9a54a';c.fillRect(7,7,2,2);}
};
def(B.SHIP_HELM,{name:'Helm',tiles:{top:'sh_helm_t',side:'sh_helm_s',bot:'sh_helm_b'},hard:1.5,toolClass:'axe'});
/* the ship's heading, as a yaw: forward is (-sin yaw, -cos yaw), the ship's own forward its -z */
function shipHeading(q){const f=SHP_RIGID.qrot(q,SHP_RIGID.v3(0,0,-1));return Math.atan2(-f.x,-f.z);}
/* the nearest ship block on the ray from e along l, within max: {s, hit} (hit in grid coordinates, t its distance) or null */
function shipPick(e,l,max){
  const R=SHP_RIGID;let best=null;
  for(const s of SHIPS.list){if(s.dim!==DIM)continue;const b=s.body,o=R.toShip(b,R.v3(e[0],e[1],e[2])),
    d=R.qrot({w:b.q.w,x:-b.q.x,y:-b.q.y,z:-b.q.z},R.v3(l[0],l[1],l[2]));
    const h=raycastB(o.x,o.y,o.z,d.x,d.y,d.z,max,s.grid);
    if(h&&h.t<=max&&(!best||h.t<best.hit.t))best={s,hit:h};}
  return best;
}
/* the pilot's input this frame: f ahead/astern, u up/down, t turn (left positive), or null with nobody at a Helm */
function shipHelmInput(){
  const c=SHIPS.pilot;
  if(!c||!P||P.ride!==c||P.dead||modalOpen())return null;
  return {s:c.ship,f:(KEY.KeyW?1:0)-(KEY.KeyS?1:0),u:(KEY.Space?1:0)-(KEY.ShiftLeft?1:0),t:(KEY.KeyA?1:0)-(KEY.KeyD?1:0)};
}
/* before each step: every awake ship with a Helm in this dimension eases toward its wish and cancels the step's gravity */
function shipHelmDrive(dt){
  const H=SHIP_HELM,R=SHP_RIGID,k=1-Math.exp(-dt*H.ease),g=SHIPS.opts.g,inp=shipHelmInput();
  for(const s of SHIPS.list){
    if(s.dim!==DIM||!s.helms)continue;
    const b=s.body,my=inp&&inp.s===s?inp:null;
    if(b.asleep){if(!my||!(my.f||my.u||my.t))continue;R.wake(b);}
    const wx=my?-Math.sin(P.yaw)*my.f*H.fwd:0,wz=my?-Math.cos(P.yaw)*my.f*H.fwd:0,wy=my?my.u*H.up:0;
    b.v=R.v3(b.v.x+(wx-b.v.x)*k,b.v.y+(wy-b.v.y)*k-g*dt,b.v.z+(wz-b.v.z)*k);
    const up=R.qrot(b.q,R.v3(0,1,0)),tx=-up.z*H.right,ty=my?my.t*H.turn:0,tz=up.x*H.right;
    b.w=R.v3(b.w.x+(tx-b.w.x)*k,b.w.y+(ty-b.w.y)*k,b.w.z+(tz-b.w.z)*k);
  }
}
/* after the ships move: the pilot keeps its place in ship space and turns with the ship */
function shipHelmSeat(){
  const c=SHIPS.pilot;if(!c)return;
  if(!P||P.ride!==c||P.dead||c.ship.dim!==DIM||!SHIPS.list.includes(c.ship)){shipHelmDrop();return;}
  const R=SHP_RIGID,b=c.ship.body,p=R.toWorld(b,c.lp),hy=shipHeading(b.q);
  let dy=hy-c.hy;dy-=Math.round(dy/(Math.PI*2))*Math.PI*2;c.hy=hy;P.yaw+=dy;
  c.x=p.x;c.y=p.y;c.z=p.z;c.vx=b.v.x;c.vy=b.v.y;c.vz=b.v.z;
  P.x=p.x;P.y=p.y;P.z=p.z;P.vx=b.v.x;P.vy=b.v.y;P.vz=b.v.z;P.fallD=0;
  updateCamera();
}
function shipHelmDrop(){if(P&&SHIPS.pilot&&P.ride===SHIPS.pilot)P.ride=null;SHIPS.pilot=null;}
/* ground within SHIP_HELM.land blocks under the pilot's feet */
function shipHelmLanded(){const x=Math.floor(P.x),y=Math.floor(P.y+1e-6),z=Math.floor(P.z);
  for(let k=0;k<=SHIP_HELM.land;k++)if(solidAt(x,y-k,z))return true;return false;}
/* doUse, on a right-click's edge: true when the click was the Helm's (taking it, or letting go) */
function shipHelmUse(e,l,hit){
  const c=SHIPS.pilot;
  if(c&&P.ride===c){
    if(!shipHelmLanded()&&!shipMagField(c.ship).mags){shipSay('Land first: bring the ship within '+SHIP_HELM.land+' blocks of the ground to let go of the Helm, or put a Floor Magnet aboard.');return true;}
    const bv=c.ship.body.v;shipHelmDrop();P.vx=bv.x;P.vy=bv.y;P.vz=bv.z;P.fallD=0;shipSay('You let go of the Helm.');return true;}
  if(P.ride||!SHIPS.list.length)return false;
  const pk=shipPick(e,l,hit?hit.t:REACH);
  if(!pk||pk.hit.id!==B.SHIP_HELM)return false;
  const R=SHP_RIGID,b=pk.s.body;
  SHIPS.pilot=P.ride={t:'helm',ship:pk.s,lp:R.toShip(b,R.v3(P.x,P.y,P.z)),x:P.x,y:P.y,z:P.z,vx:0,vy:0,vz:0,spd:0,seatY:0,eyeH:1.62,dead:false,hy:shipHeading(b.q)};
  shipSay('You take the Helm. W and S: ahead and astern, A and D: turn, Space: up, Shift: down. Right-click to let go.');
  playS('place');
  return true;
}
VOX_EX.push({SHIP_HELM,shipTiles,shipHeading,shipPick,shipHelmDrive,shipHelmSeat,shipHelmDrop,shipHelmLanded,shipHelmUse});
