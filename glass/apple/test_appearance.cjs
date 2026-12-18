const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
// Sample the rendered canvas rather than screenshots containing text. On a
// flat scene the neutral field must span from just inside the rim to center.
const flatContinuity=page=>page.evaluate(()=>{
 const c=document.querySelector('#panel canvas'),ctx=c.getContext('2d'),x=Math.floor(c.width/2);
 const rgb=y=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3);
 const center=rgb(Math.floor(c.height/2)),edge=rgb(4);
 let maxJump=0;for(let y=4;y<Math.min(24,c.height/2);y++)maxJump=Math.max(maxJump,...rgb(y).map((v,i)=>Math.abs(v-center[i])));
 return {center,edge,maxJump};
});
const fieldSpread=page=>page.evaluate(()=>{
 const c=document.querySelector('#panel canvas'),ctx=c.getContext('2d'),y=Math.floor(c.height/2);
 const data=ctx.getImageData(24,y,c.width-48,1).data,red=Array.from(data).filter((_,i)=>i%4===0);
 return Math.max(...red)-Math.min(...red);
});
const modes=page=>page.evaluate(()=>Object.fromEntries(['compact','panel','independent'].map(id=>{const e=document.getElementById(id);return [id,{mode:e.dataset.appearance,policy:e.dataset.appearancePolicy,contrast:+e.dataset.contrast}]})));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const report={browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};
 for(const before of (process.env.GLASS_BEFORE_APPEARANCE?[true,false]:[false]))for(const width of [860,390]){
  const page=await browser.newPage({deviceScaleFactor:1,viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  if(before)await page.route('**/optics.mjs',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(process.env.GLASS_BEFORE_APPEARANCE,'utf8')}));
  await page.goto(`http://127.0.0.1:${server.address().port}/appearance.html`);await page.waitForFunction(()=>window.optics);
  const prefix=before?'before':'after',capture=async(state)=>{
   const file=`appearance-${prefix}-${state}-${width}.png`;await page.screenshot({path:path.join(out,file),fullPage:true});
   const edge=`appearance-${prefix}-${state}-edge-${width}.png`;await page.locator('#panel').screenshot({path:path.join(out,edge)});
   report.captures.push({file,edge,state,before,viewport:page.viewportSize(),dpr:1});
  };
  const initial=await modes(page);assert.equal(initial.compact.mode,'light');assert.equal(initial.panel.mode,'light');assert.equal(initial.independent.mode,'dark');
  if(!before){assert.equal(initial.compact.policy,'compact');assert.equal(initial.panel.policy,'stable');}
  await capture('initial');
  const jitter=[];
  for(const v of [139,150,139,150,139,150,139]){const sample=await page.evaluate(v=>{setScene(v);return document.querySelector('#compact').dataset.appearance},v);jitter.push(sample);}
  assert.equal((await modes(page)).independent.mode,'dark');
  if(!before)assert(jitter.every(v=>v==='light'),JSON.stringify(jitter));else assert(new Set(jitter).size===2);
  await capture('mid');
  const dimImmediate=await page.evaluate(()=>{setScene(35);return document.querySelector('#compact').dataset.appearance});
  if(!before)assert.equal(dimImmediate,'light','dwell must not flip synchronously');
  await page.waitForFunction(()=>document.querySelector('#compact').dataset.appearance==='dark');
  const dim=await modes(page);assert.equal(dim.panel.mode,before?'dark':'light');assert.equal(dim.independent.mode,'dark');
  assert(Object.values(dim).every(x=>x.contrast>=4.5));
  const dimContinuity=await flatContinuity(page);if(!before)assert(dimContinuity.maxJump<=1,JSON.stringify(dimContinuity));
  await capture('dim');
  await page.evaluate(()=>setScene(35,true));
  const heldTexture=await modes(page),heldTextureSpread=await fieldSpread(page);
  if(!before){assert.equal(heldTexture.panel.mode,'light');assert(heldTexture.panel.contrast>=4.5);assert(heldTextureSpread>=15,heldTextureSpread+' insufficient texture transmission');}
  await capture('held-texture');
  await page.evaluate(()=>setScene(160,true));await page.waitForFunction(()=>document.querySelector('#compact').dataset.appearance==='light');
  const textured=await modes(page);assert(Object.values(textured).every(x=>x.contrast>=4.5));
  await capture('texture');
  await page.evaluate(()=>setScene(35));
  if(!before){await page.waitForFunction(()=>document.querySelector('#compact').dataset.appearance==='dark');
   await page.evaluate(()=>optics.resetAppearance(document.getElementById('panel')));
   await page.waitForFunction(()=>document.querySelector('#panel').dataset.appearance==='dark');
  }
  await page.evaluate(()=>setScene(230));
  await page.waitForFunction(()=>document.querySelector('#compact').dataset.appearance==='light');
  const reverse=await modes(page),reverseContinuity=await flatContinuity(page);
  assert.equal(reverse.panel.mode,before?'light':'dark');
  if(!before){assert(reverse.panel.contrast>=4.5);assert(reverseContinuity.maxJump<=1,JSON.stringify(reverseContinuity));}
  await capture('reverse');
  if(!before){
   await page.evaluate(()=>{setScene(190);interaction.dispose();optics.dispose();geometry.dispose()});
   await page.waitForTimeout(250);assert.equal(await page.locator('.ag-optical-layer').count(),0);
   assert.equal(await page.locator('#compact').getAttribute('data-appearance-policy'),null);
  }
  report.cases.push({before,width,initial,jitter,dimImmediate,dim,dimContinuity,heldTexture,heldTextureSpread,textured,reverse,reverseContinuity});
  assert.deepEqual(errors,[]);await page.close();
 }
 fs.writeFileSync(path.join(out,'appearance.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
