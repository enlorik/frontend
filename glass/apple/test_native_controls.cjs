const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
async function labelContrast(page,actual,open=false){
 const labels=await page.evaluate(open=>[...document.querySelectorAll(open?'.ag-disclosure-panel [data-ink]':'[data-ink]:not(.ag-disclosure-panel [data-ink])')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {text:e.textContent,x:r.x,y:r.y,w:r.width,h:r.height,ink:getComputedStyle(e).color.match(/[\d.]+/g).map(Number)}}),open);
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
async function opticalProbe(page,actual){
 const box=await page.locator('#reset').boundingBox(),css=await page.addStyleTag({content:'[data-dom-glass]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});
 const unfiltered=await page.screenshot();await css.evaluate(e=>e.remove());
 return page.evaluate(async({images,box})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b]=await Promise.all(images.map(decode));
  const stats=im=>{const values=[];for(let y=Math.ceil(box.y+6);y<box.y+10;y++)for(let x=Math.ceil(box.x+15);x<box.x+box.width-15;x++){const k=(y*im.w+x)*4;values.push(.2126*im.data[k]+.7152*im.data[k+1]+.0722*im.data[k+2])}const mean=values.reduce((s,v)=>s+v,0)/values.length;return {mean,detail:Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/values.length),samples:values.length}};
  return {filtered:stats(a),unfiltered:stats(b)};
 },{images:[actual,unfiltered].map(x=>x.toString('base64')),box});
}
async function frames(page){return page.evaluate(async()=>{
 const e=document.querySelector('#instrument'),times=[];let last;
 for(let i=0;i<38;i++){const t=await new Promise(r=>requestAnimationFrame(r));if(i>=4)times.push(t-last);last=t;e.style.setProperty('--exposure',String((i%20)/20));}
 e.style.setProperty('--exposure',String(Number(document.querySelector('#exposure').value)/100));
 times.sort((a,b)=>a-b);return {samples:times.length,p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],over25ms:times.filter(t=>t>25).length};
});}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/native-controls.html`;
 for(const width of [860,390]){
  let plainLayout;
  for(const baseline of [true,false]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(url+(baseline?'?baseline=1':''));await page.waitForFunction(()=>window.nativeLab);
   const p={width,dpr:1,baseline,states:[],errors};report.cases.push(p);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth&&document.querySelectorAll('[data-dom-glass]').length===6&&![...document.querySelectorAll('[data-dom-glass]')].some(e=>e.parentElement.closest('[data-dom-glass]'))&&document.querySelectorAll('canvas').length===0));
   await page.waitForFunction(b=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode===(b?'solid':'blur')),baseline);
   const layout=await page.evaluate(()=>['#reset','#bookmark','summary','.settings','#grid-control','#exposure','.ag-native-choice','.nav'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,r.x,r.y,r.width,r.height]}));if(baseline)plainLayout=layout;else assert.deepEqual(layout,plainLayout);
   const prefix=`native-${baseline?'before':'after'}-${width}`;
   const capture=async(state,open=false)=>{
    await page.evaluate(()=>window.scrollTo(0,0));const full=prefix+'-'+state+'.png',actual=await page.screenshot({path:path.join(out,full)});
    const crops=[];for(const [id,selector] of [['button','#reset'],['settings','.settings'],['nav','.nav'],...(open?[['popover','.ag-disclosure-panel']]:[])]){const e=page.locator(selector),box=await e.boundingBox();const file=prefix+'-'+state+'-'+id+'-edge.png';const clip={x:Math.max(0,Math.floor(box.x)-4),y:Math.max(0,Math.floor(box.y)-4),width:Math.min(width-Math.max(0,Math.floor(box.x)-4),Math.ceil(box.width)+8),height:Math.min(900-Math.max(0,Math.floor(box.y)-4),Math.ceil(box.height)+8)};await page.screenshot({path:path.join(out,file),clip});crops.push(file);}
    const contrast=await labelContrast(page,actual,open);for(const l of contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify(l));
    p.states.push({state,contrast});report.captures.push({width,dpr:1,baseline,state,full,crops});
    return actual;
   };
   const rest=await capture('rest');p.optical=await opticalProbe(page,rest);
   if(!baseline)assert(p.optical.unfiltered.detail>p.optical.filtered.detail+4,JSON.stringify(p.optical));
   const grid=page.getByRole('switch',{name:'Guide grid'});await grid.focus();await page.keyboard.press('Space');assert(await grid.isChecked());assert(await page.locator('.grid').isVisible());
   const range=page.getByRole('slider',{name:'Exposure'});await range.focus();await page.keyboard.press('ArrowRight');assert.equal(await range.inputValue(),'59');assert.equal(await page.locator('#exposure-value').innerText(),'59%');assert.equal(await page.locator('#instrument').evaluate(e=>e.style.getPropertyValue('--exposure')),'0.59');
   const warm=page.getByRole('radio',{name:'Warm'});await warm.focus();await page.keyboard.press('ArrowRight');assert(await page.getByRole('radio',{name:'Mist'}).isChecked());assert.equal(await page.locator('#instrument').getAttribute('data-palette'),'mist');
   const bookmark=page.getByRole('button',{name:'Bookmark scene'});await bookmark.focus();await page.keyboard.press('Enter');assert.equal(await bookmark.getAttribute('aria-pressed'),'true');assert.match(await page.getByRole('status').innerText(),/bookmarked/);
   await capture('selected');
   await page.getByRole('button',{name:'Reset light'}).click();assert.equal(await range.inputValue(),'58');assert(!(await grid.isChecked()));assert(await warm.isChecked());assert.equal(await page.locator('#instrument').getAttribute('data-palette'),'warm');
   const summary=page.locator('summary'),details=page.locator('#view-disclosure');await summary.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('#view-disclosure').open);
   await capture('open',true);
   const solid=page.getByRole('switch',{name:'Solid surfaces'});await solid.focus();await page.keyboard.press('Space');assert(await solid.isChecked());await page.waitForFunction(()=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid'));await capture('solid',true);
   await page.keyboard.press('Escape');assert.equal(await details.getAttribute('open'),null);assert(await summary.evaluate(e=>document.activeElement===e));
   await page.keyboard.press('Space');await page.waitForFunction(()=>document.querySelector('#view-disclosure').open);await page.locator('.ag-disclosure-panel .close').click();assert.equal(await details.getAttribute('open'),null);assert(await summary.evaluate(e=>document.activeElement===e));
   await summary.click();await page.waitForFunction(()=>document.querySelector('#view-disclosure').open);await page.locator('h1').click();assert.equal(await details.getAttribute('open'),null);
   await summary.click();await solid.uncheck();await page.keyboard.press('Escape');if(!baseline)await page.waitForFunction(()=>document.querySelector('.settings').dataset.domMode==='blur');
   const notes=page.getByRole('link',{name:'Notes'});await notes.focus();await Promise.all([page.waitForURL(u=>u.hash==='#observations'),page.keyboard.press('Enter')]);await page.waitForFunction(()=>document.querySelector('.nav a[href="#observations"]').getAttribute('aria-current')==='location');
   await Promise.all([page.waitForURL(u=>u.hash==='#instrument'),page.getByRole('link',{name:'Return to the instrument'}).click()]);await page.waitForFunction(()=>document.querySelector('.nav a[href="#instrument"]').getAttribute('aria-current')==='location');await page.evaluate(()=>scrollTo(0,0));
   p.timing=await frames(page);
   await page.emulateMedia({forcedColors:'active'});await page.waitForFunction(()=>[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid'));assert.equal(await grid.evaluate(e=>getComputedStyle(e).appearance),'auto');
   await page.evaluate(()=>{nativeLab.disclosure.dispose();nativeLab.disclosure.dispose();nativeLab.interaction.dispose();nativeLab.backdrop.dispose();nativeLab.geometry.dispose();});assert.equal(await page.locator('#reset').getAttribute('data-dom-mode'),null);assert.deepEqual(errors,[]);await page.close();
  }
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'native-controls.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
