'use strict';

// Observe transforms at the actual painted window and counter in the packaged game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { Game } = require('../core');
const { currentKey, completed } = require('./tutorial-flow.cjs');
const { browserPage, device, tap, pullPaper, state, advance } = require('./mobile-flow.cjs');

const out = process.env.GAME_QA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'counter-motion-'));
const dt = .02;

function collectFrames({seconds, photos, step}) {
  const canvas = document.querySelector('canvas#game');
  const g = canvas.getContext('2d');
  const fill = g.fillRect, text = g.fillText;
  let frame = {}, cardBottom = 0;
  const images = {}, frames = [];
  const point = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(g.getTransform());
    return [p.x / devicePixelRatio, p.y / devicePixelRatio];
  };
  g.fillRect = function(x, y, w, h) {
    if (x === 0 && y > 0 && w === 390 && h > 80) frame.clip = [...point(x,y), ...point(x+w,y+h)];
    if (x === 14 && y === 3 && w === 372) frame.window = [...point(x,y), ...point(x+w,y+h)];
    if (w === 26 && h === 19 && x === 44) frame.grip = point(x+w/2,y+h/2);
    if (w === 346 && h === 166) cardBottom = point(x,y+h)[1];
    return fill.apply(this, arguments);
  };
  g.fillText = function(label, x, y) {
    // The faceplate contains one padded mechanical counter. Measure its world
    // matrix and both support points in CSS pixels, including viewport scaling.
    if (x === 181 && y === 214.4 && /^\d{4,}$/.test(label)) {
      const m = this.getTransform();
      Object.assign(frame,{angle:Math.atan2(m.b,m.a)*180/Math.PI, count:Number(label),
        meter:point(x,y), leftFoot:point(65,298), rightFoot:point(317,297),
        outline:[[103,111],[282,111],[347,195],[344,273],[298,311],[75,311],[48,201]].map(([x,y])=>point(x,y))});
    }
    return text.apply(this, arguments);
  };
  try {
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pageshow'));
    window.qaAdvance(0);
    for (let i=0; i<=Math.round(seconds/step); i++) {
      if (i) window.qaAdvance(step);
      if (!frame.meter || !frame.window || !frame.clip) throw Error('Scene landmarks were not painted');
      frames.push({...frame,cardBottom});
      if (photos && Math.abs(frame.angle)>4.7) {
        const side=frame.angle>0?'right':'left';
        if (!images[side]) images[side]=canvas.toDataURL('image/png').split(',')[1];
      }
    }
  } finally {
    g.fillRect=fill;
    g.fillText=text;
  }
  return {frames,images};
}

const range = values => Math.max(...values)-Math.min(...values);
const round = n => Math.round(n*100)/100;

function checkScene(frames) {
  const first=frames[0];
  for (const f of frames) {
    assert.deepEqual(f.window,first.window,'The window must stay fixed while the chassis moves');
    assert.deepEqual(f.clip,first.clip,'The scene viewport moved');
    const [x1,y1,x2,y2]=f.clip;
    for (const [x,y] of f.outline) assert(x>x1&&x<x2&&y>y1&&y<y2,'Chassis clipped at '+[x,y]);
    assert(f.meter[1]>f.cardBottom,'The event card hid the counter faceplate');
  }
}

function rhythm(frames) {
  const angles=frames.map(f=>f.angle);
  const strikes=[], pauses=[];
  let peak=0,start=0,quiet=0;
  for(let i=0;i<angles.length;i++){
    const a=Math.abs(angles[i]);
    if(a>2){
      if(!peak) start=i*dt;
      peak=Math.max(a,peak);
    } else if(peak){
      strikes.push({time:start,peak});
      peak=0;
    }
    if(a<.025)quiet+=dt;
    else if(quiet){pauses.push(quiet);quiet=0;}
  }
  const peaks=strikes.map(s=>s.peak), intervals=strikes.slice(1).map((s,i)=>s.time-strikes[i].time);
  const minAngle=Math.min(...angles),maxAngle=Math.max(...angles);
  const atRest=frames.find(f=>Math.abs(f.angle)<.001);
  assert(atRest,'No grounded pose between strikes');
  for(const f of frames.filter(f=>Math.abs(f.angle)>4)){
    const [anchored,raised]=f.angle>0?['rightFoot','leftFoot']:['leftFoot','rightFoot'];
    assert(Math.hypot(f[anchored][0]-atRest[anchored][0],f[anchored][1]-atRest[anchored][1])<.25);
    assert(atRest[raised][1]-f[raised][1]>7,'Opposite mount must visibly clear the desk');
  }
  assert(minAngle < -4 && maxAngle > 4,'Two-sided visible tilt is missing: '+[minAngle,maxAngle]);
  assert(peaks.length>=5 && range(peaks)>1.5,'Similar amplitudes or too few visible strikes: '+peaks);
  assert(range(intervals)>.17,'Evenly timed strikes: '+intervals);
  assert(Math.max(...pauses)>.22,'No sustained grounded rest: '+pauses);
  assert(range(frames.map(f=>f.meter[1]))>5,'Faceplate stays too close to its resting height');
  return {minDegrees:round(minAngle),maxDegrees:round(maxAngle),strikes:peaks.length,
    minImpactDegrees:round(Math.min(...peaks)),maxImpactDegrees:round(Math.max(...peaks)),
    shortestInterval:round(Math.min(...intervals)),longestInterval:round(Math.max(...intervals)),
    longestGroundedPause:round(Math.max(...pauses)),faceplateTravelCSSPx:round(range(frames.map(f=>f.meter[1])))};
}

