'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, PARTS, SKILLS, MILESTONES, skillTierEffect } = require('../core');

function installFeeder() {
  const g = new Game();
  assert.ok(g.press());
  g.tick(12);
  assert.ok(g.buy());
  g.tick(12);
  assert.ok(g.buy());
  assert.deepEqual([g.level, g.total, g.wallet, g.rate], [2, 36, 0, 2]);
  return g;
}

function reload(g) { return new Game(JSON.stringify(g.snapshot())); }
function repair(g) { while(g.jammed) assert.ok(g.pullJammedNote(g.jam.token)); }

test('short taps finish exactly one paper and release completes the current paper', () => {
  const g = new Game();
  g.tick(90);
  assert.equal(g.elapsed, 0);
  assert.ok(g.press());
  g.release();
  for (let i = 0; i < 5; i++) { g.press(); g.release(); }
  g.tick(0.25);
  assert.deepEqual([g.total, g.wallet, g.phase, g.running], [0, 0, 0.25, true]);
  g.tick(1);
  assert.deepEqual([g.total, g.wallet, g.phase, g.running], [1, 1, 0, false]);
  g.press();
  g.tick(10.5);
  g.release();
  g.tick(3);
  assert.deepEqual([g.total, g.wallet, g.phase], [12, 12, 0]);
  assert.ok(g.buy());
  assert.deepEqual([g.wallet, g.rate], [0, 2]);
  assert.equal(g.buy(), false);
  g.press();
  g.tick(1);
  g.release();
  g.tick(5);
  assert.equal(g.total, 14);
});

test('restoring manual progress finishes the in-flight sheet and releases the thumb', () => {
  const g = new Game();
  g.press();
  g.tick(4.75);
  const h = reload(g);
  assert.deepEqual([h.elapsed, h.phase, h.total], [4.75, 0.75, 4]);
  h.tick(1);
  assert.deepEqual([h.total, h.phase, h.running], [5, 0, false]);
});

test('respec changes future boosts, preserves a launched boost and remaining cooldown', () => {
  const g = installFeeder();
  g.tick(482);
  assert.equal(g.total, 1000);
  assert.equal(g.skillPoints, 4);
  assert.ok(g.choose('pulse')); assert.ok(g.choose('pulse'));
  assert.ok(g.press());
  g.tick(5);
  assert.deepEqual([g.rate, g.boostRemaining, g.cooldown], [6, 7, 25]);
  assert.ok(g.respec());
  assert.ok(g.choose('steady')); assert.ok(g.choose('steady'));
  assert.equal(g.choose('unknown'), false);
  const h = reload(g);
  assert.deepEqual([h.rate, h.boostRemaining, h.cooldown, h.skillPoints], [6, 7, 25, 2]);
  assert.equal(h.press(), false);
  h.tick(8);
  assert.deepEqual([h.total, h.rate, h.boostRemaining, h.cooldown], [1075, 3, 0, 17]);
  h.tick(17);
  assert.ok(h.press());
  assert.deepEqual([h.rate, h.boostRemaining, h.cooldown], [4, 8, 30]);
  assert.deepEqual(reload(h).state, h.state);
});

test('bundles, fractional sheets and boost transitions are independent of frame length', () => {
  const g = installFeeder();
  g.press(); g.tick(0.375);
  const h = reload(g);
  g.tick(182.625);
  for (let i = 0; i < 1461; i++) h.tick(0.125);
  assert.deepEqual(g.snapshot(), h.snapshot());
  assert.strictEqual(g.fastestBundle, 48);
  assert.strictEqual(g.lastBundle, 50);
});

test('a long frame stops exactly at handover and excludes unused time', () => {
  const g = installFeeder();
  g.tick(10000);
  assert.deepEqual([g.total, g.phase, g.elapsed, g.fastestBundle, g.thousandBundle], [10000, 0, 5006, 50, 50]);
  assert.ok(g.dismissReceipt()); g.tick(0.5);
  assert.equal(g.total, 10001);
});

