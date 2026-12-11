/* Construction forklift. Uses the venue's GLB, matrix, renderer and navigation APIs. */
const Forklift34 = (() => {
  'use strict';
  const SCALE = .48, NAV = ManufacturingDogNav20;
  // Measured from the supplied GLB, in forklift-local model units.
  const CUSHION={x:.0707,y:.8226,z:-.103,xHalf:.142,zBack:-.246,zFront:.015,canopy:1.4764};
  // Actual GLB steering rim center, normal and back-to-front direction.
  const STEERING={center:[.06476,1.01452,.21953],axis:[0,.81422,-.58056],fore:[0,.58056,.81422],radius:.110};
  const CHASSIS={minX:-.426,maxX:.426,minZ:-.911,maxZ:.865};
  const GUARD={minX:-.4314,maxX:.4314,minZ:.790,maxZ:.980,maxLift:.7064,bottom:.0654};
  const PALLET={halfX:.24,halfZ:.285,height:.27,underside:.065};
  const TINE_CENTERS=[-.17957,.17957],TINE_WIDTH=.08215;
  // Low horizontal blades on the GLB, including the thinner beveled ends.
  // The vertical heels live at the carriage and cannot enter fork openings.
  const TINE_SPANS=[[.980,1.716,.00496,.04696],[1.716,1.79112,.00496,.03148]];
  const LEVELS=[0,.325,.65], DELIVERY_TARGET=3, MAX_LIFT=1.53;
  const RACK={halfX:.476,front:.392,back:.427,postX:.428,postFront:-.350,postBack:.389,height:1.198};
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
    lift: 0, distance: 0, steer: 0, wheelTurn: 0, carrying: false, delivered: false, seconds: 0,
    bumps: 0, bumpTime: 0, deliveredCount:0, deliveryTarget:DELIVERY_TARGET, loadWeight:0, loadName:null, statusMessage:'', model: null, grid: null, saved: null, error: null,
    area: null, points: 0, beaconTime: 0};
  const controls = new Set(), parts = [], textures = [], nodes = [], worlds = [];
  let json, parents, order, pallets=[], racks=[], bays=[], posts=[], pallet, destination, origin, panel, prompt, cube, drum, beacon, loading, groundPaint;
  let statusesUntil=0,fenceCache=null,shelfAsset=null,rackAim=null;
  const TIER_NAMES=['Bottom','Middle','Top'];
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
    if(f.status!=='ready')return [];
    if(!f.mounted||!f.area)return racks.map(r=>rackOutline(r,.16));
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
    const polygons=[...shippedBooths.values()].filter(r=>r.industry==='Construction').map(r=>footprint(r,r.placement));
    const gateReservations=DISCOVERY_LAYOUT.gates.filter(g=>g.industry==='Construction').map(g=>g.keepClear);
    const grid=NAV.build({bounds:[...sector.min,...sector.max],rectangles,polygons,gateReservations,radius:.91,step:.16});
    // Racks themselves can sit against the curtain: unlike the forklift's
    // center, they do not need a driver's clearance on their rear side.
    grid.rackClearance=[...rectangles.map(r=>[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]]),...polygons,
      ...gateReservations.map(r=>[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]])];
    return grid;
  }
  const sessionBounds=[35.05,3.85,57.95,24.35];
  function rackOutline(r,pad=0){
    return [[-RACK.halfX-pad,-RACK.front-pad],[RACK.halfX+pad,-RACK.front-pad],[RACK.halfX+pad,RACK.back+pad],[-RACK.halfX-pad,RACK.back+pad]].map(([x,z])=>{
      const [dx,dz]=local(x,z,r.yaw);return [r.x+dx,r.z+dz];
    });
  }
  const outlineBounds=poly=>[
    Math.min(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),
    Math.max(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[1]))
  ];
  const boxesIntersect=(a,b)=>a[0]<b[2]-.001&&a[2]>b[0]+.001&&a[1]<b[3]-.001&&a[3]>b[1]+.001;
  function warehousePlan(g,start){
    // If a booth has been set directly against one bank, retain a usable
    // training layout rather than parking a rack or vehicle inside the booth.
    return planWarehouse(g,start,true)||planWarehouse(g,start,false);
  }
  function planWarehouse(g,start,useCorner){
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
    if(useCorner){
      const [minX,minZ,maxX]=g.bounds;
      const south=minZ+.61,east=maxX-.65;
      const eastEnd=east-.78;
      if(maxX-minX<8)return null;
      const cornerSpecs=[
        ...Array.from({length:3},(_,i)=>[eastEnd-2.03+i*1.015,south,Math.PI,'curtain']),
        ...Array.from({length:3},(_,i)=>[east,south+.941+i*1.015,Math.PI/2,'side'])
      ];
      for(const [x,z,yaw,bank] of cornerSpecs){
        const approach=d=>[x-Math.sin(yaw)*d,z-Math.cos(yaw)*d],entry=approach(1.56);
        const r={x,z,yaw,bank,entry,kind:'rack',id:'rack-'+(rackPlan.length+1)};
        const box=outlineBounds(rackOutline(r));
        if(g.rackClearance?.some(p=>boxesIntersect(box,outlineBounds(p))))continue;
        if(!NAV.freeSegment(g,...entry,...approach(.7554)))continue;
        if(Math.hypot(x-sx,z-sz)<1.10)continue;
        if(used.some(p=>{
          const a=local(p.x-x,p.z-z,-yaw),b=local(x-p.x,z-p.z,-p.yaw);
          return Math.abs(a[0])<.71&&a[1]<.43&&a[1]>-1.72||
            Math.abs(b[0])<.71&&b[1]<.42&&b[1]>-1.72||
            boxesIntersect(box,outlineBounds(rackOutline(p,.015)));
        }))continue;
        rackPlan.push(r);used.push(r);
      }
      if(rackPlan.length<4||!rackPlan.some(r=>r.bank==='curtain')||!rackPlan.some(r=>r.bank==='side'))return null;
    }else for(const wish of [[sx-1.90,sz+3.50],[sx-.12,sz+5.45]]){
      const match=allocate('rack',wish,1.54);
      if(match)rackPlan.push({...match,id:'rack-'+(rackPlan.length+1)});
    }
    for(let i=0;i<DELIVERY_TARGET;i++){
      // Distinct delivery spaces opened before optional bonus loads.
      const wish=useCorner?[sx-1.24+i*1.20,sz+3.68]:[sx-3.56+i*1.22,sz+8.0];
      const match=allocate('bay',wish,1.13);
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
    const cargo=[...positions.map(p=>({...p,y:0,rack:null,level:0})),...rackPlan.flatMap(r=>LEVELS.map((y,level)=>({x:r.x,z:r.z,y,yaw:r.yaw,rack:r.id,level})))].map((home,i)=>({...CARGO[i%CARGO.length],...home,home:{...home},id:i+1,spill:null,bay:null}));
    const fixed=rackPlan.flatMap(r=>[
      ...[-RACK.postX,RACK.postX].flatMap(x=>[RACK.postFront,RACK.postBack].map(z=>[x,z,.048,.042])),
      [0,.410,.431,.022],
    ].map(([x,z,halfX,halfZ])=>{
      const q=local(x,z,r.yaw);
      return {x:r.x+q[0],z:r.z+q[1],yaw:r.yaw,halfX,halfZ,y:0,height:RACK.height};
    }));
    return {racks:rackPlan,bays:bayPlan,pallets:cargo,posts:fixed,area,corner:useCorner};
  }
  function splitSteering(positions,indices){
    // The supplied GLB combines the wheel and chassis. Split only triangles
    // belonging to the rim, spokes and hub; leave the column/dashboard fixed.
    const category=new Uint8Array(positions.length/3);
    for(let i=0;i<category.length;i++){
      const delta=sub(positions.subarray(i*3,i*3+3),STEERING.center);
      const axial=dot(delta,STEERING.axis),radius=Math.hypot(delta[0],dot(delta,STEERING.fore));
      category[i]=radius<.125&&axial<.0145&&(axial>-.029||(axial>-.048&&radius<.0365));
    }
    const still=[],wheel=[];
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      (category[a]&&category[b]&&category[c]?wheel:still).push(a,b,c);
    }
    return wheel.length===384*3?[[indices.constructor.from(still),false],[indices.constructor.from(wheel),true]]:[[indices,false]];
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
        const opts={uv:a.TEXCOORD_0,color:pbr.baseColorFactor||[1,1,1,1],
          baseTexture:await texture(pbr.baseColorTexture?.index),normalTexture:await texture(mat.normalTexture?.index),
          rough:.65,metal:.12,doubleSided:mat.doubleSided,animated:true,name:n.name};
        for(const [chunk,steering] of n.name==='Chassis'?splitSteering(a.POSITION,indices):[[indices,false]]){
          parts.push({node:i,batch:uploadBatch(data,chunk,opts),steering});
        }
      }
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null);
  }
  async function loadShelfAsset(){
    // One small mesh and one baked texture, shared by every bay and both
    // graphics tiers. The procedural rack is a fallback on slow connections.
    const batches=[],textures=new Map();let triangles=0,vertices=0;
    try{
      const r=await fetch('./forklift34/warehouse-shelf.glb?v=1',{signal:AbortSignal.timeout(6500)});
      if(!r.ok)throw Error('Shelf download unavailable ('+r.status+')');
      const data=await r.arrayBuffer();
      if(data.byteLength>384*1024)throw Error('Shelf exceeds the loading budget');
      const {json:j,bin}=parseGLB(data);
      const draws=[];
      function visit(id,parent,depth=0){
        if(depth>12)throw Error('Shelf hierarchy is too deep');
        const n=j.nodes[id],m=mm(parent,trs(n));
        if(n.mesh!==undefined)for(const primitive of j.meshes[n.mesh].primitives){
          const count=j.accessors[(primitive.indices??primitive.attributes.POSITION)].count;
          if((primitive.mode??4)!==4||count<3||count%3!==0)throw Error('Shelf must use triangle geometry');
          triangles+=count/3;vertices+=j.accessors[primitive.attributes.POSITION].count;
          if(triangles>2500||vertices>5000||draws.length>=3)throw Error('Shelf exceeds the render budget');
          draws.push({primitive,m});
        }
        for(const c of n.children??[])visit(c,m,depth+1);
      }
      for(const id of j.scenes[j.scene??0].nodes)visit(id,IDENTITY);
      if(!draws.length||j.images?.length>1)throw Error('Shelf requires a compact mesh and at most one image');
      for(const {primitive:p,m} of draws){
        const pos=accessor(j,bin,p.attributes.POSITION);
        const indices=p.indices===undefined?Uint32Array.from({length:pos.length/3},(_,k)=>k):accessor(j,bin,p.indices);
        const nor=p.attributes.NORMAL===undefined?geometryNormals(pos,indices):accessor(j,bin,p.attributes.NORMAL);
        const uv=p.attributes.TEXCOORD_0===undefined?undefined:accessor(j,bin,p.attributes.TEXCOORD_0);
        const coords=new Float32Array(pos.length*2),normal=normalMatrix(m);
        for(let k=0;k<pos.length;k+=3){
          coords.set(tp(m,pos[k],pos[k+1],pos[k+2]),k*2);
          const x=nor[k],y=nor[k+1],z=nor[k+2];
          coords.set(norm([normal[0]*x+normal[3]*y+normal[6]*z,normal[1]*x+normal[4]*y+normal[7]*z,normal[2]*x+normal[5]*y+normal[8]*z]),k*2+3);
        }
        const mat=j.materials?.[p.material]??{},pbr=mat.pbrMetallicRoughness??{},index=pbr.baseColorTexture?.index;
        if(index!==undefined&&!textures.has(index))textures.set(index,await embeddedGLBTexture(j,bin,index,512));
        batches.push(uploadBatch(coords,indices,{uv,color:pbr.baseColorFactor??[1,1,1,1],baseTexture:textures.get(index),
          rough:pbr.roughnessFactor??.7,metal:pbr.metallicFactor??.15,doubleSided:mat.doubleSided===true}));
      }
      shelfAsset={batches,bytes:data.byteLength,triangles,vertices};
    }catch(e){
      for(const b of batches){for(const k of ['vbo','ibo','uvbo'])if(b[k])gl.deleteBuffer(b[k]);gl.deleteVertexArray(b.vao);}
      for(const t of textures.values())releaseEmbeddedTexture(t);
      console.warn('Using the built-in warehouse shelf:',e.message);
    }finally{gl.activeTexture(gl.TEXTURE0);gl.bindVertexArray(null);}
  }
  function reset() {
    if(f.mounted)exit();
    if(f.mounted)return;
    try {
      f.grid=makeGrid();
      // Find a straight, clear initial approach in the same connected floor region.
      let start,plan;
      const candidates=f.grid.valid.map(id=>NAV.point(f.grid,id)).filter(([x,z])=>NAV.freeSegment(f.grid,x,z,x,z+1.6))
        .sort((p,q)=>Math.hypot(p[0]-53.8,p[1]-5.84)-Math.hypot(q[0]-53.8,q[1]-5.84));
      // Prefer the familiar practice corner, but test alternatives instead of
      // laying racks or delivery bays across existing booths.
      const tried=[];
      for(const p of candidates){
        if(tried.some(t=>Math.hypot(t[0]-p[0],t[1]-p[1])<1.15))continue;
        tried.push(p);plan=planWarehouse(f.grid,p,true);if(plan){start=p;break;}
        if(tried.length>=10)break;
      }
      if(!start)for(const p of tried){plan=planWarehouse(f.grid,p,false);if(plan){start=p;break;}}
      if(!start)throw Error('The warehouse needs a clear connected practice corner for two racks and three bays.');
      ({pallets,racks,bays,posts}=plan);
      pallet=pallets[0];destination=[bays[0].x,bays[0].z];
      origin=start; f.x=start[0];f.z=start[1];f.yaw=0;f.speed=0;f.lift=0;f.distance=0;f.steer=0;f.wheelTurn=0;
      f.area=plan.area;statusesUntil=0;fenceCache=null;rackAim=null;
      Object.assign(f,{carrying:false,delivered:false,seconds:0,bumps:0,points:0,beaconTime:0,onPallet:false,
        deliveredCount:0,loadWeight:0,loadName:null,statusMessage:'',boosting:false,status:'ready',error:null});
      if($('forkliftResult34'))$('forkliftResult34').hidden=true;
      window.Crowd?.invalidate();
      updateUI();
    } catch(e) {f.status='blocked';f.error=e.message;updateUI();}
  }
  async function init() {
    ui(); if(loading)return loading; if(f.model)return reset();
    f.status='loading';updateUI();
    loading=(async()=>{try {await Promise.all([load(),loadShelfAsset()]);cube=createCube();beacon=createSphere();f.model=true;reset();}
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
    f.mounted=false;rackAim=null;reopenArea();Object.assign(state,f.saved);player.position=p;player.vy=0;player.walkAmount=0;
    keys.clear();controls.clear();updateCamera(0,true);updateUI();
  }
  const quaternionMultiply = ([x,y,z,w],[a,b,c,d]) => [w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];
  const around=(axis,angle)=>[...mul(axis,Math.sin(angle/2)),Math.cos(angle/2)];
  const aroundX=angle=>around([1,0,0],angle);
  const rotateVector=(v,axis,angle)=>add(add(mul(v,Math.cos(angle)),mul(cross(axis,v),Math.sin(angle))),mul(axis,dot(axis,v)*(1-Math.cos(angle))));
  const steerWheel=steer=>steer*.94;
  function gripTargets(side,steer){
    const spin=steerWheel(steer),radial=rotateVector([side*.80,-.60*STEERING.fore[1],-.60*STEERING.fore[2]],STEERING.axis,spin);
    // Across the rim, not down toward the centre or floating above a spoke.
    const palm=add(add(STEERING.center,mul(radial,STEERING.radius+.002)),mul(STEERING.axis,.018));
    const fingers=norm(add([-.27*side,-.68,.93],mul(radial,-.18)));
    return {palm,fingers};
  }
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
    const point=i=>world[i]?.slice(12,15);
    const turn=(joint,from,to)=>{
      if(joint<0)return;
      const inv=CharacterFitting.invert4(world[m.parents.get(joint)]||IDENTITY);
      const o=tp(inv,0,0,0);
      from=norm(sub(tp(inv,...from),o));to=norm(sub(tp(inv,...to),o));
      const d=clamp(dot(from,to),-1,1);
      if(d>.999999)return;
      const axis=d<-.99999?norm(cross(from,Math.abs(from[0])<.8?[1,0,0]:[0,1,0])):cross(from,to);
      delete pose[joint].matrix;
      pose[joint].rotation=quaternionMultiply(norm([...axis,d<-.99999?0:1+d]),pose[joint].rotation);
      rebuild();
    };
    const spine=find('Spine'),neck=find('Neck'),head=find('Head'),headTop=find('HeadTop_End');
    const headUp=head>=0&&headTop>=0?norm(sub(point(headTop),point(head))):null;
    if(spine>=0&&neck>=0){
      const body=sub(point(neck),point(spine));
      turn(spine,body,[0,1,.23]);
    }
    // Restore the bind head direction so the driver looks through the
    // windscreen rather than following the chest down toward the controls.
    if(headUp)turn(head,sub(point(headTop),point(head)),headUp);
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
      anchor=[CUSHION.x*SCALE-(h[12]+m.offset[0])*s,0,(CUSHION.z+.033)*SCALE-(h[14]+m.offset[2])*s];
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
    const controls=[['Left',1],['Right',-1]].map(([name,side])=>{
      const joints={name,side,upper:find(name+'Arm'),elbow:find(name+'ForeArm'),hand:find(name+'Hand'),
        palm:find(name+'HandMiddle1'),index:find(name+'HandIndex1'),pinky:find(name+'HandPinky1')};
      if(joints.palm<0)joints.palm=joints.index;
      const hi=joints.hand,pi=joints.palm;
      if(hi>=0&&pi>=0)joints.palmLength=Math.hypot(...sub(point(pi),point(hi)));
      return joints;
    });
    const fit={requestedScale,scale,anchor,pose,arms:controls,contactSamples:count,steering:new Map()};
    const seatBase=pose.map(copyPose);
    const solve=steer=>{
      for(const arm of controls){
        if(arm.upper<0||arm.elbow<0||!arm.palmLength)continue;
        const grip=gripTargets(arm.side,steer);
        const target=grip.palm.map((t,i)=>(t*SCALE-anchor[i])/scale-m.offset[i]);
        const shoulder=point(arm.upper),upperLength=Math.hypot(...sub(point(arm.elbow),shoulder));
        const lowerLength=Math.hypot(...sub(point(arm.hand),point(arm.elbow)));
        const palmDirection=norm(sub(target,shoulder));
        let fingers=grip.fingers,wrist=sub(target,mul(fingers,arm.palmLength));
        for(let j=0;j<3&&Math.hypot(...sub(wrist,shoulder))>upperLength+lowerLength;j++){
          fingers=norm(add(mul(fingers,.54),mul(palmDirection,.46)));
          wrist=sub(target,mul(fingers,arm.palmLength));
        }
        const delta=sub(wrist,shoulder),dir=norm(delta),d=clamp(Math.hypot(...delta),Math.abs(upperLength-lowerLength)+.0001,upperLength+lowerLength-.0001);
        const along=(upperLength**2+d*d-lowerLength**2)/(2*d);
        const elbowHint=[arm.side*.52,-1,-.38];
        const perpendicular=norm(sub(elbowHint,mul(dir,dot(elbowHint,dir))));
        const elbowGoal=add(mul(dir,along),mul(perpendicular,Math.sqrt(Math.max(0,upperLength**2-along*along))));
        turn(arm.upper,sub(point(arm.elbow),shoulder),elbowGoal);
        turn(arm.elbow,sub(point(arm.hand),point(arm.elbow)),sub(add(shoulder,mul(dir,d)),point(arm.elbow)));
        turn(arm.hand,sub(point(arm.palm),point(arm.hand)),fingers);
        // The broad side of the palm rests on the wheel. Index/pinky ordering
        // mirrors the wrist roll instead of rolling one palm upside down.
        if(arm.index>=0&&arm.pinky>=0){
          const across=sub(point(arm.index),point(arm.pinky)),from=norm(sub(across,mul(fingers,dot(across,fingers))));
          const to=mul(norm(cross(STEERING.axis,fingers)),-arm.side);
          const spin=Math.atan2(dot(fingers,cross(from,to)),dot(from,to));
          const inv=CharacterFitting.invert4(world[m.parents.get(arm.hand)]||IDENTITY);
          const localAxis=norm(sub(tp(inv,...fingers),tp(inv,0,0,0)));
          pose[arm.hand].rotation=quaternionMultiply(around(localAxis,spin),pose[arm.hand].rotation);
          rebuild();
        }
        // Wrap the fingertips around the rim, rather than leaving open,
        // flattened palms pointed through the wheel.
        for(const finger of ['Index','Middle','Ring','Pinky']){
          const a=find(arm.name+'Hand'+finger+'1'),b=find(arm.name+'Hand'+finger+'2'),c=find(arm.name+'Hand'+finger+'3');
          if(a<0||b<0)continue;
          const towardWheel=mul(STEERING.axis,-1);
          turn(a,sub(point(b),point(a)),add(fingers,mul(towardWheel,.37)));
          if(c>=0)turn(b,sub(point(c),point(b)),add(fingers,mul(towardWheel,1.12)));
        }
      }
    };
    solve(0);
    const steeringJoints=controls.flatMap(a=>[a.upper,a.elbow,a.hand,...['Index','Middle','Ring','Pinky'].flatMap(n=>[find(a.name+'Hand'+n+'1'),find(a.name+'Hand'+n+'2')])]).filter(i=>i>=0);
    fit.steeringJoints=steeringJoints;
    fit.steering.set(0,steeringJoints.map(i=>pose[i].rotation.slice()));
    // Only a handful of rig solutions are needed. Interpolate cached arm
    // poses at render time to keep Chromebook load independent of frame rate.
    fit.steerAt=step=>{
      if(!fit.steering.has(step)){
        const neutral=pose.splice(0,pose.length,...seatBase.map(copyPose));
        rebuild();solve(step*.1075);
        fit.steering.set(step,steeringJoints.map(i=>pose[i].rotation.slice()));
        pose.splice(0,pose.length,...neutral);
      }
      return fit.steering.get(step);
    };
    seatFits.set(m,fit);return fit;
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
    for(let i=0;i<a.pose.length;i++)a.pose[i]=copyPose(fit.pose[i]);
    const step=clamp(f.wheelTurn/.1075,-4,4),lo=Math.floor(step),blend=step-lo;
    if(!step)return;
    const from=fit.steerAt(lo),to=fit.steerAt(Math.ceil(step));
    fit.steeringJoints.forEach((joint,i)=>{
      const q=from[i],r=to[i],sign=q.reduce((total,value,k)=>total+value*r[k],0)<0?-1:1;
      delete a.pose[joint].matrix;
      a.pose[joint].rotation=norm(q.map((v,k)=>v+(r[k]*sign-v)*blend));
    });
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
  function truckVolumes(x,z,yaw,lift=f.lift){
    const floorY=floorHeightAt(x,z);
    function truckPart(b,lo,hi){
      const q=local((b.maxX+b.minX)*SCALE/2,(b.maxZ+b.minZ)*SCALE/2,yaw);
      return {x:x+q[0],z:z+q[1],yaw,halfX:(b.maxX-b.minX)*SCALE/2,halfZ:(b.maxZ-b.minZ)*SCALE/2,lo:floorY+lo,hi:floorY+hi};
    }
    const chassis=truckPart(CHASSIS,0,.415),guard=truckPart(GUARD,(lift+GUARD.bottom)*SCALE,(lift+GUARD.maxLift)*SCALE);
    const offset=f.carrying?local(...f.loadOffset,yaw):null;
    const carried=offset?volume(pallet,x+offset[0],z+offset[1],yaw+f.loadYaw,loadBase(x+offset[0],z+offset[1],lift,floorY)):null;
    const tines=TINE_CENTERS.flatMap((center,tine)=>TINE_SPANS.map(([minZ,maxZ,low,high])=>({
      ...truckPart({minX:center-TINE_WIDTH/2,maxX:center+TINE_WIDTH/2,minZ,maxZ},(lift+low)*SCALE,(lift+high)*SCALE),tine
    })));
    return [chassis,guard,carried,...tines];
  }
  const penetration=(a,b)=>a&&b&&overlapsHeight(a,b)?boxOverlap(a,b):0;
  function forkTargets(load,box){
    if(load.halfX!==undefined)return [box]; // rack posts/rear tie members
    // Actual pallet solid layers: three wood runners leave two tunnels.
    // The upper boards and boxes are solid at their own heights, not across
    // the empty spaces where an aligned fork is meant to slide.
    const runners=[-.219,0,.219].map(x=>{
      const v=local(x,0,box.yaw);
      return {...box,x:box.x+v[0],z:box.z+v[1],halfX:.020,halfZ:.280,lo:box.lo+.001,hi:box.lo+.061};
    });
    return [...runners,{...box,lo:box.lo+.063}];
  }
  function palletOverlap(x,z,yaw,push,lift=f.lift){
    const nearby=solids().filter(o=>(o.x-x)**2+(o.z-z)**2<=1.70**2);
    if(!nearby.length)return 0;
    const truck=truckVolumes(x,z,yaw,lift);
    let collision=0;
    for(const obstacle of nearby){
      const b=obstacle===push?.load?push.box:volume(obstacle);
      for(let i=0;i<3;i++)collision=Math.max(collision,penetration(truck[i],b));
      for(const target of forkTargets(obstacle,b))for(let i=3;i<truck.length;i++)
        collision=Math.max(collision,penetration(truck[i],target));
    }
    return collision;
  }
  // Find the nearest separating face and point its normal away from impact.
  // Use the truck's local displacement at the contact, not its facing alone:
  // reverse, side impacts and a steering sweep all push the correct way.
  function contactNormal(a,b){
    let best=Infinity,normal=null;
    for(const yaw of [b.yaw,a.yaw])for(const offset of [0,Math.PI/2]){
      const n=local(1,0,yaw+offset);
      const reach=t=>{
        const c=Math.cos(yaw+offset-t.yaw),s=Math.sin(yaw+offset-t.yaw);
        return t.halfX*Math.abs(c)+t.halfZ*Math.abs(s);
      };
      const d=(b.x-a.x)*n[0]+(b.z-a.z)*n[1],depth=reach(a)+reach(b)-Math.abs(d);
      if(depth<best){best=depth;normal=d<0?n.map(v=>-v):n;}
    }
    return normal;
  }
  function pushCandidate(x,z,yaw){
    if(f.carrying)return null;
    // Staged shelf cargo (even at rack level 0) moves only when forked.
    const nearby=pallets.filter(load=>!load.spill&&!load.rack&&Math.abs(load.y)<=.005&&(load.x-x)**2+(load.z-z)**2<=1.28**2);
    if(!nearby.length)return null;
    const before=truckVolumes(f.x,f.z,f.yaw),after=truckVolumes(x,z,yaw);
    let contact;
    for(const load of nearby){
      const box=volume(load),targets=forkTargets(load,box);
      for(let i=0;i<after.length;i++){
        const a=after[i],b=before[i];
        if(!a)continue;
        for(const part of i<3?[box]:targets){
          const old=penetration(b,part),depth=penetration(a,part);
          if(depth<=old+1e-5||depth<=(contact?.depth??0))continue;
          const n=contactNormal(a,part);
          // Track the same point on the blade across the steering step.
          // Its tip can be traveling sideways even when the chassis nose
          // travels forward, and a corner hit applies a turning lever.
          const d=local(part.x-a.x,part.z-a.z,-a.yaw);
          const at=[clamp(d[0],-a.halfX,a.halfX),clamp(d[1],-a.halfZ,a.halfZ)];
          const q=local(...at,a.yaw),p=local(...at,b.yaw);
          const point=[a.x+q[0],a.z+q[1]],dx=point[0]-b.x-p[0],dz=point[1]-b.z-p[1];
          const drive=dx*n[0]+dz*n[1];
          if(drive<=1e-5)continue;
          contact={load,box,point,n,depth,drive,tine:i>=3};
        }
      }
    }
    if(!contact)return null;
    const {load,box,point,n,depth,drive,tine}=contact;
    const t=[-n[1],n[0]],offset=clamp((point[0]-load.x)*t[0]+(point[1]-load.z)*t[1],-.30,.30);
    const twist=clamp(offset*drive*(tine?4.5:1.5),-.025,.025);
    const bystanders=solids().filter(other=>other!==load&&Math.hypot(other.x-load.x,other.z-load.z)<1.1);
    for(const rot of [load.yaw+twist,load.yaw]){
      // The extra millimeters allow the near corner to rotate in place.
      const distance=clamp(Math.max(depth+.002,drive*.9)+Math.abs(rot-load.yaw)*.30,0,.065);
      const nx=load.x+n[0]*distance,nz=load.z+n[1]*distance;
      if(!insideArea(nx,nz,-.34)||!NAV.freeSegment(f.grid,load.x,load.z,nx,nz))continue;
      const moved=volume(load,nx,nz,rot,0);
      if(bystanders.some(other=>{
        const o=volume(other);
        return penetration(moved,o)>Math.max(.001,penetration(box,o));
      }))continue;
      const push={load,x:nx,z:nz,yaw:rot,box:moved};
      if(palletOverlap(x,z,yaw,push)<=Math.max(1e-6,palletOverlap(f.x,f.z,f.yaw)))return push;
    }
    return null;
  }
  function palletTravel(x,z,yaw){
    const before=Math.max(1e-6,palletOverlap(f.x,f.z,f.yaw));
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
      if(a.spill||Math.hypot(a.x-f.x,a.z-f.z)>1.23)continue;
      const at=floorHeightAt(a.x,a.z)+a.y+PALLET.underside;
      if(currentY>at+.010||proposedY<at-.008)continue;
      const depth=insertion(a),sideways=Math.abs(Math.sin(angle(f.yaw-a.yaw)))>.24;
      if(Math.max(...depth)<.031){
        if(!sideways)continue;
        // A sideways tip can catch the outer lip without ever passing through
        // a solid runner. Only recognize this when actually at the wood.
        const edge=volume(a);
        for(const blade of truckVolumes(f.x,f.z,f.yaw).slice(3))
          if(boxOverlap({...blade,halfX:blade.halfX+.018,halfZ:blade.halfZ+.018},edge)>.002)depth[blade.tine]=Math.max(depth[blade.tine],.031);
        if(Math.max(...depth)<.031)continue;
      }
      const score=depth[0]+depth[1]-Math.abs(at-proposedY)*4;
      if(!best||score>best.score)best={a,depth,score,sideways};
    }
    return best;
  }
  function rackApproach(r){
    const [side,front]=local(f.x-r.x,f.z-r.z,-r.yaw);
    return {r,side,front,turn:Math.abs(angle(f.yaw-r.yaw))};
  }
  function facingRack(){
    let best=null;
    for(const r of racks){
      const p=rackApproach(r);
      if(p.front>-.68||p.front<-2.28||Math.abs(p.side)>.46||p.turn>.55)continue;
      if(!best||Math.abs(p.side)<Math.abs(best.side))best=p;
    }
    return best;
  }
  function rackLoadAt(r,level){
    return pallets.find(p=>p.rack===r.id&&p.level===level&&!p.spill);
  }
  function rackLiftHeight(load){
    // Put the top face of the thickest blade halfway up the fork opening.
    return clamp((floorHeightAt(load.x,load.z)+load.y+.035-floor())/SCALE-.04696,0,MAX_LIFT);
  }
  function selectRackTier(level){
    if(!f.mounted||f.carrying||blockedUI()||!Number.isInteger(level)||level<0||level>=LEVELS.length)return false;
    const approach=facingRack(),load=approach&&rackLoadAt(approach.r,level);
    if(!load)return false;
    rackAim={load,r:approach.r,adjusting:true,blocked:false};
    f.statusMessage='';
    return true;
  }
  function shelfGuide(){
    const approach=f.mounted&&!f.carrying?facingRack():null;
    if(!approach)return null;
    const aim=rackAim?.r===approach.r?rackAim:null;
    const options=TIER_NAMES.map((name,level)=>{
      const load=rackLoadAt(approach.r,level);
      return {name,level,cargo:load?.name??null,selected:!!load&&aim?.load===load};
    });
    let prompt=options.some(o=>o.cargo)?'Choose any pallet level.':'This rack is empty. Try another rack.';
    if(aim){
      if(aim.adjusting&&approach.front>-1.16&&Math.abs(f.lift-rackLiftHeight(aim.load))>.002)
        prompt='Back up a little to adjust the forks.';
      else if(aim.blocked)prompt='Back up and straighten to clear the rack.';
      else if(aim.adjusting)prompt='Matching the fork height…';
      else if(Math.abs(approach.side)>.04||approach.turn>.12)prompt='Line up straight with the highlighted pallet.';
      else{
        const depth=insertion(aim.load),needed=.14+aim.load.kg/540*.115;
        if(Math.min(...depth)>=needed+.003&&Math.abs(depth[0]-depth[1])<=.11)
          prompt='Hold E to lift. Then reverse straight out.';
        else if(Math.abs(f.lift-rackLiftHeight(aim.load))>.027)prompt='Select the level again to match fork height.';
        else prompt='Drive straight in until both forks are under.';
      }
    }
    return {message:prompt,options};
  }
  function countDeliveries(){
    f.deliveredCount=new Set(pallets.filter(a=>a.bay!==null).map(a=>a.bay)).size;
  }
  function updateBay(load){
    const previous=load.bay;
    const bay=!load.rack&&load.y<=.005&&bays.find(b=>{
      if(pallets.some(p=>p!==load&&p.bay===b.id))return false;
      const [x,z]=local(load.x-b.x,load.z-b.z,-b.yaw);
      const delta=load.yaw-b.yaw,c=Math.abs(Math.cos(delta)),s=Math.abs(Math.sin(delta));
      // Credit a push by footprint, not heading. A pallet that fits sideways
      // also counts, with a little tolerance at the painted stripe.
      return Math.abs(x)+PALLET.halfX*c+PALLET.halfZ*s<.405&&
        Math.abs(z)+PALLET.halfX*s+PALLET.halfZ*c<.415;
    });
    load.bay=bay?bay.id:null;
    if(load.bay===previous)return;
    countDeliveries();
    if(bay&&!f.delivered&&f.deliveredCount>=DELIVERY_TARGET){
      f.delivered=true;f.points=100+Math.max(0,50-f.bumps*10);f.speed=0;
      $('forkliftResultPoints34').textContent='+'+f.points+' points';
      $('forkliftResultDetail34').textContent='3 pallets delivered · Careful handling: '+(f.points-100)+' · '+f.seconds.toFixed(1)+' seconds';
      $('forkliftResult34').hidden=false;
    }else if(bay)sayStatus('Bay '+(bay.id+1)+' loaded. '+f.deliveredCount+' of '+DELIVERY_TARGET+' delivered.',2.8);
  }
  function dropSpot(load){
    if(load.y>.004)return null;
    const a=volume(load,load.x,load.z,load.yaw,0);
    if(!insideArea(load.x,load.z,-.07)||solids().some(other=>Math.hypot(load.x-other.x,load.z-other.z)<.8&&
      penetration(a,volume(other))>.006))return null;
    return {y:0};
  }
  function putDown(load){
    Object.assign(load,{y:0,rack:null,level:0});f.carrying=false;f.loadName=null;f.loadWeight=0;
    updateBay(load);
  }
  // This is a small, deterministic simulation of just four loose objects on
  // a tilted pallet, not a second world physics system. Venue units are 0.3m
  // per model meter, so gravity in scene coordinates is about 2.94 units/s².
  const SPILL_STEP=1/60, SPILL_GRAVITY=2.94;
  const cargoPiece=(a,i)=>({x:i%2?.104:-.104,z:i<2?-.122:.122,h:(a.height-.085)*(i%2?.86:1)});
  const smoothStep=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  function spillUphill(load,depth){
    const reach=.938*SCALE,end=1.7911*SCALE;
    let weight=0,x=0,z=0;
    // Locate the part of each tine that actually lies beneath the deck.
    // The more inserted tine contributes more, even when the truck is angled.
    [-.1795,.1795].forEach((offset,i)=>{
      if((depth?.[i]??0)<.006)return;
      const sides=[reach,end].map(y=>{
        const p=local(offset*SCALE,y);return local(f.x+p[0]-load.x,f.z+p[1]-load.z,-load.yaw);
      });
      let low=0,high=1;
      for(let k=0;k<2;k++){
        const h=k===0?PALLET.halfX:PALLET.halfZ,d=sides[1][k]-sides[0][k],a=sides[0][k];
        if(Math.abs(d)<1e-6){if(Math.abs(a)>h)return;continue;}
        const u=(-h-a)/d,v=(h-a)/d;low=Math.max(low,Math.min(u,v));high=Math.min(high,Math.max(u,v));
      }
      if(high<=low)return;
      const w=depth[i],t=(low+high)*.5;
      x+=(sides[0][0]+(sides[1][0]-sides[0][0])*t)*w;
      z+=(sides[0][1]+(sides[1][1]-sides[0][1])*t)*w;weight+=w;
    });
    if(weight){x/=weight;z/=weight;}
    if(Math.hypot(x,z)<.035)[x,z]=local(f.x-load.x,f.z-load.z,-load.yaw);
    const length=Math.hypot(x,z);
    return length>.001?[x/length,z/length]:[0,-1];
  }
  function spillRotation(ax,az,rotation){
    const c=Math.cos(rotation),n=Math.sin(rotation),t=1-c,k=ax*az*t;
    return [c+ax*ax*t,az*n,k,0,-az*n,c,ax*n,0,k,-ax*n,c+az*az*t,0,0,0,0,1];
  }
  function spillPose(s){
    const m=spillRotation(s.ax,s.az,s.tilt);
    const x=Math.abs(s.uphill[0])>.001?-Math.sign(s.uphill[0])*PALLET.halfX:0;
    const z=Math.abs(s.uphill[1])>.001?-Math.sign(s.uphill[1])*PALLET.halfZ:0;
    // Rotate about the low edge/corner (not the deck center). Its height is the
    // floor or its shelf; the forked edge visibly rises on the other side.
    const p=tp(m,x,0,z);m[12]=x-p[0];m[13]=-p[1];m[14]=z-p[2];
    return m;
  }
  function spill(load,depth=insertion(load)){
    if(load.spill)return;
    const uphill=spillUphill(load,depth),extent=2*(Math.abs(uphill[0])*PALLET.halfX+Math.abs(uphill[1])*PALLET.halfZ);
    const nextShelf=load.rack&&LEVELS[load.level+1];
    // A full lower rack bay jams under the next beam before the deck can
    // flip through it. The top shelf and free floor have room to tip.
    const clearRise=nextShelf?Math.max(.014,nextShelf-load.y-load.height-.019):extent;
    const peak=clamp(Math.asin(clamp(clearRise/extent,0,1)),.022,.63);
    const floorY=floorHeightAt(load.x,load.z)+load.y;
    const supports=racks.filter(r=>Math.hypot(r.x-load.x,r.z-load.z)<1.60).map(r=>{
      const localFloor=floorHeightAt(r.x,r.z)-floorY;
      return {x:r.x,z:r.z,yaw:r.yaw,decks:LEVELS.slice(1).map(y=>localFloor+y)};
    });
    const blockers=posts.filter(r=>Math.hypot(r.x-load.x,r.z-load.z)<1.50).map(r=>{
      const bottom=floorHeightAt(r.x,r.z)+r.y-floorY;
      return {...r,bottom,top:bottom+r.height};
    });
    load.bay=null;
    load.spill={age:0,lag:0,tilt:0,peak,uphill,startedX:f.x,startedZ:f.z,ax:-uphill[1],az:uphill[0],supports,blockers,
      ground:-load.y,pieces:Array.from({length:4},(_,i)=>{
        const p=cargoPiece(load,i);return {...p,slotX:p.x,slotZ:p.z,y:.088+p.h/2,angle:0,ax:-uphill[1],az:uphill[0],
          vx:0,vy:0,vz:0,slide:0,spin:0,mode:'deck',impact:0,restClock:0,index:i,hx:load.type==='drums'?.095:.101,hz:load.type==='drums'?.095:.114};
      })};
    countDeliveries();f.speed=0;f.bumps++;
    sayStatus(nextShelf&&peak<.25?'Load jammed under the shelf. Lower the forks and back up.':'Load tipped. Back up, then slide both forks farther in.',6);
  }
  function deckHeightAt(s,x,z){
    const m=s.board??spillPose(s),o=tp(m,0,.088,0);
    // The deck itself is a plane, with measured limits in its own frame.
    // Catch an item landing back on the wood after hitting another carton.
    const dx=x-o[0],dz=z-o[2],dy=-(m[4]*dx+m[6]*dz)/m[5];
    if(Math.abs(m[0]*dx+m[1]*dy+m[2]*dz)>PALLET.halfX+.010||
       Math.abs(m[8]*dx+m[9]*dy+m[10]*dz)>PALLET.halfZ+.010)return null;
    return o[1]+dy;
  }
  function spillSupport(a,s,p,x,z,previousBottom){
    let u=s.ground;
    const deck=deckHeightAt(s,x,z);
    if(deck!==null&&deck<=previousBottom+.025&&deck>u)u=deck;
    const q=local(x,z,a.yaw),xx=a.x+q[0],zz=a.z+q[1];
    for(const r of s.supports){
      const [side,depth]=local(xx-r.x,zz-r.z,-r.yaw);
      if(Math.abs(side)>RACK.halfX-.055||depth<-RACK.front+.045||depth>RACK.back-.047)continue;
      for(const deck of r.decks)if(deck<=previousBottom+.021&&deck>u)u=deck;
    }
    return u;
  }
  function spillTouchesPost(a,s,p,x,z,y,hy){
    const q=local(x,z,a.yaw),xx=a.x+q[0],zz=a.z+q[1];
    if(!insideArea(xx,zz,-.045))return true;
    const deck=p.mode==='deck'?null:deckHeightAt(s,x,z);
    if(deck!==null&&y-hy<deck-.025&&y+hy>deck-.094)return true;
    for(const r of s.blockers){
      if(y+hy<r.bottom||y-hy>r.top)continue;
      const d=local(xx-r.x,zz-r.z,-r.yaw),pad=.072;
      if(Math.abs(d[0])<r.halfX+pad&&Math.abs(d[1])<r.halfZ+pad)return true;
    }
    return false;
  }
  function pieceBottom(p,mat){
    return Math.abs(mat[1])*p.hx+Math.abs(mat[5])*p.h/2+Math.abs(mat[9])*p.hz;
  }
  function separateSpillPieces(a,s){
    const loose=s.pieces.filter(p=>p.mode!=='deck');
    if(loose.length<2)return;
    const ext=p=>{
      const m=spillRotation(p.ax,p.az,p.angle);
      return [0,1,2].map(i=>Math.abs(m[i])*p.hx+Math.abs(m[i+4])*p.h*.5+Math.abs(m[i+8])*p.hz);
    };
    const extents=loose.map(ext);
    function nudge(p,d,k,by){
      const x=p.x+d[0]*by,z=p.z+d[1]*by;
      if(spillTouchesPost(a,s,p,x,z,p.y,k[1]))return false;
      if(p.mode==='rest'||p.mode==='settle'){
        const prior=p.y-k[1],support=spillSupport(a,s,p,x,z,prior);
        if(prior-support>.025){p.mode='fall';p.vy=0;p.impact=1;}
      }
      p.x=x;p.z=z;return true;
    }
    // Only four objects. A few bounded pair passes keep settled cartons from
    // visibly stacking inside one another without a global rigid-body engine.
    for(let pass=0;pass<3;pass++)for(let i=0;i<loose.length;i++)for(let j=i+1;j<loose.length;j++){
      const p=loose[i],q=loose[j],e=extents[i],k=extents[j];
      if(Math.abs(p.y-q.y)>e[1]+k[1]-.005)continue;
      const dx=q.x-p.x,dz=q.z-p.z,ox=e[0]+k[0]-Math.abs(dx),oz=e[2]+k[2]-Math.abs(dz);
      if(Math.min(ox,oz)<.004)continue;
      const xAxis=ox<oz,dir=xAxis?[Math.sign(dx)||1,0]:[0,Math.sign(dz)||1],away=dir.map(v=>-v);
      const separation=Math.min(.105,(xAxis?ox:oz)+.0015),pRest=p.mode==='rest',qRest=q.mode==='rest';
      const share=pRest!==qRest?(pRest?.08:.92):.5;
      const left=nudge(p,away,e,separation*share),right=nudge(q,dir,k,separation*(1-share));
      if(!left&&right)nudge(q,dir,k,separation*share);
      if(left&&!right)nudge(p,away,e,separation*(1-share));
      if(!left&&!right)continue;
      const force=(p.vx-q.vx)*dir[0]+(p.vz-q.vz)*dir[1];
      if(force>.015){
        const impulse=force*.42;
        p.vx-=dir[0]*impulse;p.vz-=dir[1]*impulse;
        q.vx+=dir[0]*impulse;q.vz+=dir[1]*impulse;
      }
    }
  }
  function simulateSpill(a,s,dt){
    s.age+=dt;
    const rampRise=smoothStep(s.age/.37),rampReturn=smoothStep((s.age-1.14)/.47);
    s.tilt=s.peak*rampRise*(1-rampReturn);
    const board=s.board=spillPose(s),ux=s.uphill[0],uz=s.uphill[1];
    for(const p of s.pieces){
      if(p.mode==='rest')continue;
      if(p.mode==='deck'){
        const grip=.145+.025*p.index;
        p.slide=Math.max(0,p.slide+(SPILL_GRAVITY*(Math.sin(s.tilt)-grip*Math.cos(s.tilt)))*dt);
        const nextX=p.slotX-ux*p.slide*dt,nextZ=p.slotZ-uz*p.slide*dt;
        const next=tp(board,nextX,.088+p.h/2,nextZ);
        if(spillTouchesPost(a,s,p,next[0],next[2],next[1],p.h/2)){
          // A rack upright catches the load; it cannot disappear into the steel.
          p.slide=0;
        }else{
          p.slotX=nextX;p.slotZ=nextZ;
        }
        [p.x,p.y,p.z]=tp(board,p.slotX,.088+p.h/2,p.slotZ);p.angle=s.tilt;
        if(Math.abs(p.slotX)>PALLET.halfX+.016||Math.abs(p.slotZ)>PALLET.halfZ+.016){
          p.mode='fall';
          // The velocity is tangent to the ramp; a slight deterministic
          // sideways spread keeps all four loose items from falling in sync.
          const spread=(-uz*cargoPiece(a,p.index).x+ux*cargoPiece(a,p.index).z)*1.03+(p.index-1.5)*.028,linear=p.slide*Math.cos(s.tilt);
          p.vx=-ux*linear-uz*spread;p.vz=-uz*linear+ux*spread;p.vy=-p.slide*Math.sin(s.tilt);
          p.spin=2.9+p.index*.51+p.slide*1.42;
        }
        continue;
      }
      const prior=spillRotation(p.ax,p.az,p.angle),previousBottom=p.y-pieceBottom(p,prior);
      if(p.mode==='settle'){
        // Permit a damped slide/roll, then lay a box flat on whichever
        // face hit. A cylinder with sideways momentum finishes on its side.
        const blend=Math.min(1,dt*6);
        p.angle+=(p.target-p.angle)*blend;
        p.ax+=(p.landX-p.ax)*blend;p.az+=(p.landZ-p.az)*blend;
        const orient=Math.hypot(p.ax,p.az)||1;p.ax/=orient;p.az/=orient;
        p.vx*=Math.exp(-dt*(a.type==='drums'?3.6:9.0));p.vz*=Math.exp(-dt*(a.type==='drums'?3.6:9.0));
        p.restClock+=dt;
      }else{
        p.angle+=p.spin*dt;p.vy-=SPILL_GRAVITY*dt;
      }
      const mat=spillRotation(p.ax,p.az,p.angle),hy=pieceBottom(p,mat);
      const x=p.x+p.vx*dt,z=p.z+p.vz*dt;
      if(spillTouchesPost(a,s,p,x,z,p.y,hy)){p.vx*=-.24;p.vz*=-.24;p.spin*=.46;}
      else{p.x=x;p.z=z;}
      const base=spillSupport(a,s,p,p.x,p.z,previousBottom);
      if(p.mode==='settle'){
        if(previousBottom-base>.026){p.mode='fall';p.vy=0;}
        else{
          p.y=base+hy;
          if(p.restClock>.56&&Math.hypot(p.vx,p.vz)<.045){
            p.angle=p.target;p.ax=p.landX;p.az=p.landZ;
            p.y=base+pieceBottom(p,spillRotation(p.ax,p.az,p.angle));
            p.mode='rest';
          }
        }
      }
      if(p.mode==='fall'){
        p.y+=p.vy*dt;
        if(p.y-hy>base)continue;
        p.y=base+hy;p.vx*=.61;p.vz*=.61;
        if(!p.impact&&p.vy<-.57){p.vy*=-.20;p.spin*=.64;p.impact++;continue;}
        p.mode='settle';p.vy=0;p.restClock=0;
        p.target=(a.type==='drums'?Math.round((p.angle-Math.PI/2)/Math.PI)*Math.PI+Math.PI/2:Math.round(p.angle/(Math.PI/2))*(Math.PI/2));
        p.landX=Math.abs(p.ax)>Math.abs(p.az)?Math.sign(p.ax):0;
        p.landZ=p.landX?0:Math.sign(p.az)||1;
      }
    }
    separateSpillPieces(a,s);
  }
  function recoverSpills(dt){
    dt=Math.max(0,Math.min(dt,.1));
    for(const a of pallets){
      const s=a.spill;if(!s)continue;
      if(s.age>1.64&&s.pieces.every(p=>p.mode==='rest'||p.mode==='deck')){
        s.age+=dt;s.lag=0;
      }else{
        s.lag+=dt;
        while(s.lag>=SPILL_STEP){s.lag-=SPILL_STEP;simulateSpill(a,s,SPILL_STEP);}
      }
      if(s.age<2.35||Math.hypot(f.x-a.x,f.z-a.z)<1.05||Math.hypot(f.x-s.startedX,f.z-s.startedZ)<.25)continue;
      if(s.pieces.some(p=>p.mode==='fall'||p.mode==='settle')&&s.age<4.2)continue;
      if(!f.mounted&&Math.hypot(player.position[0]-a.x,player.position[2]-a.z)<.65)continue;
      const spot=volume(a);
      if(solids().some(b=>Math.hypot(a.x-b.x,a.z-b.z)<.85&&penetration(spot,volume(b))>.004)||
        truckVolumes(f.x,f.z,f.yaw).some(b=>penetration(spot,b)>.004))continue;
      // Training reset: restore this load in its existing position only once
      // the driver has retreated and nothing else occupies the space.
      a.spill=null;
    }
  }
  function update(dt){
    if(f.status!=='ready')return;
    if(f.mounted){f.beaconTime=(f.beaconTime+Math.max(0,Math.min(dt,.1)))%1;clearPracticeArea();}
    if(f.mounted&&(state.overview||Math.hypot(player.position[0]-f.x,player.position[2]-f.z)>2)){f.speed=0;exit();return;}
    const uiBlocked=blockedUI();
    if(!uiBlocked)recoverSpills(dt);
    if(f.mounted&&!uiBlocked){
      dt=Math.max(0,Math.min(dt,.05));if(!f.delivered)f.seconds+=dt;
      if(f.statusMessage&&f.seconds>statusesUntil)f.statusMessage='';
      const has=k=>controls.has(k)||keys.has(k);
      const requestedDrive=(has('w')||has('arrowup')?1:0)-(has('s')||has('arrowdown')?1:0);
      const manualLift=has('e')||has('q');
      if(rackAim){
        const p=rackApproach(rackAim.r);
        if(f.carrying||rackAim.load.spill||rackAim.load.rack!==rackAim.r.id||
          p.front<-2.35||p.front>-.65||Math.abs(p.side)>.58||p.turn>.61)rackAim=null;
        else if(manualLift)rackAim.adjusting=false;
      }
      // Reverse remains possible if too close; forward waits for clearance.
      const autoHeight=rackAim?.adjusting&&!manualLift;
      const drive=autoHeight?Math.min(0,requestedDrive):requestedDrive;
      const turn=(has('a')||has('arrowleft')?1:0)-(has('d')||has('arrowright')?1:0);
      const heavy=f.carrying?clamp(f.loadWeight/540,0,1):0;
      f.boosting=!!(has('shift')&&drive&&f.lift<.45&&!has(' '));
      const speedLimit=(f.lift>.45?.27:f.carrying?.46-.11*heavy:.65)*(f.boosting?1.24:1);
      const wanted=has(' ')?0:drive*speedLimit;
      if(autoHeight&&f.speed>0)f.speed=0;
      f.speed+=clamp(wanted-f.speed,-dt*1.24,dt*(1.2-.38*heavy));
      f.steer=turn*.43;
      f.wheelTurn+=(f.steer-f.wheelTurn)*Math.min(1,dt*10);
      const yaw=f.yaw+f.speed*Math.tan(f.steer)/.54*dt;
      const x=f.x+Math.sin(yaw)*f.speed*dt,z=f.z+Math.cos(yaw)*f.speed*dt;
      const people=[...(crowdState.sim?.agents||[]),...(crowdState.staff||[]),...(characterState.actors||[]).filter(a=>!a.player)].some(a=>Math.hypot((a.renderX??a.x??a.position?.[0])-x,(a.renderZ??a.z??a.position?.[2])-z)<1);
      const liftInput=has('e')||has('q');
      const push=!people&&!liftInput&&Math.abs(f.speed)>.015&&insideArea(x,z,-.63)&&NAV.freeSegment(f.grid,f.x,f.z,x,z)?pushCandidate(x,z,yaw):null;
      const travel=push?{x,z,yaw,hit:false}:palletTravel(x,z,yaw);
      if(!people&&insideArea(travel.x,travel.z,-.63)&&NAV.freeSegment(f.grid,f.x,f.z,travel.x,travel.z)){
        f.distance+=Math.sign(f.speed)*Math.hypot(travel.x-f.x,travel.z-f.z);f.x=travel.x;f.z=travel.z;f.yaw=travel.yaw;
        if(push){
          // Heavier loads resist the truck more. Commit only after its own
          // movement has passed boundary, aisle and pedestrian clearance.
          f.speed=Math.sign(f.speed)*Math.min(Math.abs(f.speed),.42-.16*clamp(push.load.kg/540,0,1));
          Object.assign(push.load,{x:push.x,z:push.z,yaw:push.yaw});
          updateBay(push.load);
        }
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
      if(autoHeight&&rackAim){
        const aim=rackAim,p=rackApproach(aim.r),target=rackLiftHeight(aim.load);
        if(Math.abs(target-f.lift)<=.0015){aim.adjusting=false;aim.blocked=false;}
        else if(p.front<=-1.16&&Math.abs(f.speed)<.06){
          const proposed=f.lift+clamp(target-f.lift,-dt*.80,dt*.80);
          if(palletOverlap(f.x,f.z,f.yaw,null,proposed)<=Math.max(1e-6,palletOverlap(f.x,f.z,f.yaw))){
            next=proposed;aim.blocked=false;
            if(Math.abs(target-next)<=.0015)aim.adjusting=false;
          }else aim.blocked=true;
        }
      }
      const deckY=floor(),forkTop=deckY+(f.lift+.055)*SCALE,nextTop=deckY+(next+.055)*SCALE;
      if(lifting>0&&!f.carrying){
        const candidate=findPickup(forkTop,nextTop);
        if(candidate){
          const {a,depth,sideways}=candidate,needed=.14+a.kg/540*.115;
          if(sideways||Math.min(...depth)<needed||Math.abs(depth[0]-depth[1])>.11){spill(a,depth);}
          else{
            pallet=a;f.carrying=true;f.loadWeight=a.kg;f.loadName=a.name;
            f.loadOffset=local(a.x-f.x,a.z-f.z,-f.yaw);f.loadYaw=angle(a.yaw-f.yaw);
            a.bay=null;rackAim=null;f.statusMessage='';countDeliveries();
          }
        }
      }
      if(!f.carrying&&next!==f.lift&&palletOverlap(f.x,f.z,f.yaw,null,next)>Math.max(1e-6,palletOverlap(f.x,f.z,f.yaw)))next=f.lift;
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
        if(lifting<=0&&dropSpot(pallet))putDown(pallet);
      }else pallet=nearestCargo()||pallet;
      f.lift=next;
      seatPlayer();
    }else if(f.mounted){f.speed=0;f.boosting=false;controls.clear();keys.clear();}
    updateUI();
  }
  function warehouseBatch(key,build) {
    if(!warehouseMeshes.has(key)){
      const groups=new Map();
      function mesh(color){const id=color.join(',');if(!groups.has(id))groups.set(id,new NetworkScene40.Mesh(color));return groups.get(id);}
      build((p,size,color)=>mesh(color).box(p,size),(a,b,width,color)=>mesh(color).line(a,b,width));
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
    const trim=a.type==='produce'?[.60,.48,.26,1]:a.type==='cases'?[.21,.25,.30,1]:[.76,.62,.43,1];
    if(a.type==='boxes')box([m[0],m[1]+h+.002,m[2]],[.033,.005,.228],trim);
    for(const face of [-1,1]){
      box([m[0],m[1]+h*.65,m[2]+face*.115],[.193,.008,.006],trim);
      box([m[0]-.047,m[1]+h*.42,m[2]+face*.116],[.058,.025,.005],[.90,.87,.77,1]);
      if(a.type==='boxes')for(const wrap of [.23,.30,.81,.85])box([m[0],m[1]+h*wrap,m[2]+face*.115],[.201,.0035,.004],[.70,.65,.56,1]);
    }
  }
  function rackMeshes(r){
    const upright=[.042,.18,.32,1],angleSteel=[.46,.54,.60,1],ink=[.035,.054,.068,1],rail=[.89,.32,.061,1];
    const steel=shelfAsset?.batches??warehouseBatch('industrial-rack', (box,line)=>{
      for(const x of [-RACK.postX,RACK.postX]){
        for(const z of [RACK.postFront,RACK.postBack]){
          box([x,RACK.height/2,z],[.074,RACK.height,.071],upright);
          box([x,.020,z],[.097,.039,.090],angleSteel);
          box([x,.090,z],[.095,.17,.080],rail);
          // Pressed steel adjustment holes and orange kick plates.
          for(let y=.18;y<1.16;y+=.046)box([x,y,z-.037],[.012,.020,.006],ink);
        }
        for(const y of [.19,.50,.81,1.18])line([x,y,RACK.postFront],[x,y,RACK.postBack],.026,angleSteel);
        for(let i=0;i<3;i++){
          const low=.19+.312*i,high=low+.31,front=i%2?RACK.postBack:RACK.postFront,back=i%2?RACK.postFront:RACK.postBack;
          line([x,low,front],[x,high,back],.031,angleSteel);
        }
      }
      for(const y of [...LEVELS.slice(1),.993]){
        for(const z of [RACK.postFront,RACK.postBack])box([0,y-.031,z],[.81,.060,.057],rail);
        if(y===.993)continue;
        for(const x of [-.34,-.17,0,.17,.34])box([x,y-.017,.02],[.031,.025,.714],angleSteel);
        box([0,y-.027,RACK.postFront-.027],[.766,.012,.009],[.98,.39,.082,1]);
      }
      box([0,.076,RACK.postBack],[.80,.057,.040],rail);
      // A close, dark cross-braced back gives depth and screens the curtain
      // behind the stocked shelves; the front remains completely drive-in.
      for(const y of [.18,.47,.78])line([-.38,y,.405],[.38,y+.274,.405],.030,angleSteel);
      for(let i=0;i<3;i++)box([0,.147+i*.322,.404],[.785,.247,.015],[.20,.25,.28,1]);
    });
    const number=11+r.id.split('-').at(-1)*1;
    const label=warehouseBatch('rack-number-'+number,box=>{
      const z=RACK.postFront-.043,y=.516,x=-RACK.postX;
      box([x,y,z],[.132,.101,.013],[1,.79,.029,1]);
      const digits=String(number),segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
      const line=(a,b,xx,yy)=>(segments[+a].includes(b)&&box([xx,yy,z-.009],['a','g','d'].includes(b)?[.028,.007,.004]:[.007,.023,.004],ink));
      for(let j=0;j<digits.length;j++){
        const cx=x-(j-.5)*.039;
        for(const [seg,dx,dy] of [['a',0,.029],['g',0,0],['d',0,-.029],['f',-.014,.015],['b',.014,.015],['e',-.014,-.015],['c',.014,-.015]])line(digits[j],seg,cx-dx,y+dy);
      }
    });
    return [...steel,...label];
  }
  // Clip each tape run against the full transformed booth footprint.
  // Expanding the half-planes leaves room for the weighted post bases too.
  function fenceSections(area,obstacles,clearance=.23){
    const [x,z,xx,zz]=area,corners=[[x,z],[xx,z],[xx,zz],[x,zz]],runs=[];
    function blockedRange(a,d,poly){
      const winding=Math.sign(poly.reduce((sum,p,i)=>{
        const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-p[1]*q[0];
      },0));
      if(!winding)return null;
      let lo=0,hi=1;
      for(let i=0;i<poly.length;i++){
        const p=poly[i],q=poly[(i+1)%poly.length],dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz);
        if(len<1e-9)continue;
        const at=winding*(dx*(a[1]-p[1])-dz*(a[0]-p[0]))+clearance*len;
        const speed=winding*(dx*d[1]-dz*d[0]);
        if(Math.abs(speed)<1e-9){if(at<0)return null;continue;}
        const t=-at/speed;
        if(speed>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
        if(lo>=hi)return null;
      }
      return [lo,hi];
    }
    for(let edge=0;edge<4;edge++){
      const a=corners[edge],b=corners[(edge+1)%4],d=[b[0]-a[0],b[1]-a[1]],length=Math.hypot(...d);
      const point=t=>[a[0]+d[0]*t,a[1]+d[1]*t];
      const cuts=obstacles.map(poly=>blockedRange(a,d,poly)).filter(Boolean).sort((m,n)=>m[0]-n[0]);
      const emit=(from,to)=>{
        const span=(to-from)*length;
        if(span<.34)return;
        const segments=Math.ceil(span/1.5),points=[];
        for(let j=0;j<=segments;j++)points.push(point(from+(to-from)*j/segments));
        runs.push(points);
      };
      let prev=0;
      for(const [lo,hi] of cuts){if(lo>prev)emit(prev,lo);prev=Math.max(prev,hi);}
      if(prev<1)emit(prev,1);
    }
    return runs;
  }
  function getFence(){
    if(!f.area)return [];
    const count=shippedBooths.size;
    if(!fenceCache||fenceCache.count!==count){
      const boothPolys=Array.from(shippedBooths.values(),r=>footprint(r,r.placement));
      fenceCache={count,runs:fenceSections(f.area,boothPolys)};
    }
    return fenceCache.runs;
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
    if(sphereVisible([f.x,floor()+.5,f.z],1.5,planes)){
      const rotation=trs({rotation:around(STEERING.axis,steerWheel(f.wheelTurn))});
      rotation.splice(12,3,...sub(STEERING.center,tp(rotation,...STEERING.center)));
      for(const p of parts){
        const model=mm(root,worlds[p.node]);
        drawBatch(p.batch,p.steering?mm(model,rotation):model);
      }
    }
    function box(base,p,s,color){drawBatch(cube,mm(base,transform(p,s)),false,color);}
    box(root,[0,1.555,-.10],[.18,.045,.18],[.045,.045,.04,1]);
    const flash=beaconLit();beacon.unlit=flash;beacon.emission=flash?[1,.5,0]:[0,0,0];
    drawBatch(beacon,mm(root,transform([0,1.655,-.10],[.085,.09,.085])),false,flash?[1,.72,.025,1]:[.48,.25,.025,1]);
    if(f.mounted&&f.area){
      const placedPosts=new Set();
      for(const run of getFence()){
        for(const [x,z] of run){
          const id=x.toFixed(4)+','+z.toFixed(4);
          if(placedPosts.has(id))continue;
          placedPosts.add(id);
          const y=floorHeightAt(x,z);
          box(IDENTITY,[x,y+.025,z],[.18,.05,.18],[.08,.09,.095,1]);
          box(IDENTITY,[x,y+.25,z],[.045,.48,.045],[.72,.75,.77,1]);
          drawBatch(avatarSphere,transform([x,y+.49,z],[.045,.045,.045]),false,[1,.72,.025,1]);
        }
        for(let i=1;i<run.length;i++){
          const a=run[i-1],b=run[i],y=floorHeightAt(...a),y1=floorHeightAt(...b),span=Math.hypot(b[0]-a[0],b[1]-a[1]);
          const pieces=Math.max(2,Math.ceil(span/.19));
          for(let k=0;k<pieces;k++){
            const t=(k+.5)/pieces,px=a[0]+(b[0]-a[0])*t,pz=a[1]+(b[1]-a[1])*t;
            box(transform([px,y+(y1-y)*t+.45-Math.sin(t*Math.PI)*.045,pz],[1,1,1],0,Math.atan2(b[0]-a[0],b[1]-a[1])),[0,0,0],[.022,.028,span/pieces+.003],k%2?[.10,.11,.10,1]:[1,.72,.025,1]);
          }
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
    }
    // Static racks and their actual loads are visible from the walking floor,
    // not just while driving. Only the bay paint and safety rope are ride UI.
    for(const r of racks){
      if(!sphereVisible([r.x,floorHeightAt(r.x,r.z)+.58,r.z],1.15,planes))continue;
      const rb=transform([r.x,floorHeightAt(r.x,r.z),r.z],[1,1,1],0,r.yaw);
      for(const mesh of rackMeshes(r))drawBatch(mesh,rb);
    }
    const nearCorner=racks.findLast(r=>r.bank==='curtain'),sideCorner=racks.find(r=>r.bank==='side');
    if(nearCorner&&sideCorner&&sideCorner.x-nearCorner.x<1&&sideCorner.z-nearCorner.z<1.15){
      // Join the rear steel panels in the otherwise-visible corner seam.
      const x0=nearCorner.x+RACK.halfX-.02,x1=sideCorner.x+RACK.back-.02,z0=nearCorner.z-RACK.back+.026,z1=sideCorner.z-RACK.halfX+.03,y=floorHeightAt(x0,z1);
      for(const [x,z,dx,dz] of [[(x0+x1)/2,z0,x1-x0,.031],[x1,(z0+z1)/2,.031,z1-z0]]){
        box(IDENTITY,[x,y+.60,z],[dx,1.17,dz],[.16,.21,.25,1]);
        for(const level of [.018,.322,.646,1.163])box(IDENTITY,[x,y+level,z],[dx+.025,.039,dz+.025],[.86,.30,.048,1]);
      }
    }
    for(const a of pallets){
        const floorY=floorHeightAt(a.x,a.z);
        const spill=a.spill;
        if(!sphereVisible([a.x,floorY+a.y+.14,a.z],spill?1.65:.85,planes))continue;
        const base=transform([a.x,floorY+a.y,a.z],[1,1,1],0,a.yaw);
        const rb=spill?mm(base,spillPose(spill)):base;
        const crate=woodAndCases();
        for(const mesh of crate)drawBatch(mesh,rb);
        if(f.mounted&&rackAim?.load===a&&!spill){
          const blue=[.20,.74,1,1],y=.077,z=-PALLET.halfZ-.012;
          for(const x of [-.195,.195]){
            box(rb,[x,y,z],[.096,.018,.013],blue);
            box(rb,[x+Math.sign(x)*.043,y+.023,z],[.013,.052,.013],blue);
          }
        }
        if(!spill&&a.type!=='drums')continue;
        function woodAndCases(){
          if(spill||a.type==='drums')return warehouseBatch('wood',woodDeck);
          return warehouseBatch('pallet-'+a.name,add=>{
            woodDeck(add);
            for(let i=0;i<4;i++){
              const p=cargoPiece(a,i);productBox(a,[p.x,.088,p.z],p.h,add);
            }
          });
        }
        for(let i=0;i<4;i++){
          const p=spill?spill.pieces[i]:cargoPiece(a,i),h=p.h;
          const move=[0,-h/2,0],item=spill?
            mm(mm(base,transform([p.x,p.y,p.z])),spillRotation(p.ax,p.az,p.angle)):
            mm(rb,transform([p.x,.088+h/2,p.z]));
          if(a.type==='drums'){
            if(!drum)drum=new NetworkScene40.Mesh([1,1,1,1]).tube([[0,-.5,0],[0,.5,0]],.50).build();
            drawBatch(drum,mm(item,transform([0,0,0],[.19,h,.19])),false,a.color);
            for(const y of [.20,.80])drawBatch(drum,mm(item,transform([0,h*(y-.5),0],[.198,.013,.198])),false,[.70,.76,.80,1]);
            drawBatch(drum,mm(item,transform([0,h*.48,0],[.19,.012,.19])),false,[.14,.22,.30,1]);
          }else productBox(a,move,h,(p,d,c)=>box(item,p,d,c));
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
    panel=document.createElement('section');panel.className='panel';panel.id='forkliftPanel34';
    panel.setAttribute('aria-labelledby','forkliftControlsTitle34');
    panel.innerHTML=`<h2 id="forkliftControlsTitle34">Forklift controls</h2>
      <p class="forklift-key-hint34">Hold a key or button. Arrow keys also drive and steer.</p>
      <div id="forkliftControls34" hidden><div class="forklift-drive-grid34" role="group" aria-label="Driving and fork controls"></div>
      <div class="buttonRow"><button type="button" id="forkliftReset34">Restart challenge</button><button type="button" id="forkliftExit34"><kbd>T</kbd> Exit forklift</button></div><p class="forklift-credit34"><a href="https://sketchfab.com/3d-models/worn-warehouse-shelf-4433c02e5d224bf998617ec8f282aa11" target="_blank" rel="noopener noreferrer">Worn Warehouse Shelf</a> by Arsen Ismailov (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>), adapted for this game.</p></div>`;
    const style=document.createElement('style');
    style.textContent='#forkliftPanel34{position:fixed;right:12px;top:140px;width:260px;max-height:calc(100vh - 250px);overflow:auto;z-index:12;padding:12px;border-radius:6px;background:#172126ed;color:#f5f7f8}';
    document.head.append(style);document.body.append(panel);
    const result=document.createElement('section');result.id='forkliftResult34';result.hidden=true;result.setAttribute('role','status');
    result.innerHTML='<button id="forkliftResultClose34" aria-label="Dismiss challenge result" title="Dismiss">×</button><strong>Challenge complete!</strong><div id="forkliftResultPoints34"></div><p id="forkliftResultDetail34"></p><button id="forkliftAgain34">Try again</button>';
    document.body.append(result);
    style.textContent+='#forkliftResult34{position:fixed;top:145px;left:50%;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));z-index:16;background:#163c30;color:#fff;border:2px solid #7edda9;border-radius:6px;padding:20px;text-align:center}#forkliftResult34[hidden]{display:none}#forkliftResult34 strong{font-size:22px}#forkliftResultPoints34{font-size:28px;color:#ffdc64;margin:8px 0}#forkliftResultDetail34{font-size:12px;line-height:1.5}#forkliftResultClose34{position:absolute;right:5px;top:3px;padding:2px 7px}';
    $('forkliftResultClose34').onclick=()=>result.hidden=true;$('forkliftAgain34').onclick=()=>{reset();visit();};
    style.textContent+='#forkliftPanel34:not([data-mounted="true"]){display:none!important}#forkliftPanel34 .forklift-credit34{font-size:12px;line-height:1.35;margin:10px 0 0;color:inherit}#forkliftPanel34 .forklift-credit34 a{color:inherit;text-decoration:underline}';
    const driving=panel.querySelector('.forklift-drive-grid34');
    for(const [key,cap,label] of [
      ['w','W ↑','Forward'],['s','S ↓','Reverse'],['a','A ←','Steer left'],['d','D →','Steer right'],
      ['e','E','Raise forks'],['q','Q','Lower forks'],[' ','Space','Brake'],['shift','Shift','Speed boost']
    ]){
      const b=document.createElement('button'),kbd=document.createElement('kbd'),name=document.createElement('span');
      b.type='button';b.dataset.forklift=key;kbd.textContent=cap;name.textContent=label;
      b.setAttribute('aria-label',label+' ('+cap+')');b.append(kbd,name);driving.append(b);
      const end=()=>controls.delete(key);
      b.onpointerdown=e=>{if(e.button!==0)return;b.setPointerCapture(e.pointerId);controls.add(key);};
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onblur=end;
      b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();controls.add(key);}};
      b.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();end();}};
    }
    prompt=document.createElement('button');prompt.id='forkliftPrompt34';prompt.hidden=true;prompt.textContent='Press T to drive';
    prompt.style.cssText='position:fixed;bottom:145px;left:50%;transform:translateX(-50%);z-index:15;max-width:85vw;background:#f6ca39;color:#172126;padding:12px 20px;border-radius:6px';document.body.append(prompt);
    prompt.onclick=enter;$('forkliftReset34').onclick=()=>f.model?reset():init();
    $('forkliftExit34').onclick=exit;
    window.addEventListener('keydown',e=>{
      const k=e.key.toLowerCase();
      if(f.mounted&&['1','2','3'].includes(k)&&!e.repeat&&selectRackTier(Number(k)-1)){
        e.preventDefault();e.stopImmediatePropagation();return;
      }
      if(blockedUI()||(k===' '&&e.target?.matches?.('#forkliftControls34 [data-forklift]')))return;
      if((k==='t'&&(f.mounted||near()))||(f.mounted&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','q','f','shift',' ','escape','r','v','g'].includes(k))){
        e.preventDefault();e.stopImmediatePropagation();if(k==='t'){if(!e.repeat)f.mounted?exit():enter();return;}
        if(k==='f')return; // Reserve this key while driving; lowering sets cargo down.
        if(k==='escape'){f.speed=0;controls.clear();keys.clear();exit();return;}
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
    if(f.mounted&&$('staffPrompt'))$('staffPrompt').hidden=true;
  }
  // Rebuild clearance after booth edits without relocating an occupied vehicle.
  function invalidate(){fenceCache=null;if(!f.model)return;try{f.grid=makeGrid();if(!NAV.allowed(f.grid,f.x,f.z)){f.speed=0;f.error='A booth blocks the forklift. Move it or restart the challenge.';}else f.error=null;}catch(e){f.error=e.message;f.speed=0;}}
  function blocksWalker(position){
    if(f.status!=='ready')return false;
    const p=local(position[0]-f.x,position[2]-f.z,-f.yaw);
    if(Math.abs(p[0])<.34&&p[1]>-.55&&p[1]<.43)return true;
    const [x,y,z]=position;
    // Match walk collision to the permanent footprint rather than letting
    // visitors clip through the visually fixed aisle stock.
    if(racks.some(r=>{
      if(y>floorHeightAt(r.x,r.z)+RACK.height+PHYSICS.radii[1])return false;
      const q=local(x-r.x,z-r.z,-r.yaw);
      return Math.abs(q[0])<RACK.halfX+.105&&q[1]>-RACK.front-.105&&q[1]<RACK.back+.105;
    }))return true;
    return pallets.some(a=>!a.rack&&a.y<.25&&y<floorHeightAt(a.x,a.z)+a.height+PHYSICS.radii[1]&&Math.hypot(x-a.x,z-a.z)<.38);
  }
  return {init,update,draw,visit,enter,exit,reset,shelfGuide,selectRackTier,seatedPose,seatedScale,invalidate,crowdObstacles,clearPracticeArea,
    blocksWalker,
    get mounted(){return f.mounted;},get shelfModel(){return shelfAsset?{bytes:shelfAsset.bytes,triangles:shelfAsset.triangles,vertices:shelfAsset.vertices,draws:shelfAsset.batches.length}:null;},snapshot:()=>({...f,model:!!f.model,grid:undefined,saved:undefined,pallet:pallet&&{...pallet},pallets:pallets.map(a=>({...a})),bays:bays.map(b=>({...b})),racks:racks.map(r=>({...r})),destination,origin}),
    test:{state:f,controls,socket,near,local,forkContact,insideArea,beaconLit,seatFit,gripTargets,palletOverlap,palletTravel,pushCandidate,truckVolumes,forkTargets,fenceSections,warehousePlan,insertion,dropSpot,findPickup,cushion:CUSHION,guard:GUARD}};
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
  const start=()=>{
    // Plan against the final exhibits; during startup the venue mesh can be
    // ready well before the streamed employer booths have been placed.
    const loading=window.Loading155?.snapshot();
    if(loading?.failed)return;
    if(!state.ready||(loading&&loading.tasks.find(t=>t.id==='booths')?.status!=='done')){setTimeout(start,250);return;}
    Forklift34.init();
  };
  start();
}
