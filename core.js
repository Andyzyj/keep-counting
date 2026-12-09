'use strict';

const CLOCK = 96000;
const NOTE = 4 * CLOCK;
const SHIFT = 10000;
// Integer temperature units let two render frame lengths produce the same state.
const DEGREE = 1000 * CLOCK;
const AMBIENT = 28, LIMIT = 80, RECOVER = 64;
const DAMAGE_FEE = 10;
const JAM_CHANCE = [40,28,18,8];
const JAM_LIMIT = [10,7,4,2];

const drives = [
  ['roller', '新搓钞轮', 12, 2, '橡胶轮咬住松散的纸角。'],
  ['motor', '高速电机', 96, 4, '新电机带着滚轮连续转动。'],
  ['twin', '双轮组', 200, 8, '前轮分纸，后轮接力送钞。'],
  ['shaft', '同步传动轴', 600, 16, '一根传动轴带齐两组滚轮。'],
  ['belt', '宽幅传送带', 1600, 32, '宽皮带托住整叠纸，平稳送入滚轮。'],
  ['parallel', '并行点钞头', 4800, 64, '两组点钞头分担同一叠纸。'],
  ['splitter', '分流点钞器', 12800, 128, '分流拨片让多条纸路轮流吃纸。'],
  ['array', '四轨点钞阵列', 38400, 256, '四条独立纸轨同时点数。']
].map(([id, name, cost, rate, desc], i) => ({
  id, name, cost, rate, desc, group: 'drive', tier: i + 1
}));
const feeds = [
  ['feeder','自动进钞器',24,0,'导纸臂接手送钞，腾出手来按加速。'],
  ['aligner','导正进钞器',250,.25,'导向轮把歪斜的纸边推回正中。'],
  ['servo','伺服进钞器',1800,.5,'伺服轮跟随滚筒节奏，逐张补纸。']
].map(([id,name,cost,bonus,desc],i) => ({
  id,name,cost,bonus,desc,group:'feed',tier:i+1
}));
const coolers = [
  ['fins','铝制散热片',220,20,'铝鳍片把机身余热传给空气。'],
  ['fan','涡轮风扇',680,40,'风扇从侧面抽走电机的热风。'],
  ['pipe','双热管风冷',2200,88,'两根热管把转轴的热量引向风口。'],
  ['liquid','循环水冷',6500,170,'冷却液在机头和散热排之间循环。'],
  ['cryo','工业冷水机',18000,320,'独立冷水机持续给整台设备供冷。']
].map(([id,name,cost,capacity,desc],i) => ({
  id,name,cost,capacity,desc,group:'cool',tier:i+1
}));
const PARTS = Object.freeze([...drives,...feeds,...coolers].map(Object.freeze));
const groups = { drive: drives, feed: feeds, cool: coolers };
const partsById = new Map(PARTS.map(p => [p.id,p]));
const SKILLS = Object.freeze([
  ['pulse','脉冲马达','守台时用短时间高转速抢点。',[1,1,3],['主动加速从 2 倍升至 3 倍','加速持续从 8 秒延长至 12 秒','主动加速提高至 4 倍']],
  ['steady','稳速齿轮','放手走纸的常速增幅，与进钞器相加。',[1,1,2],['常速额外 +25%','常速额外 +50%','常速额外 +75%']],
  ['thermal','热交换','提高整套散热装置的持续处理能力。',[1,2,3],['可持续机速 +25%','可持续机速 +50%','可持续机速 +100%']],
  ['relay','快速继电','缩短下一次主动加速的启动间隔。',[1,2,3],['启动间隔降至 27 秒','启动间隔降至 24 秒','启动间隔降至 20 秒']],
  ['purge','瞬时排热','每次成功启动加速时主动排出余热。',[2,2,3],['启动时立降 6°C','启动时立降 12°C','启动时立降 18°C']],
  ['bypass','旁路传动','让降频期间也能多送出一些纸。',[2,2,3],['降频上限提高到散热能力的 87.5%','降频上限提高到散热能力的 100%','降频上限提高到散热能力的 112.5%']],
  ['antijam','防卡校准','降低每次进入过热降频时的卡钞概率。',[1,2,3],['卡钞概率降至 28%','卡钞概率降至 18%','卡钞概率降至 8%']],
  ['separator','薄层分纸','限制同一次故障夹住的纸张数量。',[1,2,2],['每次最多夹 7 张','每次最多夹 4 张','每次最多夹 2 张']]
].map(([id,name,desc,costs,levels]) => Object.freeze({id,name,desc,costs:Object.freeze(costs),levels:Object.freeze(levels)})));
const skillsById = new Map(SKILLS.map(s => [s.id,s]));
const MILESTONES = Object.freeze([100,250,500,1000,1600,2500,4000,6500,10000,15000,22000,32000,45000,
  60000,80000,100000,125000,150000,180000,210000,250000,300000,350000,400000,450000,500000,
  575000,650000,725000,800000,900000,1000000,1150000,1300000,1500000,
  1700000,1900000,2100000,2300000,2500000,2750000,3000000,3250000,3500000,3750000,4000000]);
