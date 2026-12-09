'use strict';

const INK='#20211e', PAPER='#fffef8';
const FONT='"PingFang SC","Microsoft YaHei",Arial,sans-serif';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function intersectionArea(a,b){
  return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
    Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
}

function windowRect(target,width,height,pad) {
  if(!target || ![target.x,target.y,target.w,target.h].every(Number.isFinite) ||
      target.w<=0 || target.h<=0)return null;
  const x=clamp(target.x-pad,0,width),y=clamp(target.y-pad,0,height);
  const right=clamp(target.x+target.w+pad,0,width),bottom=clamp(target.y+target.h+pad,0,height);
  return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null;
}

// Fill only the space around the union of the cut-outs. This preserves the
// game's own pixels and works on canvases without even-odd or compositing support.
function dim(ctx,holes,width,height){
  const boundaries=new Set([0,height]);
  for(const r of holes){boundaries.add(r.y);boundaries.add(r.y+r.h);}
  const ys=Array.from(boundaries).sort((a,b)=>a-b);
  ctx.beginPath();
  for(let i=1;i<ys.length;i++){
    const y=ys[i-1],bottom=ys[i],mid=(y+bottom)/2;
    const spans=holes.filter(r=>r.y<=mid&&mid<r.y+r.h).sort((a,b)=>a.x-b.x);
    let left=0;
    for(const r of spans){
      if(r.x>left)ctx.rect(left,y,r.x-left,bottom-y);
      left=Math.max(left,r.x+r.w);
    }
    if(left<width)ctx.rect(left,y,width-left,bottom-y);
  }
  ctx.fillStyle='rgba(18,19,17,0.68)';ctx.fill();
}

function outline(ctx,r,width,height) {
  const x=clamp(r.x+1.6,1.6,width-1.6),y=clamp(r.y+1.6,1.6,height-1.6);
  const x2=clamp(r.x+r.w-1.6,1.6,width-1.6),y2=clamp(r.y+r.h-1.6,1.6,height-1.6);
  if(x2<=x||y2<=y)return;
  const n=Math.min(13,(x2-x)*.32,(y2-y)*.32);
  ctx.beginPath();
  ctx.moveTo(x,y+n);ctx.lineTo(x,y);ctx.lineTo(x+n,y);
  ctx.moveTo(x2-n,y);ctx.lineTo(x2,y);ctx.lineTo(x2,y+n);
  ctx.moveTo(x2,y2-n);ctx.lineTo(x2,y2);ctx.lineTo(x2-n,y2);
  ctx.moveTo(x+n,y2);ctx.lineTo(x,y2);ctx.lineTo(x,y2-n);
  ctx.lineCap='square';ctx.lineJoin='miter';
  ctx.strokeStyle=INK;ctx.lineWidth=3.2;ctx.stroke();
  ctx.strokeStyle=PAPER;ctx.lineWidth=1.65;ctx.stroke();
}

function roundBox(ctx,x,y,w,h,r,fill,stroke) {
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);
  ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);
  ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);
  ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.lineWidth=1.4;ctx.strokeStyle=stroke;ctx.stroke();}
}

function hand(ctx,x,y,size,fill,stroke){
  ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);
  ctx.beginPath();ctx.moveTo(7.5,14);ctx.lineTo(7.5,4.2);
  ctx.bezierCurveTo(7.5,1.7,10.8,1.7,10.8,4.1);ctx.lineTo(10.8,10.6);
  ctx.bezierCurveTo(11.7,9.4,13,9.3,14,10.4);
  ctx.bezierCurveTo(15.4,9.8,16.4,10.6,17,11.4);
  ctx.bezierCurveTo(19,11.1,20,12.6,20,14.7);
  ctx.lineTo(19.1,18.8);ctx.lineTo(17.6,21.5);ctx.lineTo(10.4,21.5);
  ctx.lineTo(5.1,16.1);ctx.bezierCurveTo(3.4,14.1,4.9,12.7,6.5,13.4);
  ctx.closePath();ctx.lineJoin='round';ctx.fillStyle=fill;ctx.fill();
  ctx.lineWidth=1.6;ctx.strokeStyle=stroke;ctx.stroke();ctx.restore();
}

