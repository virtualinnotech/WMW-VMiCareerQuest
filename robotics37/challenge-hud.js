/* Compact challenge summary; original panels retain their controls and handlers. */
(()=>{
 const hud=document.createElement('section');hud.id='challengeHud41';hud.hidden=true;hud.setAttribute('aria-label','Challenge progress');
 hud.innerHTML=`<header><strong></strong><button type="button" data-controls title="Show controls and map" aria-label="Show controls and map"><span aria-hidden="true">⚙</span><span class="forklift-control-label41" hidden>Controls</span></button></header>
  <div class="challenge-meters"></div><footer><span role="status"></span><div class="challenge-actions"></div></footer>
  <div class="forklift-keys41" hidden aria-label="Forklift keyboard shortcuts">
   <span><kbd>WASD</kbd> Drive</span><span><kbd>E</kbd> Raise</span><span><kbd>Q</kbd> Lower</span><span><kbd>Space</kbd> Brake</span>
  </div>
  <div class="forklift-shelves41" role="group" aria-label="Choose pallet shelf level" hidden>
   <button type="button" data-tier="0" aria-pressed="false"><kbd>1</kbd> Bottom</button>
   <button type="button" data-tier="1" aria-pressed="false"><kbd>2</kbd> Middle</button>
   <button type="button" data-tier="2" aria-pressed="false"><kbd>3</kbd> Top</button>
  </div>`;
 document.body.append(hud);
 const shelfPanel=hud.querySelector('.forklift-shelves41');
 const shelfButtons=[...shelfPanel.querySelectorAll('button')];
 for(const [i,button] of shelfButtons.entries())button.onclick=()=>{if(window.Forklift34?.selectRackTier(i)){canvas.focus();}};
 const back=document.createElement('button');back.id='challengeBack41';back.type='button';back.hidden=true;back.title='Back to venue';
 back.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-8h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7"/></svg><span>Back to venue</span>';
 document.body.append(back);
 const venueRoutes=[
  ['pc',()=>window.PCChallenge66?.active,()=>PCChallenge66.exit()],
  ['drone',()=>window.Drone44?.mission||window.Drone44?.roaming,()=>Drone44.exit()],
  ['farm',()=>window.Farming36?.mounted||window.FarmScene63?.harvest,()=>FarmScene63.back()],
  ['ambulance',()=>window.Ambulance35?.mounted||window.ChallengeEntry38?.snapshot().active==='ambulance',()=>ChallengeEntry38.leaveAmbulance()],
  ['forklift',()=>window.Forklift34?.mounted,()=>Forklift34.exit(true)],
  ['crane',()=>window.Crane39?.active,()=>Crane39.exit()],
  ['robotics',()=>window.Robotics37?.active,()=>Robotics37.exit()],
  ['welding',()=>window.Welding43?.active,()=>Welding43.exit()],
  ['mri',()=>window.MRI42?.active,()=>MRI42.exit()],
  ['network',()=>window.Network40?.inside,()=>{Network40.visit();Network40.update(0);canvas.focus();}],
  ['hotel',()=>window.Hotel146?.active,()=>Hotel146.exit()],
  ['hibachi',()=>window.Hibachi145?.active,()=>Hibachi145.exit()]
 ];
 const activeRoute=()=>employerModeParams()?null:venueRoutes.find(([,active])=>active());
 function syncBack(){const route=activeRoute(),kind=route?.[0];if(kind)document.body.dataset.challengeReturn41=kind;else delete document.body.dataset.challengeReturn41;back.hidden=!kind||kind==='pc';}
 back.onclick=()=>{const route=activeRoute();if(!route||route[0]==='pc'||state.paused)return;keys.clear();route[2]();syncBack();};
 const navStyle=document.createElement('style');navStyle.textContent="\nbody[data-challenge-return41] :is(#missionIconBtn,#skillHud,#robotExit37,#farmReturn63),\nbody[data-challenge-return41] :is(#dronePanel44,#droneControls44) [data-exit], body[data-challenge-return41] :is(#hibachiTop145 [title='Leave grill'],#hotelTop146 [title='Leave reception']){display:none!important}\n#challengeBack41{position:fixed;z-index:105;top:16px;right:16px;display:flex;align-items:center;gap:7px;min-height:44px;padding:8px 13px;border:1px solid #c7ebffbf;border-radius:999px;background:linear-gradient(165deg,#effaff,#c8e6f3);color:#142c40;box-shadow:0 5px 18px #1425375c,inset 0 1px 0 #fff;font:700 13px/1 system-ui;white-space:nowrap;cursor:pointer}\n#challengeBack41 svg{width:18px;height:18px;flex:none}\n#challengeBack41[hidden]{display:none!important}\n#challengeBack41:hover{background:linear-gradient(165deg,#e9faff,#ade0fb)}\n#challengeBack41:focus-visible{outline:3px solid #007ccc;outline-offset:3px}\nbody[data-challenge-return41=\"hotel\"] #hotelTop146{right:165px!important}\n@media(min-width:761px){body[data-challenge-return41=\"robotics\"] #robotController37{padding-top:70px!important}}\n@media(max-width:850px){\n body[data-challenge-return41]:not([data-challenge-complete41]) #challengeHud41{top:78px!important;left:50%!important;width:min(520px,calc(100vw - 24px))!important;transform:translateX(-50%)!important}\n body[data-challenge-return41] :is(#hotelTop146,#hibachiTop145){top:68px!important}\n body[data-challenge-return41=\"hotel\"] #hotelTop146{right:12px!important;left:12px!important;width:auto!important;transform:none!important}\n body[data-challenge-return41] #networkComputer40{top:222px!important}\n body[data-challenge-return41=\"ambulance\"] #ambulanceResult35{top:235px!important}\n}\n@media(max-width:400px){#challengeBack41{right:10px;padding-inline:9px;font-size:12px;gap:4px}}\n@media(forced-colors:active){#challengeBack41{border-color:ButtonText;background:ButtonFace;color:ButtonText;box-shadow:none}}\n";document.head.append(navStyle);
 const css=document.createElement('style');css.textContent=`
 body[data-challenge41]:not([data-challenge-complete41]) #skillHud{display:none!important}
 body[data-vehicle-result41] #skillHud,body[data-vehicle-result41] #challengeHud41{display:none!important}
 #controlsIconBtn{position:fixed!important;top:auto!important;left:16px!important;right:auto!important;bottom:16px!important;width:64px!important;height:64px!important}
 #cameraBtn{position:fixed!important;display:block!important;top:auto!important;right:auto!important;left:50%!important;bottom:94px!important;transform:translateX(-50%)!important;z-index:65!important;white-space:nowrap}
 
 
 body[data-challenge-complete41] #challengeHud41{top:auto;bottom:140px;width:260px}
 body[data-challenge-complete41] #challengeHud41 .challenge-meters,body[data-challenge-complete41] #challengeHud41 footer>span{display:none}
 #challengeHud41{position:fixed;top:14px;left:50%;transform:translateX(-50%);width:520px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:8px 14px;background:linear-gradient(160deg,#0f172aeb,#1e293beb);border:1px solid #63b3ed40;border-radius:20px;box-shadow:0 14px 36px #0007,inset 0 1px #ffffff14;backdrop-filter:blur(10px);color:#e2e8f0;font:12px/1.3 Inter,system-ui,sans-serif;z-index:60}
 #challengeHud41[hidden]{display:none}#challengeHud41 header,#challengeHud41 footer{display:flex;align-items:center;justify-content:space-between;gap:8px}#challengeHud41 header strong{font-size:13px}#challengeHud41 button{width:28px;height:28px;flex-shrink:0;border:1px solid #7794aa66;border-radius:50%;background:#ffffff0c;color:#edf6ff;font-size:16px;cursor:pointer}#challengeHud41 button:hover,#challengeHud41 button[aria-expanded=true]{background:#ffffff25}#challengeHud41 button:disabled{opacity:.35;cursor:default}
 .challenge-meters{display:flex;justify-content:space-evenly;gap:6px;margin:4px 0 6px}.challenge-meter{min-width:0;flex:1;text-align:center}.challenge-meter svg{width:48px;height:48px;display:block;margin:auto}.challenge-meter circle{fill:none;stroke-width:4}.challenge-meter text{fill:#f4f8ff;font:bold 12px system-ui}.challenge-meter small{font-size:10px;display:block;white-space:nowrap}.challenge-actions{display:flex;gap:5px}#challengeHud41 footer>span{font-size:11px;max-height:29px;overflow:auto;min-width:0}
 body[data-challenge41] #farmPanel36:not([hidden]),body[data-challenge41] #ambulancePanel35:not([hidden]),body[data-challenge41] #forkliftPanel34,body[data-challenge41] #cranePanel39,body[data-challenge41] #networkNotice40{display:none!important}
 body.challenge-controls41[data-challenge41] #farmPanel36:not([hidden]),body.challenge-controls41[data-challenge41] #ambulancePanel35:not([hidden]),body.challenge-controls41[data-challenge41] #forkliftPanel34:not([hidden]),body.challenge-controls41[data-challenge41] #cranePanel39:not([hidden]){display:block!important;position:fixed!important;top:174px!important;bottom:auto!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(520px,calc(100vw - 24px))!important;max-height:calc(100dvh - 265px)!important;overflow:auto!important;box-sizing:border-box;background:#172332f5!important;border-radius:12px!important;padding:12px!important;z-index:59!important}
 body.challenge-controls41 .challengeLayout38{grid-template-columns:1fr 1fr!important;gap:8px!important}body.challenge-controls41 #farmStatus36,body.challenge-controls41 #farmReadout36>div,body.challenge-controls41 #ambulanceTimer35,body.challenge-controls41 #ambulanceCondition35{display:none!important}body.challenge-controls41 #farmReadout36{display:block!important;grid-column:1!important;grid-row:auto!important}body.challenge-controls41 #farmMap36{width:80px!important;height:108px!important}body.challenge-controls41 #farmActions36,body.challenge-controls41 #farmDrive36{grid-column:1/3!important;grid-row:auto!important}body.challenge-controls41 #farmSwitch36{grid-column:2!important;grid-row:1!important}
 body[data-challenge41] #farmResult36,body[data-challenge41] #ambulanceResult35{top:174px!important}body[data-challenge41] #networkComputer40{top:174px!important}
 
 #challengeHud41 .forklift-shelves41{display:flex;justify-content:center;gap:6px;margin-top:7px}
 #challengeHud41 .forklift-shelves41[hidden]{display:none}
 #challengeHud41 .forklift-shelves41 button{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:auto;min-width:64px;height:36px;padding:0 8px!important;border-radius:9px;font:650 12px/1.1 system-ui,sans-serif}
 #challengeHud41 .forklift-shelves41 button[aria-pressed=true]{background:#1877b0;color:white;border-color:#8ad9ff}
 #challengeHud41 .forklift-shelves41 kbd{font:inherit;opacity:.85}
 body[data-challenge-complete41] #challengeHud41[data-rack-near41] footer>span{display:block}
 #challengeHud41 button{display:grid;place-items:center;padding:0!important;line-height:1;margin:0!important}
 #challengeHud41 header,#challengeHud41 footer{position:static!important;inset:auto!important;transform:none!important;width:auto!important;height:auto!important;min-height:0!important;padding:0!important;margin:0!important;background:none!important;border:0!important;box-shadow:none!important}
 /* Larger gauges for reading at a glance while driving; other challenges keep their compact HUD. */
 body[data-challenge41="ambulance"]{--ambulance-gauge-size:clamp(54px,10vw,68px)}
 body[data-challenge41="ambulance"] #challengeHud41{padding:10px 14px 8px}
 body[data-challenge41="ambulance"] #challengeHud41 header strong{font-size:clamp(14px,2.5vw,17px)}
 body[data-challenge41="ambulance"] #challengeHud41 .challenge-meters{margin:4px 0 7px;gap:4px}
 body[data-challenge41="ambulance"] #challengeHud41 .challenge-meter svg{width:var(--ambulance-gauge-size);height:var(--ambulance-gauge-size)}
 body[data-challenge41="ambulance"] #challengeHud41 .challenge-meter text{font-size:15px;font-weight:750;font-variant-numeric:tabular-nums}
 body[data-challenge41="ambulance"] #challengeHud41 .challenge-meter small{font-size:clamp(10px,3vw,13px);font-weight:650}
 body[data-challenge41="ambulance"] #challengeHud41 footer>span{font-size:clamp(12px,2.5vw,13px)}
 body.challenge-controls41[data-challenge41="ambulance"] #ambulancePanel35:not([hidden]){top:calc(118px + var(--ambulance-gauge-size))!important;max-height:calc(100dvh - 203px - var(--ambulance-gauge-size))!important}
 body.challenge-controls41:not([data-challenge41="farm"]) #farmPanel36,body.challenge-controls41:not([data-challenge41="ambulance"]) #ambulancePanel35,body.challenge-controls41:not([data-challenge41="forklift"]) #forkliftPanel34,body.challenge-controls41:not([data-challenge41="crane"]) #cranePanel39{display:none!important}
 `;document.head.append(css);
 let current='',signature='';const colors=['#68dba5','#f4cd68','#71c8ef','#ba9de8','#ee90b7','#edaa75'];
 const el=id=>document.getElementById(id),text=id=>el(id)?.textContent||'',pct=(v,total)=>total?Math.round(v/total*100):0;
 const meter=(name,value,progress)=>({name,value,progress});
 function action(label,symbol,fn,disabled=false){return{label,symbol,fn,disabled};}
 const hookIcon=off=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4" r="2"/><path d="M12 6v7a4.5 4.5 0 1 1-4.5 4.5V15l2 2"/>'+(off?'<path d="m3 3 18 18"/>':'')+'</svg>';
 function trolley(direction){return{...action('Trolley '+direction,direction.toUpperCase(),()=>{}),hold:down=>Crane39.hold(direction,down)};}
 function click(id){el(id)?.click();}
 hud.querySelector('[data-controls]').onclick=()=>{document.body.classList.toggle('challenge-controls41');hud.querySelector('[data-controls]').setAttribute('aria-expanded',document.body.classList.contains('challenge-controls41'));};
 function update(){
  syncBack();
  let kind='',title='',message='',metrics=[],actions=[],shelf=null;
  const entry=window.Forklift34?.mounted||window.Crane39?.active||window.Robotics37?.active||window.Network40?.snapshot().inside?null:window.ChallengeEntry38?.snapshot?.();
  if(window.FarmVehicles53?.mounted||window.FarmTruck67?.mounted){const vehicle=window.FarmTruck67?.mounted?FarmTruck67:FarmVehicles53,name=vehicle===window.FarmTruck67?'GMC truck':'UTV',s=vehicle.snapshot(),p=Farming36.snapshot();kind='utv';title='Agriculture · Farm '+name;message=s.broken?name+' broken down':s.transition?'Boarding / exiting':Drone44.mission?Drone44.snapshot().message:'Farm access only';metrics=[meter('mph',(Math.abs(s.speed)*2.236936).toFixed(1),Math.abs(s.speed)/4.5*100),meter('Damage',(100-s.health)+'%',100-s.health),meter('Wheat yield',p.yieldPercent+'%',p.yieldPercent),meter('Corn yield',Math.round((1-Drone44.snapshot().damaged/Drone44.snapshot().plants)*100)+'%',100)];actions=[action('Exit '+name+' (T)','×',()=>vehicle.exit())];
  }else if(window.Drone44?.mission){const s=Drone44.snapshot();kind='drone';title='Agribusiness · Drone and Pump Repair';message=s.message;metrics=s.active?[meter('Altitude',s.y.toFixed(1)+'m',s.y/28*100),meter('Checked',s.inspected.length+'/15',s.inspected.length/15*100),meter('Mission',s.phase==='returning'?'Land':'Find',s.phase==='returning'?50:0)]:[meter('Section',s.fault+1,100),meter('Vehicle',s.arrived?'Arrived':s.vehicle?'Drive':'Choose',s.arrived?100:0),meter('Pump',s.phase==='complete'?'Fixed':'Reset',s.phase==='complete'?100:0)];actions=[action('Restart mission','↻',()=>Drone44.restart())];
  }else if(window.Welding43?.active){const s=Welding43.snapshot();kind='welding';title='Manufacturing · Welding';message=s.message;metrics=[meter('Line joined',s.coverage+'%',s.coverage),meter('Quality',s.quality+'%',s.quality),meter('Helmet',s.helmet?'Down':'Up',s.helmet?100:0)];
  }else if(window.MRI42?.active){const s=MRI42.snapshot();kind='mri';title='Health Science · MRI challenge';message=s.message;metrics=[meter('Safety',s.checks.filter(Boolean).length+'/4',s.checks.filter(Boolean).length*25),meter('Scans',s.attempt,s.phase==='scanning'?s.time*10:s.attempt?100:0),meter('Views marked',Object.keys(s.marks).length+'/2',Object.keys(s.marks).length*50),meter('Doctor',s.phase==='complete'?'Sent':'Pending',s.phase==='complete'?100:0)];actions=[action('Try MRI again','↻',()=>MRI42.restart())];
  }else if(window.Farming36?.mounted||window.FarmScene63?.harvest||entry?.active==='farm'){
   const s=Farming36.snapshot();kind='farm';title='Agriculture · Harvest';message=text('farmStatus36');
   metrics=[meter('Harvest',pct(s.cut,s.total)+'%',pct(s.cut,s.total)),meter('Hay',pct(s.collected,s.total)+'%',pct(s.collected,s.total)),meter('Grain',pct(s.grain,s.capacity)+'%',pct(s.grain,s.capacity)),meter('Delivered',pct(s.delivered,s.total)+'%',pct(s.delivered,s.total)),meter('Bales',s.bales||0,100),meter('mph',parseFloat(text('farmSpeed36'))||0,0)];
   actions=[action('Switch tractor','⇄',()=>click('farmSwitch36'),!!el('farmSwitch36')?.hidden),action('Unload grain (U)','⇩',()=>Farming36.test.toggleUnload()),action('Restart','↻',()=>Farming36.reset()),action('Exit vehicle (T)','×',()=>Farming36.exit(),!s.mounted)];
  }else if(window.Ambulance35?.mounted||entry?.active==='ambulance'){
   const s=Ambulance35.snapshot(),speed=Math.abs(s.speed)*2.236936,damage=Math.max(0,Math.min(100,100-s.health)),remaining=Math.max(0,60-s.elapsed),progress=pct(s.next,s.route.length);
   kind='ambulance';title='Health Science · Hospital run';message=s.warning||text('ambulanceStatus35');
   metrics=[meter('Speed (mph)',Math.round(speed),speed/35*100),meter('Damage',Math.round(damage)+'%',damage),meter('Time left (s)',remaining.toFixed(1),remaining/60*100),meter('Route',progress+'%',progress)];
   actions=[action('Restart','↻',()=>Ambulance35.reset()),action('Exit vehicle (T)','×',()=>Ambulance35.exit())];
  }else if(window.Forklift34?.mounted){
   const s=Forklift34.snapshot(),target=s.deliveryTarget??1,count=s.deliveredCount??(s.delivered?1:0),weight=s.loadWeight??0;
   kind='forklift';title='Construction · Forklift warehouse';
   shelf=Forklift34.shelfGuide();
   message=s.statusMessage||(s.carrying?'Hold Q to lower the pallet in an empty marked bay. It sets down automatically.':shelf?.message||(s.delivered?'Challenge complete':'Lift or nudge one pallet into each marked bay.'));
   metrics=[meter('Load',weight?weight+' kg':s.carrying?'Loaded':'—',s.carrying?100:0),meter('Delivered',count+'/'+target,pct(count,target)),meter('Points',s.points||0,s.delivered?100:0)];
  }else if(window.Crane39?.active){const s=Crane39.snapshot();kind='crane';title='Construction · Crane lift';message=s.message;metrics=[meter('Bundles',s.delivered+'/3',s.delivered/3*100),meter('Hook',s.hookY.toFixed(1)+'m',s.hookY/10.8*100),meter('Reach',s.radius.toFixed(1)+'m',s.radius/10.6*100)];actions=[{...action('Hook bundle','',()=>Crane39.test.game.attach(),s.held>=0),icon:hookIcon(false)},{...action('Unhook bundle','',()=>Crane39.test.game.release(),s.held<0),icon:hookIcon(true)},trolley('in'),trolley('out')];
  }else if(window.Robotics37?.active){const s=Robotics37.snapshot();kind='robotics';title='Manufacturing · Robotic error';message=s.message||'Troubleshoot the command sequence';metrics=[meter('Robot',s.signal.color==='green'?'Ready':'Test',s.signal.color==='green'?100:0)];
  }else if(window.Network40?.snapshot().inside){const s=Network40.snapshot();kind='network';title='IT · Network recovery';message=s.message;metrics=[meter('Inspected',s.inspected.length+'/9',s.inspected.length/9*100),meter('Links',s.connected.filter(Boolean).length+'/2',s.connected.filter(Boolean).length*50),meter('Tests',s.tests,100),meter('Network',s.phase==='complete'?'Online':'Offline',s.phase==='complete'?100:0)];}
  const source={drone:window.Drone44,welding:window.Welding43,mri:window.MRI42,farm:window.Farming36,ambulance:window.Ambulance35,forklift:window.Forklift34,crane:window.Crane39,robotics:window.Robotics37,network:window.Network40}[kind];
  const status=source?.snapshot();
  const complete=!!status&&(status.phase==='complete'||status.stage==='complete'||(kind==='forklift'&&status.delivered));
  if(complete&&kind!=='drone'&&!employerModeParams())MissionSystem.recordChallenge(kind==='farm'?'harvest':kind);
  document.body.toggleAttribute('data-challenge-complete41',complete);
  document.body.toggleAttribute('data-vehicle-result41',kind==='ambulance'&&!!status?.mounted&&!el('ambulanceResult35')?.hidden);
  if(!kind){hud.hidden=true;delete document.body.dataset.challenge41;document.body.classList.remove('challenge-controls41');current='';return;}
  if(kind!==current){document.body.classList.remove('challenge-controls41');signature='';current=kind;}document.body.dataset.challenge41=kind;hud.hidden=complete&&kind==='drone';
  const control=hud.querySelector('[data-controls]'),forklift=kind==='forklift',controlsOpen=document.body.classList.contains('challenge-controls41');
  const controlsLabel=forklift?(controlsOpen?'Hide forklift controls':'Show forklift controls'):kind==='farm'?'Show challenge controls':'Show controls and map';
  control.title=controlsLabel;control.setAttribute('aria-label',controlsLabel);
  control.hidden=['utv','network','robotics','mri','welding','drone'].includes(kind);
  control.setAttribute('aria-expanded',controlsOpen);
  if(forklift)control.setAttribute('aria-controls','forkliftPanel34');else control.removeAttribute('aria-controls');
  hud.querySelector('.forklift-control-label41').hidden=!forklift;
  hud.querySelector('.forklift-keys41').hidden=!forklift||complete;
  shelfPanel.hidden=!shelf;
  hud.toggleAttribute('data-rack-near41',!!shelf);
  if(shelf)for(const [i,b] of shelfButtons.entries()){
   const option=shelf.options[i],label=option.name+' shelf'+(option.cargo?' · '+option.cargo:' · Empty');
   if(b.title!==label){b.title=label;b.setAttribute('aria-label',label);}
   b.disabled=!option.cargo;
   const pressed=String(option.selected);if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);
  }
  const heading=hud.querySelector('strong'),statusText=hud.querySelector('footer>span');
  if(heading.textContent!==title)heading.textContent=title;
  if(statusText.textContent!==message)statusText.textContent=message;
  const key=JSON.stringify(metrics);if(key!==signature){signature=key;const list=hud.querySelector('.challenge-meters');list.replaceChildren();metrics.forEach((m,i)=>{const d=document.createElement('div');d.className='challenge-meter';d.setAttribute('role','group');d.setAttribute('aria-label',m.name+': '+m.value);d.innerHTML='<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" stroke="#ffffff20"/><circle cx="28" cy="28" r="24" transform="rotate(-90 28 28)" stroke-linecap="round"/><text x="28" y="32" text-anchor="middle"></text></svg><small></small>';const ring=d.querySelectorAll('circle')[1];ring.setAttribute('stroke',colors[i%colors.length]);ring.setAttribute('stroke-dasharray',`${Math.max(0,Math.min(100,m.progress))*1.508} 151`);d.querySelector('text').textContent=m.value;d.querySelector('small').textContent=m.name;list.append(d);});}
  const buttons=hud.querySelector('.challenge-actions'),actionKey=JSON.stringify([kind,...actions.map(a=>a.label)]);if(buttons.dataset.actionKey!==actionKey){buttons.dataset.actionKey=actionKey;buttons.replaceChildren();actions.forEach((a,i)=>{const b=document.createElement('button');if(a.icon)b.innerHTML=a.icon;else b.textContent=a.symbol;b.title=a.label;b.setAttribute('aria-label',a.label);b.onclick=()=>buttons.actions[i].fn();if(a.hold){b.style.fontSize='11px';b.style.touchAction='none';b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);a.hold(true);};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>a.hold(false);b.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();a.hold(true);}};b.onkeyup=b.onblur=()=>a.hold(false);}buttons.append(b);});}buttons.actions=actions;[...buttons.children].forEach((b,i)=>b.disabled=actions[i].disabled);
 }
 function fitForkliftControls(){
  if(current==='forklift'&&!hud.hidden){
   const bottom=Math.ceil(hud.getBoundingClientRect().bottom);
   document.body.style.setProperty('--forklift-hud-end',bottom+'px');
  }
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(fitForkliftControls).observe(hud);
 window.addEventListener('resize',fitForkliftControls,{passive:true});
 setInterval(update,100);
})();