test('invalid state and elapsed inputs cannot mint commission or overspend skill points', () => {
  for (const raw of [undefined, null, false, '{', [], { version: 99 }]) {
    assert.equal(new Game(raw).total, 0);
  }
  const h = new Game({ version: 1, total: 99, wallet: 9000, level: 7, pulse: 2, steady: 2 });
  assert.deepEqual([h.level, h.wallet, h.skillPoints, h.pulse, h.steady], [2, 63, 0, 0, 0]);
  const before = h.snapshot();
  for (const dt of [NaN, Infinity, -1, 0, 1e100]) assert.equal(h.tick(dt), false);
  assert.deepEqual(h.snapshot(), before);
  assert.ok(h.press());
  const saved = h.snapshot();
  saved.wallet = 9999999;
  assert.equal(h.wallet, 63);
  assert.equal(new Game(saved).wallet, h.wallet);
});

test('purchases can skip cheaper drives, feeder and cooling tiers and preserve actual wallet', () => {
  const g=new Game();
  g.press(); g.tick(2400);
  assert.ok(g.buy('shaft')); assert.equal(g.auto,false);
  assert.equal(g.wallet,1800);
  assert.equal(g.partStatus('roller'),'superseded');
  assert.equal(g.buy('motor'),false);
  assert.ok(g.buy('aligner'));
  assert.equal(g.auto,true); assert.equal(g.ratedRate,20);
  assert.equal(g.partStatus('feeder'),'superseded');
  assert.ok(g.buy('fan')); assert.equal(g.passiveCapacity,40);
  assert.equal(g.partStatus('fins'),'superseded');
  assert.equal(g.partStatus('fan'),'installed');
  assert.equal(g.partStatus('cryo'),'unaffordable');
  assert.equal(g.wallet,2400-600-250-680);
  assert.deepEqual(reload(g).snapshot(),g.snapshot());
  assert.ok(g.choose('steady')); assert.equal(g.ratedRate,24);
  assert.ok(g.press()); assert.equal(g.ratedRate,32);
});

test('low speed is safe, overload reduces speed at 80°C, cooling restores speed at 64°C', () => {
  const g=new Game(null,{seed:13000});
  g.press(); g.tick(900);
  assert.equal(g.temperature,34); assert.equal(g.throttled,false);
  assert.ok(g.buy('shaft')); assert.ok(g.buy('feeder'));
  for (let i=0;i<1000 && !g.throttled;i++) g.tick(.05);
  assert.equal(g.throttled,true);
  const hot=reload(g); assert.deepEqual(hot.snapshot(),g.snapshot());
  assert.equal(hot.rate,6); assert.equal(hot.ratedRate,16);
  const before=hot.total; hot.tick(1); assert.equal(hot.total-before,6);
  assert.ok(hot.buy('fins'));
  const stableAt=hot.elapsed;
  while(hot.throttled && hot.elapsed-stableAt<20) hot.tick(.05);
  assert.equal(hot.throttled,false);
  assert.ok(hot.temperature<=64.1);
  const cooled=hot.total;
  hot.tick(120);
  assert.equal(hot.total-cooled,1920);
  assert.equal(hot.rate,16);
  assert.equal(hot.throttled,false);
  assert.ok(hot.temperature<80);
});

test('one long overloaded tick equals many small ticks across hot/cold cycles and bundles', () => {
  const g=new Game(); g.press(); g.tick(900); g.buy('shaft'); g.buy('feeder'); g.press();
  const h=reload(g);
  g.tick(103);
  for(let i=0;i<824;i++) h.tick(.125);
  assert.deepEqual(g.snapshot(),h.snapshot());
});

test('eight multi-level skills use actual point cost and free respec refunds all purchased ranks', () => {
  const g=new Game({version:1,level:7,total:MILESTONES.at(-1),elapsedTicks:100000000});
  assert.equal(SKILLS.length,8); assert.equal(PARTS.length,16);
  assert.equal(g.skillPoints,MILESTONES.length);
  assert.equal(g.skillCost('purge'),2);
  for(const s of SKILLS) {
    for(let i=0;i<s.levels.length;i++) {
      const before=g.skillPoints;
      assert.equal(g.skillCost(s.id),s.costs[i]);
      assert.ok(g.choose(s.id));
      assert.equal(g.skillPoints,before-s.costs[i]); assert.equal(g.skillRank(s.id),i+1);
    }
    assert.equal(g.skillCost(s.id),0); assert.equal(g.choose(s.id),false);
  }
  assert.equal(g.skillPoints,0); assert.equal(g.boostMultiplier,4); assert.equal(g.boostDuration,12);
  assert.equal(g.boostInterval,20); assert.equal(g.passiveCapacity,16);
  assert.ok(g.press()); assert.equal(g.rate,256);
  assert.ok(g.respec()); assert.equal(g.skillPoints,MILESTONES.length);
  assert.equal(g.cooldown,20); assert.equal(g.rate,256); assert.equal(g.boostRemaining,12);
});

