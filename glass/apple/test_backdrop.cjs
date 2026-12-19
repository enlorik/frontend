const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
const ids=['light-action','glass-link','dark-action','clear-action'];
async function audit(page,file,edgeTarget){
 const labels=await page.evaluate(ids=>ids.map(id=>{
  const e=document.getElementById(id),s=e.querySelector('span'),r=s.getBoundingClientRect(),b=e.getBoundingClientRect();
  return {id,rect:{x:r.x,y:r.y,w:r.width,h:r.height},box:{x:b.x,y:b.y,w:b.width,h:b.height},mode:e.dataset.domMode,filter:getComputedStyle(e).backdropFilter,focus:e.matches(':focus-visible'),color:getComputedStyle(e).color};
 }),ids);
 const actual=await page.screenshot({path:path.join(out,file)});
 const box=labels.find(l=>l.id===edgeTarget).box,edge=file.replace('.png','-edge.png');
 await page.screenshot({path:path.join(out,edge),clip:{x:Math.floor(box.x)-5,y:Math.floor(box.y)-5,width:Math.ceil(box.w)+10,height:Math.ceil(box.h)+10}});
 const hide=await page.addStyleTag({content:'.controls [data-dom-glass] span{visibility:hidden!important}'});
 const background=await page.screenshot();await hide.evaluate(e=>e.remove());
 const maskStyle=await page.addStyleTag({content:'.controls [data-dom-glass]{forced-color-adjust:none!important;background:#000!important;color:#fff!important;border-color:transparent!important;box-shadow:none!important;outline:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}.controls [data-dom-glass] span{color:white!important}.controls [data-dom-glass]::after{display:none!important}'});
 const mask=await page.screenshot();await maskStyle.evaluate(e=>e.remove());
 const values=await page.evaluate(async({images,labels})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b,m]=await Promise.all(images.map(decode)),pixel=(im,x,y)=>Array.from(im.data.slice((y*im.w+x)*4,(y*im.w+x)*4+3)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0),ratio=(x,y)=>(Math.max(lum(x),lum(y))+.05)/(Math.min(lum(x),lum(y))+.05);
  return labels.map(l=>{
   let contrast=21,cores=0,worst=null,edgePixels=0,glyphBounds=[Infinity,Infinity,-Infinity,-Infinity];
   // Count full white glyph cores in the independent mask, plus antialiased
   // area; comparable across solid/blur because foreground is never filtered.
   const r=l.rect;for(let y=Math.floor(r.y);y<Math.ceil(r.y+r.h);y++)for(let x=Math.floor(r.x);x<Math.ceil(r.x+r.w);x++){
    if(x<0||y<0||x>=m.w||y>=m.h)continue;
    const mask=pixel(m,x,y);if(mask.every(v=>v>=32)){edgePixels++;glyphBounds=[Math.min(glyphBounds[0],x-r.x),Math.min(glyphBounds[1],y-r.y),Math.max(glyphBounds[2],x-r.x),Math.max(glyphBounds[3],y-r.y)];}
    if(!mask.every(v=>v>=254))continue;
    const fg=pixel(a,x,y),bg=pixel(b,x,y),c=ratio(fg,bg);cores++;if(c<contrast){contrast=c;worst={fg,bg,x,y};}
   }
   const x=Math.floor(l.box.x+l.box.w/2),top=Math.floor(l.box.y+.5),bot=Math.floor(l.box.y+l.box.h-.5),center=Math.floor(l.box.y+l.box.h/2);
   return {...l,cores,edgePixels,glyphBounds,contrast,worst,rimTop:ratio(pixel(b,x,top),pixel(b,x,top-1)),rimBottom:ratio(pixel(b,x,bot),pixel(b,x,bot+1)),borderToInterior:ratio(pixel(b,x,top),pixel(b,x,center)),focusStroke:ratio(pixel(a,x,top-1),pixel(a,x,top-3))};
  });
 },{images:[actual,background,mask].map(v=>v.toString('base64')),labels});
 for(const v of values){assert(v.cores>=8,JSON.stringify(v));assert(v.contrast>=4.5,JSON.stringify(v));}
 return {file,edge,values};
}
async function probe(page){
 const boxes=await page.evaluate(()=>['open-probe','root-probe'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,x:r.x,y:r.y,w:r.width,h:r.height};}));
 const screenshot=await page.screenshot();
 return page.evaluate(async({png,boxes})=>{
  const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
  return boxes.map(b=>{
   const samples=[];for(let y=Math.floor(b.y+b.h*.4);y<Math.floor(b.y+b.h*.6);y++)for(let x=Math.ceil(b.x+18);x<Math.floor(b.x+b.w-18);x++){const k=(y*c.width+x)*4;samples.push(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]);}
   const mean=samples.reduce((a,b)=>a+b,0)/samples.length,variance=samples.reduce((a,b)=>a+(b-mean)**2,0)/samples.length;
   return {id:b.id,mean,detail:Math.sqrt(variance),samples:samples.length};
  });
 },{png:screenshot.toString('base64'),boxes});
}
async function frames(page){
 return page.evaluate(async()=>{
  const patterns=[...document.querySelectorAll('.pattern')],times=[];let last;
  for(let i=0;i<38;i++){const t=await new Promise(r=>requestAnimationFrame(r));if(i>=4)times.push(t-last);last=t;for(const p of patterns)p.style.backgroundPositionX=i*2+'px';}
  for(const p of patterns)p.style.removeProperty('background-position-x');
  times.sort((a,b)=>a-b);return {samples:times.length,p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],over25ms:times.filter(t=>t>25).length};
 });
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const report={browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[],probes:[],performance:[]};
 for(const width of [860,390]){
  let plainRest,plainProbe;
  for(const baseline of [true,false]){
   const page=await browser.newPage({deviceScaleFactor:1,viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(`http://127.0.0.1:${server.address().port}/backdrop.html${baseline?'?baseline=1':''}`);await page.waitForFunction(()=>window.domGlass);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   assert(await page.evaluate(b=>domGlass.backdrop.supportsBlur===!b&&[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode===(b?'solid':'blur'))&&document.querySelectorAll('canvas').length===0,baseline));
   const capture=async(state,target)=>{
    const file=`backdrop-${baseline?'before':'after'}-${state}-${width}.png`,a=await audit(page,file,target);
    report.captures.push({file:a.file,edge:a.edge,viewport:page.viewportSize(),dpr:1,state,baseline});report.cases.push({width,baseline,state,...a});return a.values;
   };
   const rest=await capture('rest','light-action');
   if(baseline){plainRest=rest;plainProbe=await probe(page);}
   else{
    // Same foreground glyph geometry and core coverage as explicit solid.
    for(let i=0;i<rest.length;i++){
     assert.deepEqual(rest[i].rect,plainRest[i].rect);
     assert.deepEqual(rest[i].glyphBounds,plainRest[i].glyphBounds);
     assert.equal(rest[i].cores,plainRest[i].cores);assert.equal(rest[i].edgePixels,plainRest[i].edgePixels);
    }
    const filtered=await probe(page);
    const disable=await page.addStyleTag({content:'[data-dom-glass]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});
    const unfiltered=await probe(page);await page.screenshot({path:path.join(out,`backdrop-unfiltered-${width}.png`)});await disable.evaluate(e=>e.remove());
    report.probes.push({width,solid:plainProbe,filtered,unfiltered});
    assert(unfiltered[0].detail>filtered[0].detail+5,JSON.stringify({filtered,unfiltered}));
    assert(Math.abs(unfiltered[1].detail-filtered[1].detail)<2,JSON.stringify({filtered,unfiltered}));
    assert(Math.abs(filtered[0].mean-plainProbe[0].mean)>5,JSON.stringify({filtered,plainProbe}));
   }
   report.performance.push({width,baseline,...await frames(page)});
   const btn=page.locator('#dark-action'),b=await btn.boundingBox();
   await page.mouse.move(b.x+24,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(100);
   assert.equal(await btn.getAttribute('data-pressed'),'true');
   assert.equal(await btn.getAttribute('data-energized'),baseline?null:'true');
   await capture('pressed','dark-action');await page.mouse.up();await page.mouse.move(1,1);await page.waitForTimeout(250);
   assert.match(await page.locator('#status').innerText(),/Pin view selected/);
   await page.keyboard.press('Tab');await page.locator('#glass-link').focus();
   assert(await page.locator('#glass-link').evaluate(e=>e.matches(':focus-visible')));
   const focus=await capture('focus','glass-link');assert(focus.find(v=>v.id==='glass-link').focusStroke>=3);
   // Same-document navigation may be reported asynchronously by the browser.
   await Promise.all([page.waitForURL(u=>u.hash==='#details',{timeout:5000}),page.keyboard.press('Enter')]);assert.equal(new URL(page.url()).hash,'#details');
   await page.evaluate(()=>{history.replaceState(null,'',location.pathname+location.search);window.scrollTo(0,0)});
   await Promise.all([page.waitForURL(u=>u.hash==='#details',{timeout:5000}),page.locator('#under-link').click()]);assert.equal(new URL(page.url()).hash,'#details');
   await page.evaluate(()=>{history.replaceState(null,'',location.pathname+location.search);window.scrollTo(0,0)});
   const selectable=await page.locator('#selectable').boundingBox();
   await page.mouse.move(selectable.x+1,selectable.y+selectable.height/2);await page.mouse.down();await page.mouse.move(selectable.x+selectable.width-1,selectable.y+selectable.height/2,{steps:10});await page.mouse.up();
   assert.match(await page.evaluate(()=>getSelection().toString()),/change of tid/);
   await page.evaluate(()=>getSelection().removeAllRanges());
   await page.locator('#opaque').check();await capture('manual-solid','dark-action');
   assert(await page.evaluate(()=>domGlass.backdrop.getOpaquePreference()&&[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid'&&getComputedStyle(e).backdropFilter==='none')));
   await page.locator('#opaque').uncheck();
   const cdp=await page.context().newCDPSession(page);
   for(const name of ['prefers-contrast','prefers-reduced-transparency']){
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name,value:name==='prefers-contrast'?'more':'reduce'}]});
    await page.waitForFunction(()=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid'&&getComputedStyle(e).backdropFilter==='none'));
    if(!baseline)await capture(name,'light-action');
   }
   await page.emulateMedia({forcedColors:'active'});await page.waitForFunction(()=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid'));
   if(!baseline)await capture('forced-colors','dark-action');
   await page.evaluate(()=>{const e=document.createElement('button');e.id='late-dom';e.dataset.glass='';e.dataset.lens='regular';e.dataset.domGlass='';e.style.setProperty('--ag-dom-tint','1,2,3','important');document.querySelector('.controls').append(e);});
   await page.waitForFunction(()=>document.querySelector('#late-dom')?.dataset.domMode==='solid');
   await page.evaluate(()=>{window.late=document.querySelector('#late-dom');late.remove()});
   await page.waitForFunction(()=>!late.dataset.domMode&&late.style.getPropertyValue('--ag-dom-tint')==='1,2,3'&&late.style.getPropertyPriority('--ag-dom-tint')==='important');
   await page.evaluate(()=>{domGlass.interaction.dispose();domGlass.backdrop.dispose();domGlass.geometry.dispose();domGlass.backdrop.dispose();domGlass.geometry.dispose();document.querySelector('.controls').append(late)});
   assert(await page.evaluate(()=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>!e.hasAttribute('data-dom-mode')&&!e.hasAttribute('data-opaque'))));
   assert.deepEqual(errors,[]);await page.close();
  }
 }
 fs.writeFileSync(path.join(out,'backdrop.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Actual DOM fallback measurements',JSON.stringify({probes:report.probes,performance:report.performance,min:Math.min(...report.cases.flatMap(c=>c.values.map(v=>v.contrast)))}));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
