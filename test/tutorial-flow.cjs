'use strict'

const assert = require('node:assert/strict')
const currentKey = 'counter.firstshift.v0.8'
const previousKeys = ['counter.firstshift.v0.7', 'counter.firstshift.v0.6', 'counter.firstshift.v0.5', 'counter.firstshift.v1']
const completed = Object.freeze({version:1, startDone:true, gear:'done', skill:'done', heat:'done', jamDone:true, heatNoticeSeen:true, jamNoticeSeen:true})

async function exactActions(s, expected) {
  assert.deepEqual((await s.ids()).sort(), expected.slice().sort(), 'Only spotlight targets should accept input')
}

async function assertFrozen(s) {
  const before = await s.checkpoint(), ids = (await s.ids()).sort()
  await s.raw(351,102) // The settings/header or masked backdrop, outside these targets.
  if(s.keyboardProbe)await s.keyboardProbe(ids)
  await s.advance(15)
  const after = await s.checkpoint()
  assert.deepEqual(after.game,before.game,'Clock, heat, progress, balances and boost must stay frozen')
  assert.deepEqual(after.tutorial,before.tutorial,'Wrong controls or gestures must not move the tutorial')
  assert.equal(after.sound,before.sound);assert.equal(after.haptics,before.haptics)
  assert.deepEqual((await s.ids()).sort(),ids)
  return after
}

function readableNotice(result,type,count) {
  assert.equal(result.label,'知道了')
  assert(result.width>0 && result.height>0)
  for(const [source,value] of [['canvas',result.lines.join('')],['description',result.summary]]) {
    const words=value.replace(/\s/g,'')
    const expected=type==='heat' ? [/过热/,/80/,/降速|降频|减速|速度降低/,/64/,/恢复/]
      : [/过热/,new RegExp(count+'张'),/滚轮/,/停/,/向下/,/0\.10/]
    for(const pattern of expected)assert.match(words,pattern,source+' is missing '+pattern+': '+value)
  }
}
async function inspectNotice(s,type,count,name) {
  await exactActions(s,['ack-event'])
  const info=await s.notice()
  readableNotice(info,type,count)
  const saved=await assertFrozen(s)
  // The title, notice body and dark surround must not act as confirmation.
  await s.raw(info.x+info.width/2,Math.max(0,info.y-18))
  await s.raw(1,1)
  await exactActions(s,['ack-event'])
  assert.deepEqual((await s.checkpoint()).tutorial,saved.tutorial)
  await s.photo(name)
  await s.reload();await exactActions(s,['ack-event'])
  readableNotice(await s.notice(),type,count)
  assert.deepEqual((await s.checkpoint()).game,saved.game)
  return saved
}
function simultaneousFixture(Game) {
  const g=new Game(null,{seed:13})
  g.press();g.tick(1800);g.release();assert(g.buy('shaft')&&g.buy('feeder'))
  for(let i=0;i<20000&&g.temperature<78;i++)g.tick(.05)
  assert(!g.throttled&&!g.jammed);assert(g.temperature>=78)
  return {game:g.snapshot(),tutorial:{...completed,heat:'waiting',heatNoticeSeen:false,jamDone:false,jamNoticeSeen:false}}
}
async function simultaneousNotices(open,Game) {
  const scene=await open({[currentKey]:simultaneousFixture(Game)})
  await scene.advance(3)
  const heat=await inspectNotice(scene,'heat',null,'notice-03-simultaneous-heat')
  const event=new Game(heat.game)
  assert(event.throttled && event.jammed);assert.equal(event.jamTotal,3)
  await scene.tap('ack-event')
  const jam=await inspectNotice(scene,'jam',event.jamTotal,'notice-04-simultaneous-jam')
  assert.deepEqual(jam.game,heat.game)
  assert.equal(jam.tutorial.heatNoticeSeen,true)
  await scene.tap('ack-event');await exactActions(scene,['jam-note'])
  let slot=await scene.checkpoint()
  assert.equal(slot.tutorial.jamNoticeSeen,true);assert.equal(slot.game.wallet,event.wallet)
  await scene.reload();await exactActions(scene,['jam-note'])
  await scene.pull(82);slot=await scene.checkpoint();assert.equal(new Game(slot.game).jamRemaining,2)
  assert(!(await scene.ids()).includes('ack-event'))
  await scene.pull(82);await scene.pull(82)
  await exactActions(scene,['thermal']);slot=await scene.checkpoint()
  assert.equal(slot.game.wallet,event.wallet-30)
  assert.equal(slot.tutorial.jamDone,true)
  await scene.reload();await exactActions(scene,['thermal']);await scene.tap('thermal')
  await scene.tap('dismissWorkshop');assert.equal((await scene.checkpoint()).tutorial.heat,'done')
  await scene.close()
}

