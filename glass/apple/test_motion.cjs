const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
async function labelContrast(page,actual){
 const labels=await page.evaluate(()=>[...document.querySelectorAll('[data-ink]')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,x:r.x,y:r.y,w:r.width,h:r.height,ink:getComputedStyle(e).color.match(/[\d.]+/g).map(Number)}}));
 const css=await page.addStyleTag({content:'[data-ink]{visibility:hidden!important}'});
 const plain=await page.screenshot();await css.evaluate(e=>e.remove());
 return page.evaluate(async({images,labels})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b]=await Promise.all(images.map(decode)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);
  return labels.map(l=>{
   let minimum=21,cores=0;for(let y=Math.max(0,Math.floor(l.y));y<Math.min(a.h,l.y+l.h);y++)for(let x=Math.max(0,Math.floor(l.x));x<Math.min(a.w,l.x+l.w);x++){
    const k=(y*a.w+x)*4,fg=Array.from(a.data.slice(k,k+3)),bg=Array.from(b.data.slice(k,k+3));if(!fg.every((v,i)=>Math.abs(v-l.ink[i])<=3)||fg.every((v,i)=>Math.abs(v-bg[i])<10))continue;
    const L=lum(fg),B=lum(bg);minimum=Math.min(minimum,(Math.max(L,B)+.05)/(Math.min(L,B)+.05));cores++;
   }return {text:l.text,minimum,cores};
  });
 },{images:[actual,plain].map(x=>x.toString('base64')),labels});
}
function stats(values){assert(values.length);const v=[...values].sort((a,b)=>a-b);return {samples:v.length,p50:v[Math.ceil(v.length*.5)-1],p95:v[Math.ceil(v.length*.95)-1],over25ms:v.filter(x=>x>25).length};}
function compare(a,b,radius){
 assert.equal(a.width,b.width);assert.equal(a.height,b.height);
 let edge=0,corner=0,center=0,ne=0,nc=0,ni=0;
 const {width:w,height:h}=a;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const qx=Math.abs(x+.5-w/2)-(w/2-radius),qy=Math.abs(y+.5-h/2)-(h/2-radius);
  const d=Math.hypot(Math.max(0,qx),Math.max(0,qy))+Math.min(0,Math.max(qx,qy))-radius;
  const k=(y*w+x)*4,v=[0,1,2].reduce((s,c)=>s+Math.abs(a.pixels[k+c]-b.pixels[k+c]),0)/3;
  if(d<=-2&&d>=-12){edge+=v;ne++;if(qx>0&&qy>0){corner+=v;nc++;}}
  if(d<-20){center+=v;ni++;}
  assert.equal(a.pixels[k+3],b.pixels[k+3],'coverage changed at fixed geometry');
 }
 return {edge:edge/ne,corner:corner/nc,center:center/ni,samples:{edge:ne,corner:nc,center:ni}};
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[],optics:[]};let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/motion.html`;
 for(const width of [860,390]){
  let before;
  for(const baseline of [true,false]){
   const page=await browser.newPage({viewport:{width,height:700},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   const prefix=`motion-${baseline?'before':'after'}-${width}`;
   const item={width,dpr:1,baseline,errors,states:[]};report.cases.push(item);
   async function load(probe){await page.goto(url+'?'+new URLSearchParams({...baseline?{baseline:'1'}:{},...probe===undefined?{}:{probe:String(probe)}}));await page.waitForFunction(()=>window.motionLab);await page.waitForFunction(()=>document.querySelector('#plane').querySelector('.ag-optical-layer')?.width>1);}
   async function capture(name){
    const full=prefix+'-'+name+'.png',actual=await page.screenshot({path:path.join(out,full)});
    const box=await page.locator('#plane').boundingBox(),crop=prefix+'-'+name+'-edge.png';
    await page.screenshot({path:path.join(out,crop),clip:{x:Math.floor(box.x)-4,y:Math.floor(box.y)-4,width:Math.ceil(box.width)+8,height:Math.ceil(box.height)+8}});
    const contrast=await labelContrast(page,actual);for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify(l));
    item.states.push({name,box,contrast});report.captures.push({width,dpr:1,baseline,name,full,crop});
   }
   await load(.5);await capture('fixed-midpoint');assert.equal(await page.evaluate(()=>motionLab.status().lastUsed),'webgl2');
   const data=await page.evaluate(()=>({render:motionLab.getRender(),frame:motionLab.history.at(-1),geometry:motionLab.geometry.geometryOf(document.querySelector('#plane'))}));
   assert.equal(data.frame.progress,.5);assert.equal(data.frame.boxWidth,217);assert.equal(data.frame.boxHeight,108);
   if(baseline)before=data;else{
    assert.deepEqual(before.geometry,data.geometry);const metrics=compare(before.render,data.render,data.geometry.outer.radius);report.optics.push({width,dpr:1,...metrics,baselineStrength:before.frame.strength,enhancedStrength:data.frame.strength});
    assert(metrics.edge>.02&&metrics.corner>.02&&metrics.center<.01,JSON.stringify(metrics));
   }
   await load();await capture('closed');
   const trigger=page.locator('#trigger'),plane=page.locator('#plane');
   await trigger.dispatchEvent('pointerdown',{pointerId:1,clientX:width/2,clientY:180,bubbles:true});assert.equal(await plane.getAttribute('data-pressed'),'true');
   await trigger.dispatchEvent('pointercancel',{pointerId:1,bubbles:true});assert.equal(await plane.getAttribute('data-pressed'),null);assert.equal(await plane.getAttribute('data-energized'),null);assert.equal(await trigger.getAttribute('aria-expanded'),'false');
   await trigger.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().target===1);
   assert.equal(await trigger.getAttribute('aria-expanded'),'true');await trigger.blur();await capture('open');
   await page.getByRole('button',{name:'High tide'}).focus();await page.keyboard.press('Escape');
   assert(await trigger.evaluate(e=>document.activeElement===e));assert.equal(await trigger.getAttribute('aria-expanded'),'false');
   await page.waitForFunction(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().target===0);
   if(!baseline){
    // Reversal is requested during a real animated frame, not by seeking the test probe.
    const reversal=await page.evaluate(async()=>{const t=document.querySelector('#trigger');t.click();let observed;for(let i=0;i<60;i++){await new Promise(r=>requestAnimationFrame(r));const s=motionLab.motion.getState();if(s.progress>.07&&s.progress<.85){observed=s;t.click();break;}}return observed;});
    assert(reversal&&reversal.target===1);await page.waitForFunction(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().target===0);
    item.reversal=reversal;
   }
   await trigger.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().target===1);
   await page.getByRole('button',{name:'Low tide'}).click();assert.match(await page.locator('#status').innerText(),/Low tide selected/);assert(await trigger.evaluate(e=>document.activeElement===e));await page.waitForFunction(()=>motionLab.motion.getState().settled);
   await page.emulateMedia({reducedMotion:'reduce'});await trigger.focus();await page.keyboard.press('Enter');assert(await page.evaluate(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().progress===1));assert.equal(await trigger.getAttribute('aria-expanded'),'true');
   await page.getByLabel('Use solid surfaces').check();await page.waitForFunction(()=>document.querySelector('#plane').dataset.opaque==='true');await trigger.blur();await capture('reduced-solid');
   await page.keyboard.press('Escape');await trigger.focus();await page.keyboard.press('Escape');assert(await page.evaluate(()=>motionLab.motion.getState().settled&&motionLab.motion.getState().progress===0));
   const history=await page.evaluate(()=>motionLab.history);
   for(const h of history){assert(h.progress>=0&&h.progress<=1&&h.minimumContrast>=4.5);assert(Math.abs(h.boxWidth-h.width)<.1&&Math.abs(h.boxHeight-h.height)<.1);}
   item.frames=history.length;item.renderTiming=stats(history.map(h=>h.renderMs));
   const intervals=history.slice(1).flatMap((h,i)=>history[i].settled?[]:[h.t-history[i].t]);if(intervals.length)item.frameTiming=stats(intervals);
   item.minInteriorContrast=Math.min(...history.map(h=>h.minimumContrast));
   item.cache=await page.evaluate(()=>motionLab.optics.getCacheStats());assert(item.cache.sceneReads<item.cache.lensRenders&&item.cache.lensReuses>0,JSON.stringify(item.cache));
   item.backend=await page.evaluate(()=>motionLab.status());assert.equal(item.backend.lastUsed,'webgl2');
   if(!baseline){assert(item.frameTiming.p50<=34&&item.frameTiming.p95<=50,JSON.stringify(item.frameTiming));}
   await page.evaluate(()=>{motionLab.dispose();motionLab.dispose();});assert.equal(await plane.locator('canvas').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
 }
 const fallback=await browser.newPage({viewport:{width:390,height:700},deviceScaleFactor:1});
 await fallback.goto(url+'?cpu=1');await fallback.waitForFunction(()=>window.motionLab);
 await fallback.locator('#trigger').focus();await fallback.keyboard.press('Enter');
 assert(await fallback.evaluate(()=>motionLab.status().lastUsed==='cpu'&&motionLab.motion.getState().settled&&motionLab.motion.getState().progress===1));
 report.cpuFallback={instant:true,status:await fallback.evaluate(()=>motionLab.status())};await fallback.close();
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'motion.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