test('purge instantly ejects heat and bypass raises limited speed', () => {
  const g=new Game(null,{seed:13000}); g.press(); g.tick(1800); g.buy('shaft'); g.buy('feeder');
  assert.ok(g.choose('bypass')); assert.ok(g.choose('purge'));
  while(!g.throttled) g.tick(.1);
  assert.equal(g.rate,7);
  const temp=g.temperature; assert.ok(g.press()); assert.ok(Math.abs(g.temperature-(temp-6))<.001);
  assert.equal(g.press(),false); assert.ok(Math.abs(g.temperature-(temp-6))<.001);
});

test('v1 migration preserves all original paid parts, milestones, balance, skills and shift', () => {
  const record={total:10000,commission:10000,elapsed:329,fastestBundle:1};
  const g=new Game({version:1,total:10000,level:7,pulse:2,steady:1,elapsedTicks:329*96000,
    phaseUnits:0,boostMultiplier:3,boostTicks:5*96000,cooldownTicks:19*96000,firstShift:record});
  assert.equal(g.wallet,2668);
  assert.deepEqual(g.snapshot().purchases,['roller','feeder','motor','twin','shaft','belt','parallel']);
  assert.deepEqual([g.pulse,g.steady,g.skillPoints],[2,1,6]);
  assert.equal(g.temperature,28); assert.equal(g.coolingLevel,0); assert.equal(g.feedId,'feeder');
  assert.deepEqual(g.receipt,record); assert.equal(g.tick(1000),false);
  const h=reload(g);
  assert.deepEqual(h.receipt,record); assert.ok(h.dismissReceipt());
  assert.equal(h.cooldown,19); assert.equal(h.boostRemaining,5); assert.equal(h.rate,192);
  h.tick(.5); assert.equal(h.total,10096);
  assert.equal(reload(h).receipt,null);
});

// Buy the next named item as soon as the wallet allows. A 0.05-second foreground
// step approximates immediate player responses while preserving real rule timing.
const routes={
  'drive-first':{parts:['roller','feeder','motor','twin','shaft','belt','parallel'],
    skills:['pulse','pulse','relay','relay','pulse'],boost:true},
  'cool-first':{parts:['roller','feeder','motor','fins','twin','shaft','fan','belt','pipe','parallel'],
    skills:['steady','thermal','steady','thermal','thermal','steady'],boost:false},
  'skip-and-retrofit':{parts:['roller','feeder','twin','shaft','fins','belt','fan','servo','pipe','parallel'],
    skills:['purge','pulse','thermal','relay','pulse','relay'],boost:true}
};
function simulate(route) {
  const g=new Game(null,{seed:13}); g.press();
  let nextPart=0,nextSkill=0,hotSeconds=0,firstThrottle=null,peak=28;
  const first1000={};
  while(!g.receipt && g.elapsed<1900) {
    if (route.boost && g.auto && !g.cooldown) g.press();
    const wasHot=g.throttled, start=g.elapsed; g.tick(.05);
    if (wasHot) hotSeconds+=g.elapsed-start;
    if (g.jammed) { g.tick(.35); g.pullJammedNote(g.jam.token); }
    peak=Math.max(peak,g.temperature);
    if(g.throttled && firstThrottle===null) firstThrottle=g.elapsed;
    if(!first1000.t && g.total>=1000) first1000.t=g.elapsed;
    if(nextPart<route.parts.length && g.buy(route.parts[nextPart])) nextPart++;
    if(nextSkill<route.skills.length && g.choose(route.skills[nextSkill])) nextSkill++;
  }
  assert.equal(g.total,10000); assert.ok(g.receipt);
  const stats={first1000:+first1000.t.toFixed(2),shift:+g.elapsed.toFixed(2),
    firstThrottle:firstThrottle===null?null:+firstThrottle.toFixed(2),hotSeconds:+hotSeconds.toFixed(2),
    peak:+peak.toFixed(2),wallet:g.wallet,damagePenalty:g.damagePenalty,installed:g.snapshot().purchases};
  assert.equal(g.receipt.commission,10000);
  assert.equal(g.wallet,10000-g.damagePenalty-stats.installed.reduce((v,id)=>v+PARTS.find(p=>p.id===id).cost,0));
  assert.ok(g.dismissReceipt()); g.tick(1); assert.ok(g.total>SHIFT_SIZE);
  return stats;
}
const SHIFT_SIZE=10000;
test('three complete and reproducible upgrade routes',()=>{
  const stats=Object.fromEntries(Object.entries(routes).map(([name,r])=>[name,simulate(r)]));
  if(process.env.COUNTER_BALANCE_REPORT) console.log(JSON.stringify(stats,null,2));
  assert.ok(stats['drive-first'].hotSeconds>30);
  assert.equal(stats['cool-first'].hotSeconds,0);
  assert.ok(stats['skip-and-retrofit'].hotSeconds>0);
  assert.ok(stats['skip-and-retrofit'].hotSeconds<stats['drive-first'].hotSeconds);
  assert.ok(stats['skip-and-retrofit'].shift<stats['drive-first'].shift);
});