function gestureIcon(ctx,kind,x,y,phase) {
  const pulse=(1-Math.cos(phase*2*Math.PI))/2;
  ctx.save();ctx.translate(x,y);ctx.strokeStyle=INK;ctx.lineWidth=1.4;ctx.lineCap='round';
  if(kind==='drag'){
    ctx.beginPath();ctx.moveTo(18,2);ctx.lineTo(18,16);
    ctx.moveTo(14.6,12.7);ctx.lineTo(18,16.4);ctx.lineTo(21.4,12.7);ctx.stroke();
    hand(ctx,-2,4+pulse*2.6,18,PAPER,INK);
  }else if(kind==='choice'){
    ctx.beginPath();ctx.rect(1.2,4.5,8,12.3);ctx.rect(13,4.5,8,12.3);ctx.stroke();
    ctx.beginPath();ctx.moveTo(14.8,10.9);ctx.lineTo(16.3,12.6);ctx.lineTo(19.4,8.8);ctx.stroke();
  }else{
    // Hold keeps one fingertip planted, tap visibly lifts between two contacts.
    const lift=kind==='hold'?0:2.7*pulse;
    ctx.beginPath();ctx.arc(8.6,5.2,3.2+pulse*(kind==='hold'?2.2:.9),Math.PI*1.04,Math.PI*1.93);ctx.stroke();
    hand(ctx,.8,3.5+lift,21,PAPER,INK);
  }
  ctx.restore();
}

function selectBubble(rects,frame,width,boxW,boxH) {
  const first=rects[0],anchorX=first.x+first.w*(first.w>130 ? .24 : .5);
  const edgeTop=Math.min(...rects.map(r=>r.y)),edgeBottom=Math.max(...rects.map(r=>r.y+r.h));
  const aboveFirst=first.y-boxH-16,belowFirst=first.y+first.h+16;
  const center=(frame.top+frame.bottom)/2;
  const preferAbove=first.y+first.h/2>center;
  const primaryY=preferAbove?aboveFirst:belowFirst;
  const ys=[primaryY,preferAbove?belowFirst:aboveFirst,edgeTop-boxH-16,edgeBottom+16,
    frame.top+5,frame.bottom-boxH-5];
  const margin=Math.min(10,width*.03);
  const xs=[width/2-boxW/2,anchorX-boxW/2,first.x-boxW-12,first.x+first.w+12];
  let best=null,score=Infinity;
  for(const y0 of ys)for(const x0 of xs){
    const x=clamp(x0,margin,Math.max(margin,width-boxW-margin));
    const y=clamp(y0,frame.top,Math.max(frame.top,frame.bottom-boxH));
    const candidate={x,y,w:boxW,h:boxH};
    const cover=rects.reduce((n,r)=>n+intersectionArea(candidate,r),0);
    const horizontalDistance=Math.max(0,x-anchorX,anchorX-(x+boxW));
    const cost=cover*250+Math.abs(y-primaryY)+horizontalDistance*.5+Math.abs(x+boxW/2-width/2)*.06;
    if(cost<score){best=candidate;score=cost;}
  }
  return best;
}

function leader(ctx,bubble,r) {
  // Approach from outside the card and point into its left quarter, clear of prices.
  const above=bubble.y+bubble.h<=r.y;
  const below=bubble.y>=r.y+r.h;
  if(!above&&!below)return;
  const anchorX=r.x+r.w*(r.w>130 ? .24 : .5);
  const x=clamp(anchorX,bubble.x+10,bubble.x+bubble.w-10);
  const tipX=clamp(x,r.x+Math.min(8,r.w/3),r.x+r.w-Math.min(8,r.w/3));
  const start=above?bubble.y+bubble.h-1:bubble.y+1;
  const end=above?r.y-3:r.y+r.h+3;
  if(Math.abs(end-start)>35||Math.abs(tipX-x)>20||Math.abs(end-start)<7)return;
  const sign=above?1:-1;
  ctx.beginPath();ctx.moveTo(x,start);ctx.lineTo(tipX,end);
  ctx.moveTo(tipX-3.6,end-sign*4.5);ctx.lineTo(tipX,end);ctx.lineTo(tipX+3.6,end-sign*4.5);
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=3.2;ctx.strokeStyle=INK;ctx.stroke();
  ctx.lineWidth=1.55;ctx.strokeStyle=PAPER;ctx.stroke();
}

