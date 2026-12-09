'use strict'

// Run the packaged game entry with a real Canvas 2D and simulated wx services.
// Set PLAYWRIGHT_MODULE / PLAYWRIGHT_CHROMIUM_EXECUTABLE to use an isolated installation.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const { pathToFileURL } = require('node:url')

const root = path.join(__dirname, '..')
const config = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'))
assert.equal(config.compileType, 'game')
const gameRoot = path.resolve(root, config.miniprogramRoot || '.')
assert.equal(gameRoot, path.join(root, 'dist', 'wechat'))
const manifest = JSON.parse(fs.readFileSync(path.join(gameRoot, 'game.json'), 'utf8'))
assert.equal(manifest.deviceOrientation, 'portrait')

const modules = {}, durations = {}
let packageBytes = 0
for (const name of fs.readdirSync(gameRoot, { recursive: true })) {
  const filename = path.join(gameRoot, name)
  if (!fs.statSync(filename).isFile()) continue
  const bytes = fs.readFileSync(filename)
  packageBytes += bytes.length
  if (name.endsWith('.js')) modules[name] = bytes.toString('utf8')
  if (name.endsWith('.wav')) {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 36, 40), 'data')
    durations[name] = bytes.readUInt32LE(40) / bytes.readUInt32LE(28) * 1000
  }
}
assert(modules['game.js'], 'Missing WeChat entry')
assert(modules['workshop.js'], 'Rebuild the mini-game with its equipment catalogue')
const { Game, MILESTONES } = require(path.join(gameRoot, 'core.js'))
const {completed,currentKey:key,runTutorial}=require('./tutorial-flow.cjs')
const { sampleKinds, sampleVariants } = require(path.join(gameRoot, 'sound.js'))
for (const kind of sampleKinds) {
  for (let variant = 0; variant < sampleVariants(kind); variant++) {
    assert(durations['assets/audio/' + kind + (variant || '') + '.wav'] > 0, 'Missing ' + kind + '/' + variant)
  }
}
assert(packageBytes < 4 * 1024 * 1024, 'Build exceeded its 4 MiB size budget')