test('after the first shift, challenge drives and industrial cooler remain purchasable',()=>{
  const g=new Game({version:1,total:10000,level:7,elapsedTicks:400*96000,receiptDismissed:true});
  assert.ok(g.buy('pipe'));
  while(g.partStatus('splitter')==='unaffordable') { g.tick(1); repair(g); }
  assert.ok(g.buy('splitter'));
  while(g.partStatus('cryo')==='unaffordable') { g.tick(1); repair(g); }
  assert.ok(g.buy('cryo'));
  while(g.partStatus('array')==='unaffordable') { g.tick(1); repair(g); }
  assert.ok(g.buy('array'));
  g.tick(30);
  assert.equal(g.baseRate,256); assert.equal(g.throttled,false); assert.equal(g.coolingLevel,5);
  assert.deepEqual(reload(g).snapshot(),g.snapshot());
});

test('preview uses real normal speed and cooling formulas including cross-tier purchases and skills', () => {
  const g=new Game();
  g.press(); g.tick(2600);
  assert.ok(g.choose('steady')); assert.ok(g.choose('thermal'));
  const values=report=>[report.normalRate,report.capacity];
  assert.deepEqual(values(g.previewPart('shaft')),[16,10]);
  assert.ok(g.buy('shaft')); assert.equal(g.normalRate,16);
  const aligner=g.previewPart('aligner');
  assert.deepEqual(values(aligner),[24,10]);
  assert.ok(g.buy('aligner')); assert.equal(g.normalRate,aligner.normalRate);
  assert.ok(g.press()); assert.equal(g.ratedRate,32);
  const before=g.snapshot(), cooler=g.previewPart('fins');
  assert.deepEqual(values(cooler),[24,25]);
  assert.deepEqual(values(g.previewPart('roller')),[3,10]);
  assert.deepEqual(g.snapshot(),before);
  assert.ok(g.buy('fins')); assert.equal(g.passiveCapacity,cooler.capacity);
  g.tick(9); assert.equal(g.ratedRate,cooler.normalRate);
});

test('a running cooldown retains its original denominator after respec, reload and a later launch', () => {
  const g=new Game({version:1,total:2500,level:3,elapsedTicks:100*96000});
  assert.ok(g.choose('relay')); assert.ok(g.choose('relay'));
  assert.ok(g.press()); g.tick(6);
  assert.deepEqual([g.cooldown,g.currentBoostInterval],[18,24]);
  assert.ok(g.respec());
  const h=reload(g);
  assert.deepEqual([h.cooldown,h.currentBoostInterval,h.boostInterval],[18,24,30]);
  h.tick(18);
  assert.ok(h.press());
  assert.deepEqual([h.cooldown,h.currentBoostInterval],[30,30]);
  const old=new Game({version:1,total:200,level:2,cooldownTicks:5*96000});
  assert.equal(old.currentBoostInterval,30);
});