function dragGuide(ctx,r,width,frame,phase,bubble) {
  const roomRight=width-(r.x+r.w),roomLeft=r.x;
  let x=roomRight>=25?r.x+r.w+12:roomLeft>=25?r.x-14:r.x+12;
  x=clamp(x,10,width-18);
  const start=clamp(r.y+r.h*.34,frame.top+8,frame.bottom-28);
  const end=Math.min(frame.bottom-10,start+Math.max(32,Math.min(58,r.h*.9)));
  if(end-start<19||intersectionArea(bubble,{x:x-8,y:start,w:26,h:end-start})>0)return;
  const demonstration=clamp((phase-.12)/.70,0,1);
  const motion=demonstration*demonstration*(3-2*demonstration);
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();
  for(let y=start;y<end-4;y+=6){ctx.moveTo(x,y);ctx.lineTo(x,Math.min(end-4,y+2.1));}
  ctx.moveTo(x-4,end-5);ctx.lineTo(x,end);ctx.lineTo(x+4,end-5);
  ctx.strokeStyle=INK;ctx.lineWidth=3.1;ctx.stroke();ctx.strokeStyle=PAPER;ctx.lineWidth=1.5;ctx.stroke();
  hand(ctx,x-6,start-1+(end-start-15)*motion,19,PAPER,INK);
  ctx.restore();
}

function drawTutorial(ctx,options={}) {
  const {width,height,target,gesture='tap'}=options;
  const alternatives=Array.isArray(options.alternatives)?options.alternatives:[];
  if(!ctx||!(width>0&&height>0))return;
  const holes=[],pad=alternatives.length?1.8:2.6;
  for(const input of [target,...alternatives]){
    const r=windowRect(input,width,height,pad);
    if(r&&!holes.some(b=>Math.abs(b.x-r.x)+Math.abs(b.y-r.y)+Math.abs(b.w-r.w)+Math.abs(b.h-r.h)<1))holes.push(r);
  }
  if(!holes.length)return;
  const frame={top:clamp((options.top||0)+7,0,height-1),bottom:clamp(height-(options.bottom||0)-7,1,height)};
  if(frame.bottom<=frame.top)return;
  const text=String(options.text||'').replace(/\s*\n\s*/g,' ').trim();
  const time=Number.isFinite(options.time)?options.time:0;
  const period=gesture==='drag'?1.75:gesture==='hold'?1.55:1.25;
  const phase=((time/period)%1+1)%1;
  ctx.save();
  try{
    ctx.globalAlpha=1;
    dim(ctx,holes,width,height);
    holes.forEach(r=>outline(ctx,r,width,height));
    if(!text)return;
    const boxMax=Math.max(1,width-20);
    const textMax=Math.max(1,boxMax-51);
    let fontSize=16;
    ctx.font='650 '+fontSize+'px '+FONT;
    while(fontSize>12 && ctx.measureText(text).width>textMax){
      fontSize-=.5;ctx.font='650 '+fontSize+'px '+FONT;
    }
    const boxW=Math.min(boxMax,Math.ceil(ctx.measureText(text).width)+51);
    const boxH=Math.min(39,frame.bottom-frame.top);
    const bubble=selectBubble(holes,frame,width,boxW,boxH);
    if(gesture!=='choice'&&holes.length===1)leader(ctx,bubble,holes[0]);
    if(gesture==='drag'&&!options.dragging)dragGuide(ctx,holes[0],width,frame,phase,bubble);
    roundBox(ctx,bubble.x+1,bubble.y+2,boxW,boxH,6,'rgba(0,0,0,.34)');
    roundBox(ctx,bubble.x,bubble.y,boxW,boxH,6,PAPER,INK);
    gestureIcon(ctx,gesture,bubble.x+10,bubble.y+boxH/2-11,phase);
    ctx.fillStyle=INK;ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.font='650 '+fontSize+'px '+FONT;
    ctx.fillText(text,bubble.x+38,bubble.y+boxH/2+.4,Math.max(1,boxW-48));
  }finally{ctx.restore();}
}

module.exports={drawTutorial};
