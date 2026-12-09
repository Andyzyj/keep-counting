'use strict';

const { PARTS, SKILLS, MILESTONES, skillTierEffect } = require('./core');

const W=390, L=18, R=W-L;
const PAPER='#f8f7f2', WHITE='#fffef9', INK='#191a17', MID='#545550', LINE='#c4c5bb';
const GROUPS=[{id:'drive',name:'动力'},{id:'feed',name:'进钞'},{id:'cool',name:'散热'}];
const money=cents=>'¥'+(cents/100).toFixed(2);
const number=n=>String(Number(n.toFixed(2)));
const count=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
const RATE=' 张/秒';

const STYLES={
  available:{fill:'#252622',border:'#252622',main:WHITE,sub:'#e9e9e1',icon:'install',label:'安装'},
  installed:{fill:'#c4c6ba',border:'#85877b',main:INK,sub:'#3b3d35',icon:'check',label:'已安装'},
  superseded:{fill:'#e8e8e2',border:'#c2c3b7',main:'#55574e',sub:'#64665c',icon:'downshift',label:'已替代'},
  unaffordable:{fill:WHITE,border:LINE,main:INK,sub:MID,icon:'lock',label:'未购'},
};

function box(ui,x,y,w,h,fill,border){
  ui.rect(x,y,w,h,border);
  ui.rect(x+1,y+1,w-2,h-2,fill);
}

function button(ui,id,icon,label,x,y,w,h,disabled=false){
  const fg=disabled?'#93958b':INK;
  box(ui,x,y,w,h,disabled?'#edede6':WHITE,disabled?LINE:INK);
  const size=16;
  const left=x+(w-size-6-ui.width(label,14))/2;
  ui.icon(icon,left,y+(h-size)/2,size,fg);
  ui.txt(label,left+size+6,y+h/2,14,{weight:700,color:fg});
  ui.region(id,label,x,y,w,h,disabled);
}

function header(ui,g,skill,awards,y){
  if(awards){
    ui.icon('left',L,y+14,22,INK);
    ui.txt('点数里程',L+29,y+25,20,{weight:800});
    ui.region('list','返回技能列表',L-5,y,140,49);
  }else{
    ui.icon(skill?'skill':'drive',L,y+14,23,INK);
    ui.txt(skill?'技能':'设备改装',L+32,y+25,21,{weight:800});
  }
  const value=skill?g.skillPoints+' 点':money(g.wallet);
  const right=R-48;
  const valueWidth=skill?ui.width(value,16):Math.max(ui.width(value,16),value.length*9.8);
  ui.icon(skill?'points':'wallet',right-valueWidth-27,y+16,18,INK);
  ui.txt(value,right,y+25,16,{align:'right',weight:740,mono:!skill});
  ui.icon('close',R-23,y+14,21,INK);
  ui.region('dismissWorkshop','关闭面板',R-37,y,48,49);
  ui.line(L,y+50,R,y+50,INK);
}

function tabs(ui,group,y){
  const w=(R-L)/GROUPS.length;
  GROUPS.forEach((item,i)=>{
    const x=L+i*w,active=item.id===group;
    const fg=active?WHITE:INK;
    box(ui,x,y,w,37,active?INK:WHITE,active?INK:LINE);
    ui.icon(item.id,x+w/2-29,y+9,19,fg);
    ui.txt(item.name,x+w/2-3,y+19,15,{weight:700,color:fg});
    ui.region('group-'+item.id,item.name+'路线'+(active?'，当前分类':''),x,y-3,w,43);
  });
}

function milestoneLink(ui,g,y){
  const next=g.nextMilestone;
  box(ui,L,y,R-L,37,WHITE,LINE);
  ui.icon('points',L+9,y+9,18,INK);
  ui.txt(next?'下一点奖励':'里程奖励已领完',L+34,y+19,14,{weight:680});
  if(next)ui.txt(count(next)+' 张',R-40,y+19,14,{align:'right',mono:true,weight:700});
  ui.icon('right',R-24,y+10,16,INK);
  ui.region('awards','查看全部里程'+(next?'，下一点奖励在 '+count(next)+' 张':''),L,y-2,R-L,41);
}

