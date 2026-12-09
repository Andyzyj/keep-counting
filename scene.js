// Counter illustration. All geometry is expressed in the same 400-unit scene.
'use strict';

const ink = '#252421';
const grey = '#747370';
const warm = '#edece9';
const white = '#f7f6f3';
const half = '#c1c0bd';
const dark = '#53524f';

function shape(g, points, fill, stroke = ink, width = 1.4) {
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.lineWidth = width; g.strokeStyle = stroke; g.stroke(); }
}

function line(g, x1, y1, x2, y2, colour = ink, width = 1) {
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.strokeStyle = colour; g.lineWidth = width; g.stroke();
}

function rect(g, x, y, w, h, fill, stroke, weight = 1) {
  if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = weight; g.strokeRect(x, y, w, h); }
}

function oval(g, x, y, rx, ry, fill, stroke, width = 1) {
  g.save(); g.translate(x, y); g.scale(rx, ry);
  g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.restore();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}

// A strap appears only on a finished hundred-note bundle leaving the machine.
function finishedBundle(g, x, y, w, h) {
  const z = 7;
  shape(g, [x,y, x+w,y, x+w,y+h, x,y+h], '#dfdedb',grey,0.85);
  shape(g, [x+w,y, x+w+z,y-5, x+w+z,y+h-5, x+w,y+h], '#adaca9',grey,0.85);
  shape(g, [x,y, x+z,y-5, x+w+z,y-5, x+w,y], '#e9e8e5',grey,0.8);
  g.beginPath();
  for (let i = 2.5; i < h; i += 2.8) { g.moveTo(x+1, y+i); g.lineTo(x+w-0.5, y+i); }
  g.strokeStyle = '#a9a8a5'; g.lineWidth = .55; g.stroke();
  const strap = Math.floor(w * .54);
  shape(g, [x+strap,y-0.3, x+strap+7,y-0.3, x+strap+7,y+h, x+strap,y+h], '#b3b2af',null);
  shape(g, [x+strap,y, x+strap+z,y-5, x+strap+7+z,y-5, x+strap+7,y], '#cac9c6',null);
}

// Each bill is one surface. A bowed edge with a darker underside and an
// asymmetric fold make the silhouette readable even in the distant pile.
function looseBill(g, x, y, w, h, angle, curl, tone = 0, marked = true) {
  const fill = ['#f7f6f3', '#e9e8e5', '#d9d8d5'][tone];
  const outline = tone === 2 ? '#868582' : '#514f4d';
  const base = h * .44, tip = w * .13, fold = Math.abs(curl) + h * .12;
  g.save();
  g.translate(x, y); g.rotate(angle * Math.PI / 180);
  g.beginPath();
  g.moveTo(-w*.50, -base+curl);
  g.quadraticCurveTo(-w*.09, -base-curl*.65, w*.50-tip, -base+curl*.12);
  g.lineTo(w*.51, -base+fold);
  g.lineTo(w*.45, base-curl*.45);
  g.quadraticCurveTo(w*.05, base+curl*.72, -w*.53, base+curl*.24);
  g.quadraticCurveTo(-w*.48, 0, -w*.50, -base+curl);
  g.closePath(); g.fillStyle=fill; g.fill();
  g.strokeStyle=outline;g.lineWidth=tone===2 ? .68 : .92;g.stroke();
  shape(g,[w*.50-tip,-base+curl*.12,w*.51,-base+fold,w*.50-tip*.86,-base+fold*.85],tone===0?'#b9b8b5':'#aaa9a6',outline,.54);
  if(marked){
    // The border follows the deformed edges. A rosette stays recognizable
    // on steeply angled, overlapping notes without repeating dense detail.
    g.beginPath();
    g.moveTo(-w*.43,-base+curl*.82+2);
    g.quadraticCurveTo(-w*.15,-base-curl*.4+2,w*.30,-base+curl*.14+2);
    g.moveTo(w*.39,base-curl*.37-1.7);
    g.quadraticCurveTo(w*.07,base+curl*.65-1.4,-w*.43,base+curl*.19-1.6);
    g.strokeStyle=tone===2?'#b1b0ad':'#999895';g.lineWidth=.59;g.stroke();
    oval(g,w*.015,curl*.13,w*.108,h*.25,null,tone===2?'#a4a3a0':'#898885',.69);
    oval(g,w*.015,curl*.13,w*.078,h*.17,null,'#b0afac',.49);
    line(g,-w*.36,0,-w*.20,-curl*.16,'#949390',.7);
    line(g,w*.19,.6,w*.31,-curl*.1+1,'#949390',.7);
  }
  g.restore();
}

