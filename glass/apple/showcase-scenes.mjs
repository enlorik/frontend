// Original painted material scenes: a coastal illustration and a scientific
// contrast chart, generated from geometry; no external assets or copied UI.
function seedRandom(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function patch(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
export function paintCoast(ctx,w,h,evening=false){
 const horizon=h*.43,random=seedRandom(73921);
 const sky=ctx.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,evening?'#172b4c':'#7199ab');sky.addColorStop(.59,evening?'#6d7296':'#b8d7ce');sky.addColorStop(1,evening?'#edb6a2':'#efe6cb');ctx.fillStyle=sky;ctx.fillRect(0,0,w,horizon+1);
 const sunX=w*.69,sunY=h*.24,sunR=Math.min(w*.095,h*.12),halo=ctx.createRadialGradient(sunX,sunY,0,sunX,sunY,sunR*2.7);halo.addColorStop(0,evening?'#fff5cd':'#fff9d8');halo.addColorStop(.32,evening?'#f8ceac88':'#fff8dd99');halo.addColorStop(1,'#ffffff00');ctx.fillStyle=halo;ctx.fillRect(0,0,w,horizon);
 ctx.fillStyle=evening?'#fff0c8':'#fff7dd';ctx.beginPath();ctx.arc(sunX,sunY,sunR*.72,0,Math.PI*2);ctx.fill();
 for(let j=0;j<20;j++){const y=h*(.12+random()*.23),x=w*random(),l=w*(.04+random()*.22);ctx.strokeStyle=evening?'#d2b7c72a':'#f3f5e539';ctx.lineWidth=1+random()*2;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+l*.45,y-4,x+l,y+1);ctx.stroke();}
 const sea=ctx.createLinearGradient(0,horizon,0,h);sea.addColorStop(0,evening?'#8896a6':'#a0c9c4');sea.addColorStop(.36,evening?'#456c80':'#579794');sea.addColorStop(1,evening?'#172c47':'#254e64');ctx.fillStyle=sea;ctx.fillRect(0,horizon,w,h-horizon);
 const layers=[
  [[0,.39],[.11,.34],[.21,.38],[.32,.30],[.43,.37],[.54,.42],[.67,.43],[1,.43]],
  [[0,.39],[.08,.32],[.16,.35],[.24,.42],[.34,.435],[.48,.46],[0,.49]],
  [[1,.31],[.92,.34],[.87,.31],[.78,.40],[.70,.42],[.62,.45],[.8,.47],[1,.51]]
 ];
 patch(ctx,layers[0].map(([x,y])=>[x*w,y*h]),evening?'#53657e':'#8eaeb2');
 patch(ctx,layers[1].map(([x,y])=>[x*w,y*h]),evening?'#2a465d':'#4c7a80');
 patch(ctx,layers[2].map(([x,y])=>[x*w,y*h]),evening?'#1f3a50':'#456d74');
 for(let i=0;i<350;i++){const t=random(),y=horizon+(h-horizon)*t,x=random()*w,l=(3+random()*36)*(0.4+t*1.1);ctx.strokeStyle=(i%3===0?(evening?'#f4dbb66b':'#e6f4d75c'):(evening?'#90b8c431':'#c3e3da45'));ctx.lineWidth=.6+t*.9;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+l*.4,y-1.6,x+l,y);ctx.stroke();}
 for(let i=0;i<75;i++){const t=random(),y=horizon+t*(h-horizon),spread=(.02+t*.15)*w,x=sunX+(random()-.5)*spread*2;ctx.strokeStyle=evening?'#ffd9a96f':'#fcf2ce75';ctx.lineWidth=.7+t;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+2+random()*w*.035,y);ctx.stroke();}
 patch(ctx,[[0,h*.84],[w*.07,h*.80],[w*.12,h*.85],[w*.24,h*.88],[w*.31,h*.91],[w*.45,h],[0,h]],evening?'#162c40':'#244c52');
 for(let i=0;i<30;i++){const x=random()*w*.29,y=h*(.87+random()*.13),len=3+random()*12;ctx.strokeStyle=evening?'#64809255':'#8aaba360';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len,y-1);ctx.stroke();}
}
export function paintStripes(ctx,w,h,alternate=false){
 const cell=24;ctx.fillStyle='#153647';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(w*.5,h*.5);ctx.rotate(alternate?-.22:.22);
 for(let i=-Math.ceil((w+h)/cell);i<Math.ceil((w+h)/cell);i++){
  ctx.fillStyle=i%4===0?'#e7d4a9':i%2===0?'#dbe9df':'#26566a';ctx.fillRect(i*cell,-w-h,cell*.57,(w+h)*2);
 }
 ctx.restore();
 for(let y=18;y<h;y+=32){ctx.strokeStyle='#142e43';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(w*.27,y-12,w*.66,y+18,w,y);ctx.stroke();}
 const x=w*.72,y=h*.30,r=Math.min(w*.11,h*.16);ctx.strokeStyle='#fcf1d0';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
}
