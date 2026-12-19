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
const metric=async(page,bytes,box)=>page.evaluate(async({data,box})=>{
 const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const a=ctx.getImageData(0,0,c.width,c.height).data,dpr=devicePixelRatio;
 const sample=(left,top,right,bottom)=>{const vals=[];for(let y=Math.ceil((box.y+top)*dpr);y<Math.floor((box.y+bottom)*dpr);y++)for(let x=Math.ceil((box.x+left)*dpr);x<Math.floor((box.x+right)*dpr);x++){const k=(y*c.width+x)*4;vals.push(.2126*a[k]+.7152*a[k+1]+.0722*a[k+2])}const mean=vals.reduce((s,v)=>s+v,0)/vals.length;return {mean,detail:Math.sqrt(vals.reduce((s,v)=>s+(v-mean)**2,0)/vals.length),samples:vals.length};};
 return {edge:sample(28,3,box.width-28,8),center:sample(28,11,box.width-28,15),corner:sample(12,9,23,17)};
},{data:bytes.toString('base64'),box});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const {chooseGlassQuality}=await import('./quality-policy.mjs');const report={platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryBytes:os.totalmem(),commit:process.env.GITHUB_SHA??null,runner:process.env.RUNNER_NAME??null,cases:[],decisions:[],captures:[]};let browser;
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/profile.html`;
 for(const [width,dpr] of [[860,1],[390,3]])for(const count of [1,4,12]){
  const rows=[];
  for(const mode of ['webgl','cpu','blur','solid']){
   const page=await browser.newPage({viewport:{width,height:700},deviceScaleFactor:dpr}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'?'+new URLSearchParams({count,mode}));await page.waitForFunction(()=>window.profileLab);await page.waitForFunction(()=>document.querySelectorAll('#stage button').length===Number(new URLSearchParams(location.search).get('count')));
   const row={width,dpr,count,mode,verified:true,errors,workloads:{}};rows.push(row);report.cases.push(row);
   await page.waitForTimeout(100);
   const prefix=`profile-${mode}-${width}-dpr${dpr}-${count}`,first=page.locator('#station-1'),last=page.locator('#station-'+count);
   // Measure explicit synchronous update cost and the following real rAF
   // cadence separately on the same DOM interaction and geometry workload.
   for(const work of ['scroll','resize','interaction']){
    const samples=await page.evaluate(async work=>{
     const raf=()=>new Promise(r=>requestAnimationFrame(r));const updates=[],frames=[];
     let previous=await raf();
     for(let i=0;i<10;i++){const start=performance.now();profileLab.step(work,i);const end=performance.now();const next=await raf(),settled=await raf();if(i>=2){updates.push(end-start);frames.push(next-previous,settled-next);}previous=settled;}
     return {updates,frames};
    },work);
    const dropped=samples.frames.reduce((s,v)=>s+Math.max(0,Math.round(v/(1000/60))-1),0);
    row.workloads[work]={update:stats(samples.updates),frame:stats(samples.frames),estimatedDroppedFrames:dropped,droppedRatio:dropped/(samples.frames.length+dropped)};
   }
   await page.evaluate(()=>profileLab.reset());await page.waitForTimeout(100);await page.mouse.move(1,1);
   row.memory=await page.evaluate(()=>profileLab.memory());row.backend=await page.evaluate(()=>profileLab.backendStatus());row.cache=await page.evaluate(()=>profileLab.cacheStats());
   if(mode==='webgl')row.verified=row.backend?.lastUsed==='webgl2';
   if(mode==='cpu')row.verified=await page.locator('.ag-optical-layer').count()===count;
   const box=await first.boundingBox(),full=prefix+'.png',bytes=await page.screenshot({path:path.join(out,full)});
   const contrast=await labelContrast(page,bytes);assert.equal(contrast.length,count);
   for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({mode,count,width,dpr,...l}));
   row.minContrast=Math.min(...contrast.map(l=>l.minimum));row.optical=await metric(page,bytes,box);
   if(mode==='blur'){
    const css=await page.addStyleTag({content:'[data-dom-glass]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});
    const unfiltered=await page.screenshot();await css.evaluate(e=>e.remove());row.unfiltered=await metric(page,unfiltered,box);
    row.verified=await first.getAttribute('data-dom-mode')==='blur'&&row.unfiltered.center.detail>row.optical.center.detail+1;
   }
   if(mode==='solid'){assert.equal(await first.getAttribute('data-dom-mode'),'solid');assert.match(await first.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);}
   const crops=[];for(const [name,loc] of [['first',first],['last',last]]){const b=await loc.boundingBox(),f=prefix+'-'+name+'-edge.png';assert(b.y>=0&&b.y+b.height<=700);await page.screenshot({path:path.join(out,f),clip:{x:Math.floor(b.x)-4,y:Math.floor(b.y)-4,width:Math.ceil(b.width)+8,height:Math.ceil(b.height)+8}});crops.push(f);}
   report.captures.push({width,dpr,count,mode,full,crops});
   await first.focus();await page.keyboard.press('Enter');assert.match(await page.locator('#status').innerText(),/Station 1 chosen/);
   await first.dispatchEvent('pointerdown',{clientX:box.x+20,clientY:box.y+20,pointerId:1,bubbles:true});assert.equal(await first.getAttribute('data-pressed'),'true');await first.dispatchEvent('pointercancel',{pointerId:1,bubbles:true});assert.equal(await first.getAttribute('data-pressed'),null);
   await page.getByLabel('Use solid surfaces').check();await page.waitForFunction(()=>[...document.querySelectorAll('#stage button')].every(b=>b.dataset.opaque==='true'));assert.match(await first.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);
   await page.evaluate(()=>profileLab.dispose());assert.equal(await page.locator('.ag-optical-layer').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
  const decision=chooseGlassQuality(rows);assert(rows.some(r=>r.mode===decision.mode&&r.verified));report.decisions.push({width,dpr,count,...decision});
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'performance-profile.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.decisions));}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
