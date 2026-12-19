const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
const selectors=['dark-edge','dark-nearby','light-edge','light-nearby','media-edge','media-nearby'];
async function settlePaint(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function audit(page,file,edgeFile,target){
 await settlePaint(page);
 const labels=await page.evaluate(ids=>ids.map(id=>{
  const e=document.getElementById(id),walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;
  while(n=walk.nextNode())if(n.data.trim())break;
  const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect(),box=e.getBoundingClientRect();
  return {id,rect:{x:b.x,y:b.y,w:b.width,h:b.height},box:{x:box.x,y:box.y,w:box.width,h:box.height},color:getComputedStyle(e).color,opaque:e.dataset.opaque??null,energized:e.dataset.energized??null,pressed:e.dataset.pressed??null,focus:e.matches(':focus-visible'),outline:getComputedStyle(e).outlineStyle,fillVisible:getComputedStyle(e.querySelector('canvas')).visibility};
 }),selectors);
 const actual=await page.screenshot({path:path.join(out,file)});
 const box=labels.find(x=>x.id===target).box;
 await page.screenshot({path:path.join(out,edgeFile),clip:{x:Math.floor(box.x)-6,y:Math.floor(box.y)-6,width:Math.ceil(box.w)+12,height:Math.ceil(box.h)+12}});
 // Remove only text-node contents; leave the identical canvas, rim, press,
 // focus and CSS composition in place. The independent black/white mask
 // identifies fully covered glyph pixels, excluding anti-aliased fringes.
 await page.evaluate(ids=>{window.auditText=ids.map(id=>{const walk=document.createTreeWalker(document.getElementById(id),NodeFilter.SHOW_TEXT);let n;while(n=walk.nextNode())if(n.data.trim())break;const value=n.data;n.data='';return {n,value};});},selectors);
 await settlePaint(page);
 const background=await page.screenshot();
 await page.evaluate(()=>{window.auditText.forEach(({n,value})=>n.data=value);delete window.auditText;});
 const forced=await page.evaluate(()=>matchMedia('(forced-colors: active)').matches);
 // A Chromium forced-colors backplate can repaint a nested span black even
 // when its parent's computed ink is white. Actual and background PNGs above
 // retain forced colors; turn it off ONLY for the independent glyph mask.
 if(forced)await page.emulateMedia({forcedColors:'none'});
 const maskStyle=await page.addStyleTag({content:'.stage [data-lens],.stage [data-lens][data-opaque=true]{forced-color-adjust:none!important;background:#000!important;color:#fff!important;border-color:transparent!important;box-shadow:none!important;outline:none!important} .stage [data-lens] span{forced-color-adjust:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;background:transparent!important;visibility:visible!important}.stage [data-lens]::after,.stage [data-lens] canvas{visibility:hidden!important}'});
 // Wait for the white-on-black mask to actually be committed, especially
 // when the browser has just switched its forced-colors palette.
 await page.waitForFunction(ids=>ids.every(id=>{const e=document.getElementById(id),s=getComputedStyle(e);return e.textContent.trim()&&s.forcedColorAdjust==='none'&&s.color==='rgb(255, 255, 255)'&&s.backgroundColor==='rgb(0, 0, 0)'}),selectors);
 await settlePaint(page);
 // Reject glyph-mask layout changes; the mask must sample the same pixels.
 const maskRects=await page.evaluate(ids=>ids.map(id=>{const e=document.getElementById(id),walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;while(n=walk.nextNode())if(n.data.trim())break;const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};}),selectors);
 assert.deepEqual(maskRects,labels.map(l=>l.rect),'mask text geometry changed');
 const mask=await page.screenshot();await maskStyle.evaluate(e=>e.remove());if(forced)await page.emulateMedia({forcedColors:'active'});
 const result=await page.evaluate(async({images,labels,target})=>{
  const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
  const [a,b,m]=await Promise.all(images.map(decode)),pixel=(im,x,y)=>Array.from(im.data.slice((y*im.w+x)*4,(y*im.w+x)*4+3)),lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0),ratio=(x,y)=>(Math.max(lum(x),lum(y))+.05)/(Math.min(lum(x),lum(y))+.05);
  const values=labels.map(l=>{
   let contrast=21,cores=0,worst=null;const r=l.rect;
   for(let y=Math.floor(r.y);y<Math.ceil(r.y+r.h);y++)for(let x=Math.floor(r.x);x<Math.ceil(r.x+r.w);x++){
    if(x<0||y<0||x>=m.w||y>=m.h||!pixel(m,x,y).every(v=>v>=254))continue;
    const fg=pixel(a,x,y),bg=pixel(b,x,y),c=ratio(fg,bg);cores++;if(c<contrast){contrast=c;worst={fg,bg,x,y};}
   }
   const x=Math.floor(l.box.x+l.box.w/2),y=Math.floor(l.box.y+.5),bottom=Math.floor(l.box.y+l.box.h-.5),centerY=Math.floor(l.box.y+l.box.h/2);
   return {...l,cores,contrast,worst,rimTop:ratio(pixel(b,x,y),pixel(b,x,y-1)),rimBottom:ratio(pixel(b,x,bottom),pixel(b,x,bottom+1)),borderToInterior:ratio(pixel(b,x,y),pixel(b,x,centerY)),focusStroke:ratio(pixel(a,x,y-1),pixel(a,x,y-3)),focusPixels:[pixel(a,x,y-1),pixel(a,x,y-3)]};
  });
  return {values,target};
 },{images:[actual,background,mask].map(v=>v.toString('base64')),labels,target});
 if(result.values.some(v=>v.cores<8)){fs.writeFileSync(path.join(out,file.replace('.png','-mask-failure.png')),mask);fs.writeFileSync(path.join(out,file.replace('.png','-background-failure.png')),background);}
 return result;
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const report={browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[]};
 for(const before of (process.env.GLASS_BEFORE_ACCESSIBILITY?[true,false]:[false]))for(const width of [860,390]){
  const page=await browser.newPage({deviceScaleFactor:1,viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  if(before)for(const name of ['optics.mjs','interaction.mjs','material.css'])await page.route('**/'+name,route=>route.fulfill({contentType:name.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(path.join(process.env.GLASS_BEFORE_ACCESSIBILITY,name),'utf8')}));
  await page.goto(`http://127.0.0.1:${server.address().port}/accessibility.html`);await page.waitForFunction(()=>window.mounts);
  const session=await page.context().newCDPSession(page);
  const capture=async(state,target)=>{
   const file=`contrast-${before?'before':'after'}-${state}-${width}.png`,edge=file.replace('.png','-edge.png');
   const result=await audit(page,file,edge,target);report.cases.push({before,width,state,...result});report.captures.push({file,edge,before,state,viewport:page.viewportSize(),dpr:1});
   for(const v of result.values){assert(v.cores>=8,'missing actual glyph mask '+v.id+' '+state+' '+v.cores);if(!before)assert(v.contrast>=4.5,JSON.stringify({state,width,id:v.id,contrast:v.contrast,worst:v.worst}));}
   return result;
  };
  await capture('rest','dark-edge');
  for(const id of ['dark-edge','light-edge','media-edge']){
   const button=page.locator('#'+id),b=await button.boundingBox();await page.mouse.move(b.x+28,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(100);
   assert.equal(await button.getAttribute('data-energized'),'true');if(!before)assert.equal(await button.getAttribute('data-pressed'),'true');
   await capture('pressed-'+id,id);await page.mouse.up();await page.mouse.move(1,1);await page.waitForTimeout(300);
  }
  await page.keyboard.press('Tab');await page.locator('#dark-edge').focus();assert(await page.locator('#dark-edge').evaluate(e=>e.matches(':focus-visible')));
  const focus=await capture('focus','dark-edge');
  if(!before){const v=focus.values.find(v=>v.id==='dark-edge');assert(v.focusStroke>=3,JSON.stringify(v));}
  await page.keyboard.down('Enter');assert.equal(await page.locator('#dark-edge').getAttribute('data-energized'),'true');await capture('keyboard','dark-edge');await page.keyboard.up('Enter');await page.waitForTimeout(300);
  await page.locator('#opaque').check();await page.locator('#opaque').focus();
  if(!before)assert(await page.evaluate(()=>mounts.every(m=>m.optics.getOpaquePreference())&&[...document.querySelectorAll('.stage button')].every(e=>e.dataset.opaque==='true')));
  const solid=await capture('manual-solid','dark-edge');
  if(!before)for(const v of solid.values){assert.equal(v.fillVisible,'hidden');assert(v.borderToInterior>=3,JSON.stringify(v));}
  if(!before){
   const b=await page.locator('#dark-edge').boundingBox();await page.mouse.move(b.x+28,b.y+b.height/2);await page.mouse.down();assert.equal(await page.locator('#dark-edge').getAttribute('data-pressed'),'true');assert.equal(await page.locator('#dark-edge').getAttribute('data-energized'),null);await capture('solid-pressed','dark-edge');await page.mouse.up();
  }
  await page.locator('#opaque').uncheck();
  await session.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-contrast',value:'more'}]});await page.waitForTimeout(200);
  assert(await page.evaluate(()=>matchMedia('(prefers-contrast: more)').matches));
  if(!before)await page.waitForFunction(()=>[...document.querySelectorAll('.stage button')].every(e=>e.dataset.opaque==='true'));
  await capture('high-contrast','media-edge');
  await session.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});await page.waitForTimeout(200);
  assert(await page.evaluate(()=>matchMedia('(prefers-reduced-transparency: reduce)').matches));await capture('reduced-transparency','dark-edge');
  await page.emulateMedia({forcedColors:'active'});await page.waitForTimeout(200);assert(await page.evaluate(()=>matchMedia('(forced-colors: active)').matches));
  if(!before)await page.waitForFunction(()=>[...document.querySelectorAll('.stage button')].every(e=>e.dataset.opaque==='true'));
  await capture('forced-colors','dark-edge');
  await page.evaluate(()=>mounts.forEach(m=>{m.interaction.dispose();m.optics.dispose();m.geometry.dispose()}));
  assert.equal(await page.locator('.ag-optical-layer').count(),0);
  if(!before)assert(await page.evaluate(()=>[...document.querySelectorAll('.stage button')].every(e=>!e.hasAttribute('data-opaque')&&!e.style.getPropertyValue('--ag-touch-rgb')&&!e.style.getPropertyValue('--ag-opaque-fill')&&!e.hasAttribute('data-pressed'))));
  assert.deepEqual(errors,[]);await page.close();
 }
 fs.writeFileSync(path.join(out,'accessibility.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report.cases.map(c=>({before:c.before,width:c.width,state:c.state,min:Math.min(...c.values.map(v=>v.contrast)),focus:c.values.find(v=>v.id===c.target).focusStroke}))));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

