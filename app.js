'use strict';

const { Game, PARTS, MILESTONES } = require('./core');
const { drawWorkshop } = require('./workshop');
const { drawScene } = require('./scene');
const { createSound } = require('./sound');
const { drawIcon } = require('./icons');
const { Tutorial } = require('./tutorial');
const { drawTutorial } = require('./tutorial-view');

const W = 390;
const SAVE_KEY = 'counter.firstshift.v0.8';
const PULL_DISTANCE = 56;
const PAPER = '#f8f7f2', INK = '#191a17', MID = '#565851', RULE = '#c8c8bf', WHITE = '#fffef9';
const SANS = '"PingFang SC","Microsoft YaHei",Arial,sans-serif';
const MONO = '"SFMono-Regular",Menlo,Consolas,"Courier New",monospace';
const money = cents => (cents / 100).toFixed(2);
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const clock = n => String(Math.floor(n/60)).padStart(2,'0') + ':' + String(Math.floor(n%60)).padStart(2,'0');
const GUIDE_TEXT={
  start:'按住点钞，每张赚 ¥0.01',gearOpen:'攒够 ¥0.12，点设备',
  gearPick:'装搓钞轮提速，或点 × 攒钱',gearReturn:'机速翻倍，点 × 回柜台',
  gearTry:'按住，听听现在的速度',skillOpen:'获得技能点，点技能',
  skillPick:'滑动选技能，或点 × 存点',heatOpen:'过热降速，点这里看散热',
  jamPull:'向下拽出，每张扣 ¥0.10'
};

