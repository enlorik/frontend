const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
const setScroll=async(page,fraction)=>{await page.evaluate(f=>{const e=document.querySelector('[data-scroll-viewport]');e.scrollTop=(e.scrollHeight-e.clientHeight)*f;},fraction);await page.waitForFunction(()=>{const e=document.querySelector('[data-scroll-viewport]'),s=scrollLab.chrome.getState(),m=e.scrollHeight-e.clientHeight;return Math.abs(s.start-Math.min(1,e.scrollTop/24))<.01&&Math.abs(s.end-Math.min(1,(m-e.scrollTop)/24))<.04;});};
async function contrast(page,actual){
 const labels=await page.evaluate(()=>[...document.querySelectorAll('.head h2,.head small,.head a,.nav a span:not(.icon)')].map(e=>{const t=e.getBoundingClientRect();return {text:e.textContent,x:t.x,y:t.y,w:t.width,h:t.height,ink:getComputedStyle(e).color.match(/[\d.]+/g).map(Number)}}));
 const style=await page.addStyleTag({content:'.head h2,.head small,.head a,.nav a span:not(.icon){color:transparent!important;text-shadow:none!important}'});
 const background=await page.screenshot();await style.evaluate(e=>e.remove());
 return page.evaluate(async({images,labels})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b]=await Promise.all(images.map(decode)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);
  return labels.map(l=>{
   let minimum=21,cores=0;for(let y=Math.max(0,Math.floor(l.y));y<Math.min(a.h,l.y+l.h);y++)for(let x=Math.max(0,Math.floor(l.x));x<Math.min(a.w,l.x+l.w);x++){
    const k=(y*a.w+x)*4,fg=Array.from(a.data.slice(k,k+3)),bg=Array.from(b.data.slice(k,k+3));
    if(!fg.every((v,i)=>Math.abs(v-l.ink[i])<=3)||fg.every((v,i)=>Math.abs(v-bg[i])<10))continue;
    const L=lum(fg),B=lum(bg);minimum=Math.min(minimum,(Math.max(L,B)+.05)/(Math.min(L,B)+.05));cores++;
   }return {text:l.text,minimum,cores};
  });
 },{images:[actual,background].map(x=>x.toString('base64')),labels});
}
async function fadeProbe(page,actual){
 // Compare same position, same backdrop and header; only the two fades off.
 const b=await page.evaluate(()=>{const shell=document.querySelector('[data-scroll-shell]'),box=shell.getBoundingClientRect(),stripe=document.querySelector('#entries').getBoundingClientRect();return {x:Math.round(stripe.x+31),top:Math.round(box.y+parseFloat(shell.style.getPropertyValue('--ag-scroll-header'))+1),bottom:Math.round(box.bottom-2)};});
 await page.locator('[data-scroll-shell]').evaluate(e=>e.setAttribute('data-no-fades',''));const plain=await page.screenshot();await page.locator('[data-scroll-shell]').evaluate(e=>e.removeAttribute('data-no-fades'));
 return page.evaluate(async({images,b})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,p]=await Promise.all(images.map(decode)),diff=(x,y)=>{const k=(y*a.w+x)*4;return [0,1,2].reduce((s,c)=>s+Math.abs(a.data[k+c]-p.data[k+c]),0)/3;};
  return {top:[2,8,15,22,28].map(d=>diff(b.x,b.top+d)),bottom:[2,8,15,22,28].map(d=>diff(b.x,b.bottom-d)),x:b.x,topY:b.top,bottomY:b.bottom};
 },{images:[actual,plain].map(x=>x.toString('base64')),b});
}
async function frames(page){return page.evaluate(async()=>{
 const e=document.querySelector('[data-scroll-viewport]'),max=e.scrollHeight-e.clientHeight,times=[];let last;
 for(let i=0;i<38;i++){const t=await new Promise(r=>requestAnimationFrame(r));if(i>=4)times.push(t-last);last=t;e.scrollTop=max*(i%20)/20;}
 times.sort((a,b)=>a-b);return {samples:times.length,p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],over25ms:times.filter(t=>t>25).length};
});}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});report.browser=browser.version();const url=`http://127.0.0.1:${server.address().port}/scroll-chrome.html`;
 for(const width of [860,390])for(const baseline of [true,false]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url+(baseline?'?baseline=1':''));await page.waitForFunction(()=>window.scrollLab);
  const c={width,dpr:1,baseline,states:[],errors};report.cases.push(c);
  const head=page.locator('.head'),viewport=page.locator('[data-scroll-viewport]'),shell=page.locator('[data-scroll-shell]'),nav=page.locator('.nav');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth&&document.querySelector('[data-scroll-viewport]').scrollHeight>document.querySelector('[data-scroll-viewport]').clientHeight&&document.querySelectorAll('[data-dom-glass]').length===2&&document.querySelectorAll('canvas').length===0));
  const vr=await viewport.boundingBox(),nr=await nav.boundingBox();assert(width>620?nr.x+nr.width<=vr.x:nr.y>=vr.y+vr.height,'Responsive nav must not hide content');
  let firstHeaderY;
  for(const [state,fraction] of [['start',0],['middle',.5],['end',1]]){
   await setScroll(page,fraction);const prefix=`scroll-${baseline?'before':'after'}-${width}-${state}`;
   const actual=await page.screenshot({path:path.join(out,prefix+'.png')});
   const box=await shell.boundingBox(),clip={x:Math.floor(box.x),y:Math.floor(box.y),width:Math.floor(box.width),height:Math.min(132,Math.floor(box.height))};
   await page.screenshot({path:path.join(out,prefix+'-edge.png'),clip});
   if(state==='start')await nav.screenshot({path:path.join(out,prefix+'-nav.png')});
   const geometry=await page.evaluate(()=>{const e=document.querySelector('[data-scroll-viewport]'),h=document.querySelector('.head').getBoundingClientRect();return {top:e.scrollTop,max:e.scrollHeight-e.clientHeight,headerY:h.y,state:scrollLab.chrome.getState()};});
   if(state==='start'){firstHeaderY=geometry.headerY;assert.equal(geometry.state.start,0);assert.equal(geometry.state.end,1);}
   if(state==='middle'){assert.equal(geometry.state.start,1);assert.equal(geometry.state.end,1);assert(baseline?firstHeaderY-geometry.headerY>60:Math.abs(firstHeaderY-geometry.headerY)<=1);}
   if(state==='end'){assert.equal(geometry.state.start,1);assert(geometry.state.end<=.04);}
   const cap={state,full:prefix+'.png',edge:prefix+'-edge.png',viewport:page.viewportSize(),dpr:1,baseline};report.captures.push(cap);
   const item={...geometry,stateName:state};
   if(state==='start'||!baseline){item.contrast=await contrast(page,actual);for(const l of item.contrast)assert(l.cores>=5&&l.minimum>=4.5,JSON.stringify(l));}
   if(state==='middle'&&!baseline){item.fade=await fadeProbe(page,actual);assert.equal(await page.locator('[data-scroll-header]').evaluate(e=>getComputedStyle(e,'::before').opacity),'1');for(const values of [item.fade.top,item.fade.bottom])assert(values[0]>35&&values[1]>15&&values[2]>5&&values[0]>values[1]&&values[1]>values[2]&&values[3]<12&&values[4]<2,JSON.stringify(item.fade));}
   c.states.push(item);
  }
  c.timing=await frames(page);await setScroll(page,0);
  // Real pointer text selection, not programmatically assigning a selection.
  const textBox=await page.locator('#selectable').evaluate(e=>{const range=document.createRange();range.setStart(e.firstChild,0);range.setEnd(e.firstChild,12);const r=range.getBoundingClientRect();return {x:r.x,y:r.y+r.height/2,w:r.width};});
  await page.mouse.move(textBox.x+1,textBox.y);await page.mouse.down();await page.mouse.move(textBox.x+textBox.w-1,textBox.y,{steps:8});await page.mouse.up();
  assert.match(await page.evaluate(()=>getSelection().toString()),/sea wind/);await page.evaluate(()=>getSelection().removeAllRanges());
  await Promise.all([page.waitForURL(u=>u.hash==='#garden'),page.locator('#body-link').click()]);
  assert.equal(new URL(page.url()).hash,'#garden');
  if(!baseline){const garden=await page.locator('#garden').boundingBox(),hb=await head.boundingBox();assert(garden.y>=hb.y+hb.height-2,'Anchor must not hide behind sticky header');}
  const night=nav.locator('a[href="#night"]');await night.focus();await Promise.all([page.waitForURL(u=>u.hash==='#night'),page.keyboard.press('Enter')]);assert.equal(new URL(page.url()).hash,'#night');
  if(!baseline){
   await page.locator('#shore a').focus();await page.waitForTimeout(100);const link=await page.locator('#shore a').boundingBox(),h=await head.boundingBox();assert(link.y>=h.y+h.height,'Focused body link is not occluded');
   await page.locator('#header-link').focus();await page.evaluate(()=>history.replaceState(null,'',location.pathname+location.search));await Promise.all([page.waitForURL(u=>u.hash==='#night'),page.keyboard.press('Enter')]);assert.equal(new URL(page.url()).hash,'#night');
   // The chrome preference is applied on the next batched frame, not
   // synchronously with the independently mounted DOM backdrop preference.
   const fadesNotPainted=()=>{const e=document.querySelector('[data-scroll-shell]');return e.dataset.scrollSolid==='true'&&['::before','::after'].every(p=>{const s=getComputedStyle(e,p);return s.content==='none'||s.display==='none';})&&[...document.querySelectorAll('[data-dom-glass]')].every(e=>e.dataset.domMode==='solid');};
   await page.locator('#solid').check();await page.waitForFunction(fadesNotPainted);assert.equal(await shell.evaluate(e=>getComputedStyle(e,'::before').content),'none');
   await page.screenshot({path:path.join(out,`scroll-after-${width}-manual-solid.png`)});
   await page.locator('#solid').uncheck();await page.waitForFunction(()=>document.querySelector('[data-scroll-shell]').dataset.scrollSolid==='false');await page.emulateMedia({forcedColors:'active'});await page.waitForFunction(fadesNotPainted);
   assert.equal(await shell.evaluate(e=>getComputedStyle(e,'::after').content),'none');await page.screenshot({path:path.join(out,`scroll-after-${width}-forced-colors.png`)});await page.emulateMedia({forcedColors:'none'});
  }
  await page.evaluate(()=>{scrollLab.chrome.dispose();scrollLab.chrome.dispose();scrollLab.interaction.dispose();scrollLab.backdrop.dispose();scrollLab.geometry.dispose();});
  assert.equal(await shell.getAttribute('data-scroll-chrome'),null);assert.equal(await shell.evaluate(e=>e.style.getPropertyValue('--ag-scroll-start')),'');assert.deepEqual(errors,[]);await page.close();
 }
 // Unpinned variant still shades the viewport edge; header moves with content.
 const p=await browser.newPage({viewport:{width:620,height:900},deviceScaleFactor:1});await p.goto(url+'?unpinned');await p.waitForFunction(()=>window.scrollLab);const y=(await p.locator('.head').boundingBox()).y;await setScroll(p,.5);
 assert((await p.locator('.head').boundingBox()).y<y-60);assert(await p.evaluate(()=>scrollLab.chrome.getState().start===1&&!scrollLab.chrome.getState().pinned));await p.screenshot({path:path.join(out,'scroll-unpinned-620-middle.png')});await p.close();
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'scroll-chrome.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
