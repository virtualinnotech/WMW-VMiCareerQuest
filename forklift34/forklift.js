/* Construction forklift. Uses the venue's GLB, matrix, renderer and navigation APIs. */
const Forklift34 = (() => {
  'use strict';
  const SCALE = .48, NAV = ManufacturingDogNav20;
  // Measured from the supplied GLB, in forklift-local model units.
  const CUSHION={x:.0707,y:.8226,z:-.103,xHalf:.142,zBack:-.246,zFront:.015,canopy:1.4764};
  const CHASSIS={minX:-.426,maxX:.426,minZ:-.911,maxZ:.865};
  const GUARD={minX:-.4314,maxX:.4314,minZ:.790,maxZ:.980,maxLift:.7064,bottom:.0654};
  const PALLET={halfX:.24,halfZ:.285,height:.27,underside:.065};
  const LEVELS=[0,.325,.65], DELIVERY_TARGET=3, MAX_LIFT=1.53;
  const CARGO=[
    {name:'Produce crates',kg:180,type:'produce',height:.215,color:[.26,.57,.23,1]},
    {name:'Paper cartons',kg:120,type:'boxes',height:.224,color:[.64,.42,.22,1]},
    {name:'Machine parts',kg:540,type:'cases',height:.272,color:[.30,.43,.54,1]},
    {name:'Steel drums',kg:420,type:'drums',height:.27,color:[.12,.36,.59,1]},
    {name:'Safety supplies',kg:210,type:'cases',height:.226,color:[.76,.37,.105,1]},
    {name:'Glass bottles',kg:320,type:'boxes',height:.266,color:[.52,.37,.58,1]},
    {name:'Tool chests',kg:470,type:'cases',height:.257,color:[.55,.22,.19,1]},
    {name:'Seed crates',kg:250,type:'produce',height:.225,color:[.58,.64,.26,1]},
  ];
  const seatFits=new WeakMap(), warehouseMeshes=new Map();
  const f = {status: 'waiting', mounted: false, x: 0, z: 0, yaw: 0, speed: 0,
    lift: 0, distance: 0, steer: 0, carrying: false, delivered: false, seconds: 0,
    bumps: 0, bumpTime: 0, deliveredCount:0, deliveryTarget:DELIVERY_TARGET, loadWeight:0, loadName:null, statusMessage:'', model: null, grid: null, saved: null, error: null,
    area: null, points: 0, beaconTime: 0};
  const controls = new Set(), parts = [], textures = [], nodes = [], worlds = [];
  let json, parents, order, pallets=[], racks=[], bays=[], posts=[], pallet, destination, origin, panel, prompt, cube, drum, beacon, loading, groundPaint;
  let statusesUntil=0;
  const displacedStaff=new Map();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const floor = () => floorHeightAt(f.x, f.z);
  const local = (x, z, yaw = f.yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];
  const socket = () => {const p = local(0, 1.35 * SCALE); return [f.x + p[0], f.z + p[1]];};
  const near = () => f.status === 'ready' && !state.overview && Math.hypot(player.position[0]-f.x, player.position[2]-f.z)<1.15 && Math.abs(player.position[1]-floor())<1;
  const editing = () => ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  const blockedUI = () => editing() || window.CharacterInspector?.active || window.HubGuide?.snapshot().dialogOpen || state.paused ||
    document.body.classList.contains('tour-running') || ['controlsPopup','missionListOverlay'].some(id=>$(id)&&!$(id).classList.contains('hidden'));

  function insideArea(x,z,padding=0) {
    const b=f.area;return !!b&&x>b[0]-padding&&x<b[2]+padding&&z>b[1]-padding&&z<b[3]+padding;
  }
  function crowdObstacles() {
    if(!f.mounted||!f.area)return [];
    const [x,z,xx,zz]=f.area,p=.5;
    return [[[x-p,z-p],[xx+p,z-p],[xx+p,zz+p],[x-p,zz+p]]];
  }
  function clearPracticeArea() {
    if(!f.mounted)return;
    const sim=crowdState.sim,g=sim?.grid||HubGuide.grid();
    if(!g?.valid)return;
    let safe;
    function outside(x,z) {
      // Only search when someone actually enters the reserved area.
      if(!safe)safe=Array.from(g.valid,id=>CrowdCore.point(g,id)).filter(p=>!insideArea(...p,.6));
      let best=null,distance=Infinity;
      for(const p of safe){const d=(p[0]-x)**2+(p[1]-z)**2;if(d<distance){best=p;distance=d;}}
      return best;
    }
    for(const group of sim?.groups||[])if(group.members.some(a=>insideArea(a.x,a.z,.45))){
      for(const a of group.members){a.groupId=null;a.localGoal=null;a.holdMode=null;a.groupArrived=false;a.target=null;}
      group.expires=-1;
    }
    if(sim?.groups)sim.groups=sim.groups.filter(group=>group.expires>=0);
    for(const a of sim?.agents||[]){
      if(!insideArea(a.x,a.z,.45)&&!insideArea(a.renderX??a.x,a.renderZ??a.z,.45))continue;
      const p=outside(a.x,a.z);if(!p)continue;
      a.x=a.px=a.renderX=p[0];a.z=a.pz=a.renderZ=p[1];a.vx=a.vz=0;a.target=null;a.localGoal=null;
      if(a.stationed&&a.station)a.station={...a.station,x:p[0],z:p[1]};
      if(a.position)a.position=[p[0],floorHeightAt(...p)+.004,p[1]];
    }
    const staff=[...crowdState.staff,...characterState.actors.filter(a=>!a.player),...(window.EventFlow22?.visible()||[])];
    for(const a of staff){
      if(!a.position||!insideArea(a.position[0],a.position[2],.45))continue;
      const p=outside(a.position[0],a.position[2]);if(!p)continue;
      if(!displacedStaff.has(a))displacedStaff.set(a,[...a.position]);
      a.position=[p[0],floorHeightAt(...p)+.004,p[1]];
    }
  }
  function reopenArea() {
    for(const [a,position] of displacedStaff)a.position=position;
    displacedStaff.clear();window.Crowd?.invalidate();
  }
  const beaconLit=()=>f.mounted&&(f.beaconTime<.12||(f.beaconTime>.22&&f.beaconTime<.34));

  function makeGrid() {
    const sector = DISCOVERY_LAYOUT.sectors.find(s => s.industry === 'Construction');
    const rectangles = colliders.filter(o => !o.boundary && o.hi[1]>.30 && o.lo[1]<1.1)
      .map(o => [o.lo[0],o.lo[2],o.hi[0],o.hi[2]]);
    return NAV.build({bounds: [...sector.min,...sector.max], rectangles,
      polygons: [...shippedBooths.values()].filter(r=>r.industry==='Construction').map(r=>footprint(r,r.placement)),
      gateReservations: DISCOVERY_LAYOUT.gates.filter(g=>g.industry==='Construction').map(g=>g.keepClear), radius:.91, step:.16});
  }
  const sessionBounds=[35.05,3.85,57.95,24.35];
  function warehousePlan(g,start){
    const [sx,sz]=start;
    const cells=g.valid.map(i=>NAV.point(g,i));
    const positions=[{x:sx,z:sz+1.30,yaw:0,kind:'floor'}];
    const used=positions.slice(),rackPlan=[],bayPlan=[];
    const headings=[0,Math.PI/2,-Math.PI/2,Math.PI];
    function allocate(kind,wish,spacing){
      const [x0,z0]=wish;
      const ranked=cells.map(([x,z])=>({x,z,score:(x-x0)**2+(z-z0)**2+.025*((x-sx)**2+(z-sz)**2)})).sort((a,b)=>a.score-b.score);
      for(const {x,z} of ranked){
        if(Math.hypot(x-sx,z-sz)<1.62||Math.hypot(x-sx,z-sz)>13)continue;
        if(x<sessionBounds[0]+.78||x>sessionBounds[2]-.78||z<sessionBounds[1]+.78||z>sessionBounds[3]-.78)continue;
        if(used.some(p=>Math.hypot(p.x-x,p.z-z)<spacing))continue;
        for(const yaw of headings){
          const approach=d=>[x-Math.sin(yaw)*d,z-Math.cos(yaw)*d];
          const near=approach(.7554),entry=approach(1.56);
          if(!NAV.freeSegment(g,...entry,...near)||used.some(p=>{
            const q=local(p.x-x,p.z-z,-yaw);return Math.abs(q[0])<.72&&q[1]<.23&&q[1]>-1.9;
          }))continue;
          // Existing parking rows must not be blocked by a newly placed load.
          if(used.some(p=>{const q=local(x-p.x,z-p.z,-p.yaw);return Math.abs(q[0])<.71&&q[1]<.23&&q[1]>-1.72;}))continue;
          const point={x,z,yaw,kind,entry};used.push(point);return point;
        }
      }
      return null;
    }
    for(const wish of [[sx-1.90,sz+3.50],[sx-.12,sz+5.45]]){
      const match=allocate('rack',wish,1.54);
      if(match)rackPlan.push({...match,id:'rack-'+(rackPlan.length+1)});
    }
    for(let i=0;i<DELIVERY_TARGET;i++){
      // Distinct delivery spaces opened before optional bonus loads.
      const match=allocate('bay',[sx-3.56+i*1.22,sz+8.0],1.13);
      if(match)bayPlan.push({...match,id:i});
    }
    if(rackPlan.length<2||bayPlan.length<DELIVERY_TARGET)return null;
    const spare=allocate('floor',[sx-2.38,sz+.86],1.11);
    if(spare)positions.push(spare);
    const refs=[start,...used.flatMap(p=>[[p.x,p.z],...(p.entry?[p.entry]:[])])];
    const xx=refs.map(p=>p[0]),zz=refs.map(p=>p[1]);
    const area=[Math.max(sessionBounds[0],Math.min(...xx)-1.55),Math.max(sessionBounds[1],Math.min(...zz)-1.55),
      Math.min(sessionBounds[2],Math.max(...xx)+1.55),Math.min(sessionBounds[3],Math.max(...zz)+1.55)];
    // Ensure a route to every staging entry stays in the challenge even when
    // earlier bays are occupied. A square can be empty on the map yet be cut
    // off by the other racks; do not use such a layout.
    const mask=g.blocked.slice(),queue=new Int32Array(mask.length),first=NAV.cell(g,...start);
    const right=x=>x>area[0]+.63&&x<area[2]-.63;
    const forward=z=>z>area[1]+.63&&z<area[3]-.63;
    for(const id of g.valid){
      const [x,z]=NAV.point(g,id);
      if(!right(x)||!forward(z)||used.some(p=>{
        const q=local(x-p.x,z-p.z,-p.yaw);
        return p.kind==='rack'?Math.abs(q[0])<.71&&q[1]>-.66&&q[1]<.69:
          Math.abs(q[0])<.49&&Math.abs(q[1])<.59;
      }))mask[id]=1;
    }
    if(first<0||mask[first])return null;
    let head=0,tail=1;queue[0]=first;mask[first]=2;
    while(head<tail){
      const id=queue[head++],x=id%g.nx,z=Math.floor(id/g.nx);
      for(const j of [x>0?id-1:-1,x+1<g.nx?id+1:-1,z>0?id-g.nx:-1,z+1<g.nz?id+g.nx:-1]){
        if(j<0||mask[j])continue;mask[j]=2;queue[tail++]=j;
      }
    }
    if(used.some(p=>p.entry&&mask[NAV.cell(g,...p.entry)]!==2))return null;
    const cargo=[...positions.map(p=>({...p,y:0,rack:null,level:0})),...rackPlan.flatMap(r=>LEVELS.map((y,level)=>({x:r.x,z:r.z,y,yaw:r.yaw,rack:r.id,level})))].map((home,i)=>({...CARGO[i],...home,home:{...home},id:i+1,spill:null,bay:null}));
    const fixed=rackPlan.flatMap(r=>[-.43,.43].flatMap(x=>[-.35,.39].map(z=>{
      const q=local(x,z,r.yaw);
      return {x:r.x+q[0],z:r.z+q[1],yaw:r.yaw,halfX:.038,halfZ:.038,y:0,height:1.09};
    })));
    return {racks:rackPlan,bays:bayPlan,pallets:cargo,posts:fixed,area};
  }
  async function load() {
    const r = await fetch('./forklift34/forklift.glb');
    if (!r.ok) throw Error('Forklift model could not load ('+r.status+').');
    const {json:j,bin}=parseGLB(await r.arrayBuffer()); json=j;
    parents=new Map(); order=[];
    j.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parents.set(c,i)));
    function visit(i) {order.push(i); for(const c of j.nodes[i].children||[]) visit(c);}
    for(const i of j.scenes[j.scene||0].nodes) visit(i);
    const cache=new Map();
    async function texture(i) {if(i==null)return null;if(!cache.has(i)){const t=await embeddedGLBTexture(j,bin,i);cache.set(i,t);textures.push(t);}return cache.get(i);}
    for(let i=0;i<j.nodes.length;i++) {
      const n=j.nodes[i]; nodes[i]={...n,translation:[...(n.translation||[0,0,0])],rotation:[...(n.rotation||[0,0,0,1])]};
      if(n.mesh===undefined)continue;
      for(const p of j.meshes[n.mesh].primitives) {
        const a=Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,accessor(j,bin,v)]));
        const indices=p.indices===undefined?Uint32Array.from({length:a.POSITION.length/3},(_,k)=>k):accessor(j,bin,p.indices);
        const normal=a.NORMAL||geometryNormals(a.POSITION,indices), data=new Float32Array(a.POSITION.length*2);
        for(let k=0;k<a.POSITION.length;k+=3)data.set([...a.POSITION.subarray(k,k+3),...normal.subarray(k,k+3)],k*2);
        const mat=j.materials[p.material]||{}, pbr=mat.pbrMetallicRoughness||{};
        const batch=uploadBatch(data,indices,{uv:a.TEXCOORD_0,color:pbr.baseColorFactor||[1,1,1,1],
          baseTexture:await texture(pbr.baseColorTexture?.index),normalTexture:await texture(mat.normalTexture?.index),
          rough:.65,metal:.12,doubleSided:mat.doubleSided,animated:true,name:n.name});
        parts.push({node:i,batch});
      }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null);
  }
  function reset() {
    if(f.mounted)exit();
    if(f.mounted)return;
    try {
      f.grid=makeGrid();
      // Find a straight, clear initial approach in the same connected floor region.
      let start,plan;
      const candidates=f.grid.valid.map(id=>NAV.point(f.grid,id)).filter(([x,z])=>NAV.freeSegment(f.grid,x,z,x,z+1.6))
        .sort((p,q)=>Math.hypot(p[0]-56.4,p[1]-5.3)-Math.hypot(q[0]-56.4,q[1]-5.3));
      // Prefer the familiar practice corner, but test alternatives instead of
      // laying racks or delivery bays across existing booths.
      const tried=[];
      for(const p of candidates){
        if(tried.some(t=>Math.hypot(t[0]-p[0],t[1]-p[1])<1.15))continue;
        tried.push(p);plan=warehousePlan(f.grid,p);if(plan){start=p;break;}
        if(tried.length>=16)break;
      }
      if(!start)throw Error('The warehouse needs a clear connected practice corner for two racks and three bays.');
      ({pallets,racks,bays,posts}=plan);
      pallet=pallets[0];destination=[bays[0].x,bays[0].z];
      origin=start; f.x=start[0];f.z=start[1];f.yaw=0;f.speed=0;f.lift=0;f.distance=0;f.steer=0;
      f.area=plan.area;statusesUntil=0;
      Object.assign(f,{carrying:false,delivered:false,seconds:0,bumps:0,points:0,beaconTime:0,onPallet:false,
        deliveredCount:0,loadWeight:0,loadName:null,statusMessage:'',boosting:false,status:'ready',error:null});
      if($('forkliftResult34'))$('forkliftResult34').hidden=true;
      updateUI();
    } catch(e) {f.status='blocked';f.error=e.message;updateUI();}
  }
  async function init() {
    ui(); if(loading)return loading; if(f.model)return reset();
    f.status='loading';updateUI();
    loading=(async()=>{try {await load();cube=createCube();beacon=createSphere();f.model=true;reset();}
      catch(e){for(const {batch:b} of parts){for(const k of ['vbo','ibo','uvbo'])if(b[k])gl.deleteBuffer(b[k]);gl.deleteVertexArray(b.vao);}parts.length=0;for(const t of textures)releaseEmbeddedTexture(t);textures.length=0;f.status='error';f.error=e.message;updateUI();}
      finally {loading=null;}})();return loading;
  }
  function visit() {
    if(f.status!=='ready'||window.Farming36?.mounted)return;
    if(f.mounted)return;
    const p=exitPosition();if(!p){toast('The forklift doorway is blocked.');return;}
    places['construction-forklift']={label:'Construction forklift challenge',p,scaledPlayer:true,yaw:Math.atan2(p[0]-f.x,p[2]-f.z)};
    teleport('construction-forklift');canvas.focus();
  }
  function enter() {
    if(!near()||blockedUI()||window.Farming36?.mounted)return;
    f.venueStand=[...player.position];f.saved={firstPerson:state.firstPerson,radius:state.radius,orbitYaw:state.orbitYaw,pitch:state.pitch,ghost:state.ghost};
    f.mounted=true;state.overview=null;state.ghost=false;state.firstPerson=false;state.radius=2.6;state.orbitYaw=0;state.pitch=.12;
    f.beaconTime=0;clearPracticeArea();window.Crowd?.invalidate();
    keys.clear();controls.clear();seatPlayer();canvas.focus();updateUI();
  }
  function exitPosition() {
    for(const side of [1,-1])for(const offset of [.75,1,1.2]) {
      const p=local(side*offset,-.1),x=f.x+p[0],z=f.z+p[1];
      if(x<34.9||x>58.1||z<3.7||z>24.5)continue;
      const y=floorHeightAt(x,z)+PHYSICS.radii[1]+.003;
      const q=resolveEllipsoid([x,y,z],[0,0,0]);
      if(Math.hypot(q.position[0]-x,q.position[2]-z)<.02)return q.position;
    }return null;
  }
  function exit(toVenue=false) {
    if(!f.mounted)return;
    if(toVenue!==true&&Math.abs(f.speed)>.05){toast('Stop before exiting the forklift.');return;}
    const p=toVenue===true?f.venueStand:exitPosition();if(!p){toast('Both exits are blocked. Move to clear floor.');return;}f.speed=0;
    f.mounted=false;reopenArea();Object.assign(state,f.saved);player.position=p;player.vy=0;player.walkAmount=0;
    keys.clear();controls.clear();updateCamera(0,true);updateUI();
  }
  const quaternionMultiply = ([x,y,z,w],[a,b,c,d]) => [w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];
  const aroundX=angle=>[Math.sin(angle/2),0,0,Math.cos(angle/2)];
  const copyPose=n=>({translation:[...(n.translation||[0,0,0])],rotation:[...(n.rotation||[0,0,0,1])],scale:[...(n.scale||[1,1,1])],...(n.matrix?{matrix:n.matrix}:{})});
  function seatFit(a,requestedScale) {
    const m=a.model,cached=seatFits.get(m);
    if(cached?.requestedScale===requestedScale)return cached;
    const pose=m.j.nodes.map(copyPose),world=[];
    const rebuild=()=>{for(const i of m.order)world[i]=mm(world[m.parents.get(i)]||IDENTITY,trs(pose[i]));};
    const find=name=>m.j.nodes.findIndex(n=>(n.name||'').split(':').pop()===name);
    rebuild();
    const hip=m.skins[0]?.joints[0],h=world[hip];
    // Seat the hips, not the standing origin. Reset to a stable bind-based
    // pose so idle breathing cannot bob the contact point through the seat.
    const lean=find('Spine');
    if(lean>=0){delete pose[lean].matrix;pose[lean].rotation=quaternionMultiply(aroundX(m.id==='player_boy'?.68:.52),pose[lean].rotation);}
    for(const side of ['Left','Right'])for(const [part,angle] of [['UpLeg',Math.PI/2],['Leg',-Math.PI/2]]){
      const i=find(side+part);
      if(i<0)continue;
      delete pose[i].matrix;pose[i].rotation=quaternionMultiply(pose[i].rotation,aroundX(angle));
    }
    rebuild();
    // Skin only pelvis/upper-leg vertices in the cushion footprint. This is
    // computed once per selected avatar, never per frame or for the crowd.
    const support=new Set([hip,find('LeftUpLeg'),find('RightUpLeg')]);
    const samples=[];
    let headY=-Infinity;
    for(const part of m.parts){
      const source=part.source,skin=m.skins[part.skin];
      if(!source?.weights||!source?.joints||!skin)continue;
      const bones=skin.joints.map((j,k)=>mm(world[j],skin.ibm.subarray(k*16,k*16+16)));
      for(let i=0;i<source.positions.length/3;i++){
        const ix=i*4;
        let weight=0;
        for(let k=0;k<4;k++)if(support.has(skin.joints[source.joints[ix+k]]))weight+=source.weights[ix+k];
        const px=source.positions[i*3],py=source.positions[i*3+1],pz=source.positions[i*3+2];
        const upper=py>m.lo[1]+(m.hi[1]-m.lo[1])*.55;
        if(weight<.55&&!upper)continue;
        const point=[0,0,0];
        for(let k=0;k<4;k++){
          const w=source.weights[ix+k];if(w<=0)continue;
          const q=tp(bones[source.joints[ix+k]],px,py,pz);
          for(let axis=0;axis<3;axis++)point[axis]+=q[axis]*w;
        }
        if(weight>=.55)samples.push(point);
        if(upper)headY=Math.max(headY,point[1]+m.offset[1]);
      }
    }
    let scale=requestedScale,anchor,count=0;
    function mountAt(s){
      anchor=[CUSHION.x*SCALE-(h[12]+m.offset[0])*s,0,CUSHION.z*SCALE-(h[14]+m.offset[2])*s];
      let lift=-Infinity;count=0;
      for(const point of samples){
        const x=(anchor[0]+(point[0]+m.offset[0])*s)/SCALE,z=(anchor[2]+(point[2]+m.offset[2])*s)/SCALE;
        if(Math.abs(x-CUSHION.x)>CUSHION.xHalf||z<CUSHION.zBack||z>CUSHION.zFront)continue;
        const rim=Math.max(0,Math.abs(x-CUSHION.x)-.106)*.31;
        lift=Math.max(lift,(CUSHION.y+rim)*SCALE-(point[1]+m.offset[1])*s);
        count++;
      }
      // Some compatibility/test avatars lack geometry. Estimate contact using
      // their pelvis and height, rather than the old adult standing offset.
      if(!Number.isFinite(lift))lift=CUSHION.y*SCALE-(h[13]+m.offset[1])*s+(m.hi[1]-m.lo[1])*s*.12;
      anchor[1]=lift+.004;
      return anchor[1]+headY*s;
    }
    // Preserve cushion contact if a taller hairstyle would intersect the
    // underside of the cage. Only the mounted render scale is adjusted.
    const ceiling=CUSHION.canopy*SCALE-.004;
    let top=mountAt(scale);
    for(let k=0;k<4&&top>ceiling;k++){
      scale*=Math.max(.75,(ceiling-CUSHION.y*SCALE)/(top-CUSHION.y*SCALE));
      top=mountAt(scale);
    }
    const controls=[
      {name:'Left',x:.124},{name:'Right',x:.0055}
    ].map(({name,x})=>({upper:find(name+'Arm'),elbow:find(name+'ForeArm'),palm:find(name+'HandMiddle1')>=0?find(name+'HandMiddle1'):find(name+'HandIndex1'),hand:find(name+'Hand'),target:[x,.975,.148]}));
    // The world transform is translation + vehicle yaw, so solve steering in
    // forklift-local coordinates and reuse the fitted pose while it moves.
    for(const arm of controls){
      const end=arm.palm>=0?arm.palm:arm.hand;
      if(arm.upper<0||arm.elbow<0||end<0)continue;
      const target=arm.target.map((t,i)=>(t*SCALE-anchor[i])/scale-m.offset[i]);
      for(let iteration=0;iteration<18;iteration++){
        if(Math.hypot(...sub(world[end].slice(12,15),target))*scale<.003)break;
        for(const joint of [arm.elbow,arm.upper]){
          const inv=CharacterFitting.invert4(world[m.parents.get(joint)]||IDENTITY),origin=tp(inv,...world[joint].slice(12,15));
          const from=norm(sub(tp(inv,...world[end].slice(12,15)),origin)),to=norm(sub(tp(inv,...target),origin));
          const d=clamp(dot(from,to),-1,1),axis=d<-.99999?norm(cross(from,Math.abs(from[0])<.8?[1,0,0]:[0,1,0])):cross(from,to);
          delete pose[joint].matrix;
          pose[joint].rotation=quaternionMultiply(norm([...axis,d<-.99999?0:1+d]),pose[joint].rotation);
          rebuild();
        }
      }
    }
    const fit={requestedScale,scale,anchor,pose,arms:controls,contactSamples:count};seatFits.set(m,fit);return fit;
  }
  function seatPlayer() {
    const a=characterState.player;
    const fit=a?seatFit(a,a.model.scale*sectorScaleAt(f.x,f.z)):null;
    const [x,y,z]=fit?.anchor??[CUSHION.x*SCALE,0,CUSHION.z*SCALE],p=local(x,z);
    player.position=[f.x+p[0],floor()+y+PHYSICS.radii[1],f.z+p[1]];
    player.yaw=f.yaw+Math.PI;player.walkAmount=0;player.vy=0;player.grounded=true;
  }
  function seatedScale(a) {
    if(!f.mounted||!a.player)return 1;
    const scale=a.model.scale*sectorScaleAt(f.x,f.z);
    return seatFit(a,scale).scale/scale;
  }
  function seatedPose(a) {
    if(!f.mounted||!a.player)return;
    const fit=seatFit(a,a.model.scale*sectorScaleAt(f.x,f.z));
    a.forkliftArms=fit.arms;
    for(let i=0;i<a.pose.length;i++)a.pose[i]=copyPose(fit.pose[i]);
  }
  function boxOverlap(a,b){
    const [dx,dz]=local(b.x-a.x,b.z-a.z,-a.yaw);
    const r=b.yaw-a.yaw,c=Math.cos(r),n=Math.sin(r),C=Math.abs(c),N=Math.abs(n);
    return Math.max(0,Math.min(a.halfX+b.halfX*C+b.halfZ*N-Math.abs(dx),
      a.halfZ+b.halfX*N+b.halfZ*C-Math.abs(dz),
      b.halfX+a.halfX*C+a.halfZ*N-Math.abs(c*dx-n*dz),
      b.halfZ+a.halfX*N+a.halfZ*C-Math.abs(n*dx+c*dz)));
  }
  const volume=(load,x=load.x,z=load.z,yaw=load.yaw,y=load.y)=>({x,z,yaw,
    halfX:load.halfX??PALLET.halfX,halfZ:load.halfZ??PALLET.halfZ,lo:floorHeightAt(x,z)+y,hi:floorHeightAt(x,z)+y+load.height});
  const overlapsHeight=(a,b)=>a.lo<b.hi-.004&&b.lo<a.hi-.004;
  const solids=()=>[...pallets.filter(p=>!p.spill&&(!f.carrying||p!==pallet)),...posts];
  function palletOverlap(x,z,yaw){
    const floorY=floorHeightAt(x,z);
    function truckPart(b,lo,hi){
      const q=local((b.maxX+b.minX)*SCALE/2,(b.maxZ+b.minZ)*SCALE/2,yaw);
      return {x:x+q[0],z:z+q[1],yaw,halfX:(b.maxX-b.minX)*SCALE/2,halfZ:(b.maxZ-b.minZ)*SCALE/2,lo:floorY+lo,hi:floorY+hi};
    }
    const chassis=truckPart(CHASSIS,0,.415),guard=truckPart(GUARD,(f.lift+GUARD.bottom)*SCALE,(f.lift+GUARD.maxLift)*SCALE);
    const offset=f.carrying?local(...f.loadOffset,yaw):null;
    const carried=offset?volume(pallet,x+offset[0],z+offset[1],yaw+f.loadYaw,loadBase(x+offset[0],z+offset[1],f.lift,floorY)):null;
    let collision=0;
    for(const obstacle of solids()){
      if(Math.hypot(obstacle.x-x,obstacle.z-z)>1.70)continue;
      const b=volume(obstacle);
      for(const a of [chassis,guard,carried])if(a&&overlapsHeight(a,b))collision=Math.max(collision,boxOverlap(a,b));
    }
    return collision;
  }
  function palletTravel(x,z,yaw){
    const before=palletOverlap(f.x,f.z,f.yaw)+1e-6;
    if(palletOverlap(x,z,yaw)<=before)return {x,z,yaw,hit:false};
    // Move only to first contact. Backing away or easing a turn remains possible.
    let lo=0,hi=1;
    for(let i=0;i<10;i++){
      const t=(lo+hi)*.5;
      if(palletOverlap(f.x+(x-f.x)*t,f.z+(z-f.z)*t,f.yaw+(yaw-f.yaw)*t)>before)hi=t;
      else lo=t;
    }
    return {x:f.x+(x-f.x)*lo,z:f.z+(z-f.z)*lo,yaw:f.yaw+(yaw-f.yaw)*lo,hit:true};
  }
  function insertion(load){
    if(!load||load.spill)return [0,0];
    return [-.1795,.1795].map(tine=>{
      const endpoints=[.938,1.7911].map(z=>{
        const p=local(tine*SCALE,z*SCALE);
        return local(f.x+p[0]-load.x,f.z+p[1]-load.z,-load.yaw);
      });
      const delta=sub(endpoints[1],endpoints[0]);let lo=0,hi=1;
      for(let axis=0;axis<2;axis++){
        const half=axis===0?PALLET.halfX:PALLET.halfZ;
        if(Math.abs(delta[axis])<1e-7){if(Math.abs(endpoints[0][axis])>half)return 0;continue;}
        const a=(-half-endpoints[0][axis])/delta[axis],b=(half-endpoints[0][axis])/delta[axis];
        lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      }
      return Math.max(0,hi-lo)*Math.hypot(...delta);
    });
  }
  function forkContact(load=pallet){
    return insertion(load).every(depth=>depth>.025);
  }
  function loadBase(x,z,lift,deckY=floor()){
    return Math.max(0,deckY+(lift+.055)*SCALE-floorHeightAt(x,z)-PALLET.underside);
  }
  function sayStatus(text,duration=3){
    f.statusMessage=text;statusesUntil=f.seconds+duration;
  }
  function nearestCargo(){
    const p=socket();
    return pallets.filter(a=>!a.spill&&Math.hypot(a.x-p[0],a.z-p[1])<.96)
      .sort((a,b)=>Math.hypot(a.x-p[0],a.z-p[1])+1.25*Math.abs(a.y-loadBase(a.x,a.z,f.lift))-
        Math.hypot(b.x-p[0],b.z-p[1])-1.25*Math.abs(b.y-loadBase(b.x,b.z,f.lift)))[0]||null;
  }
  function findPickup(currentY,proposedY){
    let best=null;
    for(const a of pallets){
      if(a.spill||Math.hypot(a.x-f.x,a.z-f.z)>1.2)continue;
      const at=floorHeightAt(a.x,a.z)+a.y+PALLET.underside;
      if(currentY>at+.010||proposedY<at-.008)continue;
      const depth=insertion(a);
      if(Math.max(...depth)<.031)continue;
      const score=depth[0]+depth[1]-Math.abs(at-proposedY)*4;
      if(!best||score>best.score)best={a,depth,score};
    }
    return best;
  }
  function countDeliveries(){
    f.deliveredCount=new Set(pallets.filter(a=>a.bay!==null).map(a=>a.bay)).size;
  }
  function putDown(load,y,rack=null){
    load.y=y;load.rack=rack?.rack.id??null;load.level=rack?.level??0;
    f.carrying=false;f.loadName=null;f.loadWeight=0;
    const bay=!rack&&bays.find(b=>Math.hypot(load.x-b.x,load.z-b.z)<.22&&
      Math.abs(Math.sin(angle(load.yaw-b.yaw)))<.22&&!pallets.some(p=>p!==load&&p.bay===b.id));
    load.bay=bay?bay.id:null;countDeliveries();
    if(bay&&!f.delivered&&f.deliveredCount>=DELIVERY_TARGET){
      f.delivered=true;f.points=100+Math.max(0,50-f.bumps*10);f.speed=0;
      $('forkliftResultPoints34').textContent='+'+f.points+' points';
      $('forkliftResultDetail34').textContent='3 pallets delivered · Careful handling: '+(f.points-100)+' · '+f.seconds.toFixed(1)+' seconds';
      $('forkliftResult34').hidden=false;
    }else if(bay)sayStatus('Bay '+(bay.id+1)+' loaded. '+f.deliveredCount+' of '+DELIVERY_TARGET+' delivered.',2.8);
    updateUI();
  }
  function dropSpot(load){
    const ground=load.y<=.024;
    const shelf=racks.flatMap(r=>LEVELS.map((y,level)=>({rack:r,y,level}))).find(s=>s.level>0&&
      Math.hypot(load.x-s.rack.x,load.z-s.rack.z)<.11&&Math.abs(Math.sin(angle(load.yaw-s.rack.yaw)))<.18&&Math.abs(load.y-s.y)<.020);
    if(!ground&&!shelf)return null;
    const y=shelf?.y??0,a=volume(load,load.x,load.z,load.yaw,y);
    if(!insideArea(load.x,load.z,.02)||solids().some(other=>Math.hypot(load.x-other.x,load.z-other.z)<.8&&
      overlapsHeight(a,volume(other))&&boxOverlap(a,volume(other))>.006))return null;
    return {y,shelf};
  }
  function release(){
    if(!f.mounted||!f.carrying)return;
    const spot=Math.abs(f.speed)<=.05&&dropSpot(pallet);
    if(!spot){toast('Stop and lower onto a clear floor square or shelf first.');return;}
    putDown(pallet,spot.y,spot.shelf);
  }
  function spill(load){
    load.bay=null;load.spill={age:0,sign:load.id%2?1:-1};
    countDeliveries();f.speed=0;f.bumps++;
    sayStatus('Load tipped. Back up, then slide both forks farther in.',6);
  }
  function recoverSpills(dt){
    for(const a of pallets){
      if(!a.spill)continue;
      a.spill.age+=dt;
      if(a.spill.age<2.3||Math.hypot(f.x-a.x,f.z-a.z)<1.05)continue;
      // Restore the spill where it happened, not on top of another load that
      // may now occupy its original shelf. The car has already backed clear.
      a.spill=null;
    }
  }
  function update(dt){
    if(f.status!=='ready')return;
    if(f.mounted){f.beaconTime=(f.beaconTime+Math.max(0,Math.min(dt,.1)))%1;clearPracticeArea();}
    if(f.mounted&&(state.overview||Math.hypot(player.position[0]-f.x,player.position[2]-f.z)>2)){f.speed=0;exit();return;}
    if(f.mounted&&!blockedUI()){
      dt=Math.max(0,Math.min(dt,.05));if(!f.delivered)f.seconds+=dt;
      if(f.statusMessage&&f.seconds>statusesUntil)f.statusMessage='';
      recoverSpills(dt);
      const has=k=>controls.has(k)||keys.has(k);
      const drive=(has('w')||has('arrowup')?1:0)-(has('s')||has('arrowdown')?1:0);
      const turn=(has('a')||has('arrowleft')?1:0)-(has('d')||has('arrowright')?1:0);
      const heavy=f.carrying?clamp(f.loadWeight/540,0,1):0;
      f.boosting=!!(has('shift')&&drive&&f.lift<.45&&!has(' '));
      const speedLimit=(f.lift>.45?.27:f.carrying?.46-.11*heavy:.65)*(f.boosting?1.24:1);
      const wanted=has(' ')?0:drive*speedLimit;
      f.speed+=clamp(wanted-f.speed,-dt*1.24,dt*(1.2-.38*heavy));
      f.steer=turn*.43;
      const yaw=f.yaw+f.speed*Math.tan(f.steer)/.54*dt;
      const x=f.x+Math.sin(yaw)*f.speed*dt,z=f.z+Math.cos(yaw)*f.speed*dt;
      const people=[...(crowdState.sim?.agents||[]),...(crowdState.staff||[]),...(characterState.actors||[]).filter(a=>!a.player)].some(a=>Math.hypot((a.renderX??a.x??a.position?.[0])-x,(a.renderZ??a.z??a.position?.[2])-z)<1);
      const travel=palletTravel(x,z,yaw);
      if(!people&&insideArea(travel.x,travel.z,-.63)&&NAV.freeSegment(f.grid,f.x,f.z,travel.x,travel.z)){
        f.distance+=Math.sign(f.speed)*Math.hypot(travel.x-f.x,travel.z-f.z);f.x=travel.x;f.z=travel.z;f.yaw=travel.yaw;
        if(travel.hit){
          // A square approach until the carriage reaches the load is normal.
          const aligned=!f.carrying&&pallets.some(a=>Math.abs(a.y-loadBase(a.x,a.z,f.lift))<.035&&forkContact(a));
          if(!aligned&&!f.onPallet&&!f.delivered&&Math.abs(f.speed)>.03&&performance.now()-f.bumpTime>1000){f.bumps++;f.bumpTime=performance.now();}
          f.speed=0;
        }
        f.onPallet=travel.hit;
      }else{if(!f.delivered&&Math.abs(f.speed)>.03&&performance.now()-f.bumpTime>1000){f.bumps++;f.bumpTime=performance.now();}f.speed=0;}
      const lifting=(has('e')?1:0)-(has('q')?1:0);
      let next=clamp(f.lift+lifting*dt*(.49-.18*heavy),0,MAX_LIFT);
      const deckY=floor(),forkTop=deckY+(f.lift+.055)*SCALE,nextTop=deckY+(next+.055)*SCALE;
      if(lifting>0&&!f.carrying){
        const candidate=findPickup(forkTop,nextTop);
        if(candidate){
          const {a,depth}=candidate,needed=.14+a.kg/540*.115;
          if(Math.min(...depth)<needed||Math.abs(depth[0]-depth[1])>.11){spill(a);}
          else{
            pallet=a;f.carrying=true;f.loadWeight=a.kg;f.loadName=a.name;
            f.loadOffset=local(a.x-f.x,a.z-f.z,-f.yaw);f.loadYaw=angle(a.yaw-f.yaw);
            a.bay=null;f.statusMessage='';countDeliveries();
          }
        }
      }
      if(f.carrying){
        const q=local(...f.loadOffset),cx=f.x+q[0],cz=f.z+q[1],rot=f.yaw+f.loadYaw;
        const rack=racks.find(r=>Math.hypot(r.x-cx,r.z-cz)<.32);
        if(rack&&lifting<0){
          const support=LEVELS.filter(y=>y<=pallet.y+.021).at(-1)||0;
          const min=(floorHeightAt(cx,cz)+support+PALLET.underside-deckY)/SCALE-.055;
          if(support>0)next=Math.max(next,Math.min(f.lift,min));
        }
        const nextBox=volume(pallet,cx,cz,rot,loadBase(cx,cz,next,deckY));
        if(solids().some(other=>Math.hypot(other.x-cx,other.z-cz)<.72&&overlapsHeight(nextBox,volume(other))&&boxOverlap(nextBox,volume(other))>.008)){
          next=f.lift;
        }
        Object.assign(pallet,{x:cx,z:cz,y:loadBase(cx,cz,next,deckY),yaw:rot});
        if(!rack){pallet.rack=null;pallet.level=0;}
        if(lifting<0&&Math.abs(f.speed)<.05&&bays.some(b=>Math.hypot(pallet.x-b.x,pallet.z-b.z)<.22)&&pallet.y<=.024){
          const spot=dropSpot(pallet);if(spot)putDown(pallet,spot.y,spot.shelf);
        }
      }else pallet=nearestCargo()||pallet;
      f.lift=next;
      seatPlayer();
    }else if(f.mounted){f.speed=0;f.boosting=false;controls.clear();keys.clear();}
    updateUI();
  }
  function warehouseBatch(key,build) {
    if(!warehouseMeshes.has(key)){
      const groups=new Map();
      build((p,size,color)=>{
        const id=color.join(',');
        if(!groups.has(id))groups.set(id,new NetworkScene40.Mesh(color));
        groups.get(id).box(p,size);
      });
      warehouseMeshes.set(key,[...groups.values()].map(m=>m.build()));
    }
    return warehouseMeshes.get(key);
  }
  function woodDeck(box){
    for(const x of [-.219,0,.219])box([x,.031,0],[.040,.060,.56],[.41,.285,.147,1]);
    for(const z of [-.24,-.12,0,.12,.24])box([0,.075,z],[.48,.024,.09],[.63,.447,.248,1]);
  }
  function productBox(a,m,h,box){
    box([m[0],m[1]+h/2,m[2]],[.202,h,.228],a.color);
    const trim=a.type==='produce'?[.60,.48,.26,1]:a.type==='cases'?[.21,.25,.30,1]:[.84,.74,.50,1];
    box([m[0],m[1]+h*.64,m[2]-.115],[.193,.012,.007],trim);
    box([m[0]+.052,m[1]+h*.43,m[2]+.115],[.062,.033,.007],[.84,.81,.68,1]);
  }
  function draw(planes) {
    if(!f.model||f.status!=='ready')return;
    const root=transform([f.x,floor(),f.z],[SCALE,SCALE,SCALE],0,f.yaw);
    for(const i of order){const n=nodes[i],name=n.name||'';
      if(name==='Fork_Lift')n.translation=[0,f.lift,0];
      if(name.startsWith('Wheel_')){const a=f.distance/(SCALE*(json.nodes[i].extras?.radius||.238));n.rotation=[Math.sin(a/2),0,0,Math.cos(a/2)];}
      if(name.startsWith('Steer_'))n.rotation=[0,Math.sin(-f.steer/2),0,Math.cos(f.steer/2)];
      worlds[i]=mm(worlds[parents.get(i)]||IDENTITY,trs(n));
    }
    gl.disable(gl.CULL_FACE);
    if(sphereVisible([f.x,floor()+.5,f.z],1.5,planes))for(const p of parts)drawBatch(p.batch,mm(root,worlds[p.node]));
    function box(base,p,s,color){drawBatch(cube,mm(base,transform(p,s)),false,color);}
    box(root,[0,1.555,-.10],[.18,.045,.18],[.045,.045,.04,1]);
    const flash=beaconLit();beacon.unlit=flash;beacon.emission=flash?[1,.5,0]:[0,0,0];
    drawBatch(beacon,mm(root,transform([0,1.655,-.10],[.085,.09,.085])),false,flash?[1,.72,.025,1]:[.48,.25,.025,1]);
    if(f.mounted&&f.area){
      const [x,z,xx,zz]=f.area,posts=[],corners=[[x,z],[xx,z],[xx,zz],[x,zz]];
      for(let edge=0;edge<4;edge++){
        const a=corners[edge],b=corners[(edge+1)%4],count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.5);
        for(let k=0;k<count;k++)posts.push([a[0]+(b[0]-a[0])*k/count,a[1]+(b[1]-a[1])*k/count]);
      }
      for(let i=0;i<posts.length;i++){
        const a=posts[i],b=posts[(i+1)%posts.length],y=floorHeightAt(...a);
        box(IDENTITY,[a[0],y+.025,a[1]],[.18,.05,.18],[.08,.09,.095,1]);
        box(IDENTITY,[a[0],y+.25,a[1]],[.045,.48,.045],[.72,.75,.77,1]);
        drawBatch(avatarSphere,transform([a[0],y+.49,a[1]],[.045,.045,.045]),false,[1,.72,.025,1]);
        for(let k=0;k<8;k++){
          const t=(k+.5)/8,px=a[0]+(b[0]-a[0])*t,pz=a[1]+(b[1]-a[1])*t;
          box(transform([px,y+.45-Math.sin(t*Math.PI)*.045,pz],[1,1,1],0,Math.atan2(b[0]-a[0],b[1]-a[1])),[0,0,0],[.022,.028,Math.hypot(b[0]-a[0],b[1]-a[1])/8+.003],k%2?[.10,.11,.10,1]:[1,.72,.025,1]);
        }
      }
    }
    if(f.lift>.73){
      const extension=f.lift-.73;
      for(const x of [-.145,.145])box(root,[x,1.39+extension*.50,.758],[.043,extension+.10,.067],[.085,.095,.11,1]);
    }
    if(f.mounted){
      if(!groundPaint)groundPaint=new NetworkScene40.Mesh([1,1,1,1]).plane([0,0,0],[1,1]).build();
      for(const b of bays){
        const occupied=pallets.some(a=>a.bay===b.id);
        const db=transform([b.x,floorPaintHeight68(b.x,b.z),b.z],[1,1,1],0,b.yaw),color=occupied?[.12,.76,.42,1]:[[.130,.61,1,1],[1,.68,.04,1],[.48,.38,1,1]][b.id];
        for(const x of [-.35,.35])drawBatch(groundPaint,mm(db,transform([x,0,0],[.036,1,.71])),false,color);
        for(const z of [-.36,.36])drawBatch(groundPaint,mm(db,transform([0,0,z],[.72,1,.036])),false,color);
        for(let i=0;i<=b.id;i++)drawBatch(groundPaint,mm(db,transform([(i-b.id/2)*.07,0,-.42],[.046,1,.065])),false,color);
      }
      const upright=[.12,.24,.38,1],brace=[.28,.37,.43,1],rail=[.76,.32,.062,1];
      for(const r of racks){
        if(!sphereVisible([r.x,floorHeightAt(r.x,r.z)+.53,r.z],1.02,planes))continue;
        const rb=transform([r.x,floorHeightAt(r.x,r.z),r.z],[1,1,1],0,r.yaw);
        const shelves=warehouseBatch('rack',add=>{
        for(const x of [-.43,.43]){
          for(const z of [-.35,.39]){
            add([x,.542,z],[.075,1.084,.075],upright);
            add([x,.025,z],[.116,.049,.12],brace);
            add([x,.18,z],[.083,.13,.083],rail);
          }
          for(const y of LEVELS){
            if(y===0)continue;
            add([x*.76,y-.031,.026],[.15,.059,.67],rail);
          }
          for(const y of [.219,.544,.869])add([x,y,.026],[.033,.031,.72],brace);
        }
        for(const y of LEVELS) if(y>0)add([0,y-.032,.34],[.79,.055,.075],rail);
        add([0,1.045,.39],[.82,.058,.052],brace);
        });
        for(const mesh of shelves)drawBatch(mesh,rb);
      }
      for(const a of pallets){
        const floorY=floorHeightAt(a.x,a.z);
        if(!sphereVisible([a.x,floorY+a.y+.14,a.z],.85,planes))continue;
        const base=transform([a.x,floorY+a.y,a.z],[1,1,1],0,a.yaw);
        const spill=a.spill,progress=spill?clamp(spill.age/.62,0,1):0;
        const tilt=spill?progress*.42*spill.sign:0,c=Math.cos(tilt),n=Math.sin(tilt);
        const rb=spill?mm(base,[c,n,0,0,-n,c,0,0,0,0,1,0,.040*progress*spill.sign,.065*progress,0,1]):base;
        const crate=woodAndCases();
        for(const mesh of crate)drawBatch(mesh,rb);
        if(!spill&&a.type!=='drums')continue;
        function woodAndCases(){
          if(spill||a.type==='drums')return warehouseBatch('wood',woodDeck);
          return warehouseBatch('pallet-'+a.name,add=>{
            woodDeck(add);
            for(let i=0;i<4;i++)productBox(a,[i%2?.104:-.104,.088,i<2?-.122:.122],(a.height-.085)*(i%2?.86:1),add);
          });
        }
        for(let i=0;i<4;i++){
          const x=i%2?.104:-.104,z=i<2?-.122:.122;
          const decay=spill?clamp((spill.age-.16)/.65,0,1):0;
          const move=spill?[(i%2?.104:-.104)+spill.sign*decay*(.18+.07*i),Math.max(.03,a.y+.075-Math.pow(decay,2)*(a.y+.078))-a.y,z-.21*decay]:[x,.088,z];
          const item=spill?base:rb,h=(a.height-.085)*(i%2?.86:1);
          if(a.type==='drums'){
            if(!drum)drum=new NetworkScene40.Mesh([1,1,1,1]).tube([[0,-.5,0],[0,.5,0]],.50).build();
            drawBatch(drum,mm(item,transform([move[0],move[1]+h/2,move[2]],[.19,h,.19])),false,a.color);
            for(const y of [.20,.80])drawBatch(drum,mm(item,transform([move[0],move[1]+h*y,move[2]],[.198,.013,.198])),false,[.70,.76,.80,1]);
            drawBatch(drum,mm(item,transform([move[0],move[1]+h*.98,move[2]],[.19,.012,.19])),false,[.14,.22,.30,1]);
          }else productBox(a,move,h,(p,d,c)=>box(item,p,d,c));
        }
      }
    }
    // Keep a seated avatar visible even when the optional character pack has not loaded.
    if(f.mounted&&!characterState.player){const b=mm(root,transform([CUSHION.x,CUSHION.y+.063,CUSHION.z],[.75,.75,.75]));
      box(b,[0,.20,0],[.30,.38,.22],[.02,.23,.38,1]);
      drawBatch(avatarSphere,mm(b,transform([0,.51,0],[.19,.22,.19])),false,[.62,.38,.22,1]);
      for(const x of [-.10,.10]){box(b,[x,-.02,.17],[.12,.13,.35],[.018,.036,.062,1]);box(b,[x,-.19,.31],[.12,.30,.12],[.018,.036,.062,1]);}}
    gl.uniform1i(uniforms.uSkinned,0);gl.bindVertexArray(null);
  }
  function ui() {
    if(panel)return;
    panel=document.createElement('details');panel.className='panel';panel.open=true;panel.id='forkliftPanel34';
    panel.innerHTML='<summary>Construction: forklift warehouse</summary><p id="forkliftInstruction34" aria-live="polite"></p><p id="forkliftStatus34"></p><div class="buttonRow"><button id="forkliftVisit34">Visit forklift</button><button id="forkliftReset34">Restart challenge</button></div><div id="forkliftControls34" hidden><div class="buttonRow"><button data-forklift="e" title="Raise forks (E)">Raise ↑</button><button data-forklift="q" title="Lower forks (Q)">Lower ↓</button><button id="forkliftRelease34" title="Release pallet (F)">Release pallet</button></div><button id="forkliftExit34">Exit forklift (T)</button></div>';
    const style=document.createElement('style');
    style.textContent='#forkliftPanel34{position:fixed;right:12px;top:140px;width:260px;max-height:calc(100vh - 250px);overflow:auto;z-index:12;padding:12px;border-radius:6px;background:#172126ed;color:#f5f7f8}#forkliftPanel34 summary{font-size:13px}#forkliftPanel34 button{min-height:36px;font-size:12px}#forkliftPanel34 .buttonRow{display:flex;flex-wrap:wrap;gap:5px}#forkliftStatus34{font-size:12px}';
    document.head.append(style);document.body.append(panel);panel.open=false;
    const result=document.createElement('section');result.id='forkliftResult34';result.hidden=true;result.setAttribute('role','status');
    result.innerHTML='<button id="forkliftResultClose34" aria-label="Dismiss challenge result" title="Dismiss">×</button><strong>Challenge complete!</strong><div id="forkliftResultPoints34"></div><p id="forkliftResultDetail34"></p><button id="forkliftAgain34">Try again</button>';
    document.body.append(result);
    style.textContent+='#forkliftResult34{position:fixed;top:145px;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));z-index:16;background:#163c30;color:#fff;border:2px solid #7edda9;border-radius:6px;padding:20px;text-align:center}#forkliftResult34[hidden]{display:none}#forkliftResult34 strong{font-size:22px}#forkliftResultPoints34{font-size:28px;color:#ffdc64;margin:8px 0}#forkliftResultDetail34{font-size:12px;line-height:1.5}#forkliftResultClose34{position:absolute;right:5px;top:3px;padding:2px 7px}';
    $('forkliftResultClose34').onclick=()=>result.hidden=true;$('forkliftAgain34').onclick=()=>{reset();visit();};
    style.textContent+='#forkliftPanel34:not([data-mounted="true"]){display:none!important}';
    const driving=document.createElement('div');driving.className='buttonRow';
    for(const [key,label,title] of [['w','↑','Forward (W)'],['s','↓','Reverse (S)'],['a','←','Steer left (A)'],['d','→','Steer right (D)'],[' ','■','Brake (Space)'],['shift','Shift','Speed boost (Shift)']]){const b=document.createElement('button');b.dataset.forklift=key;b.textContent=label;b.title=title;b.setAttribute('aria-label',title);driving.append(b);}
    $('forkliftControls34').prepend(driving);
    prompt=document.createElement('button');prompt.id='forkliftPrompt34';prompt.hidden=true;prompt.textContent='Press T to drive';
    prompt.style.cssText='position:fixed;bottom:145px;left:50%;transform:translateX(-50%);z-index:15;max-width:85vw;background:#f6ca39;color:#172126;padding:12px 20px;border-radius:6px';document.body.append(prompt);
    prompt.onclick=enter;$('forkliftVisit34').onclick=visit;$('forkliftReset34').onclick=()=>f.model?reset():init();
    $('forkliftExit34').onclick=exit;$('forkliftRelease34').onclick=release;
    for(const b of panel.querySelectorAll('[data-forklift]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);controls.add(b.dataset.forklift);};b.onpointerup=b.onpointercancel=()=>controls.delete(b.dataset.forklift);}
    window.addEventListener('keydown',e=>{
      const k=e.key.toLowerCase();if(blockedUI())return;
      if((k==='t'&&(f.mounted||near()))||(f.mounted&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','q','f','shift',' ','escape','r','v','g'].includes(k))){
        e.preventDefault();e.stopImmediatePropagation();if(k==='t'){if(!e.repeat)f.mounted?exit():enter();return;}
        if(k==='f'){if(!e.repeat)release();return;}if(k==='escape'){f.speed=0;controls.clear();keys.clear();exit();return;}
        if(!['r','v','g'].includes(k))controls.add(k);
      }
    },true);
    window.addEventListener('keyup',e=>controls.delete(e.key.toLowerCase()),true);
    const stop=()=>{controls.clear();if(f.mounted){f.speed=0;keys.clear();}};
    window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
  }
  function updateUI() {
    if(!panel)return;
    prompt.hidden=!near()||f.mounted||blockedUI();
    $('forkliftControls34').hidden=!f.mounted;
    panel.dataset.mounted=String(f.mounted);
    if(f.mounted)panel.open=true;
    if(f.mounted&&$('staffPrompt'))$('staffPrompt').hidden=true;
    $('forkliftVisit34').disabled=f.status!=='ready'||f.mounted;
    const instruction=f.delivered?'All 3 pallets delivered.':f.statusMessage|| (f.carrying?'Drive to an empty marked bay, then lower and release.':'Line up both forks. For high shelves, raise them first. Hold Shift for a small speed boost.');
    if($('forkliftInstruction34').textContent!==instruction)$('forkliftInstruction34').textContent=instruction;
    const status=f.error|| (f.status!=='ready'?'Loading forklift…':
      (f.delivered?'Challenge complete · '+f.points+' points':f.carrying?f.loadName+' · '+f.loadWeight+' kg':pallet&&Math.hypot(pallet.x-f.x,pallet.z-f.z)<1.4?pallet.name+' · '+pallet.kg+' kg':'Pick up any load')+' · '+f.deliveredCount+'/'+DELIVERY_TARGET+' delivered · '+f.seconds.toFixed(1)+' s');
    if($('forkliftStatus34').textContent!==status)$('forkliftStatus34').textContent=status;
  }
  // Rebuild clearance after booth edits without relocating an occupied vehicle.
  function invalidate(){if(!f.model)return;try{f.grid=makeGrid();if(!NAV.allowed(f.grid,f.x,f.z)){f.speed=0;f.error='A booth blocks the forklift. Move it or restart the challenge.';}else f.error=null;}catch(e){f.error=e.message;f.speed=0;}}
  function blocksWalker(position){
    if(f.status!=='ready')return false;
    const p=local(position[0]-f.x,position[2]-f.z,-f.yaw);
    if(Math.abs(p[0])<.34&&p[1]>-.55&&p[1]<.43)return true;
    return f.mounted&&pallets.some(a=>a.y<.25&&Math.hypot(position[0]-a.x,position[2]-a.z)<.38);
  }
  return {init,update,draw,visit,enter,exit,release,reset,seatedPose,seatedScale,invalidate,crowdObstacles,clearPracticeArea,
    blocksWalker,
    get mounted(){return f.mounted;},snapshot:()=>({...f,model:!!f.model,grid:undefined,saved:undefined,pallet:pallet&&{...pallet},pallets:pallets.map(a=>({...a})),bays:bays.map(b=>({...b})),racks:racks.map(r=>({...r})),destination,origin}),
    test:{state:f,controls,socket,near,local,forkContact,insideArea,beaconLit,seatFit,palletOverlap,palletTravel,warehousePlan,insertion,dropSpot,findPickup,cushion:CUSHION,guard:GUARD}};
})();
window.Forklift34=Forklift34;

// Install alongside the already initialized venue runtime, including standalone Cloudflare pages.
{
  const walk=advancePlayer, avatar=renderAvatar, baseActorMatrix=actorMatrix, robotUpdate=RobotExhibit20.update,
    robotDraw=RobotExhibit20.draw, robotInvalidate=RobotExhibit20.invalidate, characterUpdate=AnimatedCharacters.update,
    crowdGrid=CrowdCore.buildGrid,crowdUpdate=Crowd.update;
  advancePlayer=function(dt,input){if(Forklift34.mounted)return;const before=[...player.position];walk(dt,input);if(!state.ghost&&Forklift34.blocksWalker(player.position)){player.position=before;player.walkAmount=0;}};
  renderAvatar=function(){if(!Forklift34.mounted)avatar();};
  actorMatrix=function(a){
    const model=baseActorMatrix(a),scale=Forklift34.seatedScale(a);
    if(scale===1)return model;
    const offset=a.model.offset;
    return mm(mm(mm(model,transform(offset.map(v=>-v))),transform([0,0,0],[scale,scale,scale])),transform(offset));
  };
  RobotExhibit20.update=function(dt){robotUpdate(dt);Forklift34.update(dt);};
  RobotExhibit20.draw=function(planes){robotDraw(planes);Forklift34.draw(planes);};
  RobotExhibit20.invalidate=function(){robotInvalidate();Forklift34.invalidate();};
  AnimatedCharacters.update=function(dt){characterUpdate(dt);if(Forklift34.mounted&&$('staffPrompt'))$('staffPrompt').hidden=true;};
  CrowdCore.buildGrid=function(base,polygons=[],staff=[]){return crowdGrid(base,[...polygons,...Forklift34.crowdObstacles()],staff);};
  Crowd.update=function(dt){crowdUpdate(dt);Forklift34.clearPracticeArea();};
  const start=()=>{if(!state.ready){setTimeout(start,250);return;}Forklift34.init();};
  start();
}
