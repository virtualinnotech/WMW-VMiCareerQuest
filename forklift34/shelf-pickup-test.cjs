const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dir=require('node:path').join(__dirname,'..')+'/',venue=fs.readFileSync(dir+'venue-frame.html','utf8'),forklift=fs.readFileSync(dir+'forklift34/forklift.js','utf8');
const line=p=>venue.split('\n').find(l=>l.startsWith(p));
const core=fs.readFileSync(dir+'robots20/robot-navigation.js','utf8').slice(0,-1);
const ui=new Map(),scope={
 console, floorHeightAt:()=>.24,
 window:{},HubGuide:{grid:()=>({})},document:{body:{classList:{contains:()=>false}}},performance:{now:()=>5000},
 state:{paused:false,overview:false},PHYSICS:{radii:[.24,.42,.24]},player:{position:[0,.66,0]},
 crowdState:{staff:[]},characterState:{actors:[]},keys:new Set(),$:id=>{if(!ui.has(id))ui.set(id,{classList:{contains:()=>true}});return ui.get(id);},toast(){},updateCamera(){},
};
vm.createContext(scope);vm.runInContext([line('const add='),core,forklift.slice(0,forklift.indexOf('window.Forklift34=')).replace('test:{state:f,','test:{seed:(plan)=>{({pallets,racks,bays,posts}=plan);pallet=pallets[0];}, state:f,'),'globalThis.F=Forklift34;globalThis.NAV=ManufacturingDogNav20;'].join('\n'),scope);
const F=scope.F,N=scope.NAV,f=F.test.state,c=F.test.controls;
const bounds=[34.8,3.6,58.2,24.6],g=N.build({bounds,radius:.91,step:.16});
const start=N.point(g,N.nearest(g,56.4,5.3)),plan=F.test.warehousePlan(g,start);
assert(plan,'expected populated warehouse on open construction floor');
function fresh(plan){
 F.test.seed(plan);
 Object.assign(f,{status:'ready',mounted:true,x:start[0],z:start[1],yaw:0,speed:0,lift:0,distance:0,steer:0,carrying:false,delivered:false,seconds:0,bumps:0,bumpTime:0,
 grid:g,area:plan.area,onPallet:false,points:0,deliveredCount:0,loadWeight:0,statusMessage:'',boosting:false});
 scope.player.position=[f.x,.66,f.z];
}
function place(x,z,yaw=0){f.x=x;f.z=z;f.yaw=yaw;f.speed=0;scope.player.position=[x,.66,z];}
function approach(a,d=.75542){place(a.x-Math.sin(a.yaw)*d,a.z-Math.cos(a.yaw)*d,a.yaw);}
function run(n,...key){c.clear();key.forEach(k=>c.add(k));for(let i=0;i<n;i++)F.update(.02);c.clear();}
function dropAt(bay){place(bay.x-Math.sin(bay.yaw+f.loadYaw)*f.loadOffset[1],bay.z-Math.cos(bay.yaw+f.loadYaw)*f.loadOffset[1],bay.yaw);run(290,'q');}


assert(plan.racks.length>=4,'expected both rack banks');
function extractAll(grid,staged){
 const count=staged.pallets.filter(x=>x.rack).length;
 for(const original of staged.pallets.filter(x=>x.rack)){
   const trial=structuredClone(staged),a=trial.pallets.find(x=>x.id===original.id),r=trial.racks.find(x=>x.id===a.rack);
   const tier=a.level;
   fresh(trial);f.grid=grid;place(...r.entry,r.yaw);
   assert.equal(F.shelfGuide().options[tier].cargo,a.name);
   // Begin at floor height and take the real steering/lift path, not a
   // teleport under the load or an assigned fork height.
   assert(F.selectRackTier(tier));
   assert(F.shelfGuide().options[tier].selected);
   run(110);
   assert.match(F.shelfGuide().message,/Drive straight/);
   for(let step=0;step<270&&!F.shelfGuide()?.message.startsWith('Hold E');step++)run(1,'w');
   assert.match(F.shelfGuide()?.message??'',/^Hold E/,'entry closed: '+r.id+'/'+tier);
   run(21,'e');
   assert(f.carrying,'correctly aligned pallet not carried: '+r.id+'/'+tier);
   assert.equal(F.snapshot().pallet.id,a.id,'picked the wrong shelf or tier');
   const before=[f.x,f.z];run(130,'s');
   assert(Math.hypot(f.x-before[0],f.z-before[1])>.38,'could not back out with load: '+r.id+'/'+tier);
   assert.equal(a.rack,null,'pallet did not leave its rack');
   assert(trial.pallets.filter(p=>p!==a).every(p=>!p.spill),'moved an adjacent load');
 }
 return count;
}
if(process.env.MCQ_SHELF_LAYOUT){
 const {grid,plan:live,heights}=JSON.parse(fs.readFileSync(process.env.MCQ_SHELF_LAYOUT,'utf8'));
 assert(heights.every(y=>Math.abs(y-heights[0])<1e-8),'fixture needs uniform actual floor height');
 scope.floorHeightAt=()=>heights[0];
 console.log('PASS: all '+extractAll(grid,live)+' pallets on the actual populated venue rack layout');
}
const full=extractAll(g,plan);
const rects=[[55.22,8.28,56.28,9.3],[47.22,8.4,47.92,9.8]];
const extra=N.build({bounds,radius:.91,step:.16,rectangles:rects});
extra.rackClearance=rects.map(([x,z,xx,zz])=>[[x,z],[xx,z],[xx,zz],[x,zz]]);
const shifted=F.test.warehousePlan(extra,start);
assert(shifted,'test warehouse should remain playable with booths');
const withBooths=extractAll(extra,shifted);
{
 const trial=structuredClone(plan),r=trial.racks[0];
 fresh(trial);approach(r,.7555);
 assert(F.selectRackTier(2));
 run(25,'w');assert.equal(f.lift,0,'do not lift through an occupied tier');
 assert.match(F.shelfGuide().message,/Back up/);
 run(62,'s');run(125);
 assert(F.shelfGuide()?.options[2].selected);
 assert.match(F.shelfGuide().message,/Drive straight/);
 assert(f.lift>1.35,'backing out should allow top-shelf alignment');
 run(3,'q');assert.match(F.shelfGuide().message,/Select the level again/);
 assert(!f.carrying,'height assist must never auto-pick');
}
console.log('PASS: entered, selected, lifted and reversed out with '+full+' open-layout and '+withBooths+' obstructed-layout shelf pallets; backing out and manual override work.');
