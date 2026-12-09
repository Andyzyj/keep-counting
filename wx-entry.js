'use strict';
const {createApp,SAVE_KEY}=require('./app');
const canvas=wx.createCanvas();
const raf=typeof requestAnimationFrame==='function'?fn=>requestAnimationFrame(fn):fn=>setTimeout(()=>fn(Date.now()),16);
const caf=typeof cancelAnimationFrame==='function'?id=>cancelAnimationFrame(id):id=>clearTimeout(id);
const host={
  canvas,platform:{wx},raf,caf,
  metrics(){
    const info=typeof wx.getWindowInfo==='function'?wx.getWindowInfo():wx.getSystemInfoSync();
    const width=info.windowWidth||info.screenWidth,height=info.windowHeight||info.screenHeight;
    const safe=info.safeArea, capsule=typeof wx.getMenuButtonBoundingClientRect==='function'?wx.getMenuButtonBoundingClientRect():null;
    return {width,height,top:Math.max(safe?safe.top:0,capsule?capsule.bottom+2:0),bottom:safe?Math.max(0,height-safe.bottom):0,dpr:info.pixelRatio||1};
  },
  load(){let s=wx.getStorageSync(SAVE_KEY);return typeof s==='string'?(s?JSON.parse(s):null):s;},
  save(s){wx.setStorageSync(SAVE_KEY,s);}
};
const app=createApp(host);
const processTouches=(ev,op,cancel=false)=>{
  const list=ev.changedTouches||ev.touches||[];
  for(let i=0;i<list.length;i++){const t=list[i];app[op](t.clientX==null?t.pageX:t.clientX,t.clientY==null?t.pageY:t.clientY,t.identifier==null?0:t.identifier,cancel);}
};
wx.onTouchStart(ev=>processTouches(ev,'down'));
wx.onTouchMove(ev=>processTouches(ev,'move'));
wx.onTouchEnd(ev=>processTouches(ev,'up'));
wx.onTouchCancel(ev=>processTouches(ev,'up',true));
wx.onHide(()=>app.hide());
wx.onShow(()=>app.show());
if(typeof wx.onWindowResize==='function')wx.onWindowResize(()=>app.resize());