function shiftConfiguration(purchases,ranks={}) {
  return new Game({version:2,total:1500000,purchases,ranks,elapsedTicks:400*96000});
}
function watchHeat(g,seconds) {
  let hot=false, peak=g.temperature;
  for(let i=0;i<Math.round(seconds*8);i++) {
    g.tick(.125); hot ||= g.throttled; peak=Math.max(peak,g.temperature); repair(g);
  }
  return {hot,peak};
}
function fullBoostCycle(g) {
  assert.ok(g.press());
  return watchHeat(g,g.currentBoostInterval);
}

test('risk forecast distinguishes a short overload from a real overheat and accounts for hot ejection',()=>{
  const short=shiftConfiguration(['twin','feeder','fins'],{pulse:1});
  const report=short.previewCurrent();
  assert.equal(report.boostRate,24); assert.equal(report.capacity,20); assert.equal(report.risk,'safe');
  assert.equal(watchHeat(short,120).hot,false);
  for(let i=0;i<20;i++)assert.equal(fullBoostCycle(short).hot,false);
  const burst=shiftConfiguration(['shaft','feeder','fins']);
  assert.equal(burst.previewCurrent().risk,'boost');
  assert.equal(watchHeat(burst,120).hot,false);
  assert.ok(fullBoostCycle(burst).hot);
  const residual=burst.previewSkill('purge');
  assert.deepEqual([residual.risk,residual.improved,residual.purgeDegrees],['boost',true,6]);
  assert.ok(burst.choose('purge'));
  const cured=burst.previewSkill('purge');
  assert.deepEqual([cured.risk,cured.improved,cured.purgeDegrees],['safe',true,12]);
  assert.ok(burst.choose('purge'));
  watchHeat(burst,120);
  for(let i=0;i<15;i++)assert.equal(fullBoostCycle(burst).hot,false);
});

test('boost cycles can accumulate heat across several launches even if the first one stays below 80°C',()=>{
  const g=shiftConfiguration(['twin','feeder','fins'],{pulse:2});
  assert.equal(g.previewCurrent().risk,'safe');
  assert.equal(watchHeat(g,120).hot,false);
  for(let i=0;i<8;i++)assert.equal(fullBoostCycle(g).hot,false);
  const next=g.previewSkill('relay');
  assert.equal(next.risk,'boost'); assert.equal(next.boostInterval,27);
  assert.ok(g.choose('relay'));
  const first=fullBoostCycle(g);
  assert.equal(first.hot,false); assert.ok(Math.abs(first.peak-74.44)<.01);
  let sawHot=false;
  for(let i=0;i<8;i++)sawHot ||= fullBoostCycle(g).hot;
  assert.ok(sawHot);
});

test('cooler can improve thermal headroom while prolonged normal or repeated boosted operation still overheats',()=>{
  const g=shiftConfiguration(['parallel','feeder']);
  const fan=g.previewPart('fan');
  assert.deepEqual([fan.risk,fan.improved,fan.normalRate,fan.capacity],['steady',true,64,40]);
  assert.ok(g.buy('fan')); assert.ok(watchHeat(g,120).hot);
  const second=g.previewPart('pipe');
  assert.equal(second.risk,'boost'); assert.equal(second.improved,true);
  const manual=shiftConfiguration(['shaft','fins'],{pulse:2});
  assert.deepEqual([manual.previewCurrent().auto,manual.previewCurrent().boostRate,manual.previewCurrent().risk],[false,0,'safe']);
  assert.equal(manual.previewSkill('pulse').risk,'safe');
  assert.equal(manual.previewPart('feeder').risk,'boost');
});

test('every catalogue prediction matches the configuration actually installed or learned, stays read-only and is cached',()=>{
  const base=shiftConfiguration(['feeder']);
  const fields=['baseRate','normalRate','capacity','auto','boostRate','boostMultiplier','boostDuration',
    'boostInterval','purgeDegrees','throttledLimit','throttledRate','risk'];
  for(const [items,preview,apply] of [[PARTS,'previewPart','buy'],[SKILLS,'previewSkill','choose']]) {
    for(const item of items){
      const g=reload(base);
      const first=g[preview](item.id), saved=g.snapshot();
      assert.ok(Object.isFrozen(first)); assert.equal(g[preview](item.id),first);
      assert.deepEqual(g.snapshot(),saved); g.tick(.5);
      assert.equal(g[preview](item.id),first);
      if(g[apply](item.id)) {
        const current=g.previewCurrent();
        for(const key of fields)assert.equal(current[key],first[key],item.id+' / '+key);
        if(apply==='choose'){
          assert.equal(g.skillRank(item.id),first.rank);
          assert.equal(first.cost,item.costs[0]);
          assert.ok(g.respec()); assert.notEqual(g.previewSkill(item.id),first);
        }
      }
    }
  }
  const full=shiftConfiguration(['feeder'],{pulse:3});
  const unchanged=full.previewSkill('pulse');
  assert.deepEqual([unchanged.rank,unchanged.cost,unchanged.improved],[3,0,false]);
});

