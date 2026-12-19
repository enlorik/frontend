const {chromium,webkit,firefox}=require('playwright');
const matrixEngine=process.env.GLASS_MATRIX_ENGINE;
const engine=matrixEngine??'chromium',browserType={chromium,webkit,firefox}[engine];
if(!browserType)throw new Error('Unsupported matrix engine '+engine);
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
async function labelContrast(page,actual){
 const labels=await page.evaluate(()=>[...document.querySelectorAll('[data-ink]')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,x:r.x,y:r.y,w:r.width,h:r.height,ink:getComputedStyle(e).color.match(/[\d.]+/g).map(Number)}}));
 const css=await page.addStyleTag({content:'[data-ink]{visibility:hidden!important}'});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const plain=await page.screenshot();await css.evaluate(e=>e.remove());
 return page.evaluate(async({images,labels})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b]=await Promise.all(images.map(decode)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);
  const dpr=devicePixelRatio;
  return labels.map(l=>{
   l={...l,x:l.x*dpr,y:l.y*dpr,w:l.w*dpr,h:l.h*dpr};
   let minimum=21,cores=0;for(let y=Math.max(0,Math.floor(l.y));y<Math.min(a.h,l.y+l.h);y++)for(let x=Math.max(0,Math.floor(l.x));x<Math.min(a.w,l.x+l.w);x++){
    const k=(y*a.w+x)*4,fg=Array.from(a.data.slice(k,k+3)),bg=Array.from(b.data.slice(k,k+3));if(!fg.every((v,i)=>Math.abs(v-l.ink[i])<=3)||fg.every((v,i)=>Math.abs(v-bg[i])<10))continue;
    const L=lum(fg),B=lum(bg);minimum=Math.min(minimum,(Math.max(L,B)+.05)/(Math.min(L,B)+.05));cores++;
   }return {text:l.text,minimum,cores};
  });
 },{images:[actual,plain].map(x=>x.toString('base64')),labels});
}
const os=require('node:os');
const stats=v=>{const x=[...v].sort((a,b)=>a-b);return {samples:x.length,p50:x[Math.ceil(x.length*.5)-1],p95:x[Math.ceil(x.length*.95)-1],max:x.at(-1),over25ms:x.filter(n=>n>25).length}};
const toggleTiming=async page=>{const sample=await page.evaluate(async()=>{const frames=[],updates=[];for(let i=0;i<8;i++){const a=await new Promise(requestAnimationFrame),start=performance.now();document.querySelector('#alternate').click();updates.push(performance.now()-start);const b=await new Promise(requestAnimationFrame);frames.push(b-a);}return {frames,updates};});return {timing:stats(sample.frames),syncTiming:stats(sample.updates)};};
const metric=async(page,bytes,box)=>page.evaluate(async({data,box})=>{
 const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const a=ctx.getImageData(0,0,c.width,c.height).data,dpr=devicePixelRatio;
 const sample=(left,top,right,bottom)=>{const vals=[];for(let y=Math.ceil((box.y+top)*dpr);y<Math.floor((box.y+bottom)*dpr);y++)for(let x=Math.ceil((box.x+left)*dpr);x<Math.floor((box.x+right)*dpr);x++){const k=(y*c.width+x)*4;vals.push(.2126*a[k]+.7152*a[k+1]+.0722*a[k+2])}const mean=vals.reduce((s,v)=>s+v,0)/vals.length;return {mean,detail:Math.sqrt(vals.reduce((s,v)=>s+(v-mean)**2,0)/vals.length),samples:vals.length};};
 return {imagePixels:[c.width,c.height],edge:sample(28,3,box.width-28,8),center:sample(28,11,box.width-28,15),corner:sample(12,9,23,17)};
},{data:bytes.toString('base64'),box});

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={commit:process.env.GITHUB_SHA??null,cpu:os.cpus()[0]?.model,platform:os.platform(),arch:os.arch(),engine,physicalDevice:false,cases:[],captures:[],fallbacks:[],defaults:[]};let browser;
try{
 browser=await browserType.launch(engine==='chromium'?{...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:[...(process.env.CHROMIUM_PATH?['--no-sandbox']:[]),...(matrixEngine?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]}:{});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/showcase.html`;
 const sizes=matrixEngine?[390,620,960].flatMap(width=>[1,2,3].map(dpr=>[width,dpr])):[[860,1],[390,1]];
 for(const [width,dpr] of sizes)for(const scene of matrixEngine?['stripes',...(width===390&&dpr===3?['media']:[]),...(width===960&&dpr===1?['notes']:[])]:['media','notes','stripes']){
  let reference;
  for(const baseline of [true,false]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:dpr}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'?scene='+scene+(baseline?'&baseline=1':'&optical=1'));await page.waitForFunction(()=>window.showcase);await page.waitForTimeout(100);
   const item={width,dpr,scene,baseline,environment:await page.evaluate(()=>({ua:navigator.userAgent,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,media:{contrast:matchMedia('(prefers-contrast: more)').matches,transparency:matchMedia('(prefers-reduced-transparency: reduce)').matches},compact:matchMedia('(max-width:620px)').matches}))};
   assert.equal(item.environment.dpr,dpr);assert.equal(item.environment.viewport[0],width);report.cases.push(item);
   const prefix=matrixEngine?`matrix-${engine}-${baseline?'solid':'optical'}-${width}-dpr${dpr}-${scene}`:`showcase-${baseline?'before':'after'}-${width}-${scene}`,group=page.locator(scene==='notes'?'.reader-head':'.controls');
   const capture=async(name)=>{await page.mouse.move(1,1);const full=prefix+'-'+name+'.png',bytes=await page.screenshot({path:path.join(out,full)}),box=await group.boundingBox();
    const contrast=await labelContrast(page,bytes);
    const crops=[];for(const [part,loc] of [['group',group],['navigation',page.locator('.nav')]]){const b=await loc.boundingBox(),f=prefix+'-'+name+'-'+part+'-rim.png';const x=Math.max(0,Math.floor(b.x)-4),y=Math.max(0,Math.floor(b.y)-4);await page.screenshot({path:path.join(out,f),clip:{x,y,width:Math.min(width-x,Math.ceil(b.width)+8),height:Math.min(900-y,Math.ceil(b.height)+8)}});crops.push(f);}
    report.captures.push({width,dpr,scene,baseline,name,full,crops});for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({scene,width,baseline,name,...l}));const optical=await metric(page,bytes,box);assert.deepEqual(optical.imagePixels,[width*dpr,900*dpr]);return {box,contrast,optical};};
   item.initial=await capture('initial');if(baseline)reference=item.initial;else{assert.deepEqual(item.initial.box,reference.box,'paired group geometry changed');if(scene==='stripes')assert(item.initial.optical.edge.detail>reference.optical.edge.detail+.5,'stripe transmission not visible');}
   assert.equal(await page.locator('[aria-current=page]').getAttribute('data-scene'),scene);
   if(scene==='media'){const recipe=await group.evaluate(e=>showcase.geometry.materialOf(e));assert.equal(recipe.appearancePolicy,'media');assert.equal(recipe.tintOpacity,.65);assert.equal(recipe.scatter,0);if(!baseline)assert.equal(await group.getAttribute('data-appearance-policy'),'media');}
   assert.equal(await page.locator('.ag-optical-layer').count(),!baseline&&scene!=='notes'?1:0);
   if(scene==='notes'){
    await page.locator('.entry p').first().evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);getSelection().removeAllRanges();getSelection().addRange(r);});assert((await page.evaluate(()=>getSelection().toString())).includes('Salt'));
    await page.evaluate(()=>getSelection().removeAllRanges());
    item.timing=stats(await page.evaluate(async()=>{const v=document.querySelector('.scrollport'),t=[];for(let i=0;i<8;i++){const a=await new Promise(requestAnimationFrame);v.scrollTop=i%2?70:120;const b=await new Promise(requestAnimationFrame);t.push(b-a);}return t;}));
    if(!baseline){await page.waitForFunction(()=>showcase.chrome.getState().start>0);item.scrolled=await capture('scrolled');await page.getByText('Latest note').click();assert.equal(await page.evaluate(()=>location.hash),'#log-3');}
   }else{
    const original=await page.locator('.scene').evaluate(c=>c.toDataURL());await page.locator('#alternate').focus();await page.keyboard.press('Enter');assert(await page.locator('#alternate').evaluate(e=>e.matches(':focus-visible')));assert.equal(await page.locator('#alternate').getAttribute('aria-pressed'),'true');assert.notEqual(await page.locator('.scene').evaluate(c=>c.toDataURL()),original);
    item.changed=await capture('alternate');await page.locator('#save').focus();await page.keyboard.press('Space');assert.equal(await page.locator('#status').innerText(),'Saved to journal');item.saved=await capture('saved');await page.reload();await page.waitForFunction(()=>window.showcase);assert.equal(await page.locator('#save').getAttribute('aria-pressed'),'true');await page.locator('#save').click();
    Object.assign(item,await toggleTiming(page));
    await page.locator('#alternate').dispatchEvent('pointerdown',{pointerId:1,bubbles:true,clientX:10,clientY:10});assert.equal(await group.getAttribute('data-pressed'),'true');await page.locator('#alternate').dispatchEvent('pointercancel',{pointerId:1,bubbles:true});assert.equal(await group.getAttribute('data-pressed'),null);
   }
   await page.getByLabel('Use solid surfaces').check();await page.waitForFunction(()=>[...document.querySelectorAll('[data-glass]')].every(e=>e.dataset.opaque==='true'));if(scene==='notes'){await page.waitForFunction(()=>showcase.chrome.getState().solid);await page.locator('.scrollport').evaluate(v=>v.scrollTop=0);await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(100);}if(scene!=='notes')assert.match(await group.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);item.solid=await capture('solid');
   await page.evaluate(()=>showcase.dispose());assert.equal(await page.locator('.ag-optical-layer').count(),0);if(matrixEngine&&!baseline&&scene==='stripes'){await page.locator('[data-scene=notes]').click();await page.waitForFunction(()=>window.showcase?.sceneName==='notes');assert(await page.getByLabel('Use solid surfaces').isChecked());await page.waitForFunction(()=>showcase.chrome.getState().solid);await page.evaluate(()=>showcase.dispose());}assert.deepEqual(errors,[]);await page.close();
  }
  const fallback=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:dpr}),errors=[];fallback.on('pageerror',e=>errors.push(String(e)));await fallback.goto(url+'?scene='+scene+'&fallback=blur');await fallback.waitForFunction(()=>window.showcase);assert.equal(await fallback.locator('.ag-optical-layer').count(),0);
  const target=fallback.locator(scene==='notes'?'.reader-head':'.controls');await fallback.waitForTimeout(100);
  if(!matrixEngine){if(scene!=='notes')assert.equal(await target.getAttribute('data-dom-mode'),'blur');}
  else{
   const row={width,dpr,scene,mode:await target.getAttribute('data-dom-mode'),syntax:await fallback.evaluate(()=>showcase.backdrop.supportsBlur)};
   report.fallbacks.push(row);row.blurQualification=row.syntax?'not measured for this scene':'syntax unavailable; solid';assert.equal(row.mode,row.syntax?'blur':'solid');
   const prefix=`matrix-${engine}-fallback-${width}-dpr${dpr}-${scene}`;
   const box=await target.boundingBox(),full=prefix+'.png',bytes=await fallback.screenshot({path:path.join(out,full)});
   row.contrast=await labelContrast(fallback,bytes);for(const l of row.contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({engine,width,dpr,...l}));
   row.filtered=await metric(fallback,bytes,box);assert.deepEqual(row.filtered.imagePixels,[width*dpr,900*dpr]);
   const crop=prefix+'-edge.png',x=Math.max(0,Math.floor(box.x)-4),y=Math.max(0,Math.floor(box.y)-4);await fallback.screenshot({path:path.join(out,crop),clip:{x,y,width:Math.min(width-x,Math.ceil(box.width)+8),height:Math.min(900-y,Math.ceil(box.height)+8)}});
   report.captures.push({width,dpr,scene,mode:'fallback',full,crops:[crop]});
   if(scene==='stripes'&&row.mode==='blur'){
    const css=await fallback.addStyleTag({content:'[data-dom-glass]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});await fallback.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const unfiltered=await fallback.screenshot({path:path.join(out,prefix+'-unfiltered.png')});row.unfiltered=await metric(fallback,unfiltered,box);await css.evaluate(e=>e.remove());
    row.blurDetailReduction=row.unfiltered.center.detail-row.filtered.center.detail;
    row.measuredBlur=row.blurDetailReduction>.5;
    row.blurQualification=row.measuredBlur?'measured':'syntax-only; do not enable this deployment candidate';
    // Chromium's previously measured blur is a regression gate. Other engines
    // are qualified by actual pixels, not brand or a syntax-support claim.
    if(engine==='chromium')assert(row.measuredBlur,JSON.stringify({engine,width,dpr,reason:'previously verified blur regressed',filtered:row.filtered,unfiltered:row.unfiltered}));
   }else if(row.mode==='solid')assert.match(await target.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);
   await fallback.getByLabel('Use solid surfaces').check();await fallback.waitForFunction(()=>[...document.querySelectorAll('[data-glass]')].every(e=>e.dataset.domMode==='solid'&&e.dataset.opaque==='true'));
   await fallback.evaluate(()=>showcase.dispose());assert.equal(await fallback.locator('.ag-optical-layer').count(),0);
  }
  assert.deepEqual(errors,[]);await fallback.close();
  // The actual unqualified fallback is solid regardless of CSS syntax. It is
  // a separate navigation path, not a relabelled screenshot of failed blur.
  const safe=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:dpr}),safeErrors=[];
  safe.on('pageerror',e=>safeErrors.push(String(e)));
  await safe.goto(url+'?scene='+scene+'&fallback=1');await safe.waitForFunction(()=>window.showcase);
  assert.equal(await safe.evaluate(()=>showcase.nativeRequested),false);
  assert.equal(await safe.locator('.ag-optical-layer').count(),0);
  assert(await safe.locator('[data-dom-glass]').evaluateAll(els=>els.every(e=>e.dataset.domMode==='solid'&&e.dataset.opaque==='true'&&['','none'].includes(getComputedStyle(e).getPropertyValue('backdrop-filter'))&&['','none'].includes(getComputedStyle(e).getPropertyValue('-webkit-backdrop-filter')))));
  const safeTarget=safe.locator(scene==='notes'?'.reader-head':'.controls');
  assert.match(await safeTarget.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);
  if(matrixEngine){
   const row=report.fallbacks.at(-1),prefix=`matrix-${engine}-safe-${width}-dpr${dpr}-${scene}`,box=await safeTarget.boundingBox(),full=prefix+'.png',bytes=await safe.screenshot({path:path.join(out,full)});
   row.safe={mode:'solid',contrast:await labelContrast(safe,bytes),optical:await metric(safe,bytes,box)};
   for(const l of row.safe.contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({engine,width,dpr,mode:'safe',...l}));
   assert.deepEqual(row.safe.optical.imagePixels,[width*dpr,900*dpr]);
   if(scene==='stripes')assert(row.safe.optical.center.detail<1,'solid fallback must not reveal stripe detail');
   const crop=prefix+'-edge.png',x=Math.max(0,Math.floor(box.x)-4),y=Math.max(0,Math.floor(box.y)-4);
   await safe.screenshot({path:path.join(out,crop),clip:{x,y,width:Math.min(width-x,Math.ceil(box.width)+8),height:Math.min(900-y,Math.ceil(box.height)+8)}});
   report.captures.push({width,dpr,scene,mode:'safe',full,crops:[crop]});
   if(scene!=='notes'){await safe.locator('#alternate').focus();await safe.keyboard.press('Enter');assert.equal(await safe.locator('#alternate').getAttribute('aria-pressed'),'true');}else{assert(await safe.evaluate(()=>showcase.chrome.getState().solid));await safe.getByText('Latest note').click();assert.equal(await safe.evaluate(()=>location.hash),'#log-3');}
   await safe.evaluate(()=>showcase.dispose());assert.equal(await safe.locator('.ag-optical-layer').count(),0);
  }
  assert.deepEqual(safeErrors,[]);await safe.close();
  // Ordinary links, not a query-selected fallback. Test both owned scenes at
  // the measured expensive mobile density, plus DPR1 in the standard suite.
  if(scene!=='notes'&&width===390&&dpr===(matrixEngine?3:1)){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:dpr}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'?scene='+scene);await page.waitForFunction(()=>window.showcase);await page.waitForTimeout(100);
   const item={width,dpr,scene,environment:await page.evaluate(()=>({ua:navigator.userAgent,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio})),mode:'solid-default'};
   report.defaults.push(item);
   assert.equal(await page.evaluate(()=>showcase.defaultSolid&&showcase.optics===undefined&&!showcase.opticalRequested&&!showcase.fallback),true);
   assert.equal(await page.locator('.ag-optical-layer').count(),0);
   assert(await page.locator('[data-dom-glass]').evaluateAll(els=>els.every(e=>e.dataset.domMode==='solid'&&e.dataset.opaque==='true'&&['','none'].includes(getComputedStyle(e).getPropertyValue('backdrop-filter'))&&['','none'].includes(getComputedStyle(e).getPropertyValue('-webkit-backdrop-filter')))));
   const group=page.locator('.controls'),prefix=matrixEngine?`matrix-${engine}-default-${width}-dpr${dpr}-${scene}`:`showcase-default-${width}-${scene}`;
   const capture=async name=>{const full=prefix+'-'+name+'.png',bytes=await page.screenshot({path:path.join(out,full)}),box=await group.boundingBox(),contrast=await labelContrast(page,bytes),optical=await metric(page,bytes,box),crops=[];
    assert.deepEqual(optical.imagePixels,[width*dpr,900*dpr]);for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({scene,default:true,name,...l}));
    for(const [part,loc] of [['group',group],['navigation',page.locator('.nav')]]){const b=await loc.boundingBox(),f=prefix+'-'+name+'-'+part+'-rim.png',x=Math.max(0,Math.floor(b.x)-4),y=Math.max(0,Math.floor(b.y)-4);await page.screenshot({path:path.join(out,f),clip:{x,y,width:Math.min(width-x,Math.ceil(b.width)+8),height:Math.min(900-y,Math.ceil(b.height)+8)}});crops.push(f);}
    report.captures.push({width,dpr,scene,mode:'default',name,full,crops});return {box,contrast,optical};};
   item.initial=await capture('initial');assert.deepEqual(item.initial.box,reference.box,'ordinary route changed group geometry');assert(item.initial.optical.center.detail<1,'ordinary default not opaque');
   const original=await page.locator('.scene').evaluate(c=>c.toDataURL());await page.locator('#alternate').focus();await page.keyboard.press('Enter');assert(await page.locator('#alternate').evaluate(e=>e.matches(':focus-visible')));assert.equal(await page.locator('#alternate').getAttribute('aria-pressed'),'true');assert.notEqual(await page.locator('.scene').evaluate(c=>c.toDataURL()),original);item.focused=await capture('focused');
   await page.locator('#save').focus();await page.keyboard.press('Space');assert.equal(await page.locator('#status').innerText(),'Saved to journal');await page.reload();await page.waitForFunction(()=>window.showcase);assert.equal(await page.locator('#save').getAttribute('aria-pressed'),'true');await page.locator('#save').click();
   await page.locator('#alternate').dispatchEvent('pointerdown',{pointerId:1,bubbles:true,clientX:10,clientY:10});assert.equal(await group.getAttribute('data-pressed'),'true');await page.locator('#alternate').dispatchEvent('pointercancel',{pointerId:1,bubbles:true});assert.equal(await group.getAttribute('data-pressed'),null);
   Object.assign(item,await toggleTiming(page));
   const comparison=report.cases.find(x=>x.scene===scene&&x.width===width&&x.dpr===dpr&&!x.baseline);item.opticalTiming=comparison.timing;item.opticalSyncTiming=comparison.syncTiming;item.within60HzBudget=item.timing.p95<=16.7;
   // An overloaded runner can miss a rAF even for solid; bound synchronous
   // work against the same-session optical path rather than claiming 60Hz.
   if(matrixEngine)assert(item.syncTiming.p95<=Math.max(30,comparison.syncTiming.p95*.75),JSON.stringify({engine,scene,default:item.syncTiming,optical:comparison.syncTiming}));
   const other=scene==='media'?'stripes':'media';await page.locator('[data-scene='+other+']').click();await page.waitForFunction(s=>window.showcase?.sceneName===s,other);assert.equal(await page.evaluate(()=>showcase.defaultSolid),true);assert(!new URL(page.url()).searchParams.has('fallback')&&!new URL(page.url()).searchParams.has('optical'));
   await page.getByRole('link',{name:'Inspect optical glass (slower)'}).click();await page.waitForFunction(()=>window.showcase?.optical);assert.equal(await page.locator('.ag-optical-layer').count(),1);
   await page.evaluate(()=>showcase.dispose());assert.equal(await page.locator('.ag-optical-layer').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
 }
 if(matrixEngine){
  assert.equal(report.cases.length,22);assert.equal(report.fallbacks.length,11);assert.equal(report.defaults.length,2);
  const page=await browser.newPage();await page.goto(url);await page.waitForFunction(()=>window.showcase);
  report.webgl=await page.evaluate(async()=>{
   const {createWebGLSceneBackend}=await import('./webgl-renderer.mjs'),{renderLens}=await import('./cpu-renderer.mjs'),{boundary}=await import('./geometry.mjs');
   const backend=createWebGLSceneBackend(),initial=backend.getStatus(),dpr=2,w=480,h=256,data=new Uint8ClampedArray(w*h*4);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4,v=35+(Math.floor(x/12)%2)*130+Math.floor(y/10)%3*20;data.set([v,v+10,v+20,255],k);}
   const frame={width:w,height:h,data},rect={x:22.25,y:17.5,width:160.25,height:64.5},shape={width:rect.width,height:rect.height,radius:21},o={pixelRatio:dpr,sceneScaleX:dpr,sceneScaleY:dpr};
   const a=renderLens(frame,rect,shape,o),b=backend.render(frame,rect,shape,o),status=backend.getStatus();let rgb=0,edge=0,corner=0,alpha=0,n=0,ne=0,nc=0,max=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){const k=(y*a.width+x)*4;alpha+=Math.abs(a.pixels[k+3]-b.pixels[k+3]);for(let i=0;i<4;i++)max=Math.max(max,Math.abs(a.pixels[k+i]-b.pixels[k+i]));if(a.pixels[k+3]<250||b.pixels[k+3]<250)continue;
    const px=(x+.5)*rect.width/a.width-rect.width/2,py=(y+.5)*rect.height/a.height-rect.height/2,d=boundary(shape,px,py).distance;
    for(let i=0;i<3;i++){const e=Math.abs(a.pixels[k+i]-b.pixels[k+i]);rgb+=e;n++;if(d>-10){edge+=e;ne++;if(Math.abs(px)>rect.width/2-shape.radius&&Math.abs(py)>rect.height/2-shape.radius){corner+=e;nc++;}}}
   }
   backend.dispose();return {initial,status,max,mae:rgb/n,edgeMAE:edge/ne,cornerMAE:corner/nc,alphaMAE:alpha/(a.width*a.height),inkEqual:JSON.stringify(a.ink)===JSON.stringify(b.ink),minContrast:b.minimumContrast,disposed:backend.getStatus().disposed};
  });const g=report.webgl;assert(g.disposed&&g.inkEqual&&g.minContrast>=4.5);if(g.status.lastUsed==='webgl2')assert(g.mae<=2&&g.edgeMAE<=3&&g.cornerMAE<=3&&g.alphaMAE<=1,JSON.stringify(g));else{assert.equal(g.status.lastUsed,'cpu');assert.equal(g.max,0);assert(g.status.reason,'unavailable backend must report a reason');}
  await page.evaluate(()=>showcase.dispose());await page.close();
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,matrixEngine?'browser-matrix-'+engine+'.json':'showcase.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});