const LEGACY = ['roller','feeder','motor','twin','shaft','belt','parallel'];
const BOOST_INTERVALS = [30, 27, 24, 20];
const THERMAL_GAIN = [1, 1.25, 1.5, 2];

function normalRate(drive, feed, steadyRank) {
  const multiplier = feed ? 1 + feed.bonus + steadyGain(steadyRank) : 1;
  return (drive?.rate || 1) * multiplier;
}

function capacity(cooler, thermalRank) {
  return (cooler?.capacity || 8) * THERMAL_GAIN[thermalRank];
}

function multiplier(rank) { return rank >= 3 ? 4 : rank ? 3 : 2; }
function duration(rank) { return rank >= 2 ? 12 : 8; }
function steadyGain(rank) { return rank*.25; }
function bypassFraction(rank) { return .75+.125*rank; }
function limitedRate(cap,rank) { return Math.floor(cap*bypassFraction(rank)*4)/4; }
function purgeDegrees(rank) { return 6*rank; }

const TIER_EFFECTS={
  pulse:rank=>({multiplier:multiplier(rank),duration:duration(rank)}),
  steady:rank=>({percent:100*steadyGain(rank)}),
  thermal:rank=>({percent:100*(THERMAL_GAIN[rank]-1)}),
  relay:rank=>({seconds:BOOST_INTERVALS[rank]}),
  purge:rank=>({degrees:purgeDegrees(rank)}),
  bypass:rank=>({percent:100*bypassFraction(rank)}),
  antijam:rank=>({percent:JAM_CHANCE[rank]}),
  separator:rank=>({maxNotes:JAM_LIMIT[rank]})
};

function skillTierEffect(id,rank) {
  const skill=skillsById.get(id);
  if(!skill || !Number.isInteger(rank) || rank<1 || rank>skill.levels.length) return null;
  return Object.freeze(TIER_EFFECTS[id](rank));
}

function thermalTarget(ratio,throttled) {
  const load=ratio*(throttled ? .45 : 1);
  const equilibrium=load<=1?AMBIENT+48*load:LIMIT+Math.min(28,40*(load-1));
  return Math.round(equilibrium*DEGREE);
}
function warmingSlope(ratio) { return Math.round(Math.min(8.5,.65+1.35*ratio)*1000); }
function coolingSlope(ratio,throttled) {
  return Math.round((1.2+.9*Math.max(0,1-ratio)+(throttled?1:0))*1000);
}

function unrestrictedEndHeat(start,speed,cap,ticks) {
  const ratio=speed/cap;
  const target=thermalTarget(ratio,false);
  return start<=target ? Math.min(target,start+warmingSlope(ratio)*ticks)
    : Math.max(target,start-coolingSlope(ratio,false)*ticks);
}

