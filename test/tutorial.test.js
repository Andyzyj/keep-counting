'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {Game,SKILLS}=require('../core');
const {Tutorial}=require('../tutorial');

const completed={version:1,startDone:true,gear:'done',skill:'done',heat:'done',jamDone:true};

function reload(t,g) {
  const next=new Tutorial(JSON.parse(JSON.stringify(t.snapshot())));
  next.sync(new Game(JSON.stringify(g.snapshot())));
  assert.equal(next.stage,t.stage);
  assert.deepEqual(next.targets(),t.targets());
  assert.deepEqual(next.snapshot(),t.snapshot());
  return next;
}

function acknowledge(t,g,stage) {
  assert.equal(t.stage,stage); assert.equal(t.paused,true);
  assert.deepEqual(t.targets(),['ack-event']);
  assert.equal(t.allows('thermal'),false); assert.equal(t.allows('jam-note'),false);
  const before=t.snapshot();
  assert.equal(t.accept('thermal',g,true),false);
  assert.equal(t.accept('ack-event',g,false),false);
  assert.deepEqual(t.snapshot(),before);
  reload(t,g); assert.ok(t.accept('ack-event',g,true));
}

function snapshotGame(total,parts=[],ranks={}) {
  return new Game({version:3,total,purchases:parts,ranks,rngState:13000,elapsedTicks:total*96000});
}

test('the intro highlights only the actual press, can buy the first wheel and reload at every subsequent step',()=>{
  const game=new Game(null,{seed:13}), tutor=new Tutorial();
  assert.ok(tutor.sync(game)); assert.equal(tutor.stage,'start');
  assert.equal(tutor.paused,true); assert.deepEqual(tutor.targets(),['press']);
  assert.equal(tutor.allows('machine'),false); assert.equal(tutor.allows('workshop'),false);
  assert.equal(tutor.accept('press',game,false),false); reload(tutor,game);
  assert.ok(game.press()); assert.ok(tutor.accept('press',game)); assert.equal(tutor.stage,null);
  assert.deepEqual(tutor.checkpoints(game),{total:12,throttle:true,jam:true});
  game.tick(12); game.release(); tutor.sync(game);
  assert.equal(tutor.stage,'gearOpen'); assert.deepEqual(tutor.targets(),['workshop']); reload(tutor,game);
  tutor.accept('workshop',game); assert.equal(tutor.stage,'gearPick');
  assert.deepEqual(tutor.view,{menu:'workshop',group:'drive'}); reload(tutor,game);
  assert.equal(tutor.allows('install-motor'),false); assert.equal(tutor.allows('install-roller'),true);
  assert.ok(game.buy('roller')); tutor.accept('install-roller',game);
  assert.equal(tutor.stage,'gearReturn'); assert.deepEqual(tutor.targets(),['dismissWorkshop']); reload(tutor,game);
  tutor.accept('dismissWorkshop',game); assert.equal(tutor.stage,'gearTry'); reload(tutor,game);
  assert.ok(game.press()); tutor.accept('press',game);
  assert.equal(tutor.stage,null); assert.equal(tutor.paused,false); reload(tutor,game);
  assert.equal(tutor.snapshot().gear,'done');
  assert.deepEqual(tutor.checkpoints(game),{total:100,throttle:true,jam:true});
});