// Hand-placed centers, rotations and raised corners create a loose silhouette.
// Layers overlap by depth, with a tall broken crest and individual loose ends.
const loosePile = [
  [45,77,46,15,-21,4,2], [76,64,45,17,12,-4,2],
  [116,51,47,17,-32,6,2], [148,39,45,15,17,-5,2],
  [172,35,48,21,-19,3,2], [208,32,55,17,11,4,2],
  [234,37,44,17,-40,3,2], [267,42,49,17,22,-3,2],
  [304,59,48,20,-25,5,2], [338,70,48,18,18,5,2],
  [47,78,48,17,16,-4,1], [79,72,50,19,-34,6,1],
  [105,57,46,18,21,6,1], [133,51,58,22,-17,-6,0],
  [154,62,55,21,27,5,1], [170,39,48,21,-46,5,1],
  [202,35,56,20,18,-6,0], [232,48,61,21,-17,7,1],
  [262,50,52,19,33,-5,0], [286,62,51,21,-26,5,1],
  [311,70,48,18,14,5,0], [339,76,43,15,-8,-3,1],
  [57,81,52,18,-12,4,0], [101,74,57,21,22,-4,0],
  [130,71,50,23,-31,5,1], [174,72,63,23,-10,6,0],
  [198,58,55,22,26,-6,0], [225,71,56,24,-33,5,1],
  [259,69,61,21,19,6,0], [293,79,62,20,-9,-4,0],
  [145,85,57,21,15,4,0], [196,86,62,21,-18,-5,1],
  [242,84,49,19,18,5,0]
];

function windowScene(g) {
  rect(g,14,3,372,95,half,ink,1.35);
  rect(g,18,7,364,79,'#e2e1de',grey,.75);
  shape(g,[18,7,382,7,382,11,23,11,23,86,18,86], '#acaba8',null);
  line(g,33,12,33,83,'#c6c5c2',.7);
  line(g,357,12,357,83,'#c6c5c2',.7);
  line(g,52,45,79,18,'#d0cfcc',1.2);
  line(g,50,53,67,36,'#d0cfcc',.8);
  g.save();g.beginPath();g.rect(19,9,362,76);g.clip();
  for(const bill of loosePile) looseBill(g,...bill);
  g.restore();
  rect(g,14,85,372,11,'#d2d1ce',ink,1.1);
  rect(g,123,88,147,4.5,ink);
  line(g,14,98,386,98,grey,.8);
  looseBill(g,181,89,50,12,-12,4,1);
  looseBill(g,210,92,51,13,8,-2,0);
}

function incoming(g, time, total, span, windowTop) {
  // Loose leaves slip, yaw and settle independently instead of travelling as a packet.
  const cycle=time*.23+total/2400;
  const tracks=span>35 ? 3 : 2;
  for(let index=0;index<tracks;index++){
    const position=(cycle+index/tracks+.08)%1;
    const arc=Math.sin(position*Math.PI);
    const center=189+Math.sin(cycle*.9+index*2.9)*12;
    const xx=center+Math.sin(position*Math.PI*1.5+index*1.9)*arc*22;
    const yy=windowTop+93+position*(span+25);
    const angle=(Math.sin(position*5.4+index*2.2)*13+3)*(1-position);
    const curl=(2+3*arc)*Math.cos(position*4+index);
    const size=51+43*position;
    looseBill(g,xx,yy,size,10+position*11,angle,curl,index===0?1:0);
  }
}

function paper(g, x, y, w, h, lean, curl, detail) {
  // Local sheet coordinates preserve its printed pattern while the sheet feeds.
  g.save(); g.translate(x,y); g.transform(1, .018, lean, 1, 0, 0);
  g.beginPath(); g.moveTo(0,curl);
  g.quadraticCurveTo(w*.45,-curl*.26,w,0);
  g.lineTo(w,h); g.quadraticCurveTo(w*.32,h+curl*.23,0,h);
  g.closePath(); g.fillStyle=white; g.fill(); g.strokeStyle=ink; g.lineWidth=1.05; g.stroke();
  if (detail && h > 5) {
    rect(g,4,2.1,w-8,Math.max(1.4,h-4.1),null,'#9a9996',.58);
    oval(g,w*.52,h*.53,w*.115,h*.30,null,grey,.6);
    oval(g,w*.52,h*.53,w*.078,h*.215,null,grey,.55);
    g.beginPath();
    for (let n=0;n<3;n++) {
      const yy=h*(.34+n*.14);
      g.moveTo(w*.10,yy); g.lineTo(w*(.29-.017*n),yy);
      g.moveTo(w*.72,yy); g.lineTo(w*.86,yy);
    }
    g.strokeStyle='#999895'; g.lineWidth=.55; g.stroke();
  }
  if (curl>1.4) {
    shape(g,[0,curl, w*.08,curl*.50, w*.14,0, w*.12,curl*.73], '#c5c4c1', null);
  }
  g.restore();
}