function configuration(drive,feed,cooler,ranks) {
  const baseRate=drive?.rate || 1;
  const usual=normalRate(drive,feed,ranks.steady);
  const cap=capacity(cooler,ranks.thermal);
  const boostMultiplier=multiplier(ranks.pulse);
  const boostDuration=duration(ranks.pulse);
  const boostInterval=BOOST_INTERVALS[ranks.relay];
  const boostRate=feed ? baseRate*boostMultiplier : 0;
  const purge=purgeDegrees(ranks.purge);
  const throttledLimit=limitedRate(cap,ranks.bypass);
  const normalLoad=usual/cap;
  const normalTarget=thermalTarget(normalLoad,false);
  const boostLoad=boostRate/cap;
  const boostTarget=thermalTarget(boostLoad,false);
  const burstRise=warmingSlope(boostLoad)*boostDuration*CLOCK;
  const cooledStart=Math.max(AMBIENT*DEGREE,normalTarget-purge*DEGREE);
  const firstPeak=Math.max(cooledStart,Math.min(boostTarget,cooledStart+burstRise));
  const restTicks=(boostInterval-boostDuration)*CLOCK;
  const cycleGain=burstRise-purge*DEGREE-coolingSlope(normalLoad,false)*restTicks;
  // Examine a machine warmed by ordinary work. During a hot burst its heating
  // slope is constant. Above normal equilibrium each full cycle adds cycleGain
  // until the burst target is reached. Nonpositive gains cannot beat the first
  // warm burst. Temperatures stay in the same integer units as tick().
  const recurringPeak=cycleGain>0 ? boostTarget : firstPeak;
  let risk='safe';
  if(normalTarget>LIMIT*DEGREE)risk='steady';
  else if(feed && boostTarget>LIMIT*DEGREE && recurringPeak>=LIMIT*DEGREE)risk='boost';
  return {
    auto:!!feed,baseRate,normalRate:usual,capacity:cap,boostRate,boostMultiplier,boostDuration,boostInterval,
    purgeDegrees:purge,throttledLimit,throttledRate:Math.min(usual,throttledLimit),
    jamChance:JAM_CHANCE[ranks.antijam],jamMaxNotes:JAM_LIMIT[ranks.separator],
    risk,normalLoad,boostLoad,firstBoostPeak:feed ? firstPeak/DEGREE : null,cycleGain:feed ? cycleGain/DEGREE : 0
  };
}

function improvesHeat(before,after) {
  const severity={safe:0,boost:1,steady:2};
  if(before.risk!==after.risk)return severity[after.risk]<severity[before.risk];
  if(after.normalLoad!==before.normalLoad)return after.normalLoad<before.normalLoad;
  if(!before.auto || !after.auto)return false;
  return after.boostLoad<=before.boostLoad && after.firstBoostPeak<=before.firstBoostPeak &&
    after.cycleGain<=before.cycleGain && (after.boostLoad<before.boostLoad ||
      after.firstBoostPeak<before.firstBoostPeak || after.cycleGain<before.cycleGain);
}

function integer(value, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) ? Math.max(0,Math.min(value,max)) : 0;
}
function secondsOrNull(ticks) { return ticks > 0 ? ticks / CLOCK : null; }
function awards(total) { return MILESTONES.filter(n => n <= total).length; }

function nextRandom(state) {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return state >>> 0;
}

function validSeed(value) { return Number.isInteger(value) && value>0 && value<=0xffffffff; }

