// Run with Playwright installed and a local HTTP server at the repository root.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    headless: true,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {localStorage.setItem('mcqOnboardingDone_v1','1');localStorage.setItem('mcqJourneySkip166','1');});
    // Keep the test isolated from live employer data and any backend writes.
    await page.route('**/api/manifest', r => r.fulfill({ json: { booths: [] } }));
    await page.route('**/api/sectors', r => r.fulfill({ json: { sectors: [] } }));
    await page.goto((process.env.VENUE_URL || 'http://127.0.0.1:8014/venue-frame.html'));
    await page.waitForFunction(() => ['ready', 'error', 'blocked'].includes(window.Forklift34?.snapshot().status), null, { timeout: 60000 });
    await page.waitForFunction(()=>!window.Farming36||Farming36.snapshot().status==='ready',null,{timeout:60000});
    assert.equal(await page.evaluate(() => Forklift34.snapshot().status), 'ready');
    await page.evaluate(() => { Forklift34.enter(); });
    assert.equal(await page.evaluate(() => Forklift34.mounted), false, 'cannot mount at a distance');
    await page.evaluate(() => Forklift34.visit());
    await page.waitForFunction(() => !document.getElementById('forkliftPrompt34').hidden);
    await page.keyboard.press('t');
    assert.equal(await page.evaluate(() => Forklift34.mounted), true);
    await page.waitForFunction(()=>crowdState.sim?.agents.length>0,null,{timeout:60000});
    await page.evaluate(()=>{
      const F=Forklift34,f=F.test.state,a=crowdState.sim.agents[0];
      if(F.crowdObstacles().length!==1)throw Error('Missing reserved-area obstacle');
      a.x=a.renderX=f.x;a.z=a.renderZ=f.z;F.clearPracticeArea();
      if(F.test.insideArea(a.x,a.z,.45))throw Error('NPC remained inside ropes');
      const grid=CrowdCore.buildGrid(HubGuide.grid(),[],[]);
      if(Array.from(grid.valid,id=>CrowdCore.point(grid,id)).some(p=>F.test.insideArea(...p)))throw Error('Crowd routing enters practice area');
      f.beaconTime=.05;if(!F.test.beaconLit())throw Error('Beacon failed to flash');
      f.beaconTime=.5;if(F.test.beaconLit())throw Error('Beacon failed to dim');
    });
    await page.waitForFunction(()=>characterState.player,null,{timeout:60000});
    await page.evaluate(()=>{
      const a=characterState.player,m=a.model,F=Forklift34,f=F.test.state;
      const fit=F.test.seatFit(a,m.scale*sectorScaleAt(f.x,f.z));
      for(const [yaw,steer] of [[0,0],[.6,-.43],[-.4,.43],[0,0]]){
        f.yaw=yaw;f.wheelTurn=steer;F.update(0);AnimatedCharacters.update(.016);
        const hip=a.world[m.skins[0].joints[0]],correction=[hip[12]-a.bindHip[0],0,hip[14]-a.bindHip[1]];
        const root=transform([f.x,floorHeightAt(f.x,f.z),f.z],[.48,.48,.48],0,f.yaw);
        for(let side=0;side<2;side++){
          const arm=fit.arms[side],end=arm.palm>=0?arm.palm:arm.hand,p=tp(actorMatrix(a),...sub(a.world[end].slice(12,15),correction));
          const target=tp(root,...F.test.gripTargets(arm.side,steer).palm);
          if(Math.hypot(...sub(p,target))>.026)throw Error('Driver hand missed steering-wheel rim');
        }
      }
    });
    await page.evaluate(() => {
      const F=Forklift34,f=F.test.state,c=F.test.controls;
      const run=(n,...input)=>{c.clear();input.forEach(k=>c.add(k));for(let i=0;i<n;i++)F.update(.02);c.clear();};
      const place=(x,z,yaw=0)=>{f.x=x;f.z=z;f.yaw=yaw;f.speed=0;player.position=[x,player.position[1],z];};
      const approach=(target,distance=.756)=>place(target.x-Math.sin(target.yaw)*distance,target.z-Math.cos(target.yaw)*distance,target.yaw);
      const stage=F.snapshot(),first=stage.pallets.find(a=>!a.rack);
      if(!first||stage.racks.length<2||stage.bays.length!==3||stage.pallets.length<7)throw Error('Warehouse missing shelves, bays, or cargo');
      // The guard still clips motion at the visible pallet face if the load
      // cannot move. A loose load is pushed instead of intersecting it.
      approach(first,.84);
      const end=F.test.local(0,.20),stopped=F.test.palletTravel(f.x+end[0],f.z+end[1],f.yaw);
      if(!stopped.hit||F.test.palletOverlap(stopped.x,stopped.z,stopped.yaw)>.001)throw Error('Guard collision passed through pallet');
      const pushed=F.test.pushCandidate(f.x+end[0],f.z+end[1],f.yaw);
      if(!pushed||Math.hypot(pushed.x-first.x,pushed.z-first.z)<.025) {
        // Runtime pushes are small substeps; check via normal ticks below.
        run(35,'w');
        const moved=F.snapshot().pallets.find(a=>a.id===first.id);
        if(Math.hypot(moved.x-first.x,moved.z-first.z)<.05)throw Error('Ground pallet did not slide after a bump');
      }
      const base=F.snapshot();let loose=base.pallets.find(a=>a.id===first.id);
      run(35,'s');
      if(Math.hypot(f.x-base.x,f.z-base.z)<.07)throw Error('Cannot back away from contact');
      approach(loose,1.06);f.lift=0;run(40,'e');
      if(!F.snapshot().pallets.find(a=>a.id===first.id).spill||f.carrying)throw Error('Shallow pickup did not spill');
      run(155,'s');run(90);
      loose=F.snapshot().pallets.find(a=>a.id===first.id);
      if(loose.spill)throw Error('Spilled load did not reset after backing away');
      approach(loose,1.6);f.lift=0;run(12,'w','shift');
      if(!f.boosting||f.speed<=0)throw Error('Shift boost did not engage');
      const different=[loose,stage.pallets.find(a=>a.level===1),stage.pallets.find(a=>a.level===2)];
      for(const [i,a] of different.entries()){
        approach(a);f.lift=Math.max(0,(a.y+.065)/.48-.075);run(20,'e');
        if(!f.carrying||f.loadWeight!==a.kg)throw Error('Could not lift on tier '+a.level);
        const from=[f.x,f.z];run(35,'s');
        if(Math.hypot(f.x-from[0],f.z-from[1])<.08)throw Error('Could not leave the shelf');
        const b=stage.bays[i],d=F.test.local(...f.loadOffset,b.yaw);
        place(b.x-d[0],b.z-d[1],b.yaw);run(300,'q');
        if(f.carrying||f.deliveredCount!==i+1)throw Error('Bay did not register '+(i+1));
        if(i<2&&f.delivered)throw Error('Finished before three deliveries');
      }
      if(!f.delivered||f.points<=0||$('forkliftResult34').hidden)throw Error('Missing three-pallet completion');
      if(F.release||f.deliveredCount!==3)throw Error('Manual release was exposed or a load counted twice');
      __walktest.render();
      const pixels=new Uint8Array(32*32*4);
      gl.readPixels(Math.floor(gl.drawingBufferWidth/2)-16,Math.floor(gl.drawingBufferHeight/2)-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(new Set(pixels).size<8)throw Error('Canvas is blank');
    });
    if(process.env.SCREENSHOT_PATH)await page.screenshot({path:process.env.SCREENSHOT_PATH});
    await page.setViewportSize({width:390,height:844});
    const resultBounds=await page.locator('#forkliftResult34').boundingBox();
    await page.evaluate(()=>document.body.classList.add('challenge-controls41'));
    const panelBounds=await page.locator('#forkliftPanel34').boundingBox();
    assert(resultBounds.x>=0&&resultBounds.x+resultBounds.width<=390);
    assert(resultBounds.y+resultBounds.height<=panelBounds.y,'mobile result overlaps driving controls');
    if(process.env.SCREENSHOT_PATH)await page.screenshot({path:process.env.SCREENSHOT_PATH.replace('.png','-mobile.png')});
    await page.setViewportSize({width:1440,height:1000});
    await page.keyboard.press('t');
    assert.equal(await page.evaluate(() => Forklift34.mounted), false);
    assert.equal(await page.evaluate(()=>Forklift34.crowdObstacles().length),0);
    assert.equal(await page.evaluate(()=>Forklift34.test.beaconLit()),false);
    await page.evaluate(() => { Forklift34.reset(); Forklift34.visit(); });
    assert.equal(await page.evaluate(()=>Forklift34.test.state.points),0);
    assert.equal(await page.locator('#forkliftResult34').isVisible(),false);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('t');
    await page.evaluate(()=>document.body.classList.add('challenge-controls41'));
    const bounds = await page.locator('#forkliftPanel34').boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y + bounds.height <= 844);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.equal(await page.evaluate(() => Forklift34.snapshot().speed), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: entry/exit, guard stop, floor push, reverse, Shift, spill/recovery, three-tier pickup and deliveries, seated hands, reset, crowd exclusion, blur stop, and mobile bounds.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
