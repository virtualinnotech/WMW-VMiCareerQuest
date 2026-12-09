/* Two mutually exclusive worlds share one renderer and one set of farm assets. */
window.FarmScene63=(()=>{
 let active=false,harvestEntry=false,ground=null,hills=null,button=null;
 const farmCollider=c=>/^(Farm(?:_|\d)|Stable52 |UTV53 )/.test(c.name);
 // During the two farm challenges, keep guidance in the main challenge HUD.
 function syncChallengeChrome(){
  const compact=active&&(harvestEntry||window.Drone44?.mission||window.Farming36?.mounted||window.ChallengeEntry38?.snapshot?.().active==='farm');
  document.body.classList.toggle('farm-challenge-minimal',compact);
  if(button)button.hidden=!active||compact||!!(window.Drone44?.roaming&&(window.FarmVehicles53?.mounted||window.FarmTruck67?.mounted));
 }
 function set(value){
  if(active===value)return;
  if(!value)harvestEntry=false;
  if(!value&&window.FarmTruck67?.mounted)FarmTruck67.exit(true);
  if(!value&&window.Farming36?.mounted)Farming36.exit(true);
  active=value;lastSunRoof=null;keys.clear();
  if(!value)window.FarmTruck67?.update(0);
  if(baselineColliders)refreshShipments();
  if(!value)window.Ambulance35?.refreshWorld();
  document.body.classList.toggle('countryside63',active);
  syncChallengeChrome();
 }
 function enter(mode){
  if(mode!==undefined)harvestEntry=mode==='harvest';
  set(true);syncChallengeChrome();
 }
 function leave(){set(false);}
 function back(){
  if(window.FarmTruck67?.mounted)FarmTruck67.exit(true);
  if(window.FarmVehicles53?.mounted)FarmVehicles53.exit(true);
  if(window.Farming36?.mounted)Farming36.exit(true);
  if(window.Drone44?.mission||window.Drone44?.roaming){Drone44.exit();return;}
  window.ChallengeEntry38?.visit('farm');
 }
 function build(){
  const S=NetworkScene40,land=new S.Mesh([.25,.36,.17,1]),ridge=new S.Mesh([.22,.34,.20,1]);
  land.box([-72,-.16,5],[1800,.2,1800]);
  // A few broad, low-poly hills provide a rural horizon with two draw calls.
  for(let i=0;i<22;i++){
   const a=i/22*Math.PI*2,x=-72+Math.cos(a)*(160+i%3*25),z=5+Math.sin(a)*(160+i%4*20),r=40+i%5*8,h=9+i%4*5;
   const point=(a,t)=>[x+Math.cos(a)*r*Math.sin(t),-.1+h*Math.cos(t),z+Math.sin(a)*r*Math.sin(t)];
   for(let ring=0;ring<4;ring++)for(let k=0;k<18;k++){
    const u=k/18*Math.PI*2,v=(k+1)/18*Math.PI*2,t=ring/4*Math.PI/2,nt=(ring+1)/4*Math.PI/2;
    const p=point(u,t),q=point(u,nt),r=point(v,nt),s=point(v,t),start=ridge.v.length/6;
    for(const vertex of [p,q,r,s]){const n=norm([(vertex[0]-x)/1500,(vertex[1]+.1)/100,(vertex[2]-z)/1500]);ridge.v.push(...vertex,...n);}ridge.i.push(start,start+2,start+1,start,start+3,start+2);
   }
  }
  ground=land.build();hills=ridge.build();
 }
 function draw(planes){if(!ground)build();gl.disable(gl.CULL_FACE);drawBatch(ground);drawBatch(hills);FarmSurface91.draw();Farming36.draw(planes);Drone44.draw(planes);Stables52.draw(planes);FarmVehicles53.draw(planes);window.Farmstead65?.draw(planes);}
 function update(dt){Farming36.update(dt);Drone44.update(dt);Stables52.update(dt);FarmVehicles53.update(dt);FarmPeople55.update();ChallengeEntry38.update();window.Farmstead65?.init();window.Farmstead65?.update(dt);syncChallengeChrome();
 }
 function init(){
  button=document.createElement('button');button.id='farmReturn63';button.textContent='Return to venue';button.hidden=!active;button.onclick=back;document.body.append(button);
  const style=document.createElement('style');style.textContent='#farmReturn63{position:fixed;right:16px;bottom:110px;z-index:46;padding:10px 14px;border:1px solid #b6d5bd;border-radius:4px;color:white;background:#193a29;cursor:pointer}body.drone44-roam #farmReturn63{bottom:160px}#farmReturn63[hidden]{display:none}.countryside63 #staffPrompt{display:none!important}#droneMap44,body.farm-challenge-minimal :is(#farmReturn63,#farmMap36),body[data-challenge41="farm"] :is(#farmReturn63,#farmMap36),body.drone44-active :is(#farmReturn63,#droneControls44 [data-exit]){display:none!important}body:is(.farm-challenge-minimal,[data-challenge41="farm"]) #farmReadout36{grid-template-columns:minmax(0,1fr)!important}';document.head.append(style);
 }
 return {enter,leave,back,draw,update,preload:()=>{if(!ground)build();},get active(){return active;},get harvest(){return active&&harvestEntry;},acceptCollider:c=>farmCollider(c)===active,snapshot:()=>({active,scene:active?'countryside':'city',cityBatches:baseRenderBatches?.length||0,farmColliders:baselineColliders?.filter(farmCollider).length||0}),init};
})();
{
 const tele=teleport,walk=advancePlayer;
 teleport=function(name,...args){
  if(!places[name])return;
  if(window.Drone44?.mission||window.Drone44?.roaming)Drone44.exit();
  if(window.FarmVehicles53?.mounted)FarmVehicles53.exit(true);
  if(window.Farming36?.mounted)Farming36.exit(true);
  if(places[name].scene==='farm'||['farm36','utv53','stables52'].includes(name))FarmScene63.enter(name==='farm36'?'harvest':FarmScene63.active?undefined:'explore');else FarmScene63.leave();
  return tele(name,...args);
 };
 advancePlayer=function(...args){if(window.Drone44?.resultOpen){keys.clear();return;}walk(...args);if(FarmScene63.active&&!window.Drone44?.active){const b=FarmBoundary48.bounds;player.position[0]=Math.max(b.left-1,Math.min(b.right+1,player.position[0]));player.position[2]=Math.max(b.north-1,Math.min(b.south+1,player.position[2]));}};
 FarmScene63.init();
}