function drum(g, x, y, w, h, spin, newRubber) {
  const shell = newRubber ? '#4b4a47' : '#656461';
  shape(g,[x+2,y, x+w-2,y, x+w,y+2, x+w,y+h-2, x+w-2,y+h, x+2,y+h, x,y+h-2, x,y+2],shell,ink,.9);
  g.save(); g.beginPath(); g.rect(x+1,y+.8,w-2,h-1.6); g.clip();
  g.beginPath();
  const pitch = newRubber ? 5 : 7;
  for (let a=x-pitch+(spin%1)*pitch;a<x+w+pitch;a+=pitch) {
    g.moveTo(a,y+1); g.lineTo(a-2.8,y+h-1);
  }
  g.strokeStyle=newRubber?'#c1c0bd':'#a5a4a1'; g.lineWidth=newRubber?1.15:.85;g.stroke();
  line(g,x+.7,y+2.1,x+w-.7,y+2.1,'#999895',.7);
  g.restore();
}

function screw(g,x,y,bright=false) {
  oval(g,x,y,1.65,1.65,bright?'#b3b2af':grey,null);
  line(g,x-1,y+.55,x+1,y-.55,bright?ink:'#d2d1ce',.59);
}

function guide(g, x, facing) {
  g.save(); g.translate(x,0); g.scale(facing,1);
  shape(g,[0,155, 8,130, 18,129, 10,154, 9,167, 4,168], '#d2d1ce',ink,1.3);
  line(g,5.5,151,11.2,135,'#f3f2ef',1);
  screw(g,7,159);
  g.restore();
}

function drawHopper(g, level, auto, feedTier, driveId, t, active, speed) {
  // Raised loading plate, separated from the output tray by the control deck.
  shape(g,[80,190,91,125,103,111,282,111,304,131,312,196], '#93928f',ink,2.15);
  shape(g,[88,183,99,127,109,117,276,117,290,134,297,184], '#43423f',ink,1.3);
  if(level>=6) {
    for(let k=0;k<8;k++) line(g,102,130+k*6,288,130+k*6,'#878683',1);
    line(g,106,121,96,180,white,1); line(g,281,121,293,181,white,1);
  }
  looseBill(g,173,132,126,30,-8,6,1);
  looseBill(g,213,135,119,28,9,-4,0);
  const fourTrack=driveId==='array';
  if(fourTrack){
    for(let i=0;i<4;i++) looseBill(g,125+i*45,140+(i%2)*2,40,26,(i%2?1:-1)*5,3,0);
  } else if(level<7) {
    looseBill(g,183,139,139,33,-3,5,0);
  } else {
    looseBill(g,150,139,76,32,-8,4,0);
    looseBill(g,232,141,76,31,7,-3,0);
  }
  if(active) {
    const feed=(q,center,wide,skew)=>{
      if(q<.60) {
        const progress=q/.60;
        const drop=progress*27;
        looseBill(g,center,138+drop,wide,33-progress*6,skew*(1-progress),
          Math.sin(progress*Math.PI)*7+2*(1-progress),0);
      }
    };
    if(fourTrack){
      for(let i=0;i<4;i++)feed((t+i*.25)%1,125+i*45,40,(i%2?1:-1)*5);
    } else if(level<7) {
      feed(t,186,137,-5);
      if(speed>=4) feed((t+.5)%1,190,131,6);
    } else {feed(t,149,74,-7);feed((t+.5)%1,228,78,8);}
  }
  // Roller throat and, on the later models, a second pickup axle.
  shape(g,[71,188,85,159,289,159,311,189,303,201,77,198],'#43423f',ink,1.45);
  if(level>=5) {
    line(g,88,172,287,172,'#b0afac',3);
    line(g,92,174,286,174,ink,1);
  }
  drum(g,100,162,44,11,t,level>=1); drum(g,241,162,44,11,t,level>=1);
  if(level>=4) {drum(g,159,170,27,9,t,true);drum(g,202,170,27,9,t,true);}
  if(fourTrack){
    for(let i=0;i<3;i++){
      const x=145+i*44;
      shape(g,[x,119,x+3,119,x+8,177,x+5,180],half,ink,1);
    }
    for(let i=0;i<4;i++)drum(g,108+i*46,160,27,9,(t+i*.25)%1,true);
  } else if(level>=7){
    shape(g,[188,117,193,117,200,178,196,180],half,ink,1);
    if(driveId==='splitter'){
      const slide=active ? Math.sin(t*Math.PI*2)*3.8 : 0;
      shape(g,[186,143,173,130,175,126,191+slide,139,207,124,211,127,196,145,195,154,188,154],half,ink,1.2);
      screw(g,192,145);
    }
  }
  if(auto) {
    guide(g,86,1); guide(g,300,-1);
    if(feedTier>=2){
      // Two adjustable fingers keep skewed leaves from catching the throat.
      shape(g,[97,139,111,138,120,152,116,154,106,143,96,144],half,ink,1);
      shape(g,[290,139,278,138,269,151,272,154,282,144,291,144],half,ink,1);
      screw(g,101,141);screw(g,287,141);
    }
    if(feedTier>=3){
      // The servo rail and paired idlers hover over the back edges of the notes.
      line(g,102,128,283,128,ink,2.6);
      line(g,104,127.5,281,127.5,'#bbb9b7',.7);
      drum(g,135,125,15,6,t,true); drum(g,241,125,15,6,t,true);
    }
  }
}