test('live preview uses current heat to distinguish one clock tick below the trip boundary from exactly 80°C',()=>{
  for(const [offset,expected] of [[-1,null],[0,'next']]) {
    const saved=shiftConfiguration(['twin','feeder'],{pulse:1}).snapshot();
    // After fitting fins, a 24/s burst adds exactly 18.16°C in eight seconds.
    saved.heatUnits=Math.round(61.84*96000*1000)+offset;
    const g=new Game(saved), part=g.previewPart('fins');
    assert.equal(part.risk,'safe');
    const before=g.snapshot();
    assert.equal(g.liveBoostRisk(part),expected); assert.deepEqual(g.snapshot(),before);
    assert.ok(g.buy('fins')); assert.ok(g.press());
    assert.equal(watchHeat(g,8).hot,expected==='next');
  }
});

test('buying a faster drive can overheat a previously launched pulse that retained its old fourfold multiplier',()=>{
  const saved=shiftConfiguration(['motor','feeder','fins'],{pulse:3}).snapshot();
  saved.heatUnits=72*96000*1000;
  const g=new Game(saved);
  assert.ok(g.press()); g.tick(2); assert.ok(g.respec());
  const part=g.previewPart('twin');
  assert.deepEqual([part.risk,part.boostRate,part.boostMultiplier],['safe',16,2]);
  assert.equal(g.liveBoostRisk(part),'active');
  assert.ok(g.buy('twin')); assert.equal(g.rate,32);
  assert.ok(watchHeat(g,g.boostRemaining).hot);
});

test('live warning respects residual cooldown and the purge applied at the next launch',()=>{
  const saved=shiftConfiguration(['twin','feeder','fins'],{pulse:1,purge:1}).snapshot();
  saved.heatUnits=70*96000*1000;
  const now=new Game(saved), nowState=now.previewCurrent();
  assert.equal(now.liveBoostRisk(nowState),'next');
  const better=now.previewSkill('purge');
  assert.equal(now.liveBoostRisk(better),null);
  assert.ok(now.choose('purge')); assert.ok(now.press()); assert.equal(watchHeat(now,8).hot,false);
  saved.cooldownTicks=12*96000;
  const delayed=new Game(saved);
  assert.equal(delayed.liveBoostRisk(delayed.previewCurrent()),null);
  delayed.tick(12); assert.ok(delayed.press()); assert.equal(watchHeat(delayed,8).hot,false);
});

test('a safe finish to the active burst may still leave enough heat for the earliest next burst to trip',()=>{
  const saved=shiftConfiguration(['twin','feeder','fins'],{pulse:1}).snapshot();
  Object.assign(saved,{heatUnits:75*96000*1000,boostMultiplier:3,boostTicks:96000,
    launchInterval:20,cooldownTicks:9*96000});
  const g=new Game(saved), p=g.previewCurrent();
  assert.equal(p.risk,'safe'); assert.equal(g.liveBoostRisk(p),'next');
  assert.equal(watchHeat(g,1).hot,false); g.tick(8); assert.ok(g.press());
  assert.equal(watchHeat(g,8).hot,true);
  assert.equal(g.liveBoostRisk(p),null,'existing throttle is shown separately');
  const risky=shiftConfiguration(['shaft','feeder']);
  assert.equal(risky.liveBoostRisk(risky.previewCurrent()),null);
  const manual=new Game();
  assert.equal(manual.liveBoostRisk(manual.previewCurrent()),null);
});

