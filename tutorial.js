'use strict';

const {PARTS,SKILLS,MILESTONES}=require('./core');

const FIRST_PART=PARTS.find(p=>p.id==='roller');
const COOLERS=PARTS.filter(p=>p.group==='cool');
const GEAR_STEPS=['waiting','open','pick','return','try','done'];
const SKILL_STEPS=['waiting','open','pick','done'];
const HEAT_STEPS=['waiting','open','inspect','done'];

const HOME=Object.freeze({menu:'',group:null});
const DRIVE=Object.freeze({menu:'workshop',group:'drive'});
const SKILL_LIST=Object.freeze({menu:'skills',group:null});
const COOLING=Object.freeze({menu:'workshop',group:'cool'});
const VIEWS={
  start:HOME,gearOpen:HOME,gearPick:DRIVE,gearReturn:DRIVE,gearTry:HOME,
  skillOpen:HOME,skillPick:SKILL_LIST,heatNotice:HOME,jamNotice:HOME,
  heatOpen:HOME,heatInspect:COOLING,jamPull:HOME
};
const TARGETS={
  start:['press'],gearOpen:['workshop'],gearPick:['install-roller','dismissWorkshop'],
  gearReturn:['dismissWorkshop'],gearTry:['press'],skillOpen:['skills'],
  heatNotice:['ack-event'],jamNotice:['ack-event'],heatOpen:['thermal'],jamPull:['jam-note']
};
for(const ids of Object.values(TARGETS))Object.freeze(ids);
const NONE=Object.freeze([]);

function affordableSkills(g) {
  return SKILLS.filter(s=>{
    const cost=g.skillCost(s.id);
    return cost>0 && cost<=g.skillPoints;
  });
}
function hasEquipment(g) {return !!g.driveId || g.auto || g.coolingLevel>0;}

// Owns onboarding checkpoints only. The host performs genuine game/menu actions,
// reports success, and persists this snapshot together with the game's snapshot.
class Tutorial {
  constructor(saved) {
    const s=saved && saved.version===1 ? saved : {};
    this._data={
      version:1,startDone:s.startDone===true,
      gear:GEAR_STEPS.includes(s.gear)?s.gear:'waiting',
      skill:SKILL_STEPS.includes(s.skill)?s.skill:'waiting',
      heat:HEAT_STEPS.includes(s.heat)?s.heat:'waiting',
      jamDone:s.jamDone===true,
      heatNoticeSeen:s.heat==='done' || s.heatNoticeSeen===true,
      jamNoticeSeen:s.jamDone===true || s.jamNoticeSeen===true
    };
    this._revision=0;
    this._stage=null;
    this._targets=NONE;
  }

  get stage() {return this._stage;}
  get paused() {return this._stage!==null;}
  get view() {return VIEWS[this.stage]||null;}
  get allowScroll() {return !this.stage || this.stage==='skillPick' || this.stage==='heatInspect';}
  snapshot() {return {...this._data};}
  targets() {return this._targets;}
  allows(id) {return !this.stage || this._targets.includes(id);}

  _set(key,value) {
    if(this._data[key]!==value) {
      this._data[key]=value;
      this._revision++;
    }
  }