function fixture(seed, warm){
  const g=new Game(null,{seed});
  g.press();g.tick(1800);g.release();
  assert(g.buy(warm?'shaft':'roller')&&g.buy('feeder'));
  if(warm) {
    for(let i=0;i<10000&&!g.throttled;i++)g.tick(.05);
    assert(g.throttled);
  }
  return g.snapshot();
}

async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  const small={width:320,height:568};
  const options={...device,viewport:small,screen:small};
  const errors=[],summary={viewport:small,fixedWindow:true,unclipped:true};
  try{
    for(const [mode,seconds] of [['normal',3],['hot',6],['heatNotice',12],['jammed',3]]){
      const initial=fixture(mode==='jammed'?13:12345,mode!=='normal');
      const tutorial=mode==='heatNotice'?{...completed,heat:'waiting',heatNoticeSeen:false}:completed;
      const {ctx,page}=await browserPage(browser,options,{[currentKey]:{game:initial,tutorial,sound:false,haptics:false}});
      page.on('pageerror',e=>errors.push(e.message));
      const {frames,images}=await page.evaluate(collectFrames,{seconds,photos:mode==='heatNotice',step:dt});
      checkScene(frames);
      if(mode==='heatNotice'||mode==='hot') summary[mode]=rhythm(frames);
      if(mode==='heatNotice'){
        assert(frames.every(f=>f.count===initial.total && f.cardBottom>0));
        assert.equal(await page.locator('[data-action]').count(),1);
        assert.equal(await page.locator('[data-action="ack-event"]').textContent(),'知道了');
        const saved=await page.evaluate(k=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'));return JSON.parse(localStorage.getItem(k)).game},currentKey);
        assert.deepEqual(saved,initial,'The tutorial clock changed game data while the chassis moved');
        for(const [side,data] of Object.entries(images))fs.writeFileSync(path.join(out,'narrow-heat-'+side+'.png'),Buffer.from(data,'base64'));
        assert.deepEqual(Object.keys(images).sort(),['left','right']);
        const readPose=async()=> (await page.evaluate(collectFrames,{seconds:0,step:dt})).frames[0];
        let heldPose=await readPose();
        for(let i=0;i<40&&Math.abs(heldPose.angle)<3;i++){
          await advance(page,.04);heldPose=await readPose();
        }
        assert(Math.abs(heldPose.angle)>=3,'Choose a visibly tilted frame before confirming');
        await tap(page,'ack-event');
        await advance(page,1);
        assert.deepEqual((await readPose()).meter,heldPose.meter,'Acknowledgement reset the chassis pose');
        await tap(page,'thermal');await tap(page,'dismissWorkshop');
        assert.deepEqual((await readPose()).meter,heldPose.meter,'Resuming counting reset the chassis pose');
        await advance(page,1);
        assert((await readPose()).count>initial.total);
        summary.heatNotice.continuousOnResume=true;
      }else if(mode==='normal'){
        const travel=range(frames.map(f=>f.meter[1]));
        assert(travel>0&&travel<1 && frames.every(f=>Math.abs(f.angle)<.001));
        assert(frames.at(-1).count>initial.total);
        summary.normal={faceplateTravelCSSPx:round(travel),counted:frames.at(-1).count-initial.total};
      }else if(mode==='hot'){
        assert(frames.at(-1).count>initial.total);
        assert(new Game(await state(page)).throttled);
      }else{
        assert(frames.every(f=>f.angle===0 && f.count===initial.total));
        assert.equal(range(frames.map(f=>f.meter[1])),0);
        const sheet=await page.locator('[data-action="jam-note"]').boundingBox();
        assert(sheet);
        for(const f of frames){
          const [x,y]=f.grip;
          assert(x>sheet.x&&x<sheet.x+sheet.width&&y>sheet.y&&y<sheet.y+sheet.height);
        }
        await pullPaper(page,'wrong');await pullPaper(page,'short');await tap(page,'jam-note');
        assert.deepEqual((await state(page)).jam,initial.jam);
        await pullPaper(page);
        const resolved=new Game(await state(page));
        assert.equal(resolved.jamRemaining,2);assert.equal(resolved.wallet,initial.wallet-10);
        summary.jammed={motionCSSPx:0,gripStayedInside:true,oneRealDragFeeCents:10};
      }
      await ctx.close();
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'scene-motion.json'),JSON.stringify(summary,null,2));
    console.log(JSON.stringify(summary,null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