test('closing first offer keeps the money and restores free purchase and two-point skill planning',()=>{
  const game=snapshotGame(12),tutor=new Tutorial();
  tutor.sync(game); tutor.accept('workshop',game); tutor.accept('dismissWorkshop',game);
  assert.equal(tutor.stage,null); assert.equal(tutor.allows('install-motor'),true); assert.equal(game.wallet,12);
  assert.ok(game.press()); game.tick(88); game.release(); tutor.sync(game);
  assert.equal(tutor.stage,'skillOpen'); assert.deepEqual(tutor.targets(),['skills']); reload(tutor,game);
  tutor.accept('skills',game); assert.equal(tutor.stage,'skillPick'); assert.ok(tutor.allowScroll); reload(tutor,game);
  const options=SKILLS.filter(s=>s.costs[0]<=game.skillPoints).map(s=>'learn-'+s.id);
  assert.deepEqual(tutor.targets(),[...options,'dismissWorkshop']);
  assert.ok(!tutor.allows('respec')); assert.ok(!tutor.allows('learn-purge'));
  tutor.accept('dismissWorkshop',game); assert.equal(tutor.paused,false); assert.equal(game.skillPoints,1);
  game.press(); game.tick(150); game.release(); tutor.sync(game);
  assert.equal(tutor.stage,null); assert.ok(tutor.allows('learn-purge')); assert.ok(game.choose('purge'));
  tutor.accept('learn-purge',game); assert.equal(game.skillPoints,0); assert.equal(tutor.stage,null);
});

test('player chooses any affordable skill; failed input does not acknowledge the step',()=>{
  const game=snapshotGame(100,['feeder']), t=new Tutorial();
  t.sync(game,{menu:'skills'}); assert.equal(t.stage,'skillPick');
  assert.equal(t.accept('learn-purge',game,false),false); assert.equal(t.stage,'skillPick');
  assert.ok(game.choose('separator')); t.accept('learn-separator',game);
  assert.equal(t.stage,null); assert.equal(t.snapshot().skill,'done');
  t.sync(game); assert.equal(t.paused,false); assert.ok(t.allows('respec'));
});

test('a zero-budget skill panel can always close, and already learned skills skip the introductory choice',()=>{
  const game=snapshotGame(100,['feeder']);
  const noAffordable=new Proxy(game,{get(target,key){
    if(key==='skillCost')return ()=>2;
    return Reflect.get(target,key);
  }});
  const t=new Tutorial(); t.sync(noAffordable);
  assert.equal(t.stage,null);
  assert.deepEqual(t.checkpoints(noAffordable),{total:250,throttle:true,jam:true});
  const resumed=new Tutorial({...completed,skill:'pick'}); resumed.sync(noAffordable);
  assert.deepEqual(resumed.targets(),['dismissWorkshop']); resumed.accept('dismissWorkshop',noAffordable);
  assert.equal(resumed.paused,false);
  const trained=snapshotGame(1000,['feeder'],{steady:1});
  const old=new Tutorial(); old.sync(trained);
  assert.equal(old.stage,null); assert.deepEqual(old.checkpoints(trained),{throttle:true,jam:true});
});

test('a jam interrupts another pending lesson; the first pull releases manual clearing, then heat is still taught after cooling',()=>{
  const game=new Game(null,{seed:13});
  game.press(); game.tick(1800); game.buy('shaft'); game.buy('feeder');
  const t=new Tutorial(); t.sync(game); assert.equal(t.stage,'skillOpen');
  // An interrupted saved skill step may coexist with newly loaded jam/thermal state.
  while(!game.jammed)game.tick(.05);
  t.sync(game); acknowledge(t,game,'heatNotice'); acknowledge(t,game,'jamNotice');
  assert.equal(t.stage,'jamPull'); assert.equal(t.snapshot().heat,'open'); assert.deepEqual(t.targets(),['jam-note']); reload(t,game);
  t.accept('jam-note',game,false); assert.equal(t.stage,'jamPull');
  const first=game.pullJammedNote(game.jam.token); assert.ok(first); t.accept('jam-note',game,first);
  assert.equal(game.jamRemaining,2); assert.equal(t.stage,null); assert.equal(t.checkpoints(game),null);
  game.tick(100); assert.equal(game.throttled,false); t.sync(game); assert.equal(t.stage,null); reload(t,game);
  while(game.jammed){const out=game.pullJammedNote(game.jam.token);t.accept('jam-note',game,out);}
  assert.equal(t.stage,'heatOpen'); assert.deepEqual(t.targets(),['thermal']);
  t.accept('thermal',game); assert.equal(t.stage,'heatInspect');
  assert.ok(t.targets().includes('install-fins')); assert.ok(!t.targets().includes('install-cryo')); reload(t,game);
  assert.ok(game.buy('fins')); t.accept('install-fins',game);
  assert.equal(t.stage,'skillOpen'); assert.equal(t.snapshot().heat,'done');
  t.accept('skills',game); t.accept('dismissWorkshop',game); assert.equal(t.stage,null);
  assert.equal(t.checkpoints(game),null); assert.equal(t.snapshot().jamDone,true);
});