function restoredState(raw,seed) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch (_) { raw = null; }
  }
  const saved = raw && [1,2,3].includes(raw.version) ? raw : {};
  const legacy = saved.version === 1, total = integer(saved.total);
  const purchases = [], tiers = {drive:0,feed:0,cool:0};
  let spent = 0;
  const history = legacy ? LEGACY.slice(0,integer(saved.level,7)) : saved.purchases;
  if (Array.isArray(history)) {
    for (const id of history) {
      const p = partsById.get(id);
      if (!p || tiers[p.group] >= p.tier || spent + p.cost > total) continue;
      purchases.push(id);
      tiers[p.group] = p.tier;
      spent += p.cost;
    }
  }
  const ranks = {};
  let allocated = 0;
  for (const skill of SKILLS) {
    let rank = 0;
    const input = legacy ? saved[skill.id] : (saved.ranks || {})[skill.id];
    const limit = integer(input,legacy ? (skill.id === 'pulse' || skill.id === 'steady' ? 2 : 0) : skill.levels.length);
    while (rank < limit && allocated + skill.costs[rank] <= awards(total)) {
      allocated += skill.costs[rank++];
    }
    ranks[skill.id] = rank;
  }
  const elapsedTicks = integer(saved.elapsedTicks);
  // Seed once per new game. Migrating the same older save twice gives the same
  // future outcome, even when it predates the persisted random stream.
  let rngState=saved.rngState;
  if(!validSeed(rngState)){
    if(validSeed(seed))rngState=seed;
    else if(saved.version)rngState=nextRandom((total^elapsedTicks^spent^0x4d186f3b)>>>0) || 1;
    else rngState=1+Math.floor(Math.random()*0xffffffff);
  }
  let lastJam=null;
  if(saved.version===3 && saved.lastJam && saved.lastJam.id>0){
    const record=saved.lastJam;
    const count=integer(record.total,10), id=integer(record.id);
    if(count && id)lastJam={id,total:count,remaining:integer(record.remaining,count)};
  }
  const damagedNotes=Math.max(saved.version===3?integer(saved.damagedNotes,Math.floor(Number.MAX_SAFE_INTEGER/DAMAGE_FEE)):0,
    lastJam?lastJam.total-lastJam.remaining:0);
  const boostTicks = tiers.feed ? integer(saved.boostTicks,12*CLOCK) : 0;
  const cooldownTicks = tiers.feed ? Math.max(boostTicks,integer(saved.cooldownTicks,30*CLOCK)) : 0;
  // Older v2 saves only recorded remaining time. Use the equipped relay unless
  // its interval is shorter than the remaining time. All v1 boosts used 30 s.
  let launchInterval = BOOST_INTERVALS[ranks.relay];
  if (launchInterval * CLOCK < cooldownTicks) {
    launchInterval = 30;
  }
  if (BOOST_INTERVALS.includes(saved.launchInterval) && saved.launchInterval * CLOCK >= cooldownTicks) {
    launchInterval = saved.launchInterval;
  }
  const phaseUnits = integer(saved.phaseUnits,NOTE-1);
  const started = total > 0 || saved.started === true || phaseUnits > 0;
  const fastestBundleTicks = total >= 100 ? integer(saved.fastestBundleTicks,elapsedTicks) : 0;
  const heat = !legacy && Number.isSafeInteger(saved.heatUnits)
    ? Math.max(AMBIENT*DEGREE,integer(saved.heatUnits,110*DEGREE)) : AMBIENT*DEGREE;
  let firstShift = null;
  if (total >= SHIFT) {
    const stored = saved.firstShift || {};
    firstShift = {total:SHIFT,commission:SHIFT,
      elapsed:Number.isFinite(stored.elapsed) && stored.elapsed > 0 ? Math.min(stored.elapsed,elapsedTicks/CLOCK) : elapsedTicks/CLOCK,
      fastestBundle:stored.fastestBundle === null ? null : Number.isFinite(stored.fastestBundle) && stored.fastestBundle > 0 ? stored.fastestBundle : secondsOrNull(fastestBundleTicks)};
    if(Number.isSafeInteger(stored.damagedNotes)){
      firstShift.damagedNotes=integer(stored.damagedNotes,damagedNotes);
      firstShift.damagePenalty=DAMAGE_FEE*firstShift.damagedNotes;
      firstShift.netCommission=SHIFT-firstShift.damagePenalty;
    }
  }
  return {
    version:3,total,elapsedTicks,boostTicks,phaseUnits,started,purchases,tiers,spent,ranks,allocated,
    rngState,lastJam,damagedNotes,pendingJamRoll:!!firstShift && total===SHIFT && !saved.receiptDismissed && saved.pendingJamRoll===true,
    heatUnits:heat, throttled:heat>=LIMIT*DEGREE || (heat>RECOVER*DEGREE && saved.throttled===true),
    fractionalTick:Number.isFinite(saved.fractionalTick) && saved.fractionalTick >= 0 && saved.fractionalTick < 1 ? saved.fractionalTick : 0,
    manualInFlight:!tiers.feed && started && (saved.manualInFlight === true || phaseUnits > 0),
    boostMultiplier:[2,3,4].includes(saved.boostMultiplier) ? saved.boostMultiplier : 2,
    cooldownTicks,launchInterval,
    bundleEndTick:total>=100 ? integer(saved.bundleEndTick,elapsedTicks) : 0,
    lastBundleTicks:total>=100 ? integer(saved.lastBundleTicks,elapsedTicks) : 0,
    thousandBundleTicks:total>=1000 ? integer(saved.thousandBundleTicks,elapsedTicks) : 0,
    fastestBundleTicks,firstShift,
    receiptDismissed:total>SHIFT || (total===SHIFT && saved.receiptDismissed===true)
  };
}

