/* Corn-field irrigation inspection uses the venue renderer and shared GLB assets. */
const Drone44=(()=>{
 const F=DroneCore44.field,Y=.14,stand=DroneDisplay47.position,held=new Set(),removed=new Set(),plants=[];
 let game=DroneCore44.create(7),s=game.state,ready=false,error=null,active=false,mission=false,roam=false,saved,models={},cube,sign,prompt,panel,map,controls,repairPrompt,time=0,orbit=0,pitch=.8,zoom=12,drag=null,dirty=true,lastDrive=null;
 const pad=DroneCore44.pad,padY=Y+.032,portalHeight=7.8,bubbleCount=16;
 const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let landingPortal,landing=null,inspectionHint,inspectionLabel,hintedNozzle=null;
 const landingDuration=1.42,landingRadius=1.08,landingHeight=1.05,landingSpeed=1.35;
 const mix=(a,b,t)=>a+(b-a)*t;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const ease=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo),0,1);return t*t*(3-2*t);};
 const radial=(radius,center,width)=>Math.exp(-((radius-center)**2)/(width*width));
 const near=()=>ready&&!active&&!window.FarmVehicles53?.mounted&&!Farming36.mounted&&!Ambulance35.mounted&&!Forklift34.mounted&&!Crane39.active&&!Welding43.active&&!MRI42.active&&Math.hypot(player.position[0]-stand[0],player.position[2]-(stand[2]-1.7))<1.3;
 const box=(p,size,color)=>drawBatch(cube,transform(p,size),false,color);
 function clearSite(){
  if(window.FarmScene63)return;
  // Uploaded skyline buildings have no City_* footprint collider.
  for(const b of baseRenderBatches)if(b.skyline&&!b.vehicleInstance&&b.center[0]>F.left-8&&b.center[0]<F.right+8&&b.center[2]>F.north-10&&b.center[2]<F.south+10)removed.add(b.name);
  for(const c of baselineColliders)if(/^City_.*_footprint_collider$/.test(c.name)&&c.lo[0]<F.right+2&&c.hi[0]>F.left-2&&c.lo[2]<F.south+2&&c.hi[2]>F.north-2)removed.add(c.name.replace(/_footprint_collider$/,''));
  // The old translucent horizon shell crosses the expanded farm at x=-117.15.
  const keep=b=>!removed.has(b.name)&&!(b.sky&&b.color[3]<.995);renderBatches=renderBatches.filter(keep);baseRenderBatches=baseRenderBatches.filter(keep);baselineColliders=baselineColliders.filter(c=>!removed.has(c.name.replace(/_footprint_collider$/,'')));reindexBasePhysics();refreshShipments();Ambulance35.refreshWorld();lastSunRoof=null;
 }
 function portalTexture(size,sample){
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=(y*size+x)*4,v=sample((x+.5)/size,(y+.5)/size);
   for(let c=0;c<4;c++)pixels[i+c]=Math.round(clamp(v[c],0,1)*255);
  }
  const texture=gl.createTexture(),flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
 }
 function buildLandingPortal(){
  // Keep the yellow "+" readable inside the cyan rings; these are draw-only meshes.
  const rings=portalTexture(128,(u,v)=>{
   const r=Math.hypot(u-.5,v-.5)*2,core=Math.max(radial(r,.51,.022),radial(r,.70,.017)*.91);
   const glow=Math.max(radial(r,.51,.074),radial(r,.70,.055)*.94,radial(r,.84,.032)*.35);
   return [.025+.88*core,.48+.50*core,1,Math.min(.97,.68*glow+.58*core)*(1-ease(.88,.99,r))];
  });
  const beam=portalTexture(80,(u,v)=>{
   const edge=1-ease(.12,.50,Math.abs(u-.5)),y=(1-ease(.15,1,v))**1.4;
   const white=(1-ease(0,.17,v))*(1-ease(0,.43,Math.abs(u-.5)));
   return [.025+.29*white,.32+.63*white,1,.52*edge*y];
  });
  const bubble=portalTexture(56,(u,v)=>{
   const x=(u-.5)*2,y=(v-.5)*2,r=Math.hypot(x,y),shine=radial(Math.hypot(x+.28,y-.34),0,.19),rim=radial(r,.61,.098);
   return [.035+.91*shine+.36*rim,.44+.55*shine+.4*rim,1,(1-ease(.74,.90,r))*Math.min(1,.12*radial(r,.66,.29)+.79*rim+.74*shine)];
  });
  const quad=[0,1,2,0,2,3],uv=[0,0,1,0,1,1,0,1];
  const batch=(name,vertices,indices,coords,baseTexture)=>{
   const b=uploadBatch(new Float32Array(vertices),new Uint32Array(indices),{color:[1,1,1,1],unlit:true,uv:new Float32Array(coords),baseTexture,alphaCutoff:.012});
   b.name='Drone landing portal: '+name;return b;
  };
  const r=1.72,base=batch('rings',[-r,0,-r,0,1,0,r,0,-r,0,1,0,r,0,r,0,1,0,-r,0,r,0,1,0],quad,uv,rings);
  const bv=[],bi=[],bt=[];
  for(let i=0;i<7;i++){
   const a=i*Math.PI*2/7+.16,x=Math.cos(a)*1.08,z=Math.sin(a)*1.08,h=portalHeight*(i===3?1:.63+.05*i);
   for(const angle of [a,a+Math.PI/2]){
    const w=.20+.067*(i%3),dx=Math.cos(angle)*w,dz=Math.sin(angle)*w,n=bv.length/6;
    bv.push(x-dx,0,z-dz,0,1,0,x+dx,0,z+dz,0,1,0,x+dx,h,z+dz,0,1,0,x-dx,h,z-dz,0,1,0);
    bi.push(...quad.map(j=>j+n));bt.push(...uv);
   }
  }
  const vertices=new Float32Array(bubbleCount*24),indices=[],coords=[];
  for(let i=0;i<bubbleCount;i++){indices.push(...quad.map(j=>j+i*4));coords.push(...uv);}
  const beams=batch('beams',bv,bi,bt,beam),bubbles=batch('bubbles',vertices,indices,coords,bubble);
  // Billboard vertices update in place and stay within this conservative draw bound.
  bubbles.localBounds106=beams.localBounds106;
  gl.bindBuffer(gl.ARRAY_BUFFER,bubbles.vbo);gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
  return {base,beams,bubbles,vertices};
 }
 function drawLandingPortal(planes){
  const repair=mission&&s.phase==='repair'&&(!s.arrived||window.FarmTruck67?.mounted||window.FarmVehicles53?.mounted);
  const point=repair?DroneCore44.repairStop(s.fault):active&&s.phase==='returning'?pad:null;
  if(!point||!landingPortal||!sphereVisible([point.x,padY+portalHeight/2,point.z],portalHeight*.60,planes))return;
  const p=landingPortal,distant=repair?.78:ease(1.5,9,Math.hypot(pad.x-s.x,pad.z-s.z,s.y)),h=repair?.72:.50+.50*distant;
  const d=Math.hypot(camera[0]-point.x,camera[2]-point.z)||1,rx=(point.z-camera[2])/d,rz=(camera[0]-point.x)/d;
  const model=transform([point.x,padY,point.z]);
  const clock=reducedMotion?.matches?0:time;
  for(let i=0;i<bubbleCount;i++){
   const t=((i+.32)/bubbleCount+clock*(.11+(i%4)*.013))%1;
   const a=i*2.399963+clock*.14,rad=.20+.82*((i*7%bubbleCount)/bubbleCount),x=Math.cos(a)*rad,z=Math.sin(a)*rad,y=.18+portalHeight*h*t*.91;
   const r=(.043+.024*(i%5))*(reducedMotion?.matches?1:ease(0,.10,t)*(1-ease(.80,1,t))),dx=rx*r,dz=rz*r;
   p.vertices.set([x-dx,y-r,z-dz,0,1,0,x+dx,y-r,z+dz,0,1,0,x+dx,y+r,z+dz,0,1,0,x-dx,y+r,z-dz,0,1,0],i*24);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,p.bubbles.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,p.vertices);
  // Preserve normal depth testing so the translucent marker cannot cover the drone.
  gl.enable(gl.BLEND);gl.depthMask(false);
  const fade=landing?1-ease(.46,.95,landing.elapsed/landingDuration):1;
  p.base.color[3]=fade;drawBatch(p.base,model);
  p.beams.color[3]=(.40+.49*distant)*fade;drawBatch(p.beams,transform([point.x,padY,point.z],[1,h,1]));
  p.bubbles.color[3]=(.48+.44*distant)*fade;drawBatch(p.bubbles,model);
  gl.depthMask(true);gl.disable(gl.BLEND);
 }
 function build(){
  DroneIrrigation46.init();landingPortal=buildLandingPortal();
  DroneDisplay47.init(models.corn);
  cube=createCube();sign=NetworkScene40.label('DRONE INSPECTION');
  for(let row=0;row<88;row++)for(let col=0;col<68;col++){
   const x=F.left+1+col*.60,z=F.north+1+row*.67;
   const h=.85+((row*31+col*17)%19)/65,angle=((row*71+col*19)%360)*Math.PI/180;
   plants.push({x,z,m:transform([x,Y,z],[h,h,h],0,angle)});
  }
 }
 function draw(planes){if(!ready)return;gl.disable(gl.CULL_FACE);
  if(!window.FarmScene63?.active){if(sphereVisible(add(stand,[0,.3,0]),2,planes))DroneDisplay47.draw(models.drone,time,sign);return;}
  FarmBoundary48.draw(planes);
  if(!active&&!sphereVisible([-95,2,4.5],43,planes))return;
  const close=[],far=[];for(const p of plants){if(!sphereVisible([p.x,Y+.6,p.z],1,planes))continue;(Math.hypot(camera[0]-p.x,camera[2]-p.z)<10&&camera[1]<15?close:far).push(p.m);}
  DroneAssets44.instances(models.corn,close);DroneAssets44.instances(models.low,far);
  DroneIrrigation46.draw(time,s.phase==='complete'?-1:s.fault);
  if(active){const m=transform([s.x,Y+s.y,s.z],[1.25,1.25,1.25],s.vz*.018,-orbit);DroneAssets44.draw(models.drone,m);
   const spin=landing?landing.spin+48*landing.elapsed*(1-.5*landing.elapsed/landingDuration):time*48;
   for(const x of [-.245,.245])for(const z of [-.13,.13]){const rotor=mm(m,transform([x,.24,z],[1,1,1],0,spin));drawBatch(cube,mm(rotor,transform([0,0,0],[.22,.006,.02])),false,[.22,.24,.25,1]);}
  }
  if(mission&&!active)DroneAssets44.draw(models.drone,transform([pad.x,Y+.06,pad.z],[1.25,1.25,1.25]));
  drawLandingPortal(planes);
  const pump=s.phase==='repair'&&s.arrived&&DroneCore44.pumps[s.fault];
  if(pump&&mission&&!FarmVehicles53.mounted&&!FarmTruck67.mounted&&Math.hypot(player.position[0]-pump.x,player.position[2]-pump.z)<3){
   const pulse=reducedMotion?.matches?1:.78+.22*Math.sin(time*5);
   box([pump.x+.125,.55,pump.z],[.028,.12*pulse,.12*pulse],[.2,.87,1,1]);
  }
 }
 function view(){
  if(!active)return false;
  const fit=Math.max(1,.8/(canvas.clientWidth/canvas.clientHeight));
  if(landing){
   const t=ease(0,landingDuration,landing.elapsed),angle=landing.bearing+landing.sweep*t,r=mix(landing.radius,4.8*fit,t);
   camera=[pad.x+Math.sin(angle)*r,mix(landing.cameraY,Y+2.45,t),pad.z+Math.cos(angle)*r];
   target=landing.target.map((v,i)=>mix(v,[pad.x,Y+.34,pad.z][i],t));
   return true;
  }
  const r=zoom*fit;target=[s.x,Y+s.y-.6,s.z];camera=add(target,[Math.sin(orbit)*Math.cos(pitch)*r,Math.sin(pitch)*r,Math.cos(orbit)*Math.cos(pitch)*r]);return true;}
 function frameDisplay(){if(near()&&!state.firstPerson){const fit=Math.max(1,.95/(canvas.clientWidth/canvas.clientHeight));camera=add(target,mul(sub(camera,target),fit));}}
 function enter(){if(!near()||state.paused)return;saved={position:[...player.position],yaw:player.yaw,firstPerson:state.firstPerson,radius:state.radius,pitch:state.pitch,orbitYaw:state.orbitYaw};mission=true;restart();canvas.focus();}
 function exit(){if(!mission&&!roam)return;roam=false;document.body.classList.remove('drone44-roam');landing=null;hideInspectionHint();if(window.FarmTruck67?.mounted)FarmTruck67.exit(true);if(window.FarmVehicles53?.mounted)FarmVehicles53.exit(true);mission=active=false;FarmScene63.leave();held.clear();keys.clear();drag=null;player.position=saved.position;player.yaw=saved.yaw;for(const k of ['firstPerson','radius','pitch','orbitYaw'])state[k]=saved[k];panel.hidden=true;repairPrompt.hidden=true;controls.hidden=true;map.hidden=true;document.body.classList.remove('drone44-active');updateCamera(0,true);canvas.focus();}
 function restart(){if(!mission)return;roam=false;landing=null;FarmScene63.enter();if(window.FarmTruck67?.mounted)FarmTruck67.exit(true);if(window.FarmVehicles53?.mounted)FarmVehicles53.exit(true);active=true;player.position=[-72,Y+PHYSICS.radii[1],36];player.walkAmount=0;state.firstPerson=true;document.body.classList.add('drone44-active');game=DroneCore44.create(Math.floor(Math.random()*15));s=game.state;zoom=12;orbit=0;pitch=.8;held.clear();keys.clear();lastDrive=null;repairPrompt.hidden=true;dirty=true;showBriefing();view();}
 function visit(){if(!ready)return;places.drone44={label:'Agribusiness - Drone inspection',p:add(stand,[0,PHYSICS.radii[1]+.02,-2.2]),scaledPlayer:true,yaw:Math.PI};teleport('drone44');state.radius=2;state.pitch=.1;updateCamera(0,true);}
 function showBriefing(){panel.hidden=false;panel.innerHTML='<h2>Drone Inspection</h2><p>The farmer received a dry-soil alert from the <strong>'+game.zone()+'</strong> part of this corn field. Five irrigation rigs water the crop. One of their 15 sections has lost water flow.</p><p>Compare the hanging nozzles. Fly close, zoom in, and click a nozzle in the section you suspect. Then lower the drone over the yellow + helipad to land automatically. After landing, choose the pickup or UTV at the farmhouse garage and drive to reset the correct pump.</p><p class="drone-help">WASD: fly · Q/E: lower/rise · Drag: turn view · Mouse wheel: zoom. The on-screen controls also work.</p><button data-launch>Launch drone</button><button data-exit>Return to venue</button>';panel.querySelector('[data-launch]').onclick=()=>{game.launch();panel.hidden=true;canvas.focus();};panel.querySelector('[data-exit]').onclick=exit;}
 function inspect(id){if(s.phase==='flying')hideInspectionHint();if(game.inspect(id)){held.clear();panel.hidden=false;panel.innerHTML='<h2>Section '+(s.fault+1)+' has no water</h2><p>Follow the blue portal to the yellow + helipad. Slow down and lower the drone to land automatically. The pickup and UTV will be waiting in the farmhouse garages. Drive to this section and reset its pump.</p><button data-report>Return to helipad</button><button data-cancel>Keep inspecting</button>';panel.querySelector('[data-report]').onclick=()=>{if(game.report())s.message='Fly to the blue portal. Slow down over the yellow + and lower the drone to land automatically.';panel.hidden=true;canvas.focus();};panel.querySelector('[data-cancel]').onclick=()=>{s.phase='flying';panel.hidden=true;canvas.focus();};}dirty=true;}
 function finishLanding(){
  // Commit the visual touchdown through the original landing and garage handoff.
  Object.assign(s,{x:pad.x,y:.25,z:pad.z,vx:0,vz:0});
  if(!game.land()){landing=null;return;}
  landing=null;active=false;held.clear();keys.clear();drag=null;lastDrive=null;controls.hidden=map.hidden=panel.hidden=true;document.body.classList.remove('drone44-active');Object.assign(state,{firstPerson:false,radius:2.4,pitch:.2});FarmVehicles53.parkAtGarage();FarmTruck67.parkAtGarage();player.position=[-30.4,Y+PHYSICS.radii[1],43.8];player.yaw=Math.PI;state.orbitYaw=0;player.vy=0;player.grounded=true;updateCamera(0,true);canvas.focus();}
 function startLanding(){
  if(s.phase!=='returning'||held.has('e')||s.y>landingHeight||Math.hypot(s.x-pad.x,s.z-pad.z)>landingRadius||Math.hypot(s.vx,s.vz)>landingSpeed)return;
  if(!window.Farmstead65?.snapshot().ready||!window.FarmTruck67?.snapshot().ready||!window.FarmVehicles53?.snapshot().ready){
   s.message='Hold over the helipad. The farm vehicles are still loading.';return;
  }
  hideInspectionHint();held.clear();keys.clear();drag=null;controls.hidden=true;
  s.message='Landing automatically…';
  if(reducedMotion?.matches){finishLanding();return;}
  view();
  const dx=camera[0]-pad.x,dz=camera[2]-pad.z,bearing=Math.atan2(dx,dz);
  // Favor the open grass side, away from the irrigation rig and crop rows.
  const towardGrass=Math.atan2(Math.sin(1.12-bearing),Math.cos(1.12-bearing));
  landing={elapsed:0,x:s.x,y:s.y,z:s.z,radius:Math.hypot(dx,dz),bearing,sweep:clamp(towardGrass,-.78,.78),
   cameraY:camera[1],target:[...target],spin:time*48};
  s.vx=s.vz=0;
 }
 function stepLanding(dt){
  if(reducedMotion?.matches){finishLanding();return;}
  const shot=landing;shot.elapsed=Math.min(landingDuration,shot.elapsed+dt);
  const position=ease(0,.88,shot.elapsed),height=ease(.08,1.11,shot.elapsed);
  Object.assign(s,{x:mix(shot.x,pad.x,position),y:mix(shot.y,.25,height),z:mix(shot.z,pad.z,position)});
  if(shot.elapsed>=landingDuration){finishLanding();return;}
  view();
 }
 function nearbyPump(){if(!mission||s.phase!=='repair'||!s.arrived||state.paused||!panel.hidden||window.FarmVehicles53?.mounted||window.FarmTruck67?.mounted)return null;const p=DroneCore44.pumps[s.fault];return Math.hypot(player.position[0]-p.x,player.position[2]-p.z)<1.1?p:null;}
 function freeRoam(){if(!mission||s.phase!=='complete')return;panel.hidden=true;mission=false;roam=true;document.body.classList.add('drone44-roam');FarmScene63.enter('explore');keys.clear();canvas.focus();}
 function resetPump(){
  const p=nearbyPump();if(!p||!game.repair(p.id,player.position[0],player.position[2],false))return;
  if(!employerModeParams())MissionSystem.recordChallenge('drone');
  repairPrompt.hidden=true;panel.hidden=false;
  panel.innerHTML='<button class="icon-only" data-roam aria-label="Close and keep exploring the farm" title="Keep exploring the farm">×</button><h2>Water restored</h2><p>'+s.message+'</p><p>Close this box to keep exploring the farm.</p><button data-again>Try again</button><button data-exit>Return to venue</button>';
  panel.querySelector('[data-again]').onclick=restart;panel.querySelector('[data-exit]').onclick=exit;
  const close=panel.querySelector('[data-roam]');close.onclick=freeRoam;close.focus({preventScroll:true});keys.clear();
 }
 function project(p){const vp=mm(perspective(canvas.clientWidth/canvas.clientHeight),lookAt(camera,target)),v=tp(vp,...p),w=vp[3]*p[0]+vp[7]*p[1]+vp[11]*p[2]+vp[15],r=canvas.getBoundingClientRect();return[w>0?r.left+(v[0]/w+1)*r.width/2:-9999,r.top+(1-v[1]/w)*r.height/2];}
 // One close, visible and unlogged nozzle at a time. Selection uses distance
 // alone, never the fault number, so the hint does not solve the inspection.
 function hideInspectionHint(){hintedNozzle=null;if(inspectionHint)inspectionHint.hidden=true;}
 function updateInspectionHint(){
  if(!active||s.phase!=='flying'||!panel.hidden||state.paused||document.hidden||drag?.moved||s.y>14){hideInspectionHint();return;}
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height){hideInspectionHint();return;}
  let best=null;
  for(const nozzle of DroneIrrigation46.nozzles){
   if(s.inspected.includes(nozzle.id))continue;
   const [x,y,z]=nozzle.p,dist=Math.hypot(s.x-x,Y+s.y-y,s.z-z);
   if(dist>6.5)continue;
   const section=DroneCore44.sprinklers[nozzle.id];
   if(Math.hypot(s.x-section.x,s.z-section.z)>12)continue;
   const [px,py]=project(nozzle.p);
   if(px<r.left+66||px>r.right-66||py<r.top+90||py>r.bottom-95)continue;
   const priority=dist-(nozzle===hintedNozzle?.nozzle ? .45 : 0);
   if(!best||priority<best.priority)best={nozzle,px,py,priority};
  }
  if(!best){hideInspectionHint();return;}
  const label='Inspect section '+String(best.nozzle.id+1).padStart(2,'0');
  if(inspectionLabel.textContent!==label)inspectionLabel.textContent=label;
  inspectionHint.style.left=best.px.toFixed(1)+'px';inspectionHint.style.top=best.py.toFixed(1)+'px';
  hintedNozzle=best;inspectionHint.hidden=false;
 }
 function pick(x,y){let best=null,d=24;for(const nozzle of DroneIrrigation46.nozzles){const q=project(nozzle.p),n=Math.hypot(q[0]-x,q[1]-y);if(n<d){d=n;best=nozzle.id;}}if(best!=null)inspect(best);else{s.message='Aim at a hanging sprinkler nozzle, then click to inspect that section.';dirty=true;}}
 function zoomBy(amount){zoom=Math.max(2.2,Math.min(38,zoom*Math.exp(amount)));view();}
 function update(dt){if(!ready)return;time+=Math.min(dt,.1);prompt.hidden=mission||!near()||state.paused;const pump=nearbyPump();repairPrompt.hidden=!pump||state.paused;if(pump)repairPrompt.textContent='T · Reset pump';if(mission&&s.phase==='repair'){const id=window.FarmTruck67?.mounted?'truck':'utv',v=(id==='truck'?window.FarmTruck67:window.FarmVehicles53)?.snapshot();if(v?.mounted&&!state.paused){game.drive(v.x,v.z,lastDrive?.id===id?Math.min(1,Math.hypot(v.x-lastDrive.x,v.z-lastDrive.z)):0,id);lastDrive={...v,id};}else lastDrive=null;}if(!active)return;controls.hidden=!!landing;map.hidden=false;if(state.paused||document.hidden){held.clear();hideInspectionHint();return;}if(landing){stepLanding(dt);return;}if(panel.hidden){const f=(held.has('w')?1:0)-(held.has('s')?1:0),r=(held.has('d')?1:0)-(held.has('a')?1:0);game.tick(dt,-Math.sin(orbit)*f+Math.cos(orbit)*r,-Math.cos(orbit)*f-Math.sin(orbit)*r,(held.has('e')?1:0)-(held.has('q')?1:0));startLanding();}if(!active||landing)return;view();updateInspectionHint();drawMap();}
 function drawMap(){const q=map.getContext('2d'),w=map.width,h=map.height;q.fillStyle='#143b2d';q.fillRect(0,0,w,h);const xy=(x,z)=>[(x-F.left)/47*(w-16)+8,(z-F.north)/64*(h-28)+20];q.strokeStyle='#5e8551';for(let i=0;i<9;i++){q.beginPath();q.moveTo(8+i*14,20);q.lineTo(8+i*14,h-8);q.stroke();}q.fillStyle='#fff';q.font='11px system-ui';q.fillText('N ↑',8,13);q.fillStyle='#c4d4bd';for(const p of DroneCore44.sprinklers){const[x,y]=xy(p.x,p.z);q.fillRect(x-2,y-2,4,4);}const[px,py]=xy(-72,36);q.fillStyle='#f3cd52';q.fillRect(px-5,py-1,10,2);q.fillRect(px-1,py-5,2,10);const[x,y]=xy(s.x,s.z);q.fillStyle='#fff';q.beginPath();q.arc(x,y,3,0,Math.PI*2);q.fill();}
 function ui(){const style=document.createElement('link');style.rel='stylesheet';style.href='./drone44/drone.css?v=20261209-repairroam1';document.head.append(style);prompt=document.createElement('button');prompt.id='dronePrompt44';prompt.hidden=true;prompt.textContent='T · Drone Inspection';prompt.onclick=enter;document.body.append(prompt);panel=document.createElement('section');panel.id='dronePanel44';panel.hidden=true;panel.setAttribute('aria-label','Drone mission');document.body.append(panel);map=document.createElement('canvas');map.id='droneMap44';map.width=142;map.height=184;map.hidden=true;map.setAttribute('aria-label','Corn field map. White dot is your drone. Yellow plus is the landing pad. North is up.');document.body.append(map);
  inspectionHint=document.createElement('button');inspectionHint.id='droneInspectHint44';inspectionHint.type='button';inspectionHint.hidden=true;
  inspectionLabel=document.createElement('span');inspectionHint.append(inspectionLabel);document.body.append(inspectionHint);
  inspectionHint.onclick=()=>{updateInspectionHint();if(!hintedNozzle)return;const id=hintedNozzle.nozzle.id;inspect(id);if(panel.hidden)canvas.focus();};
  controls=document.createElement('section');controls.id='droneControls44';controls.hidden=true;controls.setAttribute('aria-label','Drone controls');controls.innerHTML='<button data-key="w" title="Fly forward (W)">↑</button><button data-key="s" title="Fly backward (S)">↓</button><button data-key="a" title="Fly left (A)">←</button><button data-key="d" title="Fly right (D)">→</button><button data-key="q" title="Lower drone (Q)">− Alt</button><button data-key="e" title="Raise drone (E)">+ Alt</button><button data-zoom="-.2" title="Zoom in">+</button><button data-zoom=".2" title="Zoom out">−</button><button data-help title="Mission instructions">?</button><button data-exit title="Return to venue">×</button>';document.body.append(controls);
  for(const b of controls.querySelectorAll('[data-key]')){b.setAttribute('aria-label',b.title);b.onpointerdown=e=>{e.preventDefault();held.add(b.dataset.key);b.setPointerCapture(e.pointerId);};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>held.delete(b.dataset.key);}
  repairPrompt=document.createElement('button');repairPrompt.id='droneRepair56';repairPrompt.hidden=true;repairPrompt.onclick=resetPump;document.body.append(repairPrompt);
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&s.phase==='complete'&&!state.paused){e.preventDefault();e.stopImmediatePropagation();freeRoam();}},true);
  window.addEventListener('keydown',e=>{if(!e.repeat&&e.key.toLowerCase()==='t'&&nearbyPump()){e.preventDefault();e.stopImmediatePropagation();resetPump();}},true);
  controls.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>zoomBy(+b.dataset.zoom));controls.querySelector('[data-exit]').onclick=exit;controls.querySelector('[data-help]').onclick=()=>{if(s.phase==='briefing')showBriefing();else toast(s.message);};
  window.addEventListener('keydown',e=>{if(active){if(e.key==='Escape'||e.key.toLowerCase()==='t'){e.preventDefault();e.stopImmediatePropagation();exit();return;}if('wasdqe'.includes(e.key.toLowerCase())&&e.key.length===1&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName)){e.preventDefault();e.stopImmediatePropagation();if(!landing)held.add(e.key.toLowerCase());}}else if(e.key.toLowerCase()==='t'&&near()){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)enter();}},true);
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{held.clear();drag=null;});
  canvas.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();e.stopImmediatePropagation();if(!landing)zoomBy(e.deltaY*.001);},{capture:true,passive:false});
  canvas.addEventListener('pointerdown',e=>{if(!active||!panel.hidden)return;e.preventDefault();e.stopImmediatePropagation();if(landing)return;drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);canvas.focus();},true);
  canvas.addEventListener('pointermove',e=>{if(!active||!drag)return;e.preventDefault();e.stopImmediatePropagation();const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>5)drag.moved=true;if(drag.moved){orbit-=dx*.005;pitch=Math.max(.24,Math.min(1.48,pitch+dy*.004));}drag.x=e.clientX;drag.y=e.clientY;view();},true);
  canvas.addEventListener('pointerup',e=>{if(!active||!drag)return;e.preventDefault();e.stopImmediatePropagation();if(!drag.moved)pick(e.clientX,e.clientY);drag=null;},true);canvas.addEventListener('pointercancel',()=>drag=null,true);
 }
 async function init(){try{ui();models.drone=await DroneAssets44.load('drone');models.corn=await DroneAssets44.load('corn');models.low=await DroneAssets44.load('corn-low');clearSite();build();await FarmBoundary48.init();ready=true;if(new URLSearchParams(location.search).get('challenge')==='drone')visit();}catch(e){error=e.message;console.error('Drone44',e);}}
 function damage(x,z,yaw,width,length){let count=0;const sn=Math.sin(yaw),cs=Math.cos(yaw);for(const p of plants){if(p.damaged)continue;const dx=p.x-x,dz=p.z-z;if(Math.abs(dx*cs-dz*sn)>width/2||Math.abs(dx*sn+dz*cs)>length/2)continue;p.damaged=true;p.m=transform([p.x,Y+.025,p.z],[.9,.9,.9],Math.PI*.46,yaw);count++;}return count;}
 return{init,draw,update,view,frameDisplay,visit,enter,exit,restart,resetPump,damage,get active(){return active;},get mission(){return mission;},get roaming(){return roam;},get repairReady(){return !!nearbyPump();},get resultOpen(){return mission&&s.phase==='complete'&&!panel.hidden;},snapshot:()=>({...s,active,mission,ready,error,landing:!!landing,landingProgress:landing?landing.elapsed/landingDuration:null,repairBeacon:mission&&s.phase==='repair'?DroneCore44.repairStop(s.fault):null,roam,zone:game.zone(),plants:plants.length,damaged:plants.filter(p=>p.damaged).length,zoom,orbit,pitch,removed:[...removed]}),test:{get game(){return game;},inspect,project,stand,plants,sprinklers:DroneCore44.sprinklers}};
})();
window.Drone44=Drone44;
{
 const draw=RobotExhibit20.draw,update=RobotExhibit20.update,view=updateCamera,walk=advancePlayer,actor=drawActor,tele=teleport;
 RobotExhibit20.draw=function(p){draw(p);Drone44.draw(p);};RobotExhibit20.update=function(dt){update(dt);Drone44.update(dt);};updateCamera=function(...a){if(!Drone44.view()){view(...a);Drone44.frameDisplay();}};advancePlayer=function(...a){if(Drone44.active){keys.clear();player.walkAmount=0;return;}return walk(...a);};drawActor=function(a,p){if(Drone44.active&&a.player)return;return actor(a,p);};teleport=function(...a){if(Drone44.mission)Drone44.exit();return tele(...a);};
 const grid=CrowdCore.buildGrid;CrowdCore.buildGrid=function(base,polygons=[],staff=[]){return grid(base,[...polygons,[[9,22.3],[12.5,22.3],[12.5,24.6],[9,24.6]]],staff);};
 const start=()=>{if(!state.ready||window.Farming36?.snapshot().status!=='ready'){setTimeout(start,250);return;}Drone44.init();};start();
}