  // If a receipt or jam interrupts a panel, its per-lesson step is kept. The
  // returned view lets a freshly opened app reconstruct the right panel too.
  sync(g,context) {
    const rev=this._revision, previous=this._stage, d=this._data;
    if(!d.startDone && (g.total>0 || g.running || g.phase>0 || g.elapsed>0))this._set('startDone',true);
    if(!d.jamDone && g.damagedNotes>0) {
      // A legacy/missing guide snapshot can accompany an already repaired jam.
      this._set('jamDone',true);
      this._set('jamNoticeSeen',true);
    }

    if(d.gear!=='done') {
      if(d.gear==='pick' && g.driveId==='roller' && !g.auto)this._set('gear','return');
      if(hasEquipment(g) && !(['return','try'].includes(d.gear) && g.driveId==='roller' && !g.auto)) {
        this._set('gear','done');
      } else if(!hasEquipment(g)) {
        // A partial/inconsistent saved step must never require an impossible buy.
        if(g.wallet<FIRST_PART.cost)this._set('gear','waiting');
        else if(['waiting','return','try'].includes(d.gear))this._set('gear','open');
      }
    }
    if(d.skill!=='done' && g.total>=MILESTONES[0]) {
      if(SKILLS.some(s=>g.skillRank(s.id)>0))this._set('skill','done');
      else if(d.skill==='waiting' && g.skillPoints>0 && affordableSkills(g).length)this._set('skill','open');
    }
    // Even a fitted cooler can be outgrown by a faster motor. Ownership does not
    // acknowledge a heat event that the operator has never dealt with before.
    if(d.heat==='waiting' && (g.throttled || g.jammed || g.lastJam))this._set('heat','open');

    // A player may have browsed to the right page before the foreground engine
    // reaches a checkpoint. Retain that page and highlight the actual decision.
    if(context?.menu==='skills' && d.skill==='open')this._set('skill','pick');
    if(context?.menu==='workshop') {
      if(d.gear==='open' && context.group==='drive')this._set('gear','pick');
      if(d.heat==='open' && context.group==='cool')this._set('heat','inspect');
    }

    let stage=null;
    if(!g.receipt) {
      if(!d.heatNoticeSeen && (d.heat==='open' || d.heat==='inspect'))stage='heatNotice';
      else if(g.jammed && !d.jamNoticeSeen)stage='jamNotice';
      else if(g.jammed)stage=d.jamDone?null:'jamPull';
      else if(d.heat==='open')stage='heatOpen';
      else if(d.heat==='inspect')stage='heatInspect';
      else if(!d.startDone)stage='start';
      else if(d.gear==='open')stage='gearOpen';
      else if(d.gear==='pick')stage='gearPick';
      else if(d.gear==='return')stage='gearReturn';
      else if(d.gear==='try')stage='gearTry';
      else if(d.skill==='open')stage='skillOpen';
      else if(d.skill==='pick')stage='skillPick';
    }
    this._stage=stage;
    if(stage==='skillPick')this._targets=Object.freeze([...affordableSkills(g).map(s=>'learn-'+s.id),'dismissWorkshop']);
    else if(stage==='heatInspect')this._targets=Object.freeze([...COOLERS.filter(p=>g.partStatus(p.id)==='available').map(p=>'install-'+p.id),'dismissWorkshop']);
    else this._targets=TARGETS[stage]||NONE;
    return rev!==this._revision || previous!==stage;
  }

  // Capture the allowed ids before synchronizing: after a legitimate purchase
  // the old item is installed and after learning a skill its next cost may rise.
  accept(id,g,success=true) {
    if(!success || !this.allows(id))return false;
    const rev=this._revision, previous=this._stage;
    switch(previous) {
        case 'start': this._set('startDone',true); break;
        case 'gearOpen': this._set('gear','pick'); break;
        case 'gearPick': this._set('gear',id==='install-roller'?'return':'done'); break;
        case 'gearReturn': this._set('gear','try'); break;
        case 'gearTry': this._set('gear','done'); break;
        case 'skillOpen': this._set('skill','pick'); break;
        case 'skillPick': this._set('skill','done'); break;
        case 'heatNotice': this._set('heatNoticeSeen',true); break;
        case 'jamNotice': this._set('jamNoticeSeen',true); break;
        case 'heatOpen': this._set('heat','inspect'); break;
        case 'heatInspect': this._set('heat','done'); break;
        case 'jamPull': this._set('jamDone',true); break;
    }
    let context;
    if(id==='workshop')context=DRIVE;
    if(id==='skills')context=SKILL_LIST;
    if(id==='thermal')context=COOLING;
    const changed=this.sync(g,context);
    return changed || rev!==this._revision || previous!==this.stage;
  }

  // The foreground engine can split a long frame exactly where a lesson first
  // becomes actionable. An already latched heat event is retained through a jam.
  checkpoints(g) {
    if(this.paused || g.receipt || g.jammed)return null;
    const d=this._data;
    let total=Infinity;
    if(d.gear==='waiting' && !hasEquipment(g) && g.wallet<FIRST_PART.cost)
      total=g.total+FIRST_PART.cost-g.wallet;
    if(d.skill==='waiting') {
      if(g.total<MILESTONES[0])total=Math.min(total,MILESTONES[0]);
      else if(!affordableSkills(g).length) {
        const prices=SKILLS.map(s=>g.skillCost(s.id)).filter(n=>n>0);
        const needed=Math.max(1,Math.min(...prices)-g.skillPoints);
        const target=MILESTONES.filter(n=>n>g.total)[needed-1];
        if(target)total=Math.min(total,target);
      }
    }
    const throttle=d.heat==='waiting',jam=!d.jamDone;
    if(!Number.isFinite(total) && !throttle && !jam)return null;
    return Number.isFinite(total)?{total,throttle,jam}:{throttle,jam};
  }
}

module.exports={Tutorial};