async function runTutorial(open, Game, platform) {
  const prior={sound:false,haptics:false,game:{...new Game().snapshot(),total:350,started:true},tutorial:completed}
  const oldSlots=Object.fromEntries(previousKeys.map(k=>[k,prior]))
  const s=await open(oldSlots)
  await exactActions(s,['press'])
  let slot=await assertFrozen(s)
  assert.equal(slot.game.total,0)
  assert.equal(slot.sound,true);assert.equal(slot.haptics,true)
  for(const key of previousKeys)assert.deepEqual(await s.slot(key),prior)
  await s.photo('guide-01-first-press')
  await s.tap('press');await s.advance(1.25)
  assert.equal((await s.checkpoint()).game.total,1)
  await s.rememberNormal?.()
  await s.hold('press',20)
  await exactActions(s,['workshop'])
  slot=await assertFrozen(s);assert.equal(slot.game.total,12);assert.equal(slot.game.wallet,12)
  await s.photo('guide-02-open-equipment')
  await s.tap('workshop');await exactActions(s,['install-roller','dismissWorkshop'])
  const gearSave=await assertFrozen(s)
  await s.reload()
  await exactActions(s,['install-roller','dismissWorkshop'])
  assert.deepEqual((await s.checkpoint()).tutorial,gearSave.tutorial)
  await s.photo('guide-03-choose-equipment')

  const defer=await open({[currentKey]:gearSave})
  await defer.activate('dismissWorkshop')
  assert.equal((await defer.checkpoint()).game.wallet,12)
  assert((await defer.ids()).includes('settings'))
  await defer.hold('press',2);assert((await defer.checkpoint()).game.total>12)
  await defer.close()

  await s.tap('install-roller');await exactActions(s,['dismissWorkshop'])
  slot=await assertFrozen(s);await s.photo('guide-03b-return');assert.equal(slot.game.wallet,0);assert.deepEqual(slot.game.purchases,['roller'])
  await s.tap('dismissWorkshop');await exactActions(s,['press'])
  await assertFrozen(s);await s.photo('guide-03c-try-roller');await s.tap('press');await s.advance(1.25)
  slot=await s.checkpoint();assert.equal(slot.game.total,13);assert.equal(slot.tutorial.gear,'done')
  await s.close()

  // Start just before the first skill point while an automatic feeder is boosted.
  const skillGame=new Game(null,{seed:12345})
  skillGame.press();skillGame.tick(94);skillGame.release()
  assert(skillGame.buy('roller')&&skillGame.buy('feeder')&&skillGame.press());skillGame.release()
  const skill=await open({[currentKey]:{game:skillGame.snapshot(),tutorial:{...completed,skill:'waiting'}}})
  await skill.advance(2)
  await exactActions(skill,['skills'])
  slot=await assertFrozen(skill);assert.equal(slot.game.total,100)
  assert(slot.game.boostTicks>0&&slot.game.cooldownTicks>0&&slot.game.heatUnits>0)
  await skill.photo('guide-04-skill-point')
  await skill.tap('skills')
  const skillIDs=await skill.ids()
  assert(skillIDs.includes('learn-steady')&&skillIDs.every(id=>id==='dismissWorkshop'||id.startsWith('learn-')))
  const chooseSkill=await assertFrozen(skill)
  await skill.photo('guide-04b-skill-choice')
  const scrollChoice=await open({[currentKey]:chooseSkill})
  const beforeScroll=(await scrollChoice.ids()).sort()
  await scrollChoice.swipeAt(4,666,390);await scrollChoice.advance(.5)
  assert.deepEqual((await scrollChoice.ids()).sort(),beforeScroll,'Dragging the dark margin must not scroll choices')
  assert(!beforeScroll.includes('learn-separator'),'Last skill should start off-screen')
  for(let i=0;i<8&&!(await scrollChoice.ids()).includes('learn-separator');i++){
    await scrollChoice.swipeAt(383,666,390);await scrollChoice.advance(.5)
  }
  assert((await scrollChoice.ids()).includes('learn-separator'),'Scroll rail should reveal the last affordable choice')
  assert.deepEqual((await scrollChoice.checkpoint()).game,chooseSkill.game)
  await scrollChoice.tap('learn-separator')
  assert.equal(new Game((await scrollChoice.checkpoint()).game).skillRank('separator'),1)
  await scrollChoice.close()
  await skill.reload();assert.deepEqual((await skill.ids()).sort(),skillIDs.sort())
  const savePoint=await open({[currentKey]:chooseSkill})
  await savePoint.tap('dismissWorkshop');assert.equal(new Game((await savePoint.checkpoint()).game).skillPoints,1)
  await savePoint.close()
  await skill.tap('learn-steady');slot=await skill.checkpoint()
  assert.equal(new Game(slot.game).skillRank('steady'),1);assert.equal(slot.tutorial.skill,'done')
  await skill.close()

  const heatGame=new Game(null,{seed:12345})
  heatGame.press();heatGame.tick(1800);heatGame.release();assert(heatGame.buy('shaft')&&heatGame.buy('feeder'))
  for(let i=0;i<10000&&heatGame.temperature<77;i++)heatGame.tick(.05)
  assert(heatGame.press());heatGame.release()
  const heat=await open({[currentKey]:{game:heatGame.snapshot(),tutorial:{...completed,heat:'waiting',heatNoticeSeen:false}}})
  await heat.advance(3)
  await inspectNotice(heat,'heat',null,'notice-01-first-overheat');await heat.tap('ack-event')
  await exactActions(heat,['thermal'])
  const overheated=await assertFrozen(heat);assert(overheated.game.throttled);assert(overheated.game.boostTicks>0)
  await heat.photo('guide-05-overheat')
  await heat.tap('thermal');const heatIDs=await heat.ids()
  assert(heatIDs.includes('dismissWorkshop')&&heatIDs.includes('install-fins'))
  assert(heatIDs.every(id=>id==='dismissWorkshop'||id.startsWith('install-')))
  const inspectHeat=await assertFrozen(heat);await heat.photo('guide-05b-cooling-choice')
  const deferHeat=await open({[currentKey]:inspectHeat})
  await deferHeat.tap('dismissWorkshop');assert.equal((await deferHeat.checkpoint()).tutorial.heat,'done')
  await deferHeat.close()
  await heat.tap('install-fins');slot=await heat.checkpoint()
  assert.equal(new Game(slot.game).coolingId,'fins');assert.equal(slot.tutorial.heat,'done')
  await heat.close()

  // A real first overheat at 16 notes/s leaves 219 cents, one short of the
  // cheapest radiator. A player with no affordable card still has a way out.
  const noCashGame=new Game(null,{seed:12345})
  noCashGame.press();noCashGame.tick(624);noCashGame.release()
  assert(noCashGame.buy('shaft')&&noCashGame.buy('feeder'))
  for(let i=0;i<20000&&!noCashGame.throttled;i++)noCashGame.tick(.05)
  assert(noCashGame.throttled&&!noCashGame.jammed&&noCashGame.wallet<220)
  const noCash=await open({[currentKey]:{game:noCashGame.snapshot(),tutorial:{...completed,heat:'waiting'}}})
  await exactActions(noCash,['thermal']);await noCash.tap('thermal')
  await exactActions(noCash,['dismissWorkshop']);await noCash.tap('dismissWorkshop')
  assert.equal((await noCash.checkpoint()).tutorial.heat,'done');await noCash.close()

  const jamGame=new Game(null,{seed:13})
  jamGame.press();jamGame.tick(1800);jamGame.release();assert(jamGame.buy('shaft')&&jamGame.buy('feeder'))
  for(let i=0;i<20000&&!jamGame.jammed;i++)jamGame.tick(.05)
  assert.equal(jamGame.jamRemaining,3)
  const jam=await open({[currentKey]:{game:jamGame.snapshot(),tutorial:{...completed,jamDone:false,jamNoticeSeen:false}}})
  await inspectNotice(jam,'jam',jamGame.jamTotal,'notice-02-first-jam');await jam.tap('ack-event')
  await exactActions(jam,['jam-note'])
  const jammed=await assertFrozen(jam)
  await jam.photo('guide-06-jammed-note')
  await jam.tap('jam-note');await jam.activate('jam-note');await jam.pull(-80);await jam.pull(15)
  await jam.advance(6)
  slot=await jam.checkpoint()
  assert.deepEqual(slot.game,jammed.game);assert.equal(slot.tutorial.jamDone,false)
  await jam.reload();await exactActions(jam,['jam-note'])
  await jam.pull(82);slot=await jam.checkpoint()
  assert.equal(new Game(slot.game).jamRemaining,2);assert.equal(slot.game.wallet,jamGame.wallet-10)
  assert.equal(slot.tutorial.jamDone,true)
  assert((await jam.ids()).includes('settings'));await jam.close()
  await simultaneousNotices(open,Game)
  return {platform,readableNotices:true,onlyKnowButton:true,orderedHeatThenJam:true,coldRestoreAtNotice:true,firstPress:true,gearAndDeferral:true,skillAndDeferral:true,heatAndDeferral:true,zeroAffordableCoolingExit:true,jamRealDrag:true,
    frozenDuringBoost:true,coldRestoreAtChoice:true,oldSlotsIsolated:true,wrongInputIgnored:true,maskedSwipeBlocked:true,highlightedRailWorks:true}
}

module.exports={completed,currentKey,previousKeys,simultaneousFixture,readableNotice,runTutorial}