function housing(g, level, count, boost, temperature) {
  // Side cheek tapers towards the back and puts the machine in three-quarter view.
  shape(g,[284,151,311,146,331,166,347,195,344,273,323,294,300,292,305,196], '#888784',ink,2.2);
  shape(g,[307,151,316,154,332,173,335,184,326,181], '#d5d4d1',ink,1.1);
  shape(g,[322,197,345,184,343,264,322,282],dark,ink,1.3);
  g.beginPath();
  for(let j=0;j<7;j++){g.moveTo(327,220+4*j);g.lineTo(339,212+4*j);}
  g.lineWidth=1.35;g.strokeStyle='#999895';g.stroke();
  if(level>=3){
    oval(g,333,197,7.5,8.5,ink,'#b0afac',1);
    oval(g,333,197,3,4,'#888784',null);
  }
  shape(g,[48,201,60,177,78,158,93,159,86,180,82,199,291,199,294,170,304,154,314,158,325,183,326,204,321,277,303,294,70,294,52,278], '#b6b5b2',ink,2.65);
  shape(g,[54,196,65,178,77,166,85,165,78,184,76,196], '#e5e4e1',ink,1);
  shape(g,[299,194,303,175,309,163,316,174,322,191], '#e5e4e1',ink,1);
  shape(g,[55,199,322,199,317,225,310,231,58,231,52,222], '#deddda',ink,1.8);
  line(g,59,201.6,316,201.6,white,1.1);
  // Old machines carry a pair of vents. The high-speed motor adds a prominent inset.
  for(let n=0;n<4;n++) line(g,64,207+n*3.6,90,207+n*3.6,dark,1.35);
  if(level>=3) {
    shape(g,[92,206,108,206,104,221,91,221],half,grey,.8);
    for(let i=0;i<3;i++)line(g,94+i*4,207,92+i*4,220,grey,.9);
  }
  const n=Math.max(0,Math.floor(Number(count) || 0));
  const digits=n.toString().padStart(4,'0');
  shape(g,[116,203,246,203,245,225,115,225], '#c0bfbc',grey,1);
  rect(g,119,205,124,17.9,ink);
  g.fillStyle=white;g.textAlign='center';g.textBaseline='middle';
  const digitSize = digits.length>6?12:17;
  g.font='bold '+digitSize+'px monospace';g.fillText(digits,181,214.4,120);
  // Mechanical counter dial and pilot light, both set into the same plate.
  oval(g,278,215,13.5,10.6,'#a1a09d',ink,1.15);
  oval(g,277,213.5,11.1,8.7,white,ink,1);
  const heatAngle=(-155+135*Math.max(0,Math.min(1,(temperature-28)/62)))*Math.PI/180;
  line(g,277,213.5,277+7*Math.cos(heatAngle),213.5+6*Math.sin(heatAngle),dark,1.45);
  oval(g,302,214,2.8,2.8,boost?white:grey,ink,.8);
  screw(g,61,225);screw(g,310,226);
  shape(g,[60,232,314,232,311,275,299,288,73,288,60,276], '#d0cfcc',ink,1.35);
  shape(g,[76,240,300,240,294,263,281,278,93,278,81,266], '#343330',ink,1.6);
  line(g,82,243,294,243,'#12110e',2.5);
  for(let i=0;i<4;i++) drum(g,100+i*52,244,14,7,0,false);
  screw(g,66,237);screw(g,308,237);
}