test('first thermal crossing is taught even after the player bought cooling before ever overheating',()=>{
  const game=snapshotGame(2500,['belt','fins','feeder'],{pulse:1});
  const t=new Tutorial();
  t.sync(game); assert.equal(t.paused,false); assert.equal(t.checkpoints(game).throttle,true);
  while(!game.throttled) game.tick(.1);
  assert.equal(game.jammed,false); t.sync(game); acknowledge(t,game,'heatNotice'); assert.equal(t.stage,'heatOpen');
  t.accept('thermal',game); assert.equal(t.stage,'heatInspect');
  assert.equal(t.allows('install-fins'),false); assert.ok(t.allows('dismissWorkshop'));
  t.accept('dismissWorkshop',game); assert.equal(t.paused,false);
  assert.equal(t.checkpoints(game).throttle,false);
});

test('without cash for any cooler × is the sole heat action and always resumes normal play',()=>{
  const game=snapshotGame(624,['shaft','feeder']);
  const hot=new Game({...game.snapshot(),throttled:true,heatUnits:80*96000*1000});
  const t=new Tutorial({...completed,heat:'waiting'}); t.sync(hot,{menu:'workshop',group:'cool'});
  acknowledge(t,hot,'heatNotice'); assert.equal(t.stage,'heatInspect'); assert.deepEqual(t.targets(),['dismissWorkshop']);
  assert.equal(t.allows('install-fins'),false); t.accept('dismissWorkshop',hot);
  assert.equal(t.stage,null); assert.equal(t.checkpoints(hot),null);
});

test('the first shift receipt ranks above existing tutorial steps and late jam tutorial skips already extracted sheets',()=>{
  const game=snapshotGame(10000,['parallel','feeder']);
  const t=new Tutorial({...completed,skill:'open',heat:'waiting',jamDone:false});
  const withReceipt=new Game({...game.snapshot(),receiptDismissed:false,pendingJamRoll:true,rngState:13,throttled:true,heatUnits:80*96000*1000});
  t.sync(withReceipt); assert.ok(withReceipt.receipt); assert.equal(t.stage,null); assert.equal(t.view,null); assert.ok(t.allows('receipt'));
  assert.ok(withReceipt.dismissReceipt()); t.accept('receipt',withReceipt);
  acknowledge(t,withReceipt,'heatNotice'); acknowledge(t,withReceipt,'jamNotice');
  assert.equal(t.stage,'jamPull'); withReceipt.pullJammedNote(withReceipt.jam.token);
  const recovered=new Tutorial(t.snapshot()); recovered.sync(withReceipt);
  assert.equal(recovered.snapshot().jamDone,true); assert.equal(recovered.paused,false);
  while(withReceipt.jammed)withReceipt.pullJammedNote(withReceipt.jam.token);
  recovered.sync(withReceipt); assert.equal(recovered.stage,'heatOpen');
});

test('equipment stop amount follows the actual wallet and already-open matching panels skip duplicate navigation',()=>{
  const g=snapshotGame(10);
  const imperfect=new Game({...g.snapshot(),damagedNotes:1});
  const t=new Tutorial(); t.sync(imperfect);
  assert.deepEqual(t.checkpoints(imperfect),{total:22,throttle:true,jam:false});
  imperfect.press(); imperfect.tick(12); imperfect.release();
  t.sync(imperfect,{menu:'workshop',group:'drive'}); assert.equal(t.stage,'gearPick');
  const advanced=snapshotGame(999,['feeder'],{steady:1});
  const restored=new Tutorial({...completed,gear:'try'}); restored.sync(advanced);
  assert.equal(restored.paused,false); assert.equal(restored.snapshot().gear,'done');
});

