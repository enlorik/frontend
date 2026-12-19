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
const stats=v=>{const x=[...v].sort((a,b)=>a-b);return {samples:x.length,p50:x[Math.ceil(x.length*.5)-1],p95:x[Math.ceil(x.length*.95)-1],over25ms:x.filter(n=>n>25).length}};
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/cache.html`;
 for(const width of [860,390])for(const dpr of [1,2,3]){
  let reference=[];
  for(const baseline of [true,false]){
   const page=await browser.newPage({viewport:{width,height:520},deviceScaleFactor:dpr}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+(baseline?'?baseline=1':''));await page.waitForFunction(()=>window.cacheLab);
   await page.waitForFunction(()=>cacheLab.optics.getCacheStats().passes>=2);
   const item={width,dpr,baseline,errors,states:[]};report.cases.push(item);
   const prefix=`cache-${baseline?'before':'after'}-${width}-dpr${dpr}`;
   const lens=page.locator('#lens'),actual=()=>page.evaluate(()=>document.querySelector('#lens canvas').toDataURL());
   async function capture(name){
    await page.mouse.move(2,2);const full=prefix+'-'+name+'.png',bytes=await page.screenshot({path:path.join(out,full)});
    const box=await lens.boundingBox(),crop=prefix+'-'+name+'-edge.png';
    await page.screenshot({path:path.join(out,crop),clip:{x:Math.floor(box.x)-4,y:Math.floor(box.y)-4,width:Math.ceil(box.width)+8,height:Math.ceil(box.height)+8}});
    const contrast=await labelContrast(page,bytes);for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify(l));
    const data=await actual();if(baseline)reference.push(data);else assert.equal(data,reference[item.states.length],'cached raster differs from uncached');
    item.states.push({name,box,contrast});report.captures.push({width,dpr,baseline,name,full,crop});
   }
   const get=()=>page.evaluate(()=>cacheLab.optics.getCacheStats());
   async function act(id){return page.evaluate(async id=>{const old=cacheLab.optics.getCacheStats(),start=performance.now();document.getElementById(id).click();while(cacheLab.optics.getCacheStats().passes===old.passes)await new Promise(r=>requestAnimationFrame(r));return performance.now()-start;},id);}
   await capture('initial');const first=await actual(),initial=await get();
   await act('translate');const translated=await get();assert.equal(await actual(),first);await capture('translated');
   if(!baseline){assert.equal(translated.sceneReads,initial.sceneReads);assert.equal(translated.lensRenders,initial.lensRenders);assert(translated.lensReuses>initial.lensReuses);}
   await act('move');assert.notEqual(await actual(),first);await capture('moved');const moved=await get();
   if(!baseline){assert.equal(moved.sceneReads,translated.sceneReads);assert(moved.lensRenders>translated.lensRenders);}
   const movedRaster=await actual();await act('change');assert.notEqual(await actual(),movedRaster);await capture('dynamic');const changed=await get();assert(changed.sceneReads>moved.sceneReads);
   const times=[];for(let i=0;i<8;i++)times.push(await act('move'));item.updateTiming=stats(times);
   const before=await get();await page.evaluate(async()=>{const p=cacheLab.optics.getCacheStats().passes;for(let i=0;i<12;i++)cacheLab.optics.invalidateGeometry();while(cacheLab.optics.getCacheStats().passes===p)await new Promise(r=>requestAnimationFrame(r));});const after=await get();
   assert.equal(after.passes,before.passes+1);if(!baseline){assert.equal(after.sceneReads,before.sceneReads);assert.equal(after.lensRenders,before.lensRenders);}
   item.optics=after;item.map=await page.evaluate(()=>cacheLab.backend.getStats?.()??null);
   if(!baseline){assert(item.map.hits>0&&item.map.bytes<=8*1024*1024&&item.optics.frameBytes>0);}
   await lens.focus();await page.keyboard.press('Enter');assert.match(await page.locator('#status').innerText(),/observed/);
   await page.evaluate(()=>cacheLab.dispose());assert.equal(await lens.locator('canvas').count(),0);
   const disposed=await get();assert.equal(disposed.frameBytes,0);if(!baseline)assert.equal(await page.evaluate(()=>cacheLab.backend.getStats().bytes),0);
   assert.deepEqual(errors,[]);await page.close();
  }
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'cache.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
