'use strict';

// 24-unit single-colour symbols. Compile the vector instructions once. Using
// basic Canvas paths keeps the same artwork available on the web and WeChat.
const arity = {M:2,L:2,Q:4,C:6,Z:0};
function path(d, fill=false, weight=1.7) {
  const tokens=d.match(/[MLQCZ]|-?(?:\d+\.?\d*|\.\d+)/g) || [];
  const commands=[];
  let i=0, op;
  while(i<tokens.length) {
    if(Object.prototype.hasOwnProperty.call(arity,tokens[i])) op=tokens[i++];
    if(!op)throw Error('Invalid icon path');
    const n=arity[op];
    const args=tokens.slice(i,i+n).map(Number);
    if(args.length!==n || args.some(Number.isNaN))throw Error('Invalid icon coordinates');
    commands.push([op,...args]);i+=n;
    op=op==='M'?'L':op==='Z'?null:op;
  }
  return {commands,fill,weight};
}
const stroke=(d,w)=>path(d,false,w);
const solid=d=>path(d,true);
const ring=(x,y,r,w=1.7)=>({x,y,r,weight:w,fill:false});
const dot=(x,y,r=1.05)=>({x,y,r,fill:true});
const rotate=(angle,parts,x=12,y=12)=>({angle,parts,x,y});
const chevronLeft=stroke('M14.5 5.5 L8 12 14.5 18.5',2.2);
const chevronRight=stroke('M9.5 5.5 L16 12 9.5 18.5',2.2);
const unitRoller = [
  stroke('M5 8 L18 8 Q20.5 8 20.5 12 Q20.5 16 18 16 L5 16 Q2.8 16 2.8 12 Q2.8 8 5 8 Z'),
  stroke('M8.3 8.7 L6.4 15.3 M12.8 8.7 L10.9 15.3 M17.3 8.7 L15.4 15.3',1.25)
];
const speaker=solid('M2.5 9 L6.3 9 11.5 4.8 11.5 19.2 6.3 15 2.5 15 Z');
const blade=solid('M12 10.2 C8.8 7.1 9.8 3.5 13 4.5 C15.7 5.1 17.2 6.4 16.8 8 C14.7 7.8 13.3 8.7 12 10.2 Z');
const heatWaves=stroke('M7.6 13 C5.5 10.8 9.4 9.2 7.5 6.8 M12 13 C9.7 10.6 14.2 8.8 12 5.7',1.45);
const graph={
  mark:[
    solid('M1.5 8 L14.1 2.8 22.7 6.8 10.2 12.7 Z'),
    stroke('M2.2 12.2 L10.2 16.2 21.7 10.9 M2.2 16.2 L10.2 20.2 21.7 14.9',1.9)
  ],
  sound:[speaker,stroke('M14.6 8.5 Q18 12 14.6 15.5 M17.4 5.9 Q23.4 12 17.4 18.1',1.7)],
  quiet:[speaker,stroke('M15.2 9 L21.2 15 M21.2 9 L15.2 15',1.8)],
  settings:[
    stroke('M3 5.2 L6.5 5.2 M11.6 5.2 L21 5.2 M3 12 L13 12 M18.5 12 L21 12 M3 18.8 L6.5 18.8 M11.8 18.8 L21 18.8'),
    ring(9.2,5.2,2.2),ring(15.8,12,2.2),ring(9.4,18.8,2.2)
  ],
  rollers:[
    stroke('M3 5 L21 5 M3 19 L21 19'),
    ring(7.5,12,3.9),ring(16.5,12,3.9),dot(7.5,12,.75),dot(16.5,12,.75)
  ],
  part:[
    stroke('M4 8 L8 4 19.5 4 21 5.5 21 18.5 19.5 20 4 20 Z'),
    stroke('M7 9.5 L14.5 9.5 M7 13.5 L17 13.5',1.5),dot(17.5,7.5,.8)
  ],
  bolt:[solid('M13.2 1.7 L3.5 13.2 10.5 13.2 8.9 22.3 20.7 9.3 13.1 9.3 Z')],
  play:[solid('M6 3.6 Q5 3.1 5 4.5 L5 19.5 Q5 20.9 6 20.4 L20.2 12.4 Q21 12 20.2 11.6 Z')],
  close:[stroke('M5.3 5.3 L18.7 18.7 M18.7 5.3 L5.3 18.7',2)],
  arrow:[stroke('M3 12 L20.2 12 M14.3 5.9 L20.5 12 14.3 18.1',1.9)],
  tune:[stroke('M5 3 L5 8 M5 13 L5 21 M12 3 L12 13 M12 18 L12 21 M19 3 L19 6 M19 11 L19 21',1.5),
    solid('M2.8 8 L7.2 8 7.2 13 2.8 13 Z M9.8 13 L14.2 13 14.2 18 9.8 18 Z M16.8 6 L21.2 6 21.2 11 16.8 11 Z')],
  check:[stroke('M3.5 12.3 L9.3 17.8 20.5 5.8',2.45)],
  left:[chevronLeft],right:[chevronRight],
  roller:unitRoller,
  motor:[
    stroke('M5 8 L7.7 5.7 17.2 5.7 19 8 19 16 16.7 18.3 7.3 18.3 5 16 Z M2 10 L5 10 M2 14 L5 14 M19 10 L22 10 22 14 19 14 M8 18.5 L7.2 20 M16 18.5 L17 20'),
    stroke('M8.5 8.8 L8.5 15.2 M12 8.8 L12 15.2 M15.5 8.8 L15.5 15.2',1.25)
  ],
  twin:[
    stroke('M5.7 4.2 L18.3 4.2 Q21 4.2 21 7.3 Q21 10.4 18.3 10.4 L5.7 10.4 Q3 10.4 3 7.3 Q3 4.2 5.7 4.2 Z M5.7 13.6 L18.3 13.6 Q21 13.6 21 16.7 Q21 19.8 18.3 19.8 L5.7 19.8 Q3 19.8 3 16.7 Q3 13.6 5.7 13.6 Z'),
    stroke('M9 4.7 L7.7 9.8 M15.5 4.7 L14.2 9.8 M9 14.2 L7.7 19.2 M15.5 14.2 L14.2 19.2',1.3)
  ],
  shaft:[
    stroke('M2 10.3 L6 10.3 6 6.2 9.4 6.2 9.4 9.5 14.6 9.5 14.6 4.7 18 4.7 18 10.3 22 10.3 22 13.7 18 13.7 18 19.3 14.6 19.3 14.6 14.5 9.4 14.5 9.4 17.8 6 17.8 6 13.7 2 13.7 Z')
  ],
  belt:[
    stroke('M6.8 7 L17.2 7 C23 7 23 16.8 17.2 16.8 L6.8 16.8 C1 16.8 1 7 6.8 7 Z M5 19.7 L19 19.7'),
    ring(7.2,12,2.1,1.45),ring(16.8,12,2.1,1.45)
  ],
  parallel:[
    stroke('M2.8 5.4 L10.3 5.4 10.3 18.5 2.8 18.5 Z M13.7 5.4 L21.2 5.4 21.2 18.5 13.7 18.5 Z'),
    stroke('M5.2 9 L8 9 M16 9 L18.8 9 M5.2 15 L8 15 M16 15 L18.8 15',1.2)
  ],
  splitter:[
    stroke('M12 20.8 L12 14.5 Q12 11.5 8.5 9 L3.6 5.2 M12 14.5 Q12 11.5 15.5 9 L20.4 5.2 M3.4 10 L3.4 5 8.5 5 M20.6 10 L20.6 5 15.5 5',1.95),
    dot(12,17,1.15)
  ],
  array:[
    stroke('M2.3 5.1 L21.7 5.1 21.7 18.9 2.3 18.9 Z M7.1 5.6 L7.1 18.4 M12 5.6 L12 18.4 M16.9 5.6 L16.9 18.4',1.6),
    stroke('M4.6 3 L4.6 5 M9.5 3 L9.5 5 M14.5 3 L14.5 5 M19.4 3 L19.4 5 M4.6 19 L4.6 21 M9.5 19 L9.5 21 M14.5 19 L14.5 21 M19.4 19 L19.4 21',1.35)
  ],
  feeder:[
    stroke('M7.2 10.2 L8.8 3.2 17.5 3.2 15.8 10.2 Z M3 11.7 L21 11.7 19.5 18.8 4.5 18.8 Z M7 21 L17 21'),
    stroke('M7.5 15.2 L16.5 15.2',1.45)
  ],
  aligner:[
    stroke('M8 5 L16.2 4 16.4 8 M8 15.8 L16 15.8 16 20.2 8 20.2 Z M2.1 11 L7 11 M4.4 8.5 L7 11 4.4 13.5 M21.9 11 L17 11 M19.6 8.5 L17 11 19.6 13.5'),
    stroke('M10 9 L14 9 14 13.5 10 13.5 Z',1.25)
  ],
  servo:[
    stroke('M2.5 19.6 L21.5 19.6 M4 19 L4 8 8.1 8 8.1 12.4 M9.1 7.4 L15.3 4.7 19.2 9.8 M18.1 13.7 L16.4 16.5 M21 13.1 L21.6 15.8'),
    ring(8,7.8,2.1,1.45),ring(19.5,11.6,2.15,1.45)
  ],
  fins:[
    solid('M2.5 16.4 L21.5 16.4 21.5 20.3 2.5 20.3 Z'),
    stroke('M4.3 14.7 L4.3 6.9 M8.1 14.7 L8.1 4.7 M12 14.7 L12 3.7 M15.9 14.7 L15.9 4.7 M19.7 14.7 L19.7 6.9',1.85)
  ],
  fan:[ring(12,12,9.25,1.55),dot(12,12,1.55),blade,rotate(90,[blade]),rotate(180,[blade]),rotate(270,[blade])],
  pipe:[
    stroke('M3.2 3.5 L3.2 13 C3.2 23 15.2 23 15.2 13 L15.2 9.3 M8.6 3.5 L8.6 13 Q8.6 16.2 11.1 16.2 M20.8 20.5 L20.8 10.6 C20.8 .9 9 .9 9 10.6',1.8)
  ],
  liquid:[
    stroke('M3.4 7 L7 7 7 3.5 15.6 3.5 15.6 7 19.4 7 19.4 19.3 17.6 21 5.2 21 3.4 19.2 Z M19.6 9 L22 9 22 16 19.5 16'),
    stroke('M5.7 15.2 Q8.5 13 11.3 15.2 Q14.1 17.3 17.1 14.8',1.4),dot(8.2,10.9,.8)
  ],
  cryo:[
    stroke('M3.3 3.7 L20.7 3.7 20.7 19.5 3.3 19.5 Z M6.4 19.5 L6.4 21.5 M17.5 19.5 L17.5 21.5 M6.5 16.6 L17.5 16.6',1.55),
    stroke('M12 5.8 L12 14.2 M8.4 7.9 L15.6 12.1 M8.4 12.1 L15.6 7.9',1.55)
  ],
  pulse:[stroke('M2.3 13 L6.5 13 9.1 6.8 12.6 18.7 16 4.8 18.3 11.8 21.8 11.8',2.05)],
  steady:[ring(14.6,12,7.3),ring(14.6,12,2.4,1.5),stroke('M14.6 5 L14.6 9.3 M20.5 15.7 L17 13.7 M8.7 15.7 L12.2 13.7 M2 7.8 L6.6 7.8 M1.8 12 L5.1 12 M2.5 16.2 L6.7 16.2',1.35)],
  antijam:[
    stroke('M12 2.5 L20.5 5.9 20.5 11.5 C20.5 16.2 17.5 19.6 12 21.7 C6.5 19.6 3.5 16.2 3.5 11.5 L3.5 5.9 Z',1.65),
    stroke('M7.8 12.3 L10.6 15.1 16.6 8.8',1.95)
  ],
  separator:[
    stroke('M2.2 9.4 L15.3 3.5 21.6 7.1 8.3 13.1 Z M2.4 14 L8.2 17.5 21.2 11.7 M2.5 18.2 L8.1 21.2 20.7 15.7',1.55),
    stroke('M8.4 8.7 L13.1 6.5',1.15)
  ],
  thermal:[
    stroke('M2.7 8 L19.6 8 M16.3 4.7 L19.8 8 16.3 11.3 M21.3 16 L4.4 16 M7.7 12.7 L4.2 16 7.7 19.3',1.9)
  ],
  relay:[ring(5.8,16.6,2.1,1.55),ring(18.3,16.6,2.1,1.55),stroke('M1.7 16.6 L3.6 16.6 M20.5 16.6 L22.3 16.6 M7.4 15.2 L16.5 7.3 M11.5 6.7 L13.3 4.2 15.5 4.2',1.8)],
  purge:[heatWaves,stroke('M3 15.7 L17.4 15.7 M3 19.1 L14.7 19.1 M17.1 12.4 L20.5 8.6 20.5 3.2 M17.6 6 L20.5 2.9 23 6',1.7)],
  bypass:[ring(11.9,16.5,2.2,1.55),stroke('M2 16.5 L5.7 16.5 5.7 7.4 Q5.7 5.5 7.8 5.5 L16.2 5.5 Q18.3 5.5 18.3 7.2 L18.3 16.5 21.5 16.5 M18.7 13.3 L22 16.5 18.7 19.7',1.75)]
};