function bootMiniGame({modules, durations, saved, legacyWindowInfo,key}) {
  const storage = Object.assign(Object.create(null), saved)
  const listeners = {}, frames = new Map(), voices = new Set(), sounds = [], controls = new Map()
  let realApp
  let now = 0, serial = 0, canvas, contact, marks=[],paintedLines=[],summaryText=''
  const base = Date.now()
  Date.now = () => base + now
  const raf = fn => { frames.set(++serial, fn); return serial }
  const caf = id => frames.delete(id)
  const info = {
    windowWidth: 390, windowHeight: 844, screenWidth: 390, screenHeight: 844, pixelRatio: 2,
    statusBarHeight: 47, safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 }
  }
  function createCanvas() {
    canvas = document.createElement('canvas')
    document.body.replaceChildren(canvas)
    document.body.style.cssText = 'margin:0;overflow:hidden'
    canvas.style.width = info.windowWidth + 'px'
    canvas.style.height = info.windowHeight + 'px'
    canvas.requestAnimationFrame = raf
    canvas.cancelAnimationFrame = caf
    const ctx=canvas.getContext('2d'), fill=ctx.fillRect.bind(ctx), txt=ctx.fillText.bind(ctx)
    ctx.fillRect=(x,y,w,h)=>{if(x===0&&y===0&&w===390&&h>450){marks=[];paintedLines=[];}fill(x,y,w,h)}
    ctx.fillText=(label,x,y,...options)=>{
      paintedLines.push(String(label))
      if(/^[0-9][0-9,]*$/.test(String(label))){
        const pt=new DOMPoint(x,y).matrixTransform(ctx.getTransform())
        marks.push({label:String(label),y:pt.y/info.pixelRatio})
      }
      txt(label,x,y,...options)
    }
    return canvas
  }
  function createInnerAudioContext() {
    const voice = {
      onError(fn) { this.error = fn }, onEnded(fn) { this.ended = fn },
      play() {
        if (!(this.src in durations)) throw new Error('Unavailable packaged sound ' + this.src)
        this.finish = now + durations[this.src]; voices.add(this); sounds.push(this.src)
      },
      stop() { voices.delete(this) }
    }
    return voice
  }
  const wx = {
    createCanvas, createInnerAudioContext, getSystemInfoSync: () => info, getWindowInfo: () => info,
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 286, right: 382, width: 96, height: 32 }),
    setStorageSync: (key, data) => { storage[key] = structuredClone(data) },
    getStorageSync: key => structuredClone(storage[key]), vibrateShort() {}, setKeepScreenOn() {},
    onTouchStart: f => { listeners.down = f }, onTouchMove: f => { listeners.move = f }, onTouchEnd: f => { listeners.up = f }, onTouchCancel: f => { listeners.cancel = f },
    onHide: f => { listeners.hide = f }, onShow: f => { listeners.show = f }, onWindowResize: f => { listeners.resize = f }
  }
  if (legacyWindowInfo) delete wx.getWindowInfo
  const scope = { requestAnimationFrame: raf, cancelAnimationFrame: caf, wx }
  const cache = {}
  function load(id) {
    if (cache[id]) return cache[id].exports
    if (!(id in modules)) throw new Error('Missing mini-game module ' + id)
    const mod = { exports: {} }
    cache[id] = mod
    const localRequire = name => {
      const parts = (id.slice(0, id.lastIndexOf('/') + 1) + name).split('/')
      const resolved = []
      for (const part of parts) {
        if (part === '..') resolved.pop()
        else if (part && part !== '.') resolved.push(part)
      }
      const target = resolved.join('/')
      return load(target.endsWith('.js') ? target : target + '.js')
    }
    const run = new Function('require','module','exports','wx','GameGlobal','requestAnimationFrame','cancelAnimationFrame','window','document','globalThis',modules[id])
    run(localRequire, mod, mod.exports, wx, scope, raf, caf, undefined, undefined, scope)
    if (id === 'app.js') {
      const createApp = mod.exports.createApp
      mod.exports.createApp = host => realApp=createApp({ ...host,
        describe(regions, summary, scale) {
          summaryText=summary
          controls.clear()
          for (const region of regions) {
            const {x,y,w,h} = region
            const point = [(x + w/2) * scale, (y + h/2) * scale]
            if (![x,y,w,h,scale].every(Number.isFinite) || w < 0 || h < 0 ||
                point[0] < 0 || point[0] > info.windowWidth || point[1] < 0 || point[1] > info.windowHeight) {
              throw new Error('Off-screen touch region ' + JSON.stringify(region))
            }
            controls.set(region.id,{point, label:region.label,x:x*scale,y:y*scale,w:w*scale,h:h*scale,disabled:region.disabled || w === 0 || h === 0})
          }
        }
      })
    }
    return mod.exports
  }
  load('game.js')
  for (const kind of ['down', 'move', 'up', 'cancel', 'hide', 'show']) {
    if (!listeners[kind]) throw new Error('Missing wx listener ' + kind)
  }
  function framesFor(ms) {
    const end = now + ms
    do {
      now = Math.min(end, now + 125)
      for (const v of voices) {
        if (!v.loop && now >= v.finish) { voices.delete(v); if (v.ended) v.ended() }
      }
      const current = Array.from(frames.values())
      frames.clear()
      current.forEach(f => f(now))
    } while (now < end)
  }
  function touch(event, action) {
    const region = controls.get(action)
    const point = Array.isArray(action) ? action : (event === 'up' || event === 'cancel') && contact ? contact : region?.point
    if (!point || (event === 'down' && region?.disabled)) {
      throw new Error('Invalid wx touch target ' + action + '. Current targets: ' + Array.from(controls.keys()).join(', '))
    }
    if (event === 'down' || event === 'move') contact = point
    const [clientX, clientY] = point
    const finger = {identifier: 7, clientX, clientY, pageX: clientX, pageY: clientY}
    listeners[event]({ changedTouches: [finger], touches: event === 'down' || event === 'move' ? [finger] : [], timeStamp: now })
    if (event === 'up' || event === 'cancel') contact = null
  }
  function game() {
    const raw=storage[key], value=typeof raw==='string'?JSON.parse(raw):raw
    return value?.game
  }
  framesFor(0)
  window.sim = {
    framesFor, game, touch, storage, sounds,
    tap(id) { touch('down', id); touch('up', id) },
    accessible:id=>realApp.accessible(id),
    notice(){
      const b=controls.get('ack-event')
      return {summary:summaryText,lines:paintedLines.slice(),label:b.label,x:b.x,y:b.y,width:b.w,height:b.h}
    },
    scroll(direction=1) {
      const head=controls.get('dismissWorkshop')
      const top=head.y+head.h+72, bottom=info.safeArea.bottom-68, x=info.windowWidth*.46
      const start=[x,direction>0?bottom:top], end=[x,direction>0?top:bottom]
      this.path(start,end)
    },
    path(start,end,cancel=false) {
      touch('down',start)
      for(let i=1;i<=5;i++)touch('move',[start[0]+(end[0]-start[0])*i/5,start[1]+(end[1]-start[1])*i/5])
      touch(cancel?'cancel':'up',end)
    },
    card(action) {
      for(const direction of [1,-1])for(let i=0;i<10;i++){
        const r=controls.get(action)
        if(r&&r.h>=30)return r
        this.scroll(direction)
      }
      throw Error('Missing scrollable card '+action)
    },
    mark: label=>marks.some(m=>m.label===label && m.y>0 && m.y<info.safeArea.bottom-3),
    pull(dy,cancel=false) {
      const start=controls.get('jam-note')?.point
      if(!start)throw Error('No jammed paper')
      this.path(start,[start[0],start[1]+dy],cancel)
    },
    drag(action,axis,back) {
      const r = this.card(action)
      const start = [r.x + r.w*(axis==='x'?.15:.5), r.y + r.h*(axis==='y'?.15:.5)]
      const end = [start[0]+(axis==='x'?r.w*.7:0), start[1]+(axis==='y'?r.h*.7:0)]
      if (Math.hypot(end[0]-start[0],end[1]-start[1])<20) throw Error('Test swipe shorter than drag slop')
      touch('down',start);touch('move',end)
      if(back)touch('move',start)
      touch('up',back?start:end)
    },
    part(group,id) {
      this.tap('workshop');this.tap('group-'+group);return this.card('install-'+id)
    },
    region: id=>controls.get(id),
    closeIfOpen() { if (controls.has('dismissWorkshop')) this.tap('dismissWorkshop') },
    hide() { listeners.hide({}) }, show() { listeners.show({}) },
    pending: () => frames.size, activeAudio: () => voices.size, actions: () => [...controls.keys()],
    canvas: () => ({ width: canvas.width, height: canvas.height })
  }
}