function coolerFan(g,x,y,time,hot) {
  g.save();g.translate(x,y);g.transform(.75,-.18,0,1,0,0);
  oval(g,0,0,9.7,9.7,'#373633',ink,1);
  g.rotate(time*(hot?6.8:2.5));
  for(let i=0;i<4;i++){
    g.rotate(Math.PI/2);
    g.beginPath();g.moveTo(.5,-1.5);g.quadraticCurveTo(-1,-8,4.2,-7.3);
    g.quadraticCurveTo(8,-5.1,6.4,-2.8);g.quadraticCurveTo(3,-4,.5,-1.5);
    g.fillStyle='#d3d2cf';g.fill();
  }
  oval(g,0,0,2.2,2.2,'#a3a29f',ink,.7);
  g.restore();
}

function coolingHardware(g,gate,temperature,throttled,time,running,pose) {
  const turns=running||temperature>45?time:0;
  if(gate>=1){
    // The bare first-stage heat sink has no fan.
    shape(g,[330,197,344,190,351,195,338,204],dark,ink,1);
    for(let j=0;j<5;j++)
      shape(g,[328,188+j*3.4,344,180+j*3.4,352,183+j*3.4,335,192+j*3.4],half,ink,.8);
  }
  if(gate>=2){
    shape(g,[337,208,349,201,355,204,355,228,341,237,337,232], '#a4a3a0',ink,1.3);
    shape(g,[340,211,355,204,355,228,340,236],'#deddda',ink,1);
    coolerFan(g,347,219,turns,temperature>62);
  }
  if(gate>=3){
    // The two heat pipes individually link the fan and the upper fin pack.
    for(const offset of [0,4.5]){
      const x=353+offset;
      for(const [c,w] of [[ink,3.5],['#bfbebb',1.8]]){
        g.beginPath();g.moveTo(348,216-offset*.5);g.lineTo(x+1,211-offset*.6);
        g.quadraticCurveTo(x+6,204,x+1,196-offset*.6);
        g.lineTo(344+offset,186-offset*.5);g.strokeStyle=c;g.lineWidth=w;g.stroke();
      }
    }
  }
  if(gate===4){
    // Visible liquid, a pump rotor and a closed return hose define the water loop.
    shape(g,[346,233,361,226,369,230,369,257,354,267,346,260],half,ink,1.4);
    shape(g,[352,237,365,230,365,254,352,261],white,ink,1);
    shape(g,[353,247,364,242,364,253,353,259],'#959491',null);
    line(g,353,246,364,241,ink,.8);
    oval(g,359,258,3.6,3.5,half,ink,.85);
    g.beginPath();g.moveTo(366,233);g.bezierCurveTo(380,224,368,213,355,217);
    g.lineWidth=2.5;g.strokeStyle=dark;g.stroke();
  }
  if(gate>=5){
    // A compact external chiller sits on the counter, connected by two hoses.
    for(const dy of [0,5]){
      g.beginPath();g.moveTo(350,225+dy);
      g.save();releaseFromMounts(g,pose,1);
      g.bezierCurveTo(367,206+dy,379,211+dy,375,229+dy);
      g.restore();g.lineWidth=2.2;g.strokeStyle=dark;g.stroke();
    }
    g.save();releaseFromMounts(g,pose,1);
    shape(g,[340,237,353,228,384,228,389,235,389,275,378,284,341,284],grey,ink,1.45);
    shape(g,[341,237,353,228,384,228,377,237],white,ink,1);
    shape(g,[341,237,378,237,378,282,341,282],half,ink,1.2);
    rect(g,344,241,31,24,white,grey,.75);
    coolerFan(g,352,253,turns,temperature>62);
    coolerFan(g,368,253,turns,temperature>62);
    for(let i=0;i<3;i++)line(g,346,270+i*3,372,270+i*3,dark,.95);
    rect(g,345,283,6,2.2,ink);rect(g,370,283,6,2.2,ink);
    g.restore();
  }
  if(temperature<66&&!throttled) return;
  // Thin, low-contrast refraction rises from the hot motor. It never covers the dial.
  const amount=throttled?3:2;
  g.save();
  for(let i=0;i<amount;i++){
    const f=(time*(throttled ? .66 : .37)+i/amount)%1;
    const px=335+i*5+Math.sin(f*5+i)*1.7,py=180-f*19;
    g.globalAlpha=Math.sin(f*Math.PI)*(throttled ? .61 : .32);
    g.beginPath();g.moveTo(px,py);g.bezierCurveTo(px-5,py-4,px+5,py-8,px+1,py-14);
    g.lineWidth=1.0;g.strokeStyle=grey;g.stroke();
  }
  g.restore();
}

