'use strict';
const { createApp, SAVE_KEY } = require('./app');
const canvas=document.getElementById('game');
const stage=document.getElementById('stage');
const controls=document.getElementById('controls');
const insets=document.getElementById('insets');
let app;
const host={
  canvas,platform:{web:true},
  metrics(){
    const r=stage.getBoundingClientRect(), c=getComputedStyle(insets);
    return {width:r.width,height:r.height,top:parseFloat(c.paddingTop)||0,bottom:parseFloat(c.paddingBottom)||0,dpr:window.devicePixelRatio||1};
  },
  load(){const data=localStorage.getItem(SAVE_KEY);return data?JSON.parse(data):null;},
  save(data){localStorage.setItem(SAVE_KEY,JSON.stringify(data));},
  raf:fn=>requestAnimationFrame(fn),caf:id=>cancelAnimationFrame(id),
  describe(regions,summary,scale){
    controls.setAttribute('aria-label','柜台操作');
    const old=new Map(Array.from(controls.children,b=>[b.dataset.action,b]));
    for(const r of regions){
      let b=old.get(r.id);
      if(!b){b=document.createElement('button');b.type='button';b.dataset.action=r.id;b.addEventListener('click',()=>app.accessible(r.id));controls.append(b);}
      b.textContent=r.label;b.disabled=r.disabled;
      if(r.id==='ack-event')b.setAttribute('aria-describedby','game');
      Object.assign(b.style,{left:r.x*scale+'px',top:r.y*scale+'px',width:r.w*scale+'px',height:r.h*scale+'px'});
      old.delete(r.id);
    }
    for(const b of old.values())b.remove();
    canvas.setAttribute('aria-label',summary);
  }
};
app=createApp(host);
function point(e){const box=canvas.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top,e.pointerId];}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);app.down(...point(e));});
canvas.addEventListener('pointermove',e=>{if(e.buttons||e.pointerType==='touch')app.move(...point(e));});
canvas.addEventListener('pointerup',e=>{e.preventDefault();app.up(...point(e));});
canvas.addEventListener('pointercancel',e=>app.up(...point(e),true));
canvas.addEventListener('lostpointercapture',e=>app.up(...point(e),true));
canvas.addEventListener('wheel',e=>{
  const unit=e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1;
  const [x,y]=point(e);
  if(e.deltaY&&app.scrollBy(e.deltaY*unit,x,y))e.preventDefault();
},{passive:false});
stage.addEventListener('keydown',e=>{
  const step={ArrowUp:-45,ArrowDown:45,PageUp:-stage.clientHeight*.65,PageDown:stage.clientHeight*.65,Home:-1e6,End:1e6}[e.key];
  if(step&&app.scrollBy(step))e.preventDefault();
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
new ResizeObserver(()=>app.resize()).observe(stage);
window.addEventListener('pagehide',()=>app.hide());
window.addEventListener('pageshow',()=>{if(!document.hidden)app.show();});
document.addEventListener('visibilitychange',()=>document.hidden?app.hide():app.show());