class Game {
  constructor(saved,options={}) {
    this._data = restoredState(saved,options.seed);
    this._held = false;
    this._previews = new Map();
  }
  get state() { return this.snapshot(); }
  get total() { return this._data.total; }
  get wallet() { return this.total-this._data.spent-this.damagePenalty; }
  get damagedNotes() { return this._data.damagedNotes; }
  get damagePenalty() { return this.damagedNotes*DAMAGE_FEE; }
  get debt() { return Math.max(0,-this.wallet); }
  get jamChance() { return JAM_CHANCE[this.skillRank('antijam')]; }
  get jamMaxNotes() { return JAM_LIMIT[this.skillRank('separator')]; }
  get jammed() { return this.jamRemaining>0; }
  get jamRemaining() { return this._data.lastJam?.remaining || 0; }
  get jamTotal() { return this.jammed?this._data.lastJam.total:0; }
  get jam() { return this.jammed?this.lastJam:null; }
  get lastJam() {
    const record=this._data.lastJam;
    if(!record)return null;
    const pulled=record.total-record.remaining;
    return {...record,pulled,penalty:pulled*DAMAGE_FEE,token:record.remaining?record.id+':'+record.remaining:null};
  }
  get auto() { return this.feedLevel>0; }
  get driveId() { return this._part('drive')?.id || null; }
  get feedId() { return this._part('feed')?.id || null; }
  get coolingId() { return this._part('cool')?.id || null; }
  get feedLevel() { return this._data.tiers.feed; }
  get coolingLevel() { return this._data.tiers.cool; }
  get level() {
    const tier = this._data.tiers.drive;
    return Math.min(7,Math.max(this.auto?2:0,tier>1?tier+1:tier));
  }
  get baseRate() { return this._part('drive')?.rate || 1; }
  get normalRate() { return normalRate(this._part('drive'),this._part('feed'),this.steady); }
  get ratedRate() {
    if (this._data.boostTicks) return this.baseRate*this._data.boostMultiplier;
    return this.normalRate;
  }
  get passiveCapacity() {
    return capacity(this._part('cool'),this.skillRank('thermal'));
  }
  get rate() {
    if(this.jammed)return 0;
    if (!this.throttled) return this.ratedRate;
    const cap = limitedRate(this.passiveCapacity,this.skillRank('bypass'));
    return Math.min(cap,this.ratedRate);
  }
  get temperature() { return this._data.heatUnits/DEGREE; }
  get heatLimit() { return LIMIT; }
  get recoveryTemperature() { return RECOVER; }
  get throttled() { return this._data.throttled; }
  get boostMultiplier() { return multiplier(this.pulse); }
  get boostDuration() { return duration(this.pulse); }
  get boostInterval() { return BOOST_INTERVALS[this.skillRank('relay')]; }
  get currentBoostInterval() { return this.cooldown > 0 ? this._data.launchInterval : this.boostInterval; }
  get phase() { return this._data.phaseUnits/NOTE; }
  get running() { return this._data.started && !this.jammed && !this._awaitingReceipt() && (this.auto || this._held || this._data.manualInFlight); }
  get boostRemaining() { return this._data.boostTicks/CLOCK; }
  get cooldown() { return this._data.cooldownTicks/CLOCK; }
  get pulse() { return this.skillRank('pulse'); }
  get steady() { return this.skillRank('steady'); }
  get skillPoints() { return awards(this.total)-this._data.allocated; }
  get elapsed() { return this._data.elapsedTicks/CLOCK; }
  get fastestBundle() { return secondsOrNull(this._data.fastestBundleTicks); }
  get lastBundle() { return secondsOrNull(this._data.lastBundleTicks); }
  get thousandBundle() { return secondsOrNull(this._data.thousandBundleTicks); }
  get milestones() { return MILESTONES.filter(n=>this.total>=n); }
  get nextMilestone() { return MILESTONES.find(n=>n>this.total) || null; }
  get receipt() { return this._awaitingReceipt()?{...this._data.firstShift}:null; }
  _part(group) { return groups[group][this._data.tiers[group]-1]; }
  _awaitingReceipt() { return Boolean(this._data.firstShift && !this._data.receiptDismissed); }

