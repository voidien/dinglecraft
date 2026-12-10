/* ---- Void Mode ships: the Ship Wand (select a box of blocks, lift it into a ship) ---- */
/* sh_wand.js: Phase 4 stage 4 (docs/VOID_MODE.md), the owner's answer: a wand selects the region that becomes a ship. The
   Ship Wand (item 366) works with right-clicks on blocks: the first sets one corner, the second the opposite corner, and
   one on a block inside the box lifts it into a ship (shipLift); one outside it starts a new box, and sneak + right-click
   clears it. The box is drawn as faint glass while it is set (one mesh, made on first use). No recipe yet: creative
   only (a choice for the owner, on the Running Decisions page). Nothing here runs per frame. */
IT.SHIP_WAND=366;
const SHIP_SEL={a:null,b:null,dim:null,mesh:null};
const SHIP_WHY={side:'Too big: a ship is at most '+SHIP_SIDE+' blocks on a side.',count:'Too many blocks: a ship holds at most 4,096.',
  container:'A chest, furnace or other block with contents is in the box: ships cannot carry those yet.',
  empty:'Nothing solid to lift in that box.',unloaded:'Part of that box is not loaded yet.'};
function shipSay(t){SHIPS.said=t;showToast(t);}
/* the box as [lo, hi) per axis: hi is one past the last block */
function shipSelBox(){const S=SHIP_SEL,b=S.b||S.a;return [0,1,2].map(i=>[Math.min(S.a[i],b[i]),Math.max(S.a[i],b[i])+1]);}
function shipSelShow(){
  const S=SHIP_SEL;
  if(!S.a||S.dim!==DIM){if(S.mesh)S.mesh.visible=false;return;}
  if(!S.mesh){S.mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0x7fe0ff,transparent:true,opacity:0.22,depthWrite:false}));
    S.mesh.renderOrder=3;scene.add(S.mesh);}
  const bx=shipSelBox();
  S.mesh.position.set((bx[0][0]+bx[0][1])/2,(bx[1][0]+bx[1][1])/2,(bx[2][0]+bx[2][1])/2);
  S.mesh.scale.set(bx[0][1]-bx[0][0]+0.04,bx[1][1]-bx[1][0]+0.04,bx[2][1]-bx[2][0]+0.04);S.mesh.visible=true;
}
function shipSelClear(){SHIP_SEL.a=SHIP_SEL.b=null;shipSelShow();}
/* d.puse: true when the click was the wand's */
function shipWandUse(st,hit,dt,edge){
  if(!edge)return false;
  const S=SHIP_SEL;
  if(P.sneak){shipSelClear();shipSay('Ship Wand: box cleared.');return true;}
  if(!hit)return false;
  if(S.dim!==DIM)shipSelClear();
  const p=[hit.x,hit.y,hit.z];
  if(S.a&&S.b){const bx=shipSelBox();
    if(p.every((v,i)=>v>=bx[i][0]&&v<bx[i][1])){
      const r=shipLift(bx[0][0],bx[1][0],bx[2][0],bx[0][1]-1,bx[1][1]-1,bx[2][1]-1);
      if(r.ok){shipSelClear();shipSay('Lifted! A ship of '+r.ship.n+' blocks.');playS('place');}
      else shipSay(SHIP_WHY[r.why]||'That box cannot be lifted.');
      return true;}}
  if(!S.a||S.b){S.a=p;S.b=null;S.dim=DIM;shipSelShow();shipSay('Ship Wand: first corner set. Right-click the opposite corner.');return true;}
  const n=[0,1,2].map(i=>Math.abs(p[i]-S.a[i])+1);
  if(n.some(v=>v>SHIP_SIDE)){shipSay(SHIP_WHY.side+' This box would be '+n.join(' x ')+'.');return true;}
  S.b=p;shipSelShow();
  shipSay('Ship Wand: a '+n.join(' x ')+' box. Right-click a block inside it to lift it into a ship; sneak + right-click clears it.');
  return true;
}
idef(IT.SHIP_WAND,{name:'Ship Wand',icon:'i_stick',stack:1,puse:shipWandUse,
  ipaint:(c)=>{c.clearRect(0,0,16,16);c.fillStyle='#6b4a26';for(let i=0;i<9;i++)c.fillRect(2+i,13-i,2,2);
    c.fillStyle='#bfe9ff';c.fillRect(11,2,3,3);c.fillStyle='#ffffff';c.fillRect(12,3,1,1);
    c.fillStyle='#7fe0ff';c.fillRect(12,0,1,2);c.fillRect(12,5,1,2);c.fillRect(9,3,2,1);c.fillRect(14,3,2,1);}});
VOX_EX.push({SHIP_SEL,shipWandUse,shipSelClear,shipSelBox});