async function main() {
  const options = { headless: true }
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) options.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  const browser = await chromium.launch(options)
  try {
    const open = async (saved, legacyWindowInfo = false) => {
      const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor:2 })
      await p.goto(pathToFileURL(path.join(gameRoot,'game.json')).href)
      assert(p.url().startsWith('file://'))
      await p.evaluate(bootMiniGame, { modules, durations, saved, legacyWindowInfo,key })
      return p
    }
    const page=await open({[key]:{game:new Game().snapshot(),tutorial:completed}})
    assert.deepEqual(await page.evaluate(() => sim.canvas()), {width: 780, height: 1688})
    const out = process.env.GAME_QA_DIR
    if (out) {
      fs.mkdirSync(out,{recursive:true})
      await page.screenshot({path:path.join(out,'wx-initial.png')})
    }
    const top = await page.evaluate(() => {
      const log=sim.region('log'), sound=sim.region('sound')
      sim.tap('log')
      if (!sim.actions().includes('back') || sim.actions().includes('press')) throw Error('Log did not open')
      sim.tap('back');return {log,sound}
    })
    assert(top.log.point[1]<844*.26 && top.log.x+top.log.w<=top.sound.x+1)
    const first = await page.evaluate(() => {
      sim.tap('press'); sim.framesFor(1250)
      return sim.game()
    })
    assert.equal(first.total, 1); assert.equal(first.wallet, 1)
    const wheel = await page.evaluate(() => {
      sim.touch('down','press'); sim.framesFor(11000); sim.touch('up','press')
      const card=sim.part('drive','roller')
      if (card.disabled || !sim.card('install-array').disabled) throw Error('Initial affordability status wrong')
      for (const [axis,back] of [['x',false],['y',false],['x',true]]) {
        sim.drag('install-roller',axis,back)
        if (sim.game().wallet !== 12 || sim.game().purchases.length) throw Error('Swipe purchased an upgrade')
      }
      sim.touch('down','install-roller'); sim.touch('cancel','install-roller')
      if (sim.game().wallet !== 12) throw new Error('Cancelled touch bought a part')
      sim.tap('install-roller')
      const installed=sim.region('install-roller')
      if (!installed?.disabled || !sim.actions().includes('dismissWorkshop')) throw Error('Purchase did not keep catalogue active')
      sim.tap(installed.point);sim.closeIfOpen();return sim.game()
    })
    assert.equal(wheel.total,12); assert.deepEqual(wheel.purchases,['roller']);assert.equal(new Game(wheel).driveId,'roller'); assert.equal(wheel.wallet,0)
    const auto = await page.evaluate(() => {
      sim.touch('down','press'); sim.framesFor(12000); sim.touch('up','press')
      sim.part('feed','feeder'); sim.tap('install-feeder'); sim.closeIfOpen(); return sim.game()
    })
    assert.equal(auto.total,36); assert.equal(new Game(auto).feedId,'feeder'); assert.equal(auto.wallet,0)
    const hidden = await page.evaluate(() => {
      sim.tap('press'); sim.framesFor(2000); sim.hide()
      const before = sim.game()
      sim.framesFor(65000)
      return {before, after:sim.game(), frames:sim.pending(), voices:sim.activeAudio(), storage:sim.storage}
    })
    const atHide = new Game(hidden.before)
    assert.equal(atHide.total,44); assert(atHide.boostRemaining > 0); assert(atHide.cooldown > atHide.boostRemaining)
    assert(atHide.temperature > new Game().temperature); assert.equal(new Game(hidden.after).temperature, atHide.temperature)
    assert.deepEqual(hidden.before,hidden.after); assert.equal(hidden.frames,0); assert.equal(hidden.voices,0)
    const resumed = await page.evaluate(() => {
      sim.show();sim.framesFor(0);sim.framesFor(8000);sim.hide();return sim.game()
    })
    assert.equal(resumed.total,72); assert.equal(new Game(resumed).boostRemaining,0); assert(new Game(resumed).cooldown > 0)
    const coldPage = await open(hidden.storage, true)
    const cold = await coldPage.evaluate(() => {
      sim.hide();const loaded=sim.game();sim.show();sim.framesFor(0);sim.framesFor(28000)
      sim.tap('press');sim.hide();return {loaded,next:sim.game(), sounds:sim.sounds}
    })
    assert.deepEqual(cold.loaded, hidden.before); assert(new Game(cold.next).boostRemaining>0)
    // Seed a later shift using normal game operations, then buy the top cooling
    // unit through the live packaged WeChat touch handler.
    const mature = new Game(null,{seed:12345})
    mature.press(); mature.tick(10000); mature.dismissReceipt()
    mature.press(); mature.tick(15000); mature.release()
    assert(mature.buy('parallel') && mature.buy('feeder')); mature.tick(6)
    assert(mature.throttled); assert.equal(mature.coolingLevel, 0)
    const maturePage = await open({[key]:{...hidden.storage[key], game:mature.snapshot()}})
    const highCandidate = await maturePage.evaluate(() => {
      const candidate = sim.part('drive','splitter')
      sim.closeIfOpen();return candidate
    })
    assert.equal(highCandidate.disabled,false)
    assert.match(highCandidate.label,/过热|降频|散热不足|超过.*散热/)
    if (out) {
      await maturePage.evaluate(() => { sim.tap('workshop'); sim.tap('group-cool') })
      await maturePage.screenshot({path:path.join(out,'wx-cooling-catalogue.png')})
      await maturePage.evaluate(() => sim.closeIfOpen())
    }
    const cooling = await maturePage.evaluate(() => {
      sim.part('cool','cryo'); sim.tap('install-cryo'); sim.closeIfOpen()
      const bought = sim.game()
      sim.framesFor(60000); sim.hide()
      return {bought, rested:sim.game()}
    })
    const fitted = new Game(cooling.bought), recovered = new Game(cooling.rested)
    assert.equal(fitted.coolingId,'cryo'); assert.equal(fitted.wallet,mature.wallet-18000)
    assert.equal(fitted.coolingLevel,5); assert.equal(recovered.throttled,false)
    assert(recovered.temperature < mature.temperature); assert(recovered.total > fitted.total)
    const skills = await maturePage.evaluate(() => {
      sim.show();sim.framesFor(0);sim.tap('skills');sim.card('learn-thermal')
      const before=sim.game()
      sim.drag('learn-thermal','x',true)
      if (sim.game().ranks.thermal !== before.ranks.thermal) throw Error('Swipe allocated a skill')
      sim.tap('learn-thermal');const learned=sim.game()
      if (!sim.actions().includes('learn-thermal') || !sim.actions().includes('respec')) throw Error('Skill card opened another panel')
      sim.tap('respec'); const refunded = sim.game()
      sim.closeIfOpen();return {before,learned,refunded}
    })
    assert.equal(new Game(skills.learned).skillRank('thermal'),1)
    assert.equal(new Game(skills.before).skillPoints-new Game(skills.learned).skillPoints, new Game(skills.before).skillCost('thermal'))
    assert.equal(new Game(skills.refunded).skillRank('thermal'),0)

    const nearReceipt = new Game()
    nearReceipt.press(); nearReceipt.tick(9999.5); nearReceipt.release()
    const receiptPage = await open({[key]:{...hidden.storage[key],game:nearReceipt.snapshot()}})
    const slip = await receiptPage.evaluate(() => {
      sim.framesFor(1250); sim.hide()
      return {game:sim.game(), actions:sim.actions(), store:sim.storage}
    })
    assert.equal(slip.game.total,10000); assert(slip.actions.includes('receipt'))
    const receipt = new Game(slip.game).receipt
    assert.equal(receipt.commission,10000)
    if (out) await receiptPage.screenshot({path:path.join(out,'wx-receipt.png')})
    const resumedSlip = await open(slip.store)
    const reset = await resumedSlip.evaluate(() => {
      sim.tap('receipt'); sim.tap('press'); sim.framesFor(1250); sim.tap('settings')
      sim.tap('restart'); sim.tap('settings'); const kept = sim.game()
      sim.tap('restart'); sim.tap('confirmRestart'); return {kept, fresh:sim.game()}
    })
    assert(reset.kept.total>10000 && reset.kept.receiptDismissed)
    assert.equal(reset.fresh.total,0); assert.equal(reset.fresh.purchases.length,0)
    const jamSeed=new Game(null,{seed:13})
    jamSeed.press();jamSeed.tick(1800);assert(jamSeed.buy('shaft') && jamSeed.buy('feeder'))
    for(let i=0;i<20000&&!jamSeed.jammed;i++)jamSeed.tick(.05)
    assert.equal(jamSeed.jamTotal,3)
    const jamPage=await open({[key]:{game:jamSeed.snapshot(),tutorial:completed}})
    const jammed=await jamPage.evaluate(()=>{
      sim.framesFor(3000)
      for(const id of ['press','workshop','skills','thermal'])if(!sim.region(id)?.disabled)throw Error('Missing jam lock on '+id)
      sim.tap('jam-note');sim.pull(-80);sim.pull(14);sim.pull(86,true)
      const ignored=sim.game();sim.pull(80);return {ignored,once:sim.game(),storage:sim.storage}
    })
    assert.equal(new Game(jammed.ignored).jamRemaining,3);assert.equal(jammed.ignored.total,jamSeed.total)
    assert.equal(jammed.ignored.wallet,jamSeed.wallet);assert.equal(new Game(jammed.once).jamRemaining,2)
    assert.equal(jammed.once.wallet,jamSeed.wallet-10)
    const j2=await open(jammed.storage)
    if(out)await j2.screenshot({path:path.join(out,'wx-jammed-after-restore.png')})
    const ended=await j2.evaluate(()=>{
      sim.pull(80);const twice=sim.game();sim.pull(80);const done=sim.game()
      sim.framesFor(1500);sim.tap('skills');sim.card('learn-separator');sim.tap('learn-separator')
      sim.card('learn-antijam');sim.tap('learn-antijam');return {twice,done,learned:sim.game()}
    })
    assert.equal(new Game(ended.twice).jamRemaining,1);assert.equal(ended.twice.wallet,jamSeed.wallet-20)
    assert.equal(new Game(ended.done).jammed,false);assert.equal(ended.done.wallet,jamSeed.wallet-30)
    assert.equal(new Game(ended.done).damagePenalty,30);assert(ended.learned.total>jamSeed.total)
    assert.equal(new Game(ended.learned).jamChance,28);assert.equal(new Game(ended.learned).jamMaxNotes,7)
    const last=MILESTONES.at(-1).toLocaleString('en-US')
    const awardSwipes=await j2.evaluate(last=>{
      sim.tap('awards')
      if(sim.actions().includes('awards-next'))throw Error('Unexpected award page button')
      for(let i=0;i<=12;i++){
        if(sim.mark(last))return i
        sim.scroll()
      }
      throw Error('Final milestone not reached: '+last)
    },last)
    assert(awardSwipes>0)
    if(out)await j2.screenshot({path:path.join(out,'wx-last-milestone.png')})
    const played = await page.evaluate(() => sim.sounds)
    for (const kind of ['press','feed','note','upgrade','boost','motor']) {
      assert(played.some(n=>n === 'assets/audio/' + kind + '.wav'), 'Missing fallback output '+kind)
    }
    const tutorial = await runTutorial(async saves=>{
      let p=await open(saves)
      return {
        ids:()=>p.evaluate(()=>sim.actions()),tap:id=>p.evaluate(id=>sim.tap(id),id),notice:()=>p.evaluate(()=>sim.notice()),
        hold:(id,t)=>p.evaluate(({id,t})=>{sim.touch('down',id);sim.framesFor(t*1000);sim.touch('up',id)},{id,t}),
        raw:(x,y)=>p.evaluate(pt=>sim.tap(pt),[x,y]),advance:t=>p.evaluate(t=>sim.framesFor(t*1000),t),
        swipeAt:(x,y1,y2)=>p.evaluate(({x,y1,y2})=>sim.path([x,y1],[x,y2]),{x,y1,y2}),
        checkpoint:()=>p.evaluate(k=>{sim.hide();sim.show();sim.framesFor(0);return sim.storage[k]},key),
        slot:k=>p.evaluate(k=>sim.storage[k],k),
        activate:id=>p.evaluate(id=>sim.accessible(id),id),
        keyboardProbe:()=>p.evaluate(()=>sim.accessible('settings')),
        async reload(){const records=await p.evaluate(()=>sim.storage);await p.close();p=await open(records)},
        pull:dy=>p.evaluate(dy=>sim.pull(dy),dy),
        photo:name=>out?p.screenshot({path:path.join(out,'wx-'+name+'.png')}):Promise.resolve(),
        close:()=>p.close()
      }
    },Game,'wechat wx simulation')
    const report = {packageBytes,tutorial,pcmFiles:Object.keys(durations).length,
      first:first.total, wheel:wheel.total, auto:auto.total, hidden:hidden.before.total,
      resumed:resumed.total, coldResume:cold.next.total, temperatureOnHide:atHide.temperature,
      previousBuildExcluded:true,sameBuildResumes:true,jammed:3,damageFeeCents:30,antiJamChance:28,maxJammed:7,lastMilestone:last,awardSwipes,logCentreY:top.log.point[1],dragCancelled:true,oneTapPurchases:true,heatWarning:true,
      cooling:fitted.coolingId, hot:mature.temperature, cooled:recovered.temperature, skillsAndRespec:true,
      receiptTotal:slip.game.total, restoreReceipt:true, restartConfirmed:true, nativeAudioFallback:true, runtime:'Chromium wx API simulation', fileOnly:true, input:'wx touch handlers; coordinates from createApp host.describe'}
    if (out) fs.writeFileSync(path.join(out,'wechat-flow.json'),JSON.stringify(report,null,2))
    console.log(JSON.stringify(report))
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