const clockFace=[ring(12,12,9),stroke('M12 6.1 L12 12 16 14.8',1.8)];
const noteFace=[stroke('M2.1 5.6 L21.9 5.6 21.9 18.4 2.1 18.4 Z'),ring(12,12,2.9,1.5),stroke('M4.8 9.2 L6.6 9.2 M17.4 14.8 L19.2 14.8',1.35)];
Object.assign(graph,{
  drive:[
    stroke('M9.5 2.8 L14.5 2.8 15.2 5.4 17.3 6.6 20 6 22 10.1 20.1 12 20.1 14 21.1 16.2 18 19.4 15.3 18.6 13.5 20.8 10 21 8.4 18.6 5.6 18.8 3.1 15.3 4.2 12.9 2.8 10.3 5 6.4 7.7 6.5 9.1 5.1 Z',1.65),ring(12,12,3.3,1.6)
  ],
  feed:[stroke('M7.3 3.5 L18.6 3.5 16.7 9.5 5.4 9.5 Z M2.8 17 L2.8 20 21.2 20 21.2 17',1.65),stroke('M12 11 L12 16.7 M8.8 13.7 L12 16.9 15.2 13.7',1.7)],
  cool:[
    stroke('M12 2.7 L12 21.3 M4 7.4 L20 16.6 M4 16.6 L20 7.4 M9.8 4.4 L12 6.7 14.2 4.4 M9.8 19.6 L12 17.3 14.2 19.6 M4.7 10.1 L7.8 9.6 7.4 6.7 M19.3 13.9 L16.2 14.4 16.6 17.3 M4.7 13.9 L7.8 14.4 7.4 17.3 M19.3 10.1 L16.2 9.6 16.6 6.7',1.5)
  ],
  skill:[stroke('M4.8 18.4 L4.8 12 12 12 12 6.4 M12 12 L19.2 12 19.2 18.4',1.7),ring(12,4.2,2.15),ring(4.8,20,1.9),ring(19.2,20,1.9)],
  points:[stroke('M11.8 2 L21.6 11.8 11.8 21.6 2 11.8 Z',1.65),stroke('M8.2 11.8 L15.4 11.8 M11.8 8.2 L11.8 15.4',1.85)],
  speed:[stroke('M3.1 18.2 C.9 12.9 4.1 5.3 12 5.3 C19.5 5.3 23.1 12.6 20.9 18.2 L3.1 18.2 Z'),stroke('M12 15 L17.4 9.2 M5 13 L6.7 13 M8.2 8.8 L9.2 10.2 M12.1 7.5 L12.1 9.1',1.45),dot(12,15.3,1.5)],
  capacity:[stroke('M2.8 5 L2.8 19.8 21.2 19.8',1.75),solid('M6 13.1 L8.9 13.1 8.9 17.5 6 17.5 Z M11.2 9.7 L14.1 9.7 14.1 17.5 11.2 17.5 Z M16.4 5.7 L19.3 5.7 19.3 17.5 16.4 17.5 Z')],
  heat:[stroke('M8.1 14.2 L8.1 5 Q8.1 2.6 10.6 2.6 Q13.1 2.6 13.1 5 L13.1 14.1 C17.2 16.9 15.3 21.6 10.6 21.6 C5.9 21.6 4.2 16.8 8.1 14.2 Z M16 6 L19.5 6 M16 10 L18.4 10',1.65),stroke('M10.6 9.3 L10.6 17.5',1.55),dot(10.6,17.8,1.7)],
  downshift:[stroke('M3.3 5.1 L7.8 5.1 11.1 11.1 14.2 8 20.4 17.4 M14.5 16.8 L20.8 18 21.2 11.5',1.95)],
  note:noteFace,
  install:[stroke('M12 2.6 L12 13.6 M7.8 9.4 L12 13.9 16.2 9.4 M3.2 16.1 L3.2 20.1 20.8 20.1 20.8 16.1',1.95)],
  lock:[stroke('M7.5 10 L7.5 7 Q7.5 2.9 12 2.9 Q16.5 2.9 16.5 7 L16.5 10 M4.6 10.1 L19.4 10.1 19.4 20.8 4.6 20.8 Z'),dot(12,14.2,1.25),stroke('M12 14.8 L12 17.2',1.5)],
  clock:clockFace,
  reset:[stroke('M3.1 8.8 C4.4 3.4 11.5 1.6 16.7 4.8 C22.4 8.1 22.1 15.6 17.9 19 C13 23.2 5.3 20.5 3.6 15.1 M3.4 3.9 L2.8 9.6 8.4 9.4',1.8)],
  auto:[stroke('M3.3 9 C4.9 4.8 10.8 2.9 15.5 4.7 Q18.2 5.8 20.1 8.5 M15.9 8.6 L20.5 9 20.4 4.5 M20.7 15 C19.1 19.3 13.2 21.2 8.4 19.4 Q5.8 18.5 3.9 15.7 M8.1 15.5 L3.5 15.1 3.6 19.5',1.55),
    solid('M10 8 L16 12 10 16 Z')],
  touch:[
    stroke('M7.4 14.4 L7.4 9.6 Q7.4 7.9 9.1 7.9 Q10.8 7.9 10.8 9.7 L10.8 13.4 12.4 12.5 14.1 13.2 15.9 12.8 18.7 14.1 18.2 18.5 16.1 21.3 10 21.3 5 16.2 Q4 14.8 5.3 13.8 Q6 13.4 7.4 14.4 Z',1.5),
    stroke('M4.3 9 C4.3 3.4 12.5 2.8 14.3 7.5 M2.1 7.2 Q3.9 1.6 9.6 1.9',1.25)
  ],
  info:[ring(12,12,9),dot(12,7.5,1.1),stroke('M11 11 L12 11 12 16.7 M10.7 16.7 L13.5 16.7',1.7)],
  warning:[stroke('M11.1 3.5 Q12 2 12.9 3.5 L21.6 18.8 Q22.1 20.2 20.6 20.2 L3.4 20.2 Q1.9 20.2 2.4 18.8 Z',1.75),stroke('M12 8.5 L12 13.1',1.9),dot(12,16.7,1.1)],
  wallet:[stroke('M3.1 7 L16.7 3.6 17.8 7 M3.1 7.2 L20.4 7.2 20.4 10.7 M20.4 16.7 L20.4 20 3.1 20 3.1 7.2 M15.7 10.7 L21.6 10.7 21.6 16.6 15.7 16.6 Q11.6 13.7 15.7 10.7 Z'),dot(16.9,13.7,.85)],
  log:[stroke('M5 2.8 L18.8 2.8 18.8 21.2 16.4 19.6 13.9 21.2 11.6 19.6 9.2 21.2 7 19.6 5 21.2 Z'),stroke('M8.2 7.3 L15.7 7.3 M8.2 11 L15.7 11 M8.2 14.6 L13.1 14.6',1.35)],
  vibrate:[stroke('M8 4.8 L16 4.8 16 19.2 8 19.2 Z M4.8 7.9 Q2.1 12 4.8 16.1 M19.2 7.9 Q21.9 12 19.2 16.1',1.65),dot(12,16.8,.75)],
  stop:[solid('M5 5 L19 5 19 19 5 19 Z')],
  fastest:[ring(14.3,13.7,7.25,1.65),stroke('M12 2.9 L16.3 2.9 M14.1 2.9 L14.1 5.8 M17.6 10.2 L14.2 14.2 M2 9.4 L6.1 9.4 M1.3 13.5 L5.1 13.5 M2.5 17.6 L6.1 17.6',1.5),dot(14.2,14.2,1)],
  bundle:[stroke('M2.3 8.8 L16 3.7 22 7.5 8 13.2 Z M2.3 8.8 L2.3 15.1 8 19.4 22 13.8 22 7.6 M8 13.5 L8 19.2 M8.3 6.6 L14.3 10.6 14.3 16.9',1.55)],
  flag:[stroke('M5.2 21 L5.2 3.1 M5.7 5 C10.8 .9 14.3 8.3 20.5 3.7 L20.5 13.5 C14.1 17.8 10.6 10.9 5.7 14.4',1.65)]
});

