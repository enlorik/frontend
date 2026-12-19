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

(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={commit:process.env.GITHUB_SHA??null,cpu:os.cpus()[0]?.model,platform:os.platform(),cases:[],captures:[]};let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/showcase.html`;
 for(const width of [860,390])for(const scene of ['media','notes','stripes']){
  let reference;
  for(const baseline of [true,false]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+'?scene='+scene+(baseline?'&baseline=1':''));await page.waitForFunction(()=>window.showcase);await page.waitForTimeout(100);
   const item={width,dpr:1,scene,baseline};report.cases.push(item);
   const prefix=`showcase-${baseline?'before':'after'}-${width}-${scene}`,group=page.locator(scene==='notes'?'.reader-head':'.controls');
   const capture=async(name)=>{await page.mouse.move(1,1);const full=prefix+'-'+name+'.png',bytes=await page.screenshot({path:path.join(out,full)}),box=await group.boundingBox();
    const contrast=await labelContrast(page,bytes);
    const crops=[];for(const [part,loc] of [['group',group],['navigation',page.locator('.nav')]]){const b=await loc.boundingBox(),f=prefix+'-'+name+'-'+part+'-rim.png';const x=Math.max(0,Math.floor(b.x)-4),y=Math.max(0,Math.floor(b.y)-4);await page.screenshot({path:path.join(out,f),clip:{x,y,width:Math.min(width-x,Math.ceil(b.width)+8),height:Math.min(900-y,Math.ceil(b.height)+8)}});crops.push(f);}
    report.captures.push({width,dpr:1,scene,baseline,name,full,crops});for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify({scene,width,baseline,name,...l}));return {box,contrast,optical:await metric(page,bytes,box)};};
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
    const original=await page.locator('.scene').evaluate(c=>c.toDataURL());await page.locator('#alternate').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#alternate').getAttribute('aria-pressed'),'true');assert.notEqual(await page.locator('.scene').evaluate(c=>c.toDataURL()),original);
    item.changed=await capture('alternate');await page.locator('#save').focus();await page.keyboard.press('Space');assert.equal(await page.locator('#status').innerText(),'Saved to journal');item.saved=await capture('saved');await page.reload();await page.waitForFunction(()=>window.showcase);assert.equal(await page.locator('#save').getAttribute('aria-pressed'),'true');await page.locator('#save').click();
    item.timing=stats(await page.evaluate(async()=>{const t=[];for(let i=0;i<8;i++){const a=await new Promise(requestAnimationFrame);document.querySelector('#alternate').click();const b=await new Promise(requestAnimationFrame);t.push(b-a);}return t;}));
    await page.locator('#alternate').dispatchEvent('pointerdown',{pointerId:1,bubbles:true,clientX:10,clientY:10});assert.equal(await group.getAttribute('data-pressed'),'true');await page.locator('#alternate').dispatchEvent('pointercancel',{pointerId:1,bubbles:true});assert.equal(await group.getAttribute('data-pressed'),null);
   }
   await page.getByLabel('Use solid surfaces').check();await page.waitForFunction(()=>[...document.querySelectorAll('[data-glass]')].every(e=>e.dataset.opaque==='true'));if(scene==='notes'){await page.waitForFunction(()=>showcase.chrome.getState().solid);await page.locator('.scrollport').evaluate(v=>v.scrollTop=0);await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(100);}if(scene!=='notes')assert.match(await group.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgb\(\d+, \d+, \d+\)$/);item.solid=await capture('solid');
   await page.evaluate(()=>showcase.dispose());assert.equal(await page.locator('.ag-optical-layer').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
  const fallback=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});await fallback.goto(url+'?scene='+scene+'&fallback=1');await fallback.waitForFunction(()=>window.showcase);assert.equal(await fallback.locator('.ag-optical-layer').count(),0);if(scene!=='notes')assert.equal(await fallback.locator('.controls').getAttribute('data-dom-mode'),'blur');await fallback.close();
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'showcase.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});

