const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};let browser;
try{
 browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});report.browser=browser.version();
 const url=`http://127.0.0.1:${server.address().port}/material.html`;
 const page=await browser.newPage({viewport:{width:860,height:900},deviceScaleFactor:1});
 await page.goto(url);await page.waitForFunction(()=>window.optics);
 report.evaluation=await page.evaluate(async()=>{
  const {createWebGLSceneBackend}=await import('./webgl-renderer.mjs'),{renderLens}=await import('./cpu-renderer.mjs'),{boundary}=await import('./geometry.mjs'),{createMaterial}=await import('./presets.mjs');
  let canvas;const gpu=createWebGLSceneBackend({canvasFactory:()=>canvas=document.createElement('canvas')});
  const result={initial:gpu.getStatus(),cases:[],fallback:null};
  // Software GL is explicit; if initialization fails, record exact reason and
  // prove fallback, do not report CPU timings as a GPU comparison.
  const media=createMaterial('clear',{appearancePolicy:'media',tintDark:[10,36,49]});
  const held={mode:'light',policy:'compact',pending:null,since:null,nextCheckAt:null};
  for(const [name,dpr,material,kind,appearanceState,registration] of [
   ['light',1,'regular','light',undefined,'pixel-centers'],['dark',1,'regular','dark',undefined,'pixel-centers'],
   ['mixed-held',1,'regular','mixed',held,'pixel-centers'],['clear-media',1,media,'mixed',undefined,'pixel-centers'],
   ['opaque',1,'opaque','mixed',undefined,'pixel-centers'],['fractional-dpr2',2,'regular','mixed',undefined,'pixel-centers'],
   ['fractional-dpr3',3,'clear','mixed',undefined,'pixel-centers'],['legacy',1,createMaterial('regular',{profile:'legacy',rimProfile:'legacy'}),'mixed',undefined,'legacy']
  ]){
   const fw=240*dpr,fh=128*dpr,data=new Uint8ClampedArray(fw*fh*4);
   for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
    const u=x/dpr,v=y/dpr,k=(y*fw+x)*4,base=kind==='light'?190:kind==='dark'?18:35+Math.floor(u/240*145),wave=Math.sin(u*.07+v*.11)*14,grid=(Math.floor(u/4)+Math.floor(v/4))%2*13;
    data.set([base+wave+grid,base+8+wave,base+22+grid,255],k);
   }
   const frame={width:fw,height:fh,data},rect={x:22.25,y:17.5,width:dpr===1?160:160.25,height:dpr===1?64:64.5},shape={width:rect.width,height:rect.height,radius:21};
   const options={pixelRatio:dpr,sceneScaleX:dpr,sceneScaleY:dpr,material,appearanceState,now:0,registration};
   const a=renderLens(frame,rect,shape,options),b=gpu.render(frame,rect,shape,options),status=gpu.getStatus();
   let rgb=0,edge=0,corner=0,alpha=0,n=0,ne=0,nc=0,max=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    const k=(y*a.width+x)*4;alpha+=Math.abs(a.pixels[k+3]-b.pixels[k+3]);
    if(a.pixels[k+3]<250||b.pixels[k+3]<250)continue;
    const px=(x+.5)*rect.width/a.width-rect.width/2,py=(y+.5)*rect.height/a.height-rect.height/2,d=boundary(shape,px,py).distance;
    for(let i=0;i<3;i++){const e=Math.abs(a.pixels[k+i]-b.pixels[k+i]);rgb+=e;n++;max=Math.max(max,e);if(d>-10){edge+=e;ne++;if(Math.abs(px)>rect.width/2-shape.radius&&Math.abs(py)>rect.height/2-shape.radius){corner+=e;nc++;}}}
   }
   const timing={cpu:[],webgl2:[]};
   if(status.lastUsed==='webgl2'){
    for(let i=0;i<14;i++)for(const type of i%2?['webgl2','cpu']:['cpu','webgl2']){
     const t=performance.now();(type==='cpu'?renderLens:gpu.render)(frame,rect,shape,options);if(i>=4)timing[type].push(performance.now()-t);
    }
   }
   const quantile=ts=>{ts.sort((a,b)=>a-b);return ts.length?{samples:ts.length,p50:ts[Math.ceil(ts.length*.5)-1],p95:ts[Math.ceil(ts.length*.95)-1]}:null;};
   result.cases.push({name,dpr,status,mae:rgb/n,edgeMAE:edge/Math.max(ne,1),cornerMAE:corner/Math.max(nc,1),max,alphaMAE:alpha/(a.width*a.height),cpuContrast:a.minimumContrast,gpuContrast:b.minimumContrast,inkEqual:JSON.stringify(a.ink)===JSON.stringify(b.ink),appearanceEqual:JSON.stringify(a.appearanceState)===JSON.stringify(b.appearanceState),timing:{cpu:quantile(timing.cpu),webgl2:quantile(timing.webgl2)}});
   // The same frame object may be repainted in-place; upload cannot cache by identity.
   if(status.lastUsed==='webgl2'&&name==='light'){
    data.fill(50);const next=gpu.render(frame,rect,shape,options),ref=renderLens(frame,rect,shape,options);
    const k=(Math.floor(next.height/2)*next.width+Math.floor(next.width/2))*4;
    result.reupload={changed:next.pixels[k]!==b.pixels[k],error:Math.abs(next.pixels[k]-ref.pixels[k])};
   }
  }
  result.beforeForcedLoss=gpu.getStatus();
  const lose=canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  if(lose)lose.loseContext();
  const f={width:64,height:64,data:new Uint8ClampedArray(64*64*4).fill(180)},r={x:1,y:2,width:44,height:36},s={width:44,height:36,radius:11};
  const reference=renderLens(f,r,s),fallback=gpu.render(f,r,s);
  result.fallback={forcedContextLoss:!!lose,status:gpu.getStatus(),identical:fallback.pixels.every((v,i)=>v===reference.pixels[i])};
  gpu.dispose();gpu.dispose();result.disposal=gpu.getStatus();return result;
 });
 await page.close();
 // Once initialization succeeds, any unexpected fallback invalidates this
 // evaluation. Do not silently drop failed GPU cases from parity/timing gates.
 if(report.evaluation.initial.available){
  assert.equal(report.evaluation.cases.length,8);
  for(const c of report.evaluation.cases)assert.equal(c.status.lastUsed,'webgl2',JSON.stringify(c.status));
  assert(report.evaluation.beforeForcedLoss.available&&report.evaluation.beforeForcedLoss.lastUsed==='webgl2',JSON.stringify(report.evaluation.beforeForcedLoss));
  assert(report.evaluation.reupload?.changed&&report.evaluation.reupload.error<=2,JSON.stringify(report.evaluation.reupload));
 }
 // Same existing material demo and native HTML; URL explicitly opts in.
 for(const width of [860,390])for(const mode of ['cpu','webgl2']){
  const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto(url+(mode==='webgl2'?'?backend=webgl2':''));await p.waitForFunction(()=>window.optics);
  await p.waitForTimeout(100);
  const target=p.locator('button[data-lens="clear"]'),prefix=`webgl-${mode}-${width}`;
  const cap=async state=>{
   const full=prefix+'-'+state+'.png',edge=prefix+'-'+state+'-edge.png';
   await p.screenshot({path:path.join(out,full),fullPage:true});const actual=await target.screenshot({path:path.join(out,edge)});
   const ink=await target.evaluate(e=>getComputedStyle(e).color.match(/[\d.]+/g).map(Number));
   const previous=await target.evaluate(e=>{const v=e.style.color;e.style.setProperty('color','transparent','important');return v;});
   const hidden=await target.screenshot();await target.evaluate((e,v)=>{e.style.removeProperty('color');e.style.color=v;},previous);
   const contrast=await p.evaluate(async({images,ink})=>{
    const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
    const [a,b]=await Promise.all(images.map(decode)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);
    let minimum=21,cores=0;for(let y=Math.floor(a.h*.3);y<a.h*.7;y++)for(let x=Math.floor(a.w*.2);x<a.w*.8;x++){
     const k=(y*a.w+x)*4,fg=Array.from(a.data.slice(k,k+3)),bg=Array.from(b.data.slice(k,k+3));
     if(!fg.every((v,i)=>Math.abs(v-ink[i])<=3)||fg.every((v,i)=>Math.abs(v-bg[i])<10))continue;
     const l=lum(fg),m=lum(bg);minimum=Math.min(minimum,(Math.max(l,m)+.05)/(Math.min(l,m)+.05));cores++;
    }return {minimum,cores};
   },{images:[actual,hidden].map(x=>x.toString('base64')),ink});
   report.captures.push({width,dpr:1,mode,state,full,edge,contrast,status:await p.evaluate(()=>webglBackend?.getStatus()??null)});
   assert(contrast.cores>=8&&contrast.minimum>=4.5,JSON.stringify(contrast));
  };
  await cap('rest');
  await target.focus();await p.keyboard.down('Enter');await p.waitForTimeout(100);assert.equal(await target.getAttribute('data-energized'),'true');await cap('pressed');await p.keyboard.up('Enter');
  const trigger=p.locator('.morph-trigger');await trigger.click();await p.waitForFunction(()=>document.querySelector('.morph-plane').dataset.open==='true');await p.waitForTimeout(500);await p.screenshot({path:path.join(out,prefix+'-expanded.png'),fullPage:true});report.captures.push({width,dpr:1,mode,state:'expanded',full:prefix+'-expanded.png',status:await p.evaluate(()=>webglBackend?.getStatus()??null)});
  await p.keyboard.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false');
  await p.evaluate(()=>{interaction.dispose();optics.dispose();geometry.dispose();webglBackend?.dispose();webglBackend?.dispose();});
  assert.equal(await p.locator('.ag-optical-layer').count(),0);assert.deepEqual(errors,[]);await p.close();
 }
 // Do not call a CPU fallback a successful GPU rendering. An unavailable
 // implementation is valid evaluation evidence, not a promotion decision.
 assert(report.evaluation.fallback.identical&&report.evaluation.disposal.disposed,JSON.stringify(report.evaluation.fallback));
 for(const c of report.evaluation.cases.filter(c=>c.status.lastUsed==='webgl2')){
  assert(c.mae<=2&&c.edgeMAE<=3&&c.cornerMAE<=3&&c.alphaMAE<=1&&c.inkEqual&&c.appearanceEqual&&c.gpuContrast>=4.5,JSON.stringify(c));
 }
 if(report.evaluation.reupload)assert(report.evaluation.reupload.changed&&report.evaluation.reupload.error<=2,JSON.stringify(report.evaluation.reupload));
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'webgl-evaluation.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.evaluation));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