function change(label,from,to,unit){
  const a=number(from), b=number(to);
  return label+' '+(a===b?b:a+'→'+b)+unit;
}

function partEffect(part,current,after,status){
  // Discontinued equipment is labelled with its own spec, not a downgrade offer.
  const compare=status==='available'||status==='unaffordable';
  const base=compare?current:after;
  if(part.group==='drive')return change('常速',base.normalRate,after.normalRate,RATE);
  if(part.group==='cool')return change('散热',base.capacity,after.capacity,RATE);
  if(!part.bonus)return '自动进钞 · 开启主动加速';
  return (current.auto?'':'自动进钞 · ')+change('常速',base.normalRate,after.normalRate,RATE);
}

function metricChange(id,current,after) {
  if(id==='steady')return change('常速',current.normalRate,after.normalRate,RATE);
  if(id==='thermal')return change('散热',current.capacity,after.capacity,RATE);
  if(id==='bypass')return change('降频上限',current.throttledLimit,after.throttledLimit,RATE);
  if(id==='antijam')return change('新降频的卡钞率',current.jamChance,after.jamChance,'%');
  if(id==='separator')return change('新故障最多卡钞',current.jamMaxNotes,after.jamMaxNotes,' 张');
  return '';
}

function riskNote(g,after,candidate) {
  if(after.risk==='steady'){
    return '常速'+(after.improved?'仍':'')+'会过热 · 降至 '+number(after.throttledRate)+RATE;
  }
  if(after.risk==='boost'){
    const limit=Math.min(after.boostRate,after.throttledLimit);
    return '反复加速'+(after.improved?'仍':'')+'会过热 · 降至 '+number(limit)+RATE;
  }
  if(candidate){
    const risk=g.liveBoostRisk(after);
    if(risk==='active')return '本轮加速会过热';
    if(risk==='next')return '下轮立即加速会过热';
  }
  return '';
}

function partCard(ui,g,current,item,y,h) {
  const after=g.previewPart(item.id),status=g.partStatus(item.id),style=STYLES[status];
  const canInstall=status==='available',canCompare=canInstall||status==='unaffordable';
  const statusText=status==='unaffordable'?'差 '+money(item.cost-g.wallet):style.label;
  const effect=partEffect(item,current,after,status);
  const risk=status==='superseded'?'':riskNote(g,after,canCompare);
  const titleY=y+(risk?16:h/2-10),effectY=titleY+21;
  box(ui,L,y,R-L,h,style.fill,style.border);
  const size=risk?33:38,iconY=risk?y+7:y+(h-size)/2;
  ui.icon(item.id,L+10,iconY,size,style.main);
  ui.txt(item.name,L+56,titleY,16,{weight:780,color:style.main});
  ui.txt(money(item.cost),R-11,titleY,15,{align:'right',mono:true,weight:740,color:style.main});
  ui.txt(effect,L+56,effectY,13.5,{weight:630,color:style.sub});
  const statusWidth=ui.width(statusText,12.6);
  ui.icon(style.icon,R-11-statusWidth-18,effectY-7,14,style.sub);
  ui.txt(statusText,R-11,effectY,12.6,{align:'right',weight:680,color:style.sub});
  if(risk){
    const ry=y+h-14;
    ui.line(L+10,ry-12,R-10,ry-12,status==='available'?'#5b5d53':LINE,.65);
    ui.icon('warning',L+12,ry-7,14,style.main);
    ui.txt(risk,L+33,ry,13,{weight:660,color:style.main});
  }
  const aria=[item.name,money(item.cost),statusText,effect];
  if(risk)aria.push(risk);
  ui.region('install-'+item.id,aria.join('，'),L,y,R-L,h,!canInstall);
}

const SKILL_METRICS={
  pulse:'倍率 / 时长',steady:'自动常速',thermal:'散热能力',
  relay:'加速间隔',purge:'加速时降温',bypass:'降频上限',
  antijam:'降频时卡钞率',separator:'每次最多卡钞'
};
const REQUIRES_FEED=new Set(['pulse','steady','relay','purge']);