test('all catalogue skill effects use the same quantities as play',()=>{
  for(const skill of SKILLS) for(let rank=1;rank<=skill.levels.length;rank++) {
    const tier=skillTierEffect(skill.id,rank);
    const game=shiftConfiguration(['shaft','feeder','fins'],{[skill.id]:rank});
    const current=game.previewCurrent();
    assert.ok(Object.isFrozen(tier));
    if(skill.id==='pulse') assert.deepEqual(tier,{multiplier:game.boostMultiplier,duration:game.boostDuration});
    if(skill.id==='steady') assert.equal((1+tier.percent/100)*game.baseRate,game.normalRate);
    if(skill.id==='thermal') assert.equal((1+tier.percent/100)*20,game.passiveCapacity);
    if(skill.id==='relay') assert.equal(tier.seconds,game.boostInterval);
    if(skill.id==='purge') assert.equal(tier.degrees,current.purgeDegrees);
    if(skill.id==='bypass') assert.equal(tier.percent/100*game.passiveCapacity,current.throttledLimit);
    if(skill.id==='antijam') assert.equal(tier.percent,current.jamChance);
    if(skill.id==='separator') assert.equal(tier.maxNotes,current.jamMaxNotes);
  }
  for(const bad of [0,4,-1,1.5,'2',null])assert.equal(skillTierEffect('pulse',bad),null);
  assert.equal(skillTierEffect('other',1),null);
});

function oneTickBeforeThrottle(overrides={}) {
  const g=shiftConfiguration(['shaft','feeder']);
  return new Game({...g.snapshot(),total:624,firstShift:null,receiptDismissed:false,
    heatUnits:80*96000*1000-3350,throttled:false,rngState:13,...overrides});
}

test('each confirmed drag charges ten cents for one damaged sheet; duplicates, refresh and triggers cannot bypass a jam',()=>{
  const g=oneTickBeforeThrottle();
  const gross=g.total;
  g.tick(1/96000);
  assert.deepEqual(g.jam,{id:1,total:3,remaining:3,pulled:0,penalty:0,token:'1:3'});
  const token=g.jam.token;
  assert.equal(g.running,false); assert.equal(g.rate,0);
  assert.equal(g.press(),false); assert.equal(g.choose('antijam'),false);
  assert.equal(g.buy('fins'),false); assert.equal(g.pullJammedNote(),null);
  const nextRng=g.snapshot().rngState;
  assert.deepEqual(g.pullJammedNote(token),{remaining:2,cleared:false,penalty:10,jamPenalty:10});
  const h=reload(g);
  assert.deepEqual(h.snapshot(),g.snapshot());
  assert.equal(h.pullJammedNote(token),null);
  assert.equal(h.damagedNotes,1); assert.equal(h.damagePenalty,10);
  h.tick(100); assert.equal(h.temperature,28);
  assert.equal(h.total,gross); assert.equal(h.jamRemaining,2);
  assert.equal(h.snapshot().rngState,nextRng);
  const second=h.jam.token;
  assert.ok(h.pullJammedNote(second)); assert.equal(h.pullJammedNote(second),null);
  const last=h.pullJammedNote(h.jam.token);
  assert.deepEqual(last,{remaining:0,cleared:true,penalty:10,jamPenalty:30});
  assert.deepEqual(h.lastJam,{id:1,total:3,remaining:0,pulled:3,penalty:30,token:null});
  assert.equal(h.jam,null); assert.equal(h.pullJammedNote(second),null);
  assert.equal(h.running,true); assert.equal(h.wallet,-30); assert.equal(h.debt,30);
  h.tick(1); assert.equal(h.total,gross+16); assert.equal(h.wallet,-14); assert.equal(h.debt,14);
  h.tick(1); assert.equal(h.wallet,2); assert.equal(h.debt,0);
  assert.deepEqual(reload(h).snapshot(),h.snapshot());
});

test('the same roll occurs once per entry into throttle regardless of frames or reloads',()=>{
  const g=oneTickBeforeThrottle({rngState:13000});
  const h=reload(g);
  g.tick(1); for(let i=0;i<120;i++)h.tick(1/120);
  assert.deepEqual(h.snapshot(),g.snapshot());
  assert.equal(g.throttled,true); assert.equal(g.jam,null);
  const afterRoll=g.snapshot().rngState; assert.notEqual(afterRoll,13000);
  g.tick(2); assert.equal(g.snapshot().rngState,afterRoll);
  while(g.throttled)g.tick(.1);
  assert.equal(g.snapshot().rngState,afterRoll);
  while(!g.throttled)g.tick(.1);
  assert.notEqual(g.snapshot().rngState,afterRoll);
  const a=oneTickBeforeThrottle(), b=reload(a);
  a.tick(45); for(let i=0;i<360;i++)b.tick(.125);
  assert.deepEqual(a.snapshot(),b.snapshot()); assert.equal(a.jamRemaining,3);
});

