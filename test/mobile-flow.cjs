'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { Game, PARTS, MILESTONES } = require('../core');

const entry = path.resolve(__dirname,'../dist/web/index.html');
const url = pathToFileURL(entry).href;
const out = process.env.GAME_QA_DIR || fs.mkdtempSync(path.join(os.tmpdir(),'counter-qa-'));
const {completed, currentKey:key, simultaneousFixture, readableNotice, runTutorial} = require('./tutorial-flow.cjs');
const errors = [];
const device = {viewport:{width:390,height:844},screen:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true};
const degrees = state => new Game(state).temperature;

function controlledClock() {
  let now=0, token=0;
  const pending=new Map();
  window.requestAnimationFrame=fn=>{const id=++token;pending.set(id,fn);return id;};
  window.cancelAnimationFrame=id=>pending.delete(id);
  window.qaAdvance=(seconds=0)=>{
    const end=now+Math.round(seconds*1000);
    do {
      now=Math.min(now+250,end);
      for(const [id,fn] of [...pending]){pending.delete(id);fn(now);}
    } while(now<end);
  };
  window.qaTouchHistory=[];
  window.qaMarks=[];window.qaPaintedText=[];
  const fill=CanvasRenderingContext2D.prototype.fillRect, txt=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
    if(x===0&&y===0&&w===390&&h>450){window.qaMarks=[];window.qaPaintedText=[];}
    return fill.apply(this,arguments);
  };
  CanvasRenderingContext2D.prototype.fillText=function(label,x,y){
    window.qaPaintedText.push(String(label));
    if(/^[0-9][0-9,]*$/.test(String(label))){
      const p=new DOMPoint(x,y).matrixTransform(this.getTransform());
      window.qaMarks.push({label:String(label),y:p.y/window.devicePixelRatio});
    }
    return txt.apply(this,arguments);
  };
  window.addEventListener('touchstart',event=>{
    window.qaTouchHistory.push({type:'start',trusted:event.isTrusted,target:event.target.id});
    if(window.qaHoldSeconds){
      const duration=window.qaHoldSeconds;
      window.qaHoldSeconds=0;
      window.qaAdvance(duration);
    }
  },{passive:true});
  window.addEventListener('touchend',event=>window.qaTouchHistory.push({type:'end',trusted:event.isTrusted,target:event.target.id}),{passive:true});

}