  snapshot() {
    const d=this._data;
    return {...d,level:this.level,wallet:this.wallet,pulse:this.pulse,steady:this.steady,lastJam:d.lastJam?{...d.lastJam}:null,
      purchases:[...d.purchases],tiers:{...d.tiers},ranks:{...d.ranks},firstShift:d.firstShift?{...d.firstShift}:null};
  }
  partStatus(id) {
    const p=partsById.get(id);
    if (!p) return 'unaffordable';
    const tier=this._data.tiers[p.group];
    if (tier===p.tier) return 'installed';
    if (tier>p.tier) return 'superseded';
    return this.wallet>=p.cost?'available':'unaffordable';
  }
  previewCurrent() {
    if(!this._previews.has('current')) {
      const current=configuration(this._part('drive'),this._part('feed'),this._part('cool'),this._data.ranks);
      this._previews.set('current',Object.freeze({...current,improved:false}));
    }
    return this._previews.get('current');
  }
  previewPart(id) {
    const part=partsById.get(id);
    if(!part)return this.previewCurrent();
    if(!this._previews.has(part.id)) {
      const drive=part.group==='drive'?part:this._part('drive');
      const feed=part.group==='feed'?part:this._part('feed');
      const cooler=part.group==='cool'?part:this._part('cool');
      const next=configuration(drive,feed,cooler,this._data.ranks);
      this._previews.set(part.id,Object.freeze({...next,improved:improvesHeat(this.previewCurrent(),next)}));
    }
    return this._previews.get(part.id);
  }
  previewSkill(id) {
    const skill=skillsById.get(id);
    if(!skill)return null;
    if(!this._previews.has(skill.id)) {
      const cost=this.skillCost(id);
      const rank=this.skillRank(id)+(cost?1:0);
      const ranks={...this._data.ranks,[id]:rank};
      const next=configuration(this._part('drive'),this._part('feed'),this._part('cool'),ranks);
      this._previews.set(id,Object.freeze({...next,rank,cost,improved:improvesHeat(this.previewCurrent(),next)}));
    }
    return this._previews.get(id);
  }
  liveBoostRisk(preview) {
    if (!preview?.auto || preview.risk!=='safe' || this.throttled || this.jammed) return null;
    const d=this._data;
    const activeRate=preview.baseRate*d.boostMultiplier;
    if ((!d.boostTicks || activeRate<=preview.capacity) && preview.boostRate<=preview.capacity) return null;
    let heat=d.heatUnits;
    if (d.boostTicks) {
      // A purchased drive changes the live speed, but learning a pulse skill
      // does not change the multiplier or duration frozen at launch.
      heat=unrestrictedEndHeat(heat,activeRate,preview.capacity,d.boostTicks);
      if (heat>=LIMIT*DEGREE) return 'active';
    }
    const rest=d.cooldownTicks-d.boostTicks;
    heat=unrestrictedEndHeat(heat,preview.normalRate,preview.capacity,rest);
    heat=Math.max(AMBIENT*DEGREE,heat-preview.purgeDegrees*DEGREE);
    heat=unrestrictedEndHeat(heat,preview.boostRate,preview.capacity,preview.boostDuration*CLOCK);
    return heat>=LIMIT*DEGREE?'next':null;
  }
  buy(id) {
    // An omitted id retains the original seven-piece progression for old callers.
    if (id===undefined) id=LEGACY.find(key=>['available','unaffordable'].includes(this.partStatus(key)));
    if (this.jammed || this._awaitingReceipt() || this.partStatus(id)!=='available') return false;
    const p=partsById.get(id), d=this._data;
    d.tiers[p.group]=p.tier;
    d.purchases.push(id);
    d.spent+=p.cost;
    this._previews.clear();
    if (p.group==='feed') { this._held=false; d.manualInFlight=false; }
    return true;
  }
  skillRank(id) { return skillsById.has(id)?this._data.ranks[id]:0; }
  skillCost(id) { return skillsById.get(id)?.costs[this.skillRank(id)] || 0; }
  choose(id) {
    const cost=this.skillCost(id);
    if (!cost || this.skillPoints<cost || this.jammed || this._awaitingReceipt()) return false;
    this._data.ranks[id]++;
    this._data.allocated+=cost;
    this._previews.clear();
    return true;
  }
  respec() {
    if (!this._data.allocated || this.jammed || this._awaitingReceipt()) return false;
    for (const skill of SKILLS) this._data.ranks[skill.id]=0;
    this._data.allocated=0;
    this._previews.clear();
    return true;
  }
  press() {
    if (this.jammed || this._awaitingReceipt()) return false;
    const d=this._data;
    if (this.auto) {
      if (d.cooldownTicks>0) return false;
      d.boostTicks=this.boostDuration*CLOCK;
      d.boostMultiplier=this.boostMultiplier;
      d.launchInterval=this.boostInterval;
      d.cooldownTicks=d.launchInterval*CLOCK;
      d.heatUnits=Math.max(AMBIENT*DEGREE,d.heatUnits-purgeDegrees(this.skillRank('purge'))*DEGREE);
      if (d.heatUnits<=RECOVER*DEGREE) d.throttled=false;
    } else {
      if (this._held) return false;
      this._held=true;
      d.manualInFlight=true;
    }
    d.started=true;
    return true;
  }
  release() { const held=this._held; this._held=false; return held; }
  dismissReceipt() {
    if (!this._awaitingReceipt()) return false;
    this._data.receiptDismissed=true;
    if(this._data.pendingJamRoll) {
      this._data.pendingJamRoll=false;
      this._rollJam();
    }
    return true;
  }