test('an exact handover and overheat awards the receipt before one deferred jam roll, with the original recorded fine',()=>{
  const g=oneTickBeforeThrottle({total:9999,phaseUnits:4*96000-64,damagedNotes:2,lastJam:{id:1,total:2,remaining:0}});
  g.tick(1);
  assert.equal(g.total,10000); assert.equal(g.jam,null); assert.equal(g.receipt.damagePenalty,20);
  assert.equal(g.receipt.damagedNotes,2); assert.equal(g.receipt.netCommission,9980);
  assert.equal(g.snapshot().rngState,13); assert.equal(g.snapshot().pendingJamRoll,true);
  const receipt=g.receipt, h=reload(g); assert.deepEqual(h.receipt,receipt);
  assert.equal(h.press(),false); assert.ok(h.dismissReceipt()); assert.equal(h.dismissReceipt(),false);
  assert.equal(h.jam.id,2); assert.equal(h.jamRemaining,3); assert.equal(h.snapshot().pendingJamRoll,false);
  const j=reload(h); assert.deepEqual(j.jam,h.jam); repair(j);
  assert.equal(j.damagePenalty,50); assert.equal(j.damagedNotes,5);
  assert.deepEqual(reload(j).snapshot().firstShift,receipt);
});

test('jam prevention and separation modify future independent rolls, inclusive count caps and all final skill budgets',()=>{
  const seed=4000;
  const before=oneTickBeforeThrottle({rngState:seed}); before.tick(1/96000);
  assert.ok(before.jam,'the sampled roll is between 18% and 40%');
  const protectedGame=oneTickBeforeThrottle({total:100000,rngState:seed,ranks:{antijam:2}});
  assert.equal(protectedGame.jamChance,18); protectedGame.tick(1/96000); assert.equal(protectedGame.jam,null);
  const counts=new Set();
  for(let s=1;s<100;s++){
    const sample=oneTickBeforeThrottle({rngState:s}); sample.tick(1/96000);
    if(sample.jam)counts.add(sample.jam.total);
  }
  assert.deepEqual([...counts].sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10]);
  const narrow=oneTickBeforeThrottle({total:100000,ranks:{separator:3}});
  assert.equal(narrow.jamMaxNotes,2); narrow.tick(1/96000); assert.equal(narrow.jam.total,1);
  assert.deepEqual([before.previewSkill('antijam').jamChance,before.previewSkill('separator').jamMaxNotes],[28,7]);
  assert.equal(before.choose('separator'),false); assert.equal(MILESTONES.filter(n=>n<=10000).length,9);
  assert.equal(SKILLS.reduce((sum,s)=>sum+s.costs.reduce((a,b)=>a+b,0),0),MILESTONES.length);
});

test('removing the final note on a manual machine starts one fresh sheet, then returns control to the operator',()=>{
  const g=oneTickBeforeThrottle({purchases:['shaft'],manualInFlight:true});
  g.tick(1/96000); assert.equal(g.jamRemaining,3); const pre=g.total;
  repair(g); assert.equal(g.running,true); g.tick(5); assert.equal(g.total,pre+1);
  assert.equal(g.running,false); assert.ok(g.press());
});

test('pre-jam saves migrate deterministically without fees and keep their existing parts, points and records',()=>{
  const old={version:2,total:10000,purchases:['twin','feeder'],ranks:{pulse:1,steady:2},elapsedTicks:123*96000,
    firstShift:{total:10000,commission:10000,elapsed:123,fastestBundle:1},receiptDismissed:true};
  const a=new Game(old), b=new Game(old);
  assert.deepEqual(a.snapshot(),b.snapshot()); assert.equal(a.snapshot().version,3);
  assert.equal(a.damagePenalty,0); assert.equal(a.jam,null); assert.equal(a.wallet,9776);
  assert.deepEqual(a.snapshot().firstShift,old.firstShift); assert.deepEqual(reload(a).snapshot(),a.snapshot());
});