function tray(g,total,level,driveId,t,active,speed,bundle,pose) {
  shape(g,[71,261,302,261,309,291,299,308,75,308,63,300], '#a6a5a2',ink,1.8);
  shape(g,[79,266,293,266,297,291,288,299,79,299,71,294], '#6a6966',ink,1);
  const fourTrack=driveId==='array';
  if(fourTrack){
    for(let i=0;i<4;i++)drum(g,106+i*47,245,26,8,(t+i*.25)%1,true);
    for(let i=0;i<3;i++)line(g,143+i*46,246,138+i*46,273,'#a7a6a3',1.1);
  }
  const pile = total % 100;
  if (pile>0 || bundle>.01) {
    const thick=Math.max(1,Math.min(5,Math.ceil(pile/20)));
    for(let i=thick;i>=1;i--) {
      if(fourTrack){
        for(let lane=0;lane<4;lane++)paper(g,101+lane*47,262+1.2*i,41,25,-.17,0,i===1);
      } else {
        paper(g,105,258+1.2*i,174,31,-.17,0,i===1);
      }
    }
  }
  function eject(q,lane,wide) {
    if(q<.48)return;
    // The leading edge emerges at the slot while the rest is still inside.
    const u = Math.min(1,(q-.48)/.5);
    const h=5+Math.min(1,u*1.8)*26;
    const yy=244+Math.max(0,u-.50)*28;
    paper(g,lane,yy,wide,h,-.17,Math.sin(u*Math.PI)*5,true);
  }
  if(active){
    if(fourTrack){
      for(let lane=0;lane<4;lane++)eject((t+lane*.25)%1,101+lane*47,41);
    } else if(level<7){
      if(speed>=4)eject((t+.5)%1,105,174);
      if(speed>=16)eject((t+.75)%1,105,174);
      eject(t,105,174);
    } else {eject(t,102,86);eject((t+.5)%1,194,86);}
  }
  shape(g,[65,297,77,301,299,301,309,291,306,303,298,311,75,311,65,305], '#dbdad7',ink,1.65);
  line(g,81,304,294,304,white,1.1);
  if(bundle>.02){
    // A pressed strap and a whole stack move laterally off the output tray.
    const exit=1-bundle;
    g.save(); g.globalAlpha=Math.min(1,bundle*5);
    releaseFromMounts(g,pose,Math.min(1,Math.max(0,(exit-.18)/.57)));
    finishedBundle(g,147+exit*175,285-exit*9,96,9);
    g.restore();
  }
}

// The creased edge stays wedged in the rollers until the player's pull
// straightens the sheet. Its screen bounds also define the touch target.
function jammedSheet(g,remaining,pull) {
  const stretch=Math.min(1,pull/56);
  const y=246+stretch*17, length=42+stretch*20;
  for(let i=Math.min(remaining-1,2);i>0;i--) {
    paper(g,126+i*4,245+i*3,125,33,-.1,3,true);
  }
  g.save();g.translate(131,y);
  g.transform(1,.04,-.12+stretch*.06,1,0,0);
  shape(g,[0,0,51,2,65,0,123,0,128,length-9,119,length-3,114,length-6,
    108,length,67,length-3,63,length-8,57,length-2,9,length+2,-3,length-5],white,ink,2);
  shape(g,[52,2,65,0,74,length-9,66,length-3],'#d0cfc9',null);
  line(g,8,5,46,6,grey,.8);line(g,73,5,116,5,grey,.8);
  line(g,5,length-5,54,length-7,grey,.8);line(g,75,length-7,109,length-6,grey,.8);
  oval(g,87,length*.45,12,7,null,grey,.8);
  oval(g,87,length*.45,8,4.5,null,grey,.65);
  line(g,17,14,37,14,grey,.9);line(g,17,18,32,18,grey,.9);
  line(g,58,1,66,length-6,ink,.8);
  // A dark grip with a white arrow stays attached to the bill as it moves.
  rect(g,44,length-18,26,19,ink);
  line(g,57,length-15,57,length-3,white,1.8);
  line(g,52,length-8,57,length-3,white,1.8);
  line(g,62,length-8,57,length-3,white,1.8);
  g.restore();
}