  _rollJam() {
    const d=this._data;
    d.rngState=nextRandom(d.rngState);
    if(d.rngState/0x100000000>=this.jamChance/100)return;
    d.rngState=nextRandom(d.rngState);
    const total=1+Math.floor(d.rngState/0x100000000*this.jamMaxNotes);
    d.lastJam={id:(d.lastJam?.id || 0)+1,total,remaining:total};
    d.phaseUnits=0;
    d.manualInFlight=false;
    this._held=false;
  }

  pullJammedNote(token) {
    const jam=this.jam;
    // The token identifies both the incident and its current exposed sheet.
    // A duplicate pointer-up, a cancelled gesture, or an old restored gesture
    // cannot remove a second sheet, even if the next incident has the same size.
    if(!jam || this._awaitingReceipt() || token!==jam.token)return null;
    const d=this._data;
    d.lastJam.remaining--;
    d.damagedNotes++;
    const remaining=d.lastJam.remaining;
    if(!remaining && !this.auto)d.manualInFlight=true;
    return {remaining,cleared:remaining===0,penalty:DAMAGE_FEE,jamPenalty:(jam.pulled+1)*DAMAGE_FEE};
  }

  // A load has a target temperature and finite heating/cooling speed. Split at
  // threshold crossings so a delayed frame cannot bypass throttling or recovery.
  _thermalMotion(speed) {
    const ratio=speed/this.passiveCapacity;
    const target=thermalTarget(ratio,this.throttled);
    const old=this._data.heatUnits;
    if (target===old) return {target,slope:0,boundary:Infinity};
    if (target>old) {
      const slope=warmingSlope(ratio);
      const boundary=!this.throttled && target>LIMIT*DEGREE ? Math.ceil((LIMIT*DEGREE-old)/slope) : Infinity;
      return {target,slope,boundary};
    }
    const slope=-coolingSlope(ratio,this.throttled);
    const boundary=this.throttled && target<=RECOVER*DEGREE ? Math.ceil((old-RECOVER*DEGREE)/-slope) : Infinity;
    return {target,slope,boundary};
  }
  _applyHeat(motion,ticks) {
    const d=this._data, change=motion.slope*ticks;
    if (change>0) d.heatUnits=Math.min(motion.target,d.heatUnits+change);
    if (change<0) d.heatUnits=Math.max(motion.target,d.heatUnits+change);
    if (!d.throttled && motion.target>LIMIT*DEGREE && d.heatUnits>=LIMIT*DEGREE) d.throttled=true;
    if (d.throttled && d.heatUnits<=RECOVER*DEGREE) d.throttled=false;
  }
  _count(ticks,speed) {
    const d=this._data, before=this.total, phase=d.phaseUnits, units=phase+ticks*speed;
    d.total+=Math.floor(units/NOTE);
    d.phaseUnits=units%NOTE;
    const first=(Math.floor(before/100)+1)*100, last=Math.floor(this.total/100)*100;
    if (first>last) return;
    const endAt=n=>d.elapsedTicks+Math.ceil(((n-before)*NOTE-phase)/speed);
    const firstEnd=endAt(first), firstDuration=firstEnd-d.bundleEndTick;
    const lastEnd=endAt(last);
    // Subsequent bundles at a constant speed differ by at most one clock tick.
    const intervals=(last-first)/100;
    const innerFastest=intervals?Math.floor((lastEnd-firstEnd)/intervals):Infinity;
    const best=Math.min(firstDuration,innerFastest);
    d.fastestBundleTicks=d.fastestBundleTicks?Math.min(d.fastestBundleTicks,best):best;
    d.lastBundleTicks=intervals?lastEnd-endAt(last-100):firstDuration;
    d.bundleEndTick=lastEnd;
    if (first<=1000 && last>=1000) d.thousandBundleTicks=first===1000?firstDuration:endAt(1000)-endAt(900);
  }
  tick(dt,checkpoints=null) {
    const d=this._data;
    if (!Number.isFinite(dt) || dt<=0 || !d.started || this._awaitingReceipt()) return false;
    const offered=dt*CLOCK+d.fractionalTick, whole=Math.floor(offered+1e-9);
    if (!Number.isSafeInteger(whole*4096+NOTE) || !Number.isSafeInteger(whole+d.elapsedTicks)) return false;
    d.fractionalTick=Math.max(0,offered-whole);
    let remaining=whole;
    while (remaining>0) {
      const running=this.running, speed=this.rate*4;
      const heat=this._thermalMotion(running?speed/4:0);
      let step=Math.min(remaining,d.boostTicks || Infinity,Math.max(1,heat.boundary));
      if (running) {
        if (!d.firstShift) step=Math.min(step,Math.ceil(((SHIFT-this.total)*NOTE-d.phaseUnits)/speed));
        if (checkpoints?.total>this.total) {
          step=Math.min(step,Math.ceil(((checkpoints.total-this.total)*NOTE-d.phaseUnits)/speed));
        }
        if (!this.auto && !this._held) step=Math.min(step,Math.ceil((NOTE-d.phaseUnits)/speed));
        const before=this.total;
        this._count(step,speed);
        if (!this.auto) {
          if (this.total!==before && !this._held) d.phaseUnits=0;
          d.manualInFlight=this.total===before || d.phaseUnits>0;
        }
      }
      const wasThrottled=d.throttled;
      this._applyHeat(heat,step);
      const enteredThrottle=!wasThrottled && d.throttled;
      d.elapsedTicks+=step;
      d.boostTicks=Math.max(0,d.boostTicks-step);
      d.cooldownTicks=Math.max(0,d.cooldownTicks-step);
      remaining-=step;
      if (this.total===SHIFT && !d.firstShift) {
        d.phaseUnits=0; d.fractionalTick=0; d.manualInFlight=false; this._held=false;
        d.firstShift={total:SHIFT,commission:SHIFT,elapsed:this.elapsed,fastestBundle:this.fastestBundle,
          damagedNotes:this.damagedNotes,damagePenalty:this.damagePenalty,netCommission:SHIFT-this.damagePenalty};
        d.pendingJamRoll=enteredThrottle;
        break;
      }
      if(enteredThrottle)this._rollJam();
      if(checkpoints && (this.total>=checkpoints.total || (enteredThrottle&&checkpoints.throttle) ||
          (this.jammed&&checkpoints.jam))){
        d.fractionalTick=0;
        break;
      }
    }
    return true;
  }
}

module.exports={Game,PARTS,SKILLS,MILESTONES,skillTierEffect};