// Format the actual mechanical tier values once, alongside the core catalogue.
function tierText(id,rank) {
  const effect=skillTierEffect(id,rank);
  if(id==='pulse')return effect.multiplier+'× / '+effect.duration+'秒';
  if(id==='relay')return effect.seconds+' 秒';
  if(id==='purge')return '−'+effect.degrees+'°C';
  if(id==='antijam')return effect.percent+'%';
  if(id==='separator')return '≤ '+effect.maxNotes+' 张';
  return (id==='bypass'?'':'+')+effect.percent+'%';
}
const TIER_TEXT=new Map(SKILLS.map(item=>[
  item.id,item.levels.map((_,i)=>tierText(item.id,i+1))
]));

function tierStrip(ui,item,rank,style,y) {
  const values=TIER_TEXT.get(item.id), x=L+9,w=(R-L-18-2*4)/3;
  const reverse=style===STYLES.available;
  values.forEach((value,i)=>{
    const learned=i<rank,next=i===rank,xx=x+i*(w+4);
    const fill=next?(reverse?'#fbfaf6':'#dbdcd2'):(reverse?'#3a3b35':learned?'#c5c7bc':'#edede6');
    const fg=reverse&&!next?WHITE:INK;
    const border=next?(reverse?'#fbfaf6':'#73766a'):(reverse?'#5d5e56':'#c6c7bd');
    box(ui,xx,y,w,39,fill,border);
    let tx=xx+6;
    if(learned){ui.icon('check',tx,y+4,10,fg);tx+=12;}
    ui.txt((i+1)+' 级',tx,y+10,12.3,{weight:700,color:fg});
    ui.txt(item.costs[i]+' 点',xx+w-6,y+10,12.5,{align:'right',weight:650,color:fg});
    ui.txt(value,xx+w/2,y+27.5,15,{align:'center',weight:750,color:fg});
  });
}

function skillCard(ui,g,current,item,y,h) {
  const rank=g.skillRank(item.id),full=rank>=item.levels.length;
  const cost=g.skillCost(item.id),after=g.previewSkill(item.id);
  const status=full?'installed':g.skillPoints>=cost?'available':'unaffordable';
  const style=STYLES[status];
  const action=full?'已学满':status==='available'?'学 '+(rank+1)+' 级':'差 '+(cost-g.skillPoints)+' 点';
  const needsFeed=!after.auto&&REQUIRES_FEED.has(item.id);
  const risk=riskNote(g,after,!full);
  // Reserve one line for operational consequences. Safe, lookup-only cards
  // keep it empty unless a numerical change or a missing feeder is relevant.
  let note=risk, symbol=risk?'warning':'info';
  if(needsFeed)note=(risk?risk+' · ':'')+'需自动进钞器';
  else if(!risk && !full) {
    note=metricChange(item.id,current,after);
    symbol=item.id==='thermal'?'capacity':item.id==='steady'?'speed':item.id==='bypass'?'downshift':item.id;
  }
  const top=note?y+15:y+(h-66)/2+10;
  box(ui,L,y,R-L,h,style.fill,style.border);
  ui.icon(item.id,L+9,top-10,21,style.main);
  ui.txt(item.name,L+36,top,15.5,{weight:790,color:style.main});
  ui.txt(SKILL_METRICS[item.id],L+47+ui.width(item.name,15.5),top,12.8,{weight:580,color:style.sub});
  const sw=ui.width(action,12.8);
  ui.icon(full?'check':status==='available'?'points':'lock',R-sw-26,top-7,14,style.main);
  ui.txt(action,R-9,top,12.8,{align:'right',weight:700,color:style.main});
  tierStrip(ui,item,rank,style,top+15);
  if(note){
    ui.icon(symbol,L+10,y+h-21,14,style.sub);
    ui.txt(note,L+31,y+h-14,12.9,{weight:risk?680:550,color:style.sub});
  }
  const tiers=item.levels.map((level,i)=>(i+1)+' 级，'+level+'，'+item.costs[i]+' 点'+(i<rank?'，已学习':'')).join('。');
  const aria=item.name+'，已学习 '+rank+' / '+item.levels.length+' 级，'+action+'。'+tiers+(note?'。'+note:'');
  ui.region('learn-'+item.id,aria,L,y,R-L,h,status!=='available');
}