// Each strike holds one mount down. The motor snags, loads the other side,
// drops it onto the desk, then transfers a small recoil to the opposite mount.
// Construct the sequence once; seeking or skipping render frames yields the
// identical pose at the same time and never rolls the game's random stream.
function makeFaultSequence() {
  const strikes=[];
  let seed=0x4e17a2c3, at=0;
  function sample(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function append(side,degrees,rise,catchTime,drop,recoil,recoilSize,pause){
    const crest=at+rise,release=crest+catchTime,land=release+drop,end=land+recoil;
    strikes.push({at,crest,release,land,end,angle:side*degrees*Math.PI/180,recoilSize});
    at=end+pause;
  }
  // A strong seized stroke, a second knock on the same foot and a long pull
  // the other way make the first demonstration legible even in a short visit.
  append(-1,6.2,.125,.040,.120,.100,.19,.042);
  append(-1,3.2,.075,.000,.085,.085,.23,.185);
  append( 1,6.5,.215,.065,.105,.140,.17,.390);
  let lastSide=1;
  for(let group=0;group<40;group++){
    const size=sample()<.35?1:sample()<.68?2:3;
    let side=sample()<.72?-lastSide:lastSide;
    for(let i=0;i<size;i++){
      if(i && sample()<.32)side=-side;
      const loaded=sample()<.53;
      const strength=(i===0?4.7:2.8)+sample()*(i===0?2.1:3.3);
      const rise=(loaded ? .15 : .065)+sample()*(loaded ? .086 : .045);
      const catchTime=loaded ? .018+sample()*.072 : sample()*.012;
      const drop=.078+sample()*.078, recoil=.06+sample()*.096;
      const pause=i+1<size ? .024+sample()*.081 : .13+sample()*.43;
      append(side,strength,rise,catchTime,drop,recoil,.095+sample()*.17,pause);
    }
    lastSide=side;
  }
  return {strikes,period:at+.12};
}

const FAULT_SEQUENCE=makeFaultSequence();

function faultPose(time) {
  if(time===null)return null;
  const {strikes,period}=FAULT_SEQUENCE;
  const t=((time%period)+period)%period;
  // Find the most recent strike in bounded time, including across long frames.
  let lo=0,hi=strikes.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(strikes[mid].at<=t)lo=mid;
    else hi=mid;
  }
  const s=strikes[lo];
  if(t>=s.end)return null;
  let rotation=s.angle;
  if(t<s.crest){
    const u=(t-s.at)/(s.crest-s.at);
    rotation*=u*(2-u);
  }else if(t>=s.land){
    const u=(t-s.land)/(s.end-s.land);
    rotation*=-s.recoilSize*4*u*(1-u)*(1-.35*u);
  }else if(t>s.release){
    const u=(t-s.release)/(s.land-s.release);
    rotation*=1-u*u;
  }
  const contact=t>=s.land?Math.max(0,1-(t-s.land)/.078):0;
  return {rotation,contact,landedLeft:s.angle>0};
}

// These are the outer bottom corners of the two actual rubber feet.
const LEFT_MOUNT={x:65,y:298}, RIGHT_MOUNT={x:317,y:297};

// Counter-mounted equipment and a finished bundle beyond the tray no longer
// follow the rocking chassis. Both hose ends retain their own attachment frame.
function releaseFromMounts(g,pose,fraction) {
  if(!pose||!pose.rotation||!fraction)return;
  const pivot=pose.rotation>0?RIGHT_MOUNT:LEFT_MOUNT;
  g.translate(pivot.x,pivot.y);g.rotate(-pose.rotation*fraction);g.translate(-pivot.x,-pivot.y);
}

