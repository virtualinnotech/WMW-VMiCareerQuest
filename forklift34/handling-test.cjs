// Furniture-style contact and floor placement regression (no browser or student data).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const pick=(name)=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const source=pick('forklift34/forklift.js'),venue=pick('venue-frame.html');
const elements=new Map();
const scope={console,performance:{now:()=>5000},
  floorHeightAt:()=>.24,ManufacturingDogNav20:{freeSegment:()=>true},
  window:{},HubGuide:{grid:()=>({})},document:{body:{classList:{contains:()=>false}}},
  state:{paused:false,overview:false},PHYSICS:{radii:[.24,.42,.24]},player:{position:[0,.66,0]},
  crowdState:{staff:[]},characterState:{actors:[]},keys:new Set(),toast(){},updateCamera(){},
  $:id=>{if(!elements.has(id))elements.set(id,{classList:{contains:()=>true}});return elements.get(id);}
};
const globals=venue.split('\n').filter(l=>l.startsWith('const add=')||l.startsWith('function tp(')).join('\n');
const testSource=source.slice(0,source.indexOf('window.Forklift34=')).replace('test:{state:f,','test:{spillPose,pieceBottom,spillRotation,seed:(p,b,obstacles,rv)=>{pallets=p;bays=b;posts=obstacles;racks=rv;pallet=p[0];},state:f,');
vm.createContext(scope);vm.runInContext([globals,testSource,'globalThis.F=Forklift34;globalThis.point=tp;'].join('\n'),scope);
const F=scope.F,f=F.test.state,c=F.test.controls;
const cargo=(x,z,yaw,props={})=>({id:1,name:'Test cartons',kg:180,height:.23,x,z,yaw,y:0,rack:null,level:0,spill:null,bay:null,...props});
const near=(a,b,t=.01)=>assert(Math.abs(a-b)<t,JSON.stringify({a,b,t}));
function place(x=0,z=0,yaw=0){
  Object.assign(f,{x,z,yaw,speed:0});scope.player.position=[x,.66,z];
}
function seed(p,bays=[],obstacles=[],racks=[]){
  F.test.seed(p,bays,obstacles,racks);
  Object.assign(f,{status:'ready',mounted:true,lift:0,distance:0,steer:0,carrying:false,delivered:false,seconds:0,bumps:0,bumpTime:0,onPallet:false,points:0,grid:{},area:[-6,-6,6,6],deliveredCount:0,loadWeight:0,statusMessage:'',boosting:false});
  place();
}
function drive(frames,...keys){c.clear();keys.forEach(k=>c.add(k));for(let i=0;i<frames;i++)F.update(.02);c.clear();}
function load(a){
  const d=.756;
  place(a.x-Math.sin(a.yaw)*d,a.z-Math.cos(a.yaw)*d,a.yaw);
  f.lift=Math.max(0,(a.y+.065)/.48-.055-.02);drive(25,'e');assert(f.carrying,a.name+' did not attach');
}
for(const yaw of [0,.35,Math.PI/2,Math.PI,-.83]){
  const nx=Math.sin(yaw),nz=Math.cos(yaw),a=cargo(nx*1.05,nz*1.05,yaw);
  seed([a]);place(0,0,yaw);drive(160,'w');
  assert(a.x*nx+a.z*nz>1.4,'pallet did not move away from guard at '+yaw);
  near(a.x*nz-a.z*nx,0);
  assert(F.test.palletOverlap(f.x,f.z,f.yaw)<1e-5,'truck clips through loose pallet');
}
{
  const reverse=cargo(0,-1,0);
  seed([reverse]);drive(145,'s');assert(reverse.z<-1.35,'rear bump should move the load backward');
  const side=cargo(0,1,0);
  seed([side]);place(-1,1,Math.PI/2);drive(115,'w');assert(side.x>.2,'side bump should move the load sideways');
  const offset=cargo(.216,1,0);
  seed([offset]);drive(115,'w');assert(Math.abs(offset.yaw)>.004,'off-center bump should pivot: '+JSON.stringify({yaw:offset.yaw,x:offset.x,z:offset.z}));
}
{
  // Turning blade hits the outer runner, not the chassis or the mast. Both
  // mirrored directions should translate and pivot away from the contact.
  for(const sign of [-1,1]){
    const load=cargo(sign*.356,.885,0);
    seed([load]);place(0,0,0);
    assert(F.test.palletOverlap(0,0,0)<1e-6,'start clear of all wood');
    let bump;
    for(let r=.02;r<=.065&&!bump;r+=.005)bump=F.test.pushCandidate(0,.002,sign*r);
    assert(bump,'turning blade should nudge the pallet');
    assert((bump.x-load.x)*sign>.001&&Math.abs(bump.yaw)>1e-4,JSON.stringify(bump));
    assert(bump.yaw*sign<0,'corner torque must go with the actual sweep');
    assert(Math.abs(bump.z-load.z)<.020,'side sweep should not throw a pallet forward');
    drive(24,'w',sign>0?'a':'d');
    assert((load.x-sign*.356)*sign>.003,'driving and steering must apply the fork push');
    assert(F.test.palletOverlap(f.x,f.z,f.yaw)<1e-5,'the live steering step must not leave a tine piercing the wood');
  }
  const fixed=cargo(.356,.885,0,{rack:'r1'});
  seed([fixed]);place(0,0,0);
  const stop=F.test.palletTravel(0,.002,.065);
  assert(stop.hit&&Math.abs(stop.yaw)<.065&&F.test.palletOverlap(stop.x,stop.z,stop.yaw)<1e-5,'turn stops at a fixed rack load');
}
{
  for(const sign of [-1,1]){
    const a=cargo(0,0,0);
    seed([a]);place(-sign*1.11,0,sign*Math.PI/2);
    drive(40,'e');assert(a.spill&&!f.carrying,'sideways contact must tip, not attach');
    assert(a.spill.uphill[0]*sign<-.5,'the edge closest to the lifting blade must rise');
    drive(22);
    const m=F.test.spillPose(a.spill);
    const corners=[-.24,.24].flatMap(x=>[-.285,.285].map(z=>scope.point(m,x,0,z)[1]));
    assert(Math.min(...corners)>-1e-7&&Math.max(...corners)>.14,'far edge stays on floor while near edge rises');
    drive(210);
    const spill=a.spill;
    assert(spill&&spill.pieces.every(p=>p.mode==='rest'),'crates should land and stay while the truck is still at the pallet');
    assert(spill.pieces.some(p=>Math.abs(p.angle)>.5),'at least one crate should visibly tumble');
    for(const item of spill.pieces){
      assert(item.x*sign>-.075,'cartons should move away from the forklift');
      const height=F.test.pieceBottom(item,F.test.spillRotation(item.ax,item.az,item.angle));
      assert(item.y>=height-1e-5,'floor should support the rotated boxes');
    }
    place(-sign*1.75,0,sign*Math.PI/2);drive(5);
    assert(!a.spill,'a clear retreat should reset the load for a retry');
    const distant=cargo(0,0,0);
    seed([distant]);place(-sign*1.22,0,sign*Math.PI/2);
    drive(40,'e');assert(!distant.spill&&!f.carrying,'a visible gap is not side-lift contact');
  }
}
{
  const a=cargo(0,1.05,0),solid={x:0,z:1.63,yaw:0,y:0,height:1.2,halfX:.35,halfZ:.20};
  seed([a],[],[solid]);drive(150,'w');
  assert(a.z<1.15&&F.test.palletOverlap(f.x,f.z,f.yaw)<=1e-5,'blocked contact '+JSON.stringify({z:a.z,truck:f.z,overlap:F.test.palletOverlap(f.x,f.z,f.yaw)}));
  const fixed=cargo(0,1.05,0,{rack:'r1'});
  seed([fixed]);drive(150,'w');near(fixed.z,1.05,1e-7);
  const wall=cargo(0,5.65,0);
  seed([wall]);place(0,4.4);drive(145,'w');assert(wall.z<=5.66,'pallet should stay inside practice area');
}
{
  const a=cargo(0,1.1,0),bays=[{id:0,x:0,z:2.3,yaw:0}];
  seed([a],bays);load(a);drive(110,'q');
  assert(!f.carrying,'floor contact away from a bay must set down automatically');
  assert.equal(a.y,0);assert.equal(f.deliveredCount,0);
  for(let i=0;i<180&&a.bay===null;i++)drive(1,'w');
  assert.equal(a.bay,0,'pushing into the marked square must count');
  assert.equal(f.deliveredCount,1,'same bay must count once');
  drive(70,'w');assert.equal(f.deliveredCount,0,'pushing a load out must vacate the bay');
  assert.equal(F.release,undefined,'no manual release API');
}
{
  const a=cargo(0,1.08,Math.PI/2);
  seed([a],[{id:0,x:0,z:2,yaw:0}]);
  for(let i=0;i<180&&a.bay===null;i++)drive(1,'w');
  assert.equal(a.bay,0,'sideways pallet that fits the square should count');
}
{
  const a=cargo(1,1,0,{y:.65,rack:'r1',level:2}),bays=[{id:0,x:0,z:3,yaw:0}];
  seed([a],bays,[],[{id:'r1',x:1,z:1,yaw:0}]);load(a);
  const off=F.test.local(...f.loadOffset,0);
  place(-off[0],3-off[1],0);drive(250,'q');
  assert(!f.carrying&&a.y===0&&a.bay===0,'high-shelf load should lower into a delivery without release');
}
{
  const rect=(x,z,hx,hz,a=0)=>[[-hx,-hz],[hx,-hz],[hx,hz],[-hx,hz]].map(([dx,dz])=>[x+dx*Math.cos(a)+dz*Math.sin(a),z-dx*Math.sin(a)+dz*Math.cos(a)]);
  const booths=[rect(3.5,0,.85,.6),rect(5,0,.55,.55,.57).reverse(),
    rect(8,2,.6,1.2,-.65),rect(.1,5,.35,.7),rect(11,4,.6,.55)];
  const fence=F.test.fenceSections([0,0,8,5],booths);
  const safe=(point,poly)=>{
    let min=Infinity,sign=0,outside=false;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],x=point[0]-a[0],z=point[1]-a[1];
      const cross=dx*z-dz*x, next=Math.sign(cross);
      if(sign&&next&&sign!==next)outside=true;if(next)sign=next;
      const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz)));
      min=Math.min(min,Math.hypot(x-t*dx,z-t*dz));
    }
    return outside&&min>=.22-1e-7;
  };
  assert(fence.length>=5,'intersected sides should be split, not bridged');
  assert.equal(F.test.fenceSections([0,0,8,5],[]).length,4,'keep all four sides without booths');
  for(const run of fence)for(let i=1;i<run.length;i++){
    const a=run[i-1],b=run[i];assert(Math.hypot(a[0]-b[0],a[1]-b[1])<=1.51);
    for(let k=0;k<=30;k++){
      const p=a.map((v,j)=>v+(b[j]-v)*k/30);
      assert(booths.every(poly=>safe(p,poly)),JSON.stringify({p,run}));
    }
  }
}
console.log('PASS: forward/reverse/side/offset pushes, obstruction and bounds, fixed rack cargo, mirrored fork sweeps, directional tip and cargo tumble, auto floor placement, push-in and push-out scoring, upper shelf delivery, fence clearance for straight and rotated booths.');