function paintShape(ctx,item){
  if(item.parts){
    ctx.save();ctx.translate(item.x,item.y);ctx.rotate(item.angle*Math.PI/180);ctx.translate(-item.x,-item.y);
    for(const p of item.parts)paintShape(ctx,p);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if(item.r!==undefined)ctx.arc(item.x,item.y,item.r,0,Math.PI*2);
  else for(const cmd of item.commands){
    switch(cmd[0]){
      case 'M':ctx.moveTo(cmd[1],cmd[2]);break;
      case 'L':ctx.lineTo(cmd[1],cmd[2]);break;
      case 'Q':ctx.quadraticCurveTo(cmd[1],cmd[2],cmd[3],cmd[4]);break;
      case 'C':ctx.bezierCurveTo(cmd[1],cmd[2],cmd[3],cmd[4],cmd[5],cmd[6]);break;
      case 'Z':ctx.closePath();break;
    }
  }
  if(item.fill)ctx.fill();
  else{ctx.lineWidth=item.weight;ctx.stroke();}
}

function drawIcon(ctx,kind,x,y,size=24,color='#191a17'){
  const items=graph[kind];
  if(!Array.isArray(items) || !(size>0))return;
  ctx.save();
  ctx.translate(x,y);ctx.scale(size/24,size/24);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineCap='round';ctx.lineJoin='round';
  for(const item of items)paintShape(ctx,item);
  ctx.restore();
}

module.exports={drawIcon};