function drawMounts(g,hotClock) {
  const pose=faultPose(hotClock);
  const rot=pose?pose.rotation:0;
  const pivot=rot>0?RIGHT_MOUNT:LEFT_MOUNT;
  const lift=Math.min(1,Math.abs(rot)/.12);

  // Both shadows remain in desk coordinates. The near shadow concentrates
  // towards the supporting foot as light appears under the far end.
  shape(g,[46,286,81,279,317,276,363,293,364,302,312,316,84,314,40,301],'#cecdca',null);
  g.save();
  g.translate(pivot.x,298);
  g.scale(1-.23*lift,1-.27*lift);
  g.translate(-pivot.x,-298);
  g.globalAlpha*=1-.26*lift;
  shape(g,[59,293,101,283,313,283,344,295,322,307,79,307], '#797875',null);
  g.restore();

  if(pose && pose.contact>.04){
    const x=pose.landedLeft?55:327, out=pose.landedLeft?-1:1;
    const spread=2*(1-pose.contact);
    g.save();g.globalAlpha*=pose.contact;
    line(g,x+out*spread,300,x+out*(10+spread),296,grey,1.35);
    line(g,x+out*(1+spread),305,x+out*(7+spread),306,grey,1);
    g.restore();
  }
  if(rot){
    g.translate(pivot.x,pivot.y);g.rotate(rot);g.translate(-pivot.x,-pivot.y);
  }
  rect(g,65,286,24,12,ink);rect(g,290,285,27,12,ink);
  return pose;
}

/**
 * Clip all marks to the supplied viewport. phase is the logical current sheet,
 * pulse values are 0..1 and time is in seconds. No canvas or input ownership.
 */
function drawScene(g,x,y,width,height,view = {}) {
  if (!(width>0 && height>0)) return;
  const time=Number(view.time)||0;
  const level=Math.max(0,Math.min(7,Number(view.level)||0));
  const jammed=Number(view.jamRemaining)>0;
  const active=!!view.running&&!jammed;
  const speed=Math.max(0,Number(view.rate)||0);
  const total=Math.max(0,Number(view.total)||0);

  const bundle=Math.max(0,Math.min(1,Number(view.bundle)||0));
  const t=active?(speed>8?((time*(6+Math.min(3,speed/32)))%1):Math.max(0,Math.min(.9999,Number(view.phase)||0))):0;
  g.save();
  g.beginPath(); g.rect(x,y,width,height);g.clip();
  rect(g,x,y,width,height,warm);
  const scale=Math.min(width/400,height/326);
  const vw=width/scale, vh=height/scale;
  g.translate(x+(width-400*scale)/2,y);
  g.scale(scale,scale);g.lineJoin='round';g.lineCap='round';
  // Extra space on tall phones naturally increases the distance to the window.
  const room=Math.max(0,vh-326);
  const windowTop=room*.17, machineTop=room*.69;
  g.save();g.translate(0,windowTop);windowScene(g);g.restore();
  const left=(400-vw)/2,right=400-left;
  line(g,left,104+windowTop,right,104+windowTop,'#d0cfcc',1);
  line(g,left,108+windowTop,right,108+windowTop,'#d8d7d4',.7);
  const drop=machineTop-windowTop;
  if(drop>8) {
    // A perspective seam grounds the machine on the long counter.
    line(g,65,109+windowTop,left-9,140+machineTop,'#dddcd9',.7);
    line(g,335,109+windowTop,right+9,140+machineTop,'#dddcd9',.7);
  }
  incoming(g,time,total,drop,windowTop);
  g.save();g.translate(0,machineTop);
  // A paused heat tutorial may animate the mounts on its own clock. Feeding,
  // the cooling fan, heat waves and the arriving notes stay on the game clock.
  const demo=Number.isFinite(view.heatMotionTime);
  const hotClock=!jammed&&view.throttled&&(active||demo)?(demo?view.heatMotionTime:time):null;
  const pose=drawMounts(g,hotClock);
  if(active&&!view.throttled) {
    // Away from thermal limiting, retain the original per-sheet recoil.
    const impact=Math.max(0,Math.min(1,Number(view.impact)||0));
    const kick=speed<8 ? -.9*impact : Math.sin(time*32)*(view.boost ? .28 : .13);
    g.translate(0,kick);
  }
  drawHopper(g,level,!!view.auto,Math.floor(view.feedTier||0),view.driveId,t,active,speed);
  const temperature=Number.isFinite(view.temperature)?view.temperature:28;
  housing(g,level,total,view.boost,temperature);
  coolingHardware(g,Math.max(0,Math.floor(view.coolingLevel||0)),temperature,
    !!view.throttled,time,active,pose);
  tray(g,total,level,view.driveId,t,active,speed,bundle,pose);
  if(view.jamRemaining)jammedSheet(g,view.jamRemaining,view.pullDistance||0);
  g.restore();
  g.restore();
  if(view.jamRemaining) {
    const extension=Math.min(1,(view.pullDistance||0)/56)*37;
    return {x:x+(width-400*scale)/2+121*scale,y:y+(machineTop+242)*scale,
      w:145*scale,h:(51+extension)*scale};
  }
}

module.exports = { drawScene };