test('large foreground frames stop on the exact twelfth note, hundredth note and first thermal trip',()=>{
  const g=new Game(null,{seed:13000}), t=new Tutorial();
  t.sync(g); assert.ok(g.press()); t.accept('press',g);
  g.tick(600,t.checkpoints(g)); t.sync(g);
  assert.deepEqual([g.total,g.elapsed,g.phase,t.stage],[12,12,0,'gearOpen']);
  g.release(); t.accept('workshop',g); t.accept('dismissWorkshop',g); assert.ok(g.press());
  g.tick(600,t.checkpoints(g)); t.sync(g);
  assert.deepEqual([g.total,g.elapsed,g.phase,t.stage],[100,100,0,'skillOpen']);
  t.accept('skills',g); t.accept('dismissWorkshop',g);
  g.tick(524,t.checkpoints(g)); assert.ok(g.buy('shaft')); assert.ok(g.buy('feeder'));
  t.sync(g); assert.equal(t.stage,null);
  const before=g.snapshot(), reference=new Game(before);
  g.tick(600,t.checkpoints(g)); t.sync(g);
  assert.equal(t.stage,'heatNotice'); assert.equal(g.throttled,true); assert.equal(g.jammed,false);
  assert.ok(g.temperature>=80 && g.temperature<80.00004);
  const usedTicks=g.snapshot().elapsedTicks-before.elapsedTicks;
  assert.ok(usedTicks>0 && usedTicks<20*96000);
  reference.tick((usedTicks-1)/96000);
  assert.equal(reference.throttled,false);
  reference.tick(1/96000);
  assert.equal(reference.throttled,true);
  assert.deepEqual([g.total,g.phase,g.temperature,g.elapsed],
    [reference.total,reference.phase,reference.temperature,reference.elapsed]);
});

test('first heat without a jam is explained by itself; a later first jam still gets its own explanation',()=>{
  const g=snapshotGame(15000,['shaft','feeder'],{steady:1});
  const t=new Tutorial({...completed,heat:'waiting',jamDone:false}); t.sync(g);
  g.tick(600,t.checkpoints(g)); t.sync(g);
  assert.equal(g.throttled,true); assert.equal(g.jammed,false);
  acknowledge(t,g,'heatNotice'); assert.equal(t.stage,'heatOpen');
  t.accept('thermal',g); t.accept('dismissWorkshop',g);
  assert.equal(t.snapshot().heatNoticeSeen,true); assert.equal(t.snapshot().jamNoticeSeen,false);
  g.tick(600,t.checkpoints(g)); t.sync(g); assert.equal(g.jammed,true);
  acknowledge(t,g,'jamNotice'); assert.equal(t.stage,'jamPull');
  t.accept('jam-note',g,g.pullJammedNote(g.jam.token));
  while(g.jammed)t.accept('jam-note',g,g.pullJammedNote(g.jam.token));
  assert.equal(t.stage,null); reload(t,g);
  g.tick(600); t.sync(g); assert.equal(t.stage,null);
});

test('legacy completed heat and jam tutorial flags suppress the corresponding notices independently',()=>{
  const g=new Game(null,{seed:13}); g.press(); g.tick(1800); g.buy('shaft'); g.buy('feeder');
  while(!g.jammed)g.tick(.1);
  const finished=new Tutorial(completed); finished.sync(g);
  assert.equal(finished.stage,null); assert.ok(finished.snapshot().heatNoticeSeen && finished.snapshot().jamNoticeSeen);
  const heatOnly=new Tutorial({...completed,heat:'waiting'}); heatOnly.sync(g);
  acknowledge(heatOnly,g,'heatNotice'); assert.equal(heatOnly.stage,null);
  const jamOnly=new Tutorial({...completed,jamDone:false}); jamOnly.sync(g);
  acknowledge(jamOnly,g,'jamNotice'); assert.equal(jamOnly.stage,'jamPull');
});
