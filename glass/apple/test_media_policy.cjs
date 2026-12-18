const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const report={browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};
 for(const before of (process.env.GLASS_BEFORE_MEDIA?[true,false]:[false]))for(const width of [860,390]){
  const page=await browser.newPage({deviceScaleFactor:1,viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  if(before)await page.route('**/optics.mjs',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(process.env.GLASS_BEFORE_MEDIA,'utf8')}));
  await page.goto(`http://127.0.0.1:${server.address().port}/media.html`);await page.waitForFunction(()=>window.mounts);
  const metrics=()=>page.evaluate(()=>Array.from(document.querySelectorAll('.stage button'),el=>({variant:el.dataset.lens,primary:el.hasAttribute('data-primary'),ink:getComputedStyle(el).color,policy:el.dataset.appearancePolicy,contrast:+el.dataset.contrast})));
  for(const state of ['dusk','daylight']){
   await page.evaluate(v=>setDaylight(v),state==='daylight');
   await page.waitForFunction(mode=>[...document.querySelectorAll('[data-variant=regular] button')].every(e=>e.dataset.appearance===mode),state==='daylight'?'light':'dark');
   const values=await metrics();
   const optical=await page.evaluate(()=>{
    const stages=[...document.querySelectorAll('.stage')];
    const sources=stages.map(stage=>stage.querySelector('.scene').toDataURL());
    const detail=stages.map(stage=>{
     const c=stage.querySelector('button canvas'),ctx=c.getContext('2d'),x=Math.floor(c.width/2);
     const data=ctx.getImageData(x-10,16,20,c.height-32).data;
     let sum=0,count=0;
     for(let y=1;y<c.height-32;y++)for(let x=0;x<20;x++){const i=(y*20+x)*4,j=i-80;sum+=Math.abs(data[i]-data[j]);count++;}
     return sum/count;
    });
    return {sameScene:sources[0]===sources[1],regularDetail:detail[0],clearDetail:detail[1]};
   });
   assert(optical.sameScene,'Both variants must sample the same painted media');
   assert(values.every(x=>x.contrast>=4.5));
   if(!before)assert(values.filter(x=>x.variant==='clear').every(x=>x.policy==='media'&&x.ink==='rgb(255, 255, 255)'));
   const file=`media-${before?'before':'after'}-${state}-${width}.png`,edge=file.replace('.png','-edge.png');
   await page.screenshot({path:path.join(out,file),fullPage:true});
   await page.locator('[data-variant=clear] .controls').screenshot({path:path.join(out,edge)});
   report.cases.push({before,width,state,values,optical});report.captures.push({file,edge,before,state,viewport:page.viewportSize(),dpr:1});
  }
  const action=page.locator('[data-variant=clear] [data-primary]');await action.focus();await page.keyboard.down('Enter');assert.equal(await action.getAttribute('data-energized'),'true');await page.keyboard.up('Enter');assert.equal(await page.locator('[role=status]').innerText(),'Clear: Save');
  await page.evaluate(()=>mounts.forEach(m=>{m.interaction.dispose();m.optics.dispose();m.geometry.dispose()}));assert.equal(await page.locator('.ag-optical-layer').count(),0);
  assert.deepEqual(errors,[]);await page.close();
 }
 fs.writeFileSync(path.join(out,'media-policy.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