// The host owns gestures. The same viewport clips both the artwork and the
// public hit regions, so a partly visible card cannot intercept fixed controls.
function scrollList(ui,state,top,bottom,contentHeight,draw) {
  const height=Math.max(0,bottom-top);
  const max=Math.max(0,contentHeight-height);
  const scroll=Math.max(0,Math.min(max,Number(state.scroll)||0));
  state.scroll=scroll; state.scrollMax=max;
  state.scrollTop=top; state.scrollBottom=bottom;
  if(!height)return;
  const listUi=Object.create(ui);
  listUi.region=(id,label,x,y,w,h,disabled=false)=>{
    const y1=Math.max(top,y), y2=Math.min(bottom,y+h);
    if(y2>y1)ui.region(id,label,x,y1,w,y2-y1,disabled);
  };
  ui.clip(0,top,W,height,()=>draw(listUi,top-scroll));
  if(max>0){
    const trackH=height-4;
    const thumbH=Math.min(trackH,Math.max(24,trackH*height/contentHeight));
    const thumbY=top+2+(trackH-thumbH)*scroll/max;
    ui.rect(W-9,top+2,2,trackH,'#d0d1c8');
    ui.rect(W-10,thumbY,4,thumbH,'#77796d');
  }
}

function catalogue(ui,g,state,y,end) {
  const skill=state.tab==='skills';
  const items=skill?SKILLS:PARTS.filter(p=>p.group===state.group);
  if(skill)milestoneLink(ui,g,y+60);else tabs(ui,state.group,y+60);
  const top=y+106, bottom=end-(skill?61:11);
  const height=skill?106:80, gap=6, stride=height+gap;
  const current=g.previewCurrent();
  scrollList(ui,state,top,bottom,items.length*stride-gap,(listUi,origin)=>{
    items.forEach((item,i)=>{
      const yy=origin+i*stride;
      if(yy+height<=top||yy>=bottom)return;
      if(skill)skillCard(listUi,g,current,item,yy,height);
      else partCard(listUi,g,current,item,yy,height);
    });
  });
  if(skill){
    const spent=SKILLS.reduce((total,item)=>{
      const rank=g.skillRank(item.id);
      return total+item.costs.slice(0,rank).reduce((sum,n)=>sum+n,0);
    },0);
    button(ui,'respec','reset',spent?'返还 '+spent+' 点':'返还点数',L,end-49,R-L,39,!spent);
  }
}

function awardMap(ui,g,state,y,end) {
  const next=g.nextMilestone;
  ui.txt('累计张数',L,y+76,15,{weight:700});
  ui.txt('每站 +1 点',R,y+76,14,{align:'right',color:MID});
  const gap=7,cols=3,cw=(R-L-(cols-1)*gap)/cols;
  const ch=58,stride=ch+gap,top=y+95,bottom=end-12;
  const rows=Math.ceil(MILESTONES.length/cols);
  scrollList(ui,state,top,bottom,rows*stride-gap,(listUi,origin)=>{
    MILESTONES.forEach((n,i)=>{
      const row=origin+Math.floor(i/cols)*stride;
      if(row+ch<=top||row>=bottom)return;
      const x=L+i%cols*(cw+gap),got=g.total>=n,current=n===next;
      box(listUi,x,row,cw,ch,got?INK:WHITE,got||current?INK:LINE);
      const color=got?WHITE:INK;
      listUi.icon(got?'check':current?'points':'note',x+cw/2-8,row+10,16,color);
      listUi.txt(count(n),x+cw/2,row+40,14,{align:'center',weight:720,mono:true,color});
      if(current)listUi.rect(x+1,row+ch-4,cw-2,3,INK);
    });
  });
}

function drawWorkshop(ui,g,state,bounds){
  const end=bounds.h-bounds.bottom;
  const height=Math.min(state.awardsOpen?491:618,end-bounds.top-5);
  const y=end-height,skill=state.tab==='skills';
  ui.rect(0,0,W,bounds.h,'rgba(19,20,16,.56)');
  if(y>0)ui.region('back','关闭面板并回到柜台',0,0,W,y);
  ui.rect(0,y,W,bounds.h-y,PAPER);ui.rect(0,y,W,2,INK);
  header(ui,g,skill,state.awardsOpen,y);
  if(state.awardsOpen)awardMap(ui,g,state,y,end);
  else catalogue(ui,g,state,y,end);
}

module.exports={drawWorkshop};