async function advance(page,seconds) {await page.evaluate(s=>window.qaAdvance(s),seconds);}
async function state(page) {return page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{}').game||{},key);}
async function actionIDs(page) {
  return page.locator('[data-action]').evaluateAll(buttons=>buttons.map(b=>b.dataset.action));
}
function control(page,id){return page.locator('[data-action="'+id+'"]').last();}
async function tap(page,id,hold=0){
  const el=control(page,id);
  assert(await el.count(),'找不到 '+id+'，当前为 '+(await actionIDs(page)).join(' '));
  assert(await el.isEnabled(),'按钮不可用 '+id);
  const bounds=await el.boundingBox();
  assert(bounds && bounds.width>0 && bounds.height>0,'按钮不可定位 '+id);
  if(hold)await page.evaluate(s=>{window.qaHoldSeconds=s;},hold);
  await page.touchscreen.tap(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
}
async function photo(page,name) {
  const invalid = await page.locator('[data-action]').evaluateAll(buttons=>buttons.filter(button=>{
    const {x,y,width,height}=button.getBoundingClientRect();
    return !button.textContent.trim() || width <= 0 || height <= 0 ||
      x + width/2 < 0 || y + height/2 < 0 || x + width/2 > innerWidth || y + height/2 > innerHeight;
  }).map(b=>b.dataset.action));
  assert.deepEqual(invalid,[],name+' 含不可定位或缺少读屏名称的操作');
  await page.screenshot({path:path.join(out,name+'.png'),timeout:10000});
}
async function dragGesture(page,start,end,returnToStart=false) {
  await page.mouse.move(start.x,start.y);await page.mouse.down();
  await page.mouse.move(end.x,end.y,{steps:5});
  if(returnToStart)await page.mouse.move(start.x,start.y,{steps:5});
  await page.mouse.up();
}
async function scrollList(page,direction=1) {
  const {width,height}=page.viewportSize(), header=await control(page,'dismissWorkshop').boundingBox();
  const top=header.y+header.height+Math.min(72,height*.10), bottom=height-78;
  const start={x:width*.47,y:direction>0?bottom-13:top+15};
  const end={x:start.x,y:direction>0?top+15:bottom-13};
  await dragGesture(page,start,end);
}
async function findCard(page,id) {
  // The clipped portion of a card has a matching clipped touch target.
  for (const direction of [1,-1]) {
    for(let n=0;n<10;n++){
      const card=control(page,id), r=await card.count() ? await card.boundingBox() : null;
      if(r&&r.height>=30)return card;
      await scrollList(page,direction);
    }
  }
  assert.fail('滑动目录后仍缺少可触摸的卡片 '+id);
}
async function scrollAwards(page) {
  await tap(page,'awards');
  assert.equal(await control(page,'awards-next').count(),0);
  const last=MILESTONES.at(-1).toLocaleString('en-US');
  for(let i=0;i<12;i++){
    const found=await page.evaluate(label=>window.qaMarks.some(m=>m.label===label&&m.y>0&&m.y<innerHeight-4),last);
    if(found){assert(i>0,'末里程应通过滚动到达');await photo(page,'08-last-milestone');await tap(page,'list');return;}
    await scrollList(page);
  }
  assert.fail('未能滚到最后一个里程 '+last);
}
async function part(page,id,openFromThermometer=false){
  const selected=PARTS.find(p=>p.id===id);
  assert(selected,'缺少设备定义 '+id);
  await tap(page,openFromThermometer?'thermal':'workshop');
  if(!openFromThermometer)await tap(page,'group-'+selected.group);
  await findCard(page,'install-'+id);
  return selected;
}
async function dragOnCard(page,id,axis,returnToStart=false) {
  const {x,y,width,height}=await control(page,id).boundingBox();
  const start={x:x+width*(axis==='x'?.15:.5),y:y+height*(axis==='y'?.15:.5)};
  const end={x:start.x+(axis==='x'?width*.7:0),y:start.y+(axis==='y'?height*.7:0)};
  assert(Math.hypot(end.x-start.x,end.y-start.y)>20,'手势长度不足');
  // Exercise the canvas pointer handlers using a trusted drag. WeChat's counterpart
  // uses onTouchStart / onTouchMove / onTouchEnd with the same return path.
  await dragGesture(page,start,end,returnToStart);
}
async function install(page,id,thermal=false){
  const item=await part(page,id,thermal), before=await state(page);
  assert.equal(new Game(before).partStatus(id),'available');
  const card=control(page,'install-'+id);
  assert(await card.isEnabled());
  if(id==='shaft'){
    assert.match(await card.textContent(),/过热|降频|散热不足|超过.*散热/,'超出散热能力的候选机件应当提示过热');
    await photo(page,'02d-affordable-overheat-warning');
  }
  if(id==='roller'){
    for(const [axis,back] of [['x',false],['y',false],['x',true]]){
      await dragOnCard(page,'install-roller',axis,back);
      const still=await state(page);
      assert.equal(still.wallet,before.wallet);assert.deepEqual(still.purchases,before.purchases);
    }
  }
  await tap(page,'install-'+id);
  const after=await state(page);
  assert.equal(after.tiers[item.group],item.tier);
  assert.equal(after.wallet,after.total-after.spent-new Game(after).damagePenalty);
  assert.equal(after.spent-before.spent,item.cost);
  assert.equal(after.purchases.filter(p=>p===id).length,1);
  assert.equal(new Game(after).partStatus(id),'installed');
  assert(await control(page,'dismissWorkshop').count(),'安装后面板应保持打开');
  assert(await card.isDisabled(),'已安装设备不可重复扣款');
  if(id==='roller'){
    const r=await card.boundingBox();
    await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
    const repeat=await state(page);
    assert.equal(repeat.spent,after.spent);assert.deepEqual(repeat.purchases,after.purchases);
  }
  await tap(page,'dismissWorkshop');
  return after;
}
async function assertTopLog(page) {
  const log=await control(page,'log').boundingBox(), sound=await control(page,'sound').boundingBox();
  const size=page.viewportSize();
  assert(log.height>0 && log.y+log.height/2<size.height*.26,'记录入口应在屏幕上方');
  assert(log.x+log.width<=sound.x+1,'记录入口与声音按钮横向重叠');
  await tap(page,'log');assert(await control(page,'back').count());
  assert.equal(await control(page,'press').count(),0);await tap(page,'back');
  return {x:log.x,y:log.y,width:log.width,height:log.height};
}
async function browserPage(browser,options=device,saved=null){
  const ctx=await browser.newContext(options);
  await ctx.addInitScript(controlledClock);
  if(saved)await ctx.addInitScript(saves=>{
    if(sessionStorage.getItem('qa-seeded'))return;
    for(const [key,slot] of Object.entries(saves))localStorage.setItem(key,JSON.stringify(slot));
    sessionStorage.setItem('qa-seeded','1');
  },saved);
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url,{waitUntil:'load'});
  await page.locator('canvas#game').waitFor();
  await advance(page,0);
  return {ctx,page};
}

async function pullPaper(page,action='correct') {
  const r=await control(page,'jam-note').boundingBox();
  assert(r,'应该有可抓取的卡纸');
  const scale=page.viewportSize().width/390;
  const start={x:r.x+r.width/2,y:r.y+r.height/2};
  const end={x:start.x,y:start.y+(action==='wrong'?-75:action==='short'?15:82)*scale};
  await dragGesture(page,start,end);
}
async function clearJam(page) {
  for(let i=0;i<10 && await control(page,'jam-note').count();i++)await pullPaper(page);
  assert.equal(await control(page,'jam-note').count(),0);
}
async function verifyJam(browser) {
  const fixture=new Game(null,{seed:13});fixture.press();fixture.tick(1800);
  assert(fixture.buy('shaft') && fixture.buy('feeder'));
  for(let i=0;i<20000 && !fixture.jammed;i++)fixture.tick(.05);
  assert.equal(fixture.jamTotal,3);
  const {ctx,page}=await browserPage(browser,device,{[key]:{sound:true,haptics:true,game:fixture.snapshot(),tutorial:completed}});
  const initial=fixture.wallet;
  for(const action of ['press','workshop','skills','thermal'])assert(await control(page,action).isDisabled(),action+' 应在卡钞时锁定');
  await advance(page,4);assert.equal((await state(page)).total,fixture.total);
  await photo(page,'09-three-jammed-sheets');
  await tap(page,'jam-note');await pullPaper(page,'wrong');await pullPaper(page,'short');
  let g=new Game(await state(page));assert.equal(g.jamRemaining,3);assert.equal(g.wallet,initial);
  await pullPaper(page);g=new Game(await state(page));
  assert.equal(g.jamRemaining,2);assert.equal(g.damagePenalty,10);assert.equal(g.wallet,initial-10);
  await page.reload({waitUntil:'load'});await advance(page,0);
  g=new Game(await state(page));assert.equal(g.jamRemaining,2);assert.equal(g.damagedNotes,1);
  await pullPaper(page);g=new Game(await state(page));assert.equal(g.jamRemaining,1);assert.equal(g.wallet,initial-20);
  await pullPaper(page);g=new Game(await state(page));
  assert.equal(g.jammed,false);assert.equal(g.damagePenalty,30);assert.equal(g.wallet,initial-30);
  assert.equal(await control(page,'jam-note').count(),0);
  await advance(page,1.5);assert((await state(page)).total>fixture.total);
  await tap(page,'skills');assert.equal(await control(page,'next').count(),0);
  await findCard(page,'learn-separator');await photo(page,'10-last-skills');
  await tap(page,'learn-separator');
  await findCard(page,'learn-antijam');await tap(page,'learn-antijam');
  const protectedGame=new Game(await state(page));
  assert.equal(protectedGame.jamChance,28);assert.equal(protectedGame.jamMaxNotes,7);
  await scrollAwards(page);await tap(page,'dismissWorkshop');await ctx.close();
  return {sheets:3,wrongAndShortIgnored:true,feeCents:30,storedAfterFirst:true,jamChance:28,maxJammed:7};
}

async function openTutorialPage(browser,saves,options=device) {
  const {ctx,page}=await browserPage(browser,options,saves);
  const keyStorage=(k)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
  let soundPosition;
  return {
    ids:()=>actionIDs(page),tap:id=>tap(page,id),hold:(id,t)=>tap(page,id,t),
    notice:()=>page.evaluate(()=>{
      const b=document.querySelector('[data-action="ack-event"]'),r=b.getBoundingClientRect();
      return {summary:document.querySelector('#game').getAttribute('aria-label'),lines:window.qaPaintedText.slice(),
        label:b.textContent,x:r.x,y:r.y,width:r.width,height:r.height};
    }),
    raw:(x,y)=>page.touchscreen.tap(x,y),advance:t=>advance(page,t),slot:keyStorage,
    swipeAt:(x,y1,y2)=>dragGesture(page,{x,y:y1},{x,y:y2}),
    checkpoint:()=>page.evaluate(k=>{
      window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'));window.qaAdvance(0);
      return JSON.parse(localStorage.getItem(k));
    },key),
    async rememberNormal(){
      soundPosition=await control(page,'sound').boundingBox();
      await page.evaluate(()=>{window.qaOldSettings=document.querySelector('[data-action="settings"]');});
    },
    async keyboardProbe(ids){
      // Keep a detached button from an earlier unrestricted frame. Its original
      // click listener still calls app.accessible('settings'), testing that gate too.
      await page.evaluate(()=>window.qaOldSettings?.click());
      if(soundPosition)await page.touchscreen.tap(soundPosition.x+soundPosition.width/2,soundPosition.y+soundPosition.height/2);
      await page.keyboard.press('Tab');
      const focused=await page.evaluate(()=>document.activeElement.dataset.action||null);
      if(focused)assert((await actionIDs(page)).includes(focused));
      await page.keyboard.press('Escape');
      if(ids.length<=2&&!ids.includes('install-fins')){
        for(const key of ['End','PageDown','ArrowDown'])await page.keyboard.press(key);
        await page.mouse.wheel(0,480);
      }
    },
    async activate(id){await control(page,id).focus();await page.keyboard.press('Enter');},
    async reload(){await page.reload({waitUntil:'load'});await advance(page,0);},
    async pull(dy){
      const r=await control(page,'jam-note').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
      await dragGesture(page,{x,y},{x,y:y+dy});
    },
    photo:name=>photo(page,name),close:()=>ctx.close()
  };
}

async function main(){
  fs.mkdirSync(out,{recursive:true});
  assert(fs.existsSync(entry),'先构建网页包');
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try {
    const tutorial=await runTutorial(saves=>openTutorialPage(browser,saves),Game,'mobile web');
    const smallScreen={width:320,height:568};
    const tinyNotice=await openTutorialPage(browser,{[key]:simultaneousFixture(Game)},{...device,viewport:smallScreen,screen:smallScreen});
    await tinyNotice.advance(3);readableNotice(await tinyNotice.notice(),'heat');
    await tinyNotice.photo('notice-small-heat');await tinyNotice.tap('ack-event');
    readableNotice(await tinyNotice.notice(),'jam',3);await tinyNotice.photo('notice-small-jam');await tinyNotice.close();
    const firstSmall=await browserPage(browser,{...device,viewport:smallScreen,screen:smallScreen});
    assert.deepEqual(await actionIDs(firstSmall.page),['press']);await photo(firstSmall.page,'guide-00-small-start');
    await tap(firstSmall.page,'press',16);await tap(firstSmall.page,'workshop');
    assert.deepEqual((await actionIDs(firstSmall.page)).sort(),['dismissWorkshop','install-roller']);
    await photo(firstSmall.page,'guide-00-small-choice');await firstSmall.ctx.close();
    const small=await browserPage(browser,{...device,viewport:smallScreen,screen:smallScreen},{[key]:{game:new Game().snapshot(),tutorial:completed}});
    await photo(small.page,'00-small-initial');await assertTopLog(small.page);
    await tap(small.page,'press');await advance(small.page,1.25);
    assert.equal((await state(small.page)).total,1);
    await part(small.page,'array');assert(await control(small.page,'install-array').isDisabled());
    await photo(small.page,'01-small-unaffordable');
    await small.ctx.close();

    const {page:p}=await browserPage(browser,device,{[key]:{game:new Game(null,{seed:12345}).snapshot(),tutorial:completed}});
    await photo(p,'02-initial');
    // Coordinates come from the control layout; touchscreen events land on the real canvas.
    await tap(p,'press');await advance(p,1.25);
    assert.equal((await state(p)).total,1);await advance(p,2);
    assert.equal((await state(p)).total,1);
    await tap(p,'press',11);
    let s=await state(p);assert.equal(s.total,12);assert.equal(s.wallet,12);
    const trusted=await p.evaluate(()=>window.qaTouchHistory.slice());
    assert.deepEqual(trusted.map(e=>e.type),['start','end','start','end']);
    assert(trusted.every(e=>e.trusted && e.target==='game'));
    const topLog=await assertTopLog(p);
    await tap(p,'workshop');await photo(p,'02b-drive-catalog');await tap(p,'dismissWorkshop');
    await part(p,'array');assert(await control(p,'install-array').isDisabled());
    await photo(p,'02c-drive-price');
    assert.equal(new Game(await state(p)).partStatus('array'),'unaffordable');
    await tap(p,'dismissWorkshop');
    s=await install(p,'roller');assert.equal(s.wallet,0);
    // Jump from the first 2/s motor directly to the fourth 16/s drive. No feeder yet.
    await tap(p,'press',300);s=await state(p);assert.equal(s.wallet,600);assert.equal(s.total,612);
    s=await install(p,'shaft');assert.deepEqual(s.purchases,['roller','shaft']);assert.equal(s.tiers.feed,0);
    await part(p,'twin');assert(await control(p,'install-twin').isDisabled());
    assert.equal(new Game(await state(p)).partStatus('twin'),'superseded');await tap(p,'dismissWorkshop');

    // Reach the heat boundary through actual held touches. Stop once derating
    // engages and keep the manual feed stopped to observe passive recovery.
    let hot;
    for(let i=0;i<28;i++) {
      await tap(p,'press',1);s=await state(p);
      if(s.throttled){hot=s;break;}
    }
    assert(hot,'无散热连续运行未发生降频');
    assert(degrees(hot)>=64 && degrees(hot)<=82);
    await photo(p,'03-thermal-throttle');
    assert(new Game(hot).rate < new Game(hot).ratedRate);
    await clearJam(p);await advance(p,25);await tap(p,'settings');await tap(p,'back');s=await state(p);
    assert.equal(s.throttled,false);assert(degrees(s)<=64);
    const recovered=degrees(s);
    for(let n=0;n<8 && (await state(p)).wallet<244;n++){await clearJam(p);await tap(p,'press',6);}
    await clearJam(p);
    await part(p,'fins',true);await photo(p,'04-cooling-cards');await tap(p,'dismissWorkshop');
    s=await install(p,'fins',true);assert.equal(s.tiers.cool,1);
    s=await install(p,'feeder');assert.equal(s.tiers.feed,1);
    const idle=s.total;await advance(p,5);s=await state(p);
    assert(s.total>=idle+64 && !s.throttled,'松手后16张/秒自动点钞');
    await tap(p,'press');s=await state(p);assert(s.boostTicks>0);
    await p.reload({waitUntil:'load'});await advance(p,0);await tap(p,'settings');
    const restored=await state(p);
    for(const fld of ['total','wallet','boostTicks','cooldownTicks','heatUnits'])assert.equal(restored[fld],s[fld],fld+' 应恢复');
    await tap(p,'sound');await tap(p,'haptics');await tap(p,'back');

    await tap(p,'skills');await photo(p,'04b-skills-grid');
    await findCard(p,'learn-steady');const initialSkill=new Game(await state(p));
    const needed=initialSkill.skillCost('steady');
    await dragOnCard(p,'learn-steady','x',true);
    assert.equal(new Game(await state(p)).skillPoints,initialSkill.skillPoints);
    await tap(p,'learn-steady');const learned=new Game(await state(p));
    assert.equal(learned.skillRank('steady'),1);assert.equal(learned.skillPoints,initialSkill.skillPoints-needed);
    assert(await control(p,'dismissWorkshop').count());
    await tap(p,'respec');assert.equal((await state(p)).ranks.steady,0);
    await findCard(p,'learn-pulse');await tap(p,'learn-pulse');
    assert.equal((await state(p)).ranks.pulse,1);
    await photo(p,'05-skill-purchased');await tap(p,'dismissWorkshop');
    await tap(p,'workshop');await tap(p,'group-feed');await photo(p,'06-workshop');await tap(p,'dismissWorkshop');

    let boughtFan=false,boughtBelt=false;
    for(let i=0;i<160;i++){
      await clearJam(p);s=await state(p);if(s.firstShift)break;
      if(!boughtFan && s.wallet>=680){s=await install(p,'fan',true);boughtFan=true;}
      if(!boughtBelt && s.wallet>=1600){s=await install(p,'belt');boughtBelt=true;}
      if(!s.cooldownTicks)await tap(p,'press');
      await advance(p,5);
    }
    s=await state(p);assert(boughtFan&&boughtBelt);
    const rec=s.firstShift,spent=s.purchases.reduce((v,id)=>v+PARTS.find(t=>t.id===id).cost,0);
    assert.equal(s.total,10000);assert.equal(rec.total,10000);assert.equal(rec.commission,10000);
    assert.equal(s.wallet,10000-spent-new Game(s).damagePenalty);
    assert.equal(rec.damagePenalty,rec.damagedNotes*10);assert.equal(rec.netCommission,rec.commission-rec.damagePenalty);
    assert(rec.elapsed>0 && rec.fastestBundle>0);
    assert.equal(s.receiptDismissed,false);await photo(p,'07-receipt');
    assert(await control(p,'receipt').isEnabled());
    await advance(p,20);assert.equal((await state(p)).total,10000);
    await p.reload({waitUntil:'load'});await advance(p,0);
    assert(await control(p,'receipt').count());assert.deepEqual((await state(p)).firstShift,rec);
    await tap(p,'receipt');await advance(p,2);s=await state(p);
    assert(s.total>10000 && s.receiptDismissed);assert.deepEqual(s.firstShift,rec);
    await tap(p,'log');await tap(p,'archive');assert.equal(await control(p,'receipt').count(),0);await tap(p,'back');
    await tap(p,'settings');await tap(p,'restart');await tap(p,'settings');assert((await state(p)).total>10000);
    await tap(p,'restart');await tap(p,'confirmRestart');s=await state(p);assert.equal(s.total,0);assert.equal(s.purchases.length,0);
    await p.reload({waitUntil:'load'});await advance(p,1);
    const fresh=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert.equal(fresh.game.started,false);assert.equal(fresh.sound,false);assert.equal(fresh.haptics,false);

    const jamReport=await verifyJam(browser);
    assert.deepEqual(errors,[]);
    const report={status:'PASS',source:'file:// 本地构建文件，真实 Canvas 触摸',viewport:device.viewport,smallViewport:smallScreen,
      trustedTapAndHold:true,topLog,oneTapCost:true,dragCancelled:true,overheatWarning:true,staysInShop:true,skippedDriveTiers:true,throttledTemperature:degrees(hot),
      recoveredTemperature:recovered,affordableAndUnavailable:true,thermalPurchase:true,
      skillsAndRespec:true,midBoostReload:true,receipt:rec,receiptBalanceYuan:(rec.netCommission-spent)/100,
      pendingReceiptRestored:true,continueAndRestart:true,previousBuildExcluded:true,sameBuildResumes:true,scrollToEnd:true,tutorial,jam:jamReport,exceptions:errors};
    fs.writeFileSync(path.join(out,'mobile-flow.json'),JSON.stringify(report,null,2));
    console.log('截图和实测记录：'+out+'\n'+JSON.stringify(report,null,2));
  } finally {await browser.close();}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={browserPage,device,control,tap,pullPaper,state,advance};