function createApp(host) {
  const canvas = host.canvas, ctx = canvas.getContext('2d');
  let stored = {};
  try { stored = host.load() || {}; } catch (_) {}
  let g = new Game(stored.game);
  let tutorial=new Tutorial(stored.tutorial);
  const preferences = { sound: stored.sound !== false, haptics: stored.haptics !== false };
  const sound = createSound(host.platform);
  sound.setEnabled(preferences.sound);
  sound.setHaptics(preferences.haptics);
  let h=800, top=0, bottom=0, scale=1, touch=null, menu='', regions=[];
  const shop={tab:'workshop',group:'drive',scroll:0,scrollMax:0,scrollTop:0,scrollBottom:0,awardsOpen:false};
  let glide=0, pullDistance=0;
  let archived=null;
  let time=0, previous=null, paused=false, ticket=0, lastSave=0, lastFeed=-10, lastPaper=-10;
  let impact=0, bundle=0, toast=null, status='', a11yKey='', held=false;
  let guideTime=0,lastGuidePaint=0,heatDemoOffset=0;

  function save() { try { host.save({...preferences,game:g.snapshot(),tutorial:tutorial.snapshot()}); } catch (_) {} }
  function updateTutorial(action=null,success=true){
    const before=tutorial.stage;
    const changed=action?tutorial.accept(action,g,success):tutorial.sync(g,{menu,group:shop.group});
    if(before!==tutorial.stage){
      // Keep the chassis in its last pose when the explanation closes.
      // Only the visual clock includes the time spent reading.
      if(before==='heatNotice'&&!g.jammed)heatDemoOffset+=guideTime;
      guideTime=0;lastGuidePaint=0;glide=0;previous=null;
      if(tutorial.paused){
        g.release();held=false;touch=null;pullDistance=0;shop.scroll=0;
        sound.tick({running:false});toast=null;
      }
    }
    const view=tutorial.view;
    if(view&&(menu!==view.menu||shop.awardsOpen||
        (view.group&&shop.group!==view.group))){
      menu=view.menu;shop.tab=menu;shop.group=view.group||'drive';
      shop.scroll=0;shop.awardsOpen=false;glide=0;
    }
    if(changed)save();
  }
  function announce(symbol, value, seconds=1.5,position='scene') { toast={symbol,value,until:time+seconds,position}; }
  function txt(str,x,y,size,options={}) {
    ctx.font=(options.weight||500)+' '+size+'px '+(options.mono?MONO:SANS);
    ctx.fillStyle=options.color||INK;ctx.textAlign=options.align||'left';ctx.textBaseline='middle';
    ctx.fillText(String(str),x,y);
  }
  function rect(x,y,w,ht,color) {ctx.fillStyle=color;ctx.fillRect(x,y,w,ht);}
  function clip(x,y,w,ht,draw){
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,ht);ctx.clip();
    try {draw();} finally {ctx.restore();}
  }
  function line(x1,y1,x2,y2,color=RULE,lw=1) {ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke();}
  function poly(points,fill,stroke,lw=1) {
    ctx.beginPath();ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function icon(kind,x,y,size=20,color=INK) {
    drawIcon(ctx,kind,x,y,size,color);
  }
  function region(id,label,x,y,w,ht,disabled=false) {regions.push({id,label,x,y,w,h:ht,disabled});}
  function dotted(x1,x2,y) {for(let xx=x1;xx<x2;xx+=6)rect(xx,y,3,1,'#a3a49b');}
  function hit(x,y){return [...regions].reverse().find(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);}
  function size() {
    const s=host.metrics();
    const dpr=Math.min(s.dpr||1,3);
    canvas.width=Math.max(1,Math.round(s.width*dpr));canvas.height=Math.max(1,Math.round(s.height*dpr));
    scale=s.width/W;h=s.height/scale;top=(s.top||0)/scale;bottom=(s.bottom||0)/scale;
    paint();
  }
  function screen() {
    const small=h-top-bottom<680;
    const header=top+(small?13:19), m=20;
    const shiftDone=g.total>=10000,nextTarget=shiftDone?g.nextMilestone:10000;
    const lastTarget=shiftDone?(MILESTONES.filter(n=>n<=g.total).pop()||10000):0;
    const pct=nextTarget?(g.total-lastTarget)/(nextTarget-lastTarget):1;
    const tally=num(g.total),trackRight=259;
    txt(tally,m,header+6,18,{mono:true,weight:700});
    const tallyWidth=ctx.measureText(tally).width;
    if(nextTarget)txt('/ '+num(nextTarget),m+tallyWidth+7,header+7,13,{mono:true,color:MID});
    icon('right',trackRight-12,header+1,12,MID);
    rect(m,header+22,trackRight-m,4,'#d5d6cc');
    rect(m,header+22,(trackRight-m)*pct,4,INK);
    region('log','查看柜台记录，累计 '+tally+' 张'+(nextTarget?'，目标 '+num(nextTarget)+' 张':''),m-4,header-8,trackRight-m+10,44);
    icon(preferences.sound?'sound':'quiet',293,header+5,20);
    icon('settings',346,header+5,20);
    region('sound',preferences.sound?'关闭声音':'打开声音',278,header-5,48,44);
    region('settings','设置',332,header-5,48,44);
    const ledger=header+(small?54:63);
    txt('¥',m,ledger+6,22,{mono:true,weight:650});
    txt(money(g.wallet),m+23,ledger+4,g.wallet>=1000000?32:39,{mono:true,weight:700});
    const rateText=String(g.jammed?0:Number(g.rate.toFixed(2)));
    ctx.font='700 26px '+MONO;
    const rateWidth=ctx.measureText(rateText).width;
    const rateRight=W-m-37;
    icon('speed',rateRight-rateWidth-31,ledger-8,24);
    txt(rateText,rateRight,ledger+5,26,{mono:true,align:'right',weight:700});
    txt('张/秒',W-m,ledger+8,12,{align:'right',weight:600});
    const sceneTop=ledger+(small?32:39);
    line(m,sceneTop,W-m,sceneTop,INK);
    const trayEnd=h-bottom-(small?10:17), trayH=small?50:55;
    const tray=trayEnd-trayH, pressH=small?53:58, button=tray-8-pressH;
    const thermalY=button-45;
    const sceneBottom=thermalY-4;
    const heatDemo=tutorial.stage==='heatNotice';
    const heatClock=g.throttled&&!g.jammed&&(g.running||heatDemo)
      ?time+heatDemoOffset+(heatDemo?guideTime:0):undefined;
    const jamSheet=drawScene(ctx,0,sceneTop+1,W,Math.max(80,sceneBottom-sceneTop-1),{
      total:g.total,level:g.driveId?g.level:0,driveId:g.driveId,rate:g.rate,phase:g.phase,running:g.running,time,boost:g.boostRemaining>0&&!g.jammed,impact,bundle,
      jamRemaining:g.jamRemaining,pullDistance,
      heatMotionTime:heatClock,
      temperature:g.temperature,throttled:g.throttled,coolingLevel:g.coolingLevel,auto:g.auto,feedTier:g.feedLevel
    });
    region('machine','操作点钞机',0,sceneTop+2,W,Math.max(80,sceneBottom-sceneTop-1),g.jammed);
    if(jamSheet)region('jam-note','抓住受损钞票向下拽出，每张罚款 0.10 元，还剩 '+g.jamRemaining+' 张',jamSheet.x,jamSheet.y,jamSheet.w,jamSheet.h);
    if(toast&&time<toast.until&&toast.position==='wallet'){
      txt(toast.value,m+131,ledger+9,12,{mono:true,weight:750});
    }else if(toast&&time<toast.until){
      ctx.font='650 13px '+SANS;
      const width=ctx.measureText(toast.value).width+44, x=(W-width)/2;
      const cy=g.jammed?sceneTop+17:sceneBottom-18;
      rect(x,cy-14,width,28,INK);
      icon(toast.symbol,x+8,cy-9,18,PAPER);
      txt(toast.value,x+31,cy,13,{color:PAPER,weight:650});
    }
    const hot=g.throttled,temp=Math.floor(g.temperature);
    const tc=hot?PAPER:INK;
    rect(m,thermalY,W-2*m,34,hot?INK:'#e8e8df');
    icon('heat',m+8,thermalY+6,21,tc);
    txt(temp+'°C',m+35,thermalY+17,15,{mono:true,weight:700,color:tc});
    // The fixed notch marks the temperature at which the motor starts throttling.
    const bars=18,start=m+89,gap=6.2,maxTemp=100;
    const fraction=Math.max(0,Math.min(1,(g.temperature-28)/(maxTemp-28)));
    const activeBars=Math.max(1,Math.ceil(bars*fraction));
    for(let i=0;i<bars;i++){
      const barHeight=6+i*.38;
      rect(start+i*gap,thermalY+23-barHeight,4,barHeight,i<activeBars?tc:(hot?'#62635e':'#c6c7bc'));
    }
    const thresholdX=start+gap*(bars-1)*(g.heatLimit-28)/(maxTemp-28)+2;
    poly([thresholdX-3,thermalY+5,thresholdX+3,thermalY+5,thresholdX,thermalY+9],tc);
    if(hot){icon('downshift',m+209,thermalY+8,17,tc);txt('降频',m+231,thermalY+17,12,{weight:700,color:tc});}
    line(W-m-49,thermalY+7,W-m-49,thermalY+27,hot?'#77786e':RULE);
    icon('cool',W-m-40,thermalY+7,20,tc);
    icon(g.jammed?'lock':'right',W-m-18,thermalY+11,12,tc);
    region('thermal',temp+' 摄氏度，'+(g.jammed?'先取出损钞':(hot?'过热降频，':'')+'查看散热设备'),m,thermalY-3,W-2*m,40,g.jammed);

    const auto=g.auto,cooling=auto&&g.cooldown>0,boosting=g.boostRemaining>0;
    const primary=(held&&!auto)||boosting?'#34352e':INK;
    poly([m,button,W-m-9,button,W-m,button+9,W-m,button+pressH,m,button+pressH],primary);
    const actionLabel=auto?(boosting?'加速中':cooling?'自动点钞':'加速'):(held?'点钞中':'按住点钞');
    const actionIcon=auto?(cooling&&!boosting?'auto':'bolt'):'touch';
    const by=button+pressH/2;
    if(g.jammed){
      icon('warning',m+15,by-12,24,PAPER);
      txt('向下拽出',m+50,by-8,17,{weight:750,color:PAPER});
      txt('罚 ¥0.10 / 张',m+51,by+12,12,{weight:600,color:PAPER});
      txt('卡钞 '+g.jamRemaining+' / '+g.jamTotal,W-m-15,by,15,{align:'right',weight:650,color:PAPER});
    }else if(auto){
      icon(actionIcon,m+19,by-13,26,PAPER);
      txt(actionLabel,m+57,by,18,{weight:750,color:PAPER});
      const value=boosting?g.boostRemaining:Math.max(0,g.cooldown);
      if(cooling){icon('clock',W-m-76,by-9,18,PAPER);txt(Math.ceil(value)+'s',W-m-17,by,16,{mono:true,color:PAPER,weight:650,align:'right'});}
      else txt('×'+g.boostMultiplier,W-m-17,by,17,{mono:true,color:PAPER,weight:650,align:'right'});
    }else{
      const labelWidth=actionLabel.length*18;
      const start=(W-labelWidth-35)/2;
      icon(actionIcon,start,by-13,26,PAPER);
      txt(actionLabel,start+35,by,18,{weight:750,color:PAPER});
    }
    if(g.jammed)rect(m,button+pressH-3,(W-m*2)*Math.min(1,pullDistance/PULL_DISTANCE),3,'#bfbfb5');
    else if(cooling)rect(m,button+pressH-3,(W-m*2)*(1-Math.min(1,g.cooldown/g.currentBoostInterval)),3,'#adada2');
    region('press',g.jammed?'卡钞，向下拽出机口钞票':auto?actionLabel:'轻点一张或按住连续点钞',m,button,W-2*m,pressH,g.jammed);

    const affordable=PARTS.filter(p=>g.partStatus(p.id)==='available').length;
    const tile=(x,width,id,label,symbol,n,meaning)=>{
      rect(x,tray,width,trayH,g.jammed?'#eaeae3':WHITE);
      ctx.lineWidth=1;ctx.strokeStyle=!g.jammed&&n?INK:RULE;ctx.strokeRect(x+.5,tray+.5,width-1,trayH-1);
      icon(symbol,x+14,tray+trayH/2-14,28,g.jammed?MID:INK);
      txt(label,x+53,tray+trayH/2,16,{weight:750,color:g.jammed?MID:INK});
      if(g.jammed)icon('lock',x+width-26,tray+trayH/2-7,14,MID);
      else if(n){
        const badge=String(n),bw=badge.length>1?28:22;
        rect(x+width-bw-12,tray+(trayH-21)/2,bw,21,INK);
        txt(badge,x+width-bw/2-12,tray+trayH/2,13,{align:'center',color:PAPER,mono:true,weight:700});
      }else icon('right',x+width-26,tray+trayH/2-7,14,MID);
      region(id,g.jammed?label+'，先取出损钞':meaning,x,tray,width,trayH,g.jammed);
    };
    tile(m,171,'workshop','设备','drive',affordable,'设备改装，'+affordable+' 件可安装');
    tile(m+179,171,'skills','技能','skill',g.skillPoints,'技能配置，'+g.skillPoints+' 个可用点');

  }
  function btn(id,label,x,y,w,bh,filled=true,disabled=false) {
    rect(x,y,w,bh,filled&&!disabled?INK:WHITE);
    ctx.strokeStyle=disabled?RULE:INK;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,bh-1);
    txt(label,x+w/2,y+bh/2,15,{weight:700,align:'center',color:disabled?MID:filled?PAPER:INK});
    region(id,label,x,y,w,bh,disabled);
  }
  function drawEventNotice(stage){
    const heat=stage==='heatNotice';
    const title=heat?'点钞机过热':'出钞口卡钞';
    const reason=heat?'机温达到 '+g.heatLimit+'°C，机器自动降速。':
      '过热使 '+g.jamTotal+' 张钞票卡在滚轮里，机器已停。';
    const next=heat?'降到 '+g.recoveryTemperature+'°C 后恢复原速。':'向下抽出损钞，每张扣 ¥0.10。';
    const x=22,w=W-2*x,y=top+Math.min(111,(h-top-bottom)*.12);
    rect(0,0,W,h,'rgba(25,26,23,.32)');
    rect(x+3,y+4,w,166,'rgba(25,26,23,.27)');
    rect(x,y,w,166,INK);
    rect(x+1,y+1,w-2,164,PAPER);
    rect(x+16,y+15,32,32,INK);
    icon(heat?'heat':'warning',x+20,y+19,24,PAPER);
    txt(title,x+59,y+32,23,{weight:800});
    line(x+16,y+57,x+w-16,y+57,RULE);
    txt(reason,x+17,y+76,15.5,{weight:650});
    txt(next,x+17,y+99,15,{color:MID});
    regions=[];
    btn('ack-event','知道了',x+16,y+113,w-32,44);
    return title+'。'+reason+next;
  }
  function overlay() {
    const which=g.receipt||menu==='archive'?'receipt':menu;
    if(which==='workshop'||which==='skills'){
      regions=[];
      const width=(text,size)=>{ctx.font='500 '+size+'px '+SANS;return ctx.measureText(text).width;};
      drawWorkshop({rect,txt,line,icon,btn,region,width,clip},g,shop,{h,top,bottom});
      return;
    }
    const logExtra=g.damagePenalty>0?30:0;
    const receiptExtra=(g.receipt||archived)?.damagePenalty>0?27:0;
    const heights={settings:258,restart:202,receipt:327+receiptExtra,log:(archived?318:268)+logExtra};
    const sheetH=Math.min(heights[which]||260,h-top-bottom-12);
    const y=h-bottom-sheetH, left=24,right=W-left;
    rect(0,0,W,h,'rgba(19,20,16,0.56)');regions=[];
    if(which!=='receipt')region('back','收起面板',0,0,W,y);
    rect(0,y,W,h-y,PAPER);rect(0,y,W,2,INK);
    const title={settings:'设置',restart:'清空本机进度？',receipt:'第一班交接单',log:'柜台记录'}[which];
    txt(title,left,y+32,23,{weight:850});
    if(which!=='receipt'){icon('close',right-23,y+20,22);region('back','关闭面板',right-41,y+6,48,48);}
    line(left,y+56,right,y+56,INK);
    if(which==='settings'){
      const rows=[['sound','声音',preferences.sound,preferences.sound?'sound':'quiet'],['haptics','振动',preferences.haptics,'vibrate']];
      rows.forEach(([id,label,on,symbol],i)=>{const cy=y+85+i*48;
        icon(symbol,left+2,cy-12,24);txt(label,left+39,cy,15,{weight:650});
        rect(right-48,cy-11,48,22,on?INK:'#b1b2a8');rect(right-(on?20:45),cy-8,17,16,PAPER);
        region(id,label+(on?' 已开启':' 已关闭'),left,cy-24,W-left*2,48);line(left,cy+24,right,cy+24);
      });
      btn('restart','重玩',left,y+186,141,49,false);
      btn('back','继续',179,y+186,187,49);
    }else if(which==='restart'){
      icon('warning',left,y+82,24);
      txt('佣金、设备和技能将清零。',left+37,y+94,15);
      btn('settings','取消',left,y+133,151,48,false);btn('confirmRestart','清空重玩',189,y+133,177,48);
    }else if(which==='receipt'){
      const rec=g.receipt||archived;
      icon('bundle',left,y+80,33);
      txt('10,000',left+48,y+98,40,{weight:750,mono:true});
      txt('张',left+204,y+103,14,{weight:650});icon('check',right-32,y+84,27);
      dotted(left,right,y+127);
      const rows=[['wallet','佣金','¥'+money(rec.commission)],['clock','用时',clock(rec.elapsed)],['fastest','最快百张',(rec.fastestBundle||0).toFixed(2)+'s']];
      if(receiptExtra)rows.splice(1,0,['warning','损钞罚款','−¥'+money(rec.damagePenalty)]);
      rows.forEach(([symbol,label,value],i)=>{const cy=y+150+(receiptExtra?30:32)*i;
        icon(symbol,left,cy-9,18);txt(label,left+29,cy,13,{color:MID});txt(value,right,cy,17,{weight:650,mono:true,align:'right'});
      });
      dotted(left,right,y+239+receiptExtra);
      if(g.receipt)btn('receipt','签收',left,y+257+receiptExtra,W-left*2,49);
      else btn('back','返回',left,y+257+receiptExtra,W-left*2,49);
    }else{
      const rows=[['note','已点',num(g.total)+' 张'],['wallet','佣金','¥'+money(g.total)],['bundle','最近百张',g.lastBundle?g.lastBundle.toFixed(2)+'s':'—'],['log','千张记录',g.thousandBundle?g.thousandBundle.toFixed(2)+'s':'—']];
      if(logExtra)rows.splice(2,0,['warning','损钞 '+g.damagedNotes+' 张','−¥'+money(g.damagePenalty)]);
      rows.forEach(([symbol,label,value],i)=>{const cy=y+80+i*30;icon(symbol,left,cy-9,18);txt(label,left+29,cy,13,{color:MID});txt(value,right,cy,15,{align:'right',weight:650});});
      if(archived)btn('archive','交接单',left,y+197+logExtra,W-left*2,42,false);
      btn('back','返回',left,y+(archived?250:200)+logExtra,W-left*2,45);
    }

  }
  function paint() {
    if(!canvas.width || !canvas.height)return;
    ctx.setTransform(canvas.width/W,0,0,canvas.height/h,0,0);
    ctx.lineCap='butt';ctx.lineJoin='miter';
    rect(0,0,W,h,PAPER);regions=[];screen();if(menu||g.receipt)overlay();
    status='累计 '+g.total+' 张，余额 '+money(g.wallet)+' 元，'+(g.jammed?'卡钞 '+g.jamRemaining+' 张':'机速 '+g.rate+' 张/秒');
    if(tutorial.stage==='heatNotice'||tutorial.stage==='jamNotice'){
      status=drawEventNotice(tutorial.stage)+' '+status;
    }else if(tutorial.paused){
      const targets=tutorial.targets(g);
      const highlighted=targets.map(id=>regions.find(r=>r.id===id&&!r.disabled)).filter(Boolean);
      const stage=tutorial.stage;
      const prompt=stage==='heatInspect'?(targets.length>1?'选散热件，或点 × 返回':'查看散热价格，点 × 返回'):GUIDE_TEXT[stage];
      regions=highlighted;
      status=prompt+'。'+status;
      if(highlighted.length){
        const gesture=stage==='jamPull'?'drag':stage==='start'||stage==='gearTry'?'hold':highlighted.length>1?'choice':'tap';
        const alternatives=highlighted.slice(1);
        if(guideListScrolls())alternatives.push({x:W-16,y:shop.scrollTop,w:14,h:shop.scrollBottom-shop.scrollTop});
        drawTutorial(ctx,{target:highlighted[0],alternatives,gesture,text:prompt,
          width:W,height:h,top,bottom,time:guideTime,dragging:touch?.action==='jam-note'});
      }
    }
    if(host.describe){
      const publicRegions=Array.from(new Map(regions.filter(r=>r.id!=='machine').map(r=>[r.id,r])).values());
      const key=[tutorial.stage,menu,shop.scroll,!!g.receipt,g.level,g.pulse,g.steady,g.skillPoints,preferences.sound,preferences.haptics,scale,h,top,bottom,publicRegions.map(r=>r.id+r.disabled+r.label).join('|')].join('|');
      if(key!==a11yKey){a11yKey=key;host.describe(publicRegions,status,scale);}
    }
  }
  function change(action) {
    if(!tutorial.allows(action,g))return;
    let success=true;
    glide=0;
    if(action==='sound'){preferences.sound=!preferences.sound;sound.setEnabled(preferences.sound);if(preferences.sound)sound.hit('feed');}
    if(action==='haptics'){preferences.haptics=!preferences.haptics;sound.setHaptics(preferences.haptics);if(preferences.haptics)sound.hit('press');}
    if(action==='log')archived=g.snapshot().firstShift;
    if(['settings','log','restart','archive'].includes(action))menu=action;
    if(action==='workshop'||action==='skills'||action==='thermal'){
      menu=action==='skills'?'skills':'workshop';
      shop.tab=menu;shop.group=action==='thermal'?'cool':'drive';shop.scroll=0;shop.awardsOpen=false;
    }
    if(action.startsWith('group-')){shop.group=action.slice(6);shop.scroll=0;shop.awardsOpen=false;}
    if(action==='awards'||action==='list'){shop.awardsOpen=action==='awards';shop.scroll=0;}
    if(action==='dismissWorkshop')menu='';

    if(action==='back')menu='';
    if(action==='confirmRestart'){g=new Game();tutorial=new Tutorial();menu='';archived=null;impact=bundle=0;toast=null;lastFeed=lastPaper=-10;sound.suspend();sound.resume();}
    if(action==='receipt'&&g.dismissReceipt()){menu='';toast=null;}
    if(action.startsWith('install-')){
      const id=action.slice(8),part=PARTS.find(p=>p.id===id);
      success=!!part&&g.buy(id);
      if(success){
        sound.hit('upgrade');impact=1;
        if(part.group==='drive'&&!g.auto&&!tutorial.paused&&g.press()){g.release();sound.hit('feed');lastFeed=time;}
        announce(part.id,part.group==='cool'?g.passiveCapacity+' 张/秒':part.group==='drive'?g.baseRate+' 张/秒':'自动进钞');
      }
    }
    if(action.startsWith('learn-')){
      success=g.choose(action.slice(6));
      if(success)sound.hit('skill');
    }
    if(action==='respec'&&g.respec()){sound.hit('skill');}
    updateTutorial(action,success);save();paint();
  }
  function inShop(){return !g.receipt&&(menu==='workshop'||menu==='skills');}
  function guideListScrolls(){return tutorial.paused&&tutorial.allowScroll&&inShop()&&shop.scrollMax>0;}
  function canBrowseFrom(x,y){
    if(!inShop()||!tutorial.allowScroll||y<shop.scrollTop||y>=shop.scrollBottom)return false;
    if(!tutorial.paused)return true;
    return !!hit(x,y)||(guideListScrolls()&&x>=W-16&&x<=W);
  }
  function setScroll(value){
    const next=Math.min(shop.scrollMax,Math.max(0,value));
    if(next===shop.scroll)return false;
    shop.scroll=next;return true;
  }
  function scrollBy(rawDelta,rawX,rawY){
    if(!inShop()||!tutorial.allowScroll)return false;
    if(tutorial.paused&&rawX!==undefined&&!canBrowseFrom(rawX/scale,rawY/scale))return false;
    glide=0;
    if(setScroll(shop.scroll+rawDelta/scale))paint();
    return true;
  }
  function down(rawX,rawY,id=0){
    if(paused||touch!==null)return;
    const x=rawX/scale,y=rawY/scale,target=hit(x,y);
    const list=canBrowseFrom(x,y);
    if(!list&&(!target||target.disabled))return;
    glide=0;sound.unlock();
    const action=target?.id||'';
    touch={id,action,disabled:!target||target.disabled,list,startX:x,startY:y,dragged:false,
      startScroll:shop.scroll,lastY:y,lastAt:Date.now(),velocity:0,token:action==='jam-note'?g.jam?.token:null};
    if(action==='press'||action==='machine'){
      const auto=g.auto;
      if(g.press()){
        held=!auto;sound.hit(auto?'boost':'press');
        if(!auto){sound.hit('feed');lastFeed=time;}
        else impact=1;
        updateTutorial(action);
      }else if(auto){announce('clock',Math.ceil(g.cooldown)+'s',.9);}
    }
    paint();
  }
  function move(rawX,rawY,id=0){
    const t=touch;
    if(!t||t.id!==id)return;
    const x=rawX/scale,y=rawY/scale,dy=y-t.startY,dx=x-t.startX;
    if(t.action==='jam-note'){
      pullDistance=dy>0&&dy>=Math.abs(dx)*.85?Math.min(PULL_DISTANCE+12,dy):0;
      paint();return;
    }
    if(!t.list)return;
    if(Math.hypot(dx,dy)>8)t.dragged=true;
    if(!t.dragged)return;
    const now=Date.now();
    if(y!==t.lastY){
      const velocity=(t.lastY-y)*1000/Math.max(14,now-t.lastAt);
      t.velocity=Math.max(-950,Math.min(950,velocity));
      t.lastY=y;t.lastAt=now;
    }
    if(setScroll(t.startScroll-dy))paint();
  }
  function up(rawX,rawY,id=0,cancel=false) {
    if(!touch||touch.id!==id)return;
    if(!cancel)move(rawX,rawY,id);
    const t=touch;touch=null;
    if(!cancel)sound.unlock();
    if(t.action==='jam-note'){
      const extracted=!cancel&&pullDistance>=PULL_DISTANCE&&g.pullJammedNote(t.token);
      pullDistance=0;
      if(extracted){
        sound.hit('extract');
        announce('note',(extracted.cleared?'已清障  ':'')+'−¥'+money(extracted.penalty));
        updateTutorial('jam-note');save();
      }
      paint();return;
    }
    if(t.list&&t.dragged){
      if(!cancel&&Date.now()-t.lastAt<80&&Math.abs(t.lastY-t.startY)>16)glide=t.velocity;
      return;
    }
    if(t.action==='press'||t.action==='machine'){g.release();held=false;save();paint();return;}
    if(cancel||t.disabled)return;
    const target=hit(rawX/scale,rawY/scale);
    if(target&&target.id===t.action&&!target.disabled)change(t.action);
  }
  function accessible(id){
    const r=regions.find(a=>a.id===id&&!a.disabled);if(!r)return;
    const x=(r.x+r.w/2)*scale,y=(r.y+r.h/2)*scale;down(x,y,-2);up(x,y,-2);
  }
  function advance(dt){
    const before=g.total,hadReceipt=!!g.receipt,wasThrottled=g.throttled,hadJam=g.jammed,oldPoints=g.skillPoints;
    let scrolled=false;
    if(glide&&inShop()){
      const decay=Math.exp(-9*dt);
      scrolled=setScroll(shop.scroll+glide*(1-decay)/9);
      glide=scrolled&&Math.abs(glide*decay)>8?glide*decay:0;
    }
    if(tutorial.paused){
      guideTime+=dt;
      if(scrolled||guideTime-lastGuidePaint>=1/30){
        lastGuidePaint=guideTime;return true;
      }
      return false;
    }
    const wasWarm=g.temperature>28.05;
    const visiblyActive=g.running||impact>0||bundle>0||Boolean(toast);
    const elapsedBefore=g.elapsed;
    const checkpoints=tutorial.checkpoints(g);
    g.tick(dt,checkpoints);
    // A slow frame can span an unlock. The unplayed portion belongs to the pause.
    const played=checkpoints&&g.elapsed>elapsedBefore?Math.min(dt,g.elapsed-elapsedBefore):dt;
    time+=played;impact=Math.max(0,impact-played*5);bundle=Math.max(0,bundle-played*2);
    sound.tick({rate:g.rate,running:g.running&&!g.receipt,boost:g.boostRemaining>0,phase:g.phase,dt});
    if(g.total>before){
      impact=1;
      if(before===0)announce('note','+¥0.01',1.3,'wallet');
      if(time-lastPaper>=Math.max(.07,Math.min(.28,.8/g.rate))){sound.hit('note');lastPaper=time;}
      if(g.running&&time-lastFeed>=Math.max(.12,Math.min(.31,.7/g.rate))){sound.hit('feed');lastFeed=time;}
      if(Math.floor(g.total/100)>Math.floor(before/100)){
        bundle=1;sound.hit('bundle');
      }
    }
    if(g.skillPoints>oldPoints&&!g.receipt){announce('points','+'+(g.skillPoints-oldPoints),1.8);save();}
    if(!hadJam&&g.jammed&&!g.receipt){
      g.release();held=false;touch=null;pullDistance=0;glide=0;menu='';toast=null;bundle=0;
      sound.hit('jam');save();
    }else if(wasThrottled!==g.throttled&&!g.receipt&&!g.jammed){
      announce(g.throttled?'downshift':'speed',g.throttled?'过热降频':'恢复机速',1.8);
    }
    if(!hadReceipt&&g.receipt){held=false;touch=null;menu='';sound.hit('receipt');save();}
    updateTutorial();
    if(time-lastSave>=1 && g.elapsed>0 && !g.receipt){lastSave=time;save();}
    if(toast&&time>=toast.until)toast=null;
    return scrolled||visiblyActive||tutorial.paused||hadJam!==g.jammed||g.running||g.total!==before||(wasWarm&&!hadReceipt);
  }
  function frame(now) {
    if(paused)return;
    if(!Number.isFinite(now))now=Date.now();
    const dt=previous===null?0:Math.max(0,(now-previous)/1000);previous=now;
    if(dt&&advance(dt))paint();
    ticket=host.raf(frame);
  }
  function hide(){
    if(paused)return;paused=true;g.release();touch=null;pullDistance=0;glide=0;held=false;previous=null;
    save();sound.suspend();if(ticket!=null)host.caf(ticket);
  }
  function show(){
    if(!paused)return;paused=false;sound.resume();size();previous=null;ticket=host.raf(frame);
  }
  updateTutorial();size();ticket=host.raf(frame);
  return {down,move,up,accessible,scrollBy,resize:size,hide,show,save};
}
module.exports={createApp,SAVE_KEY};
