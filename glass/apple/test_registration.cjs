const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
async function registration(page){return page.evaluate(()=>{
 const canvas=document.querySelector('.ag-optical-layer'),lens=canvas.parentElement,scene=document.querySelector('.scene'),r=lens.getBoundingClientRect(),s=scene.getBoundingClientRect();
 const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,frame=scene.getContext('2d').getImageData(0,0,scene.width,scene.height);
 let maxError=0,total=0,n=0;const ink=[248,250,253];
 // Independent center-registration oracle: zero-deflection interior, no
 // scatter/reflection, known 65% tint. Bilinear texel centers are at i+.5.
 const points=[];for(const fy of [.35,.5,.65])for(const fx of [.2,.35,.5,.65,.8])points.push([Math.floor(canvas.width*fx),Math.floor(canvas.height*fy)]);
 const edgeX=Math.ceil(2*canvas.width/r.width),edgeY=Math.ceil(2*canvas.height/r.height);
 points.push([edgeX,Math.floor(canvas.height/2)],[canvas.width-edgeX-1,Math.floor(canvas.height/2)],[Math.floor(canvas.width/2),edgeY],[Math.floor(canvas.width/2),canvas.height-edgeY-1]);
 for(const [x,y] of points){
  const px=Math.max(0,Math.min(frame.width-1,(r.left-s.left+(x+.5)*r.width/canvas.width)*scene.width/s.width-.5)),py=Math.max(0,Math.min(frame.height-1,(r.top-s.top+(y+.5)*r.height/canvas.height)*scene.height/s.height-.5));
  const X=Math.floor(px),Y=Math.floor(py),a=px-X,b=py-Y;
  for(let c=0;c<3;c++){const read=(dx,dy)=>frame.data[(Math.min(Y+dy,frame.height-1)*frame.width+Math.min(X+dx,frame.width-1))*4+c];const source=(read(0,0)*(1-a)+read(1,0)*a)*(1-b)+(read(0,1)*(1-a)+read(1,1)*a)*b;
   const expected=Math.round(source*.35+ink[c]*.65),actual=data[(y*canvas.width+x)*4+c],error=Math.abs(expected-actual);maxError=Math.max(maxError,error);total+=error;n++;
  }
 }
 return {maxError,meanError:total/n,dpr:devicePixelRatio,lens:[r.width,r.height],bitmap:[canvas.width,canvas.height],scene:[scene.width,scene.height],sceneBox:[s.width,s.height],contrast:+lens.dataset.contrast};
});}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const report={browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[]};
 for(const before of (process.env.GLASS_BEFORE_OPTICS?[true,false]:[false]))for(const dpr of [1,2,3]){
  const page=await browser.newPage({deviceScaleFactor:dpr,viewport:{width:dpr===1?860:390,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  if(before)await page.route('**/optics.mjs',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(process.env.GLASS_BEFORE_OPTICS,'utf8')}));
  await page.goto(`http://127.0.0.1:${server.address().port}/registration.html`);await page.waitForFunction(()=>window.optics);await page.locator('#refraction').click();
  for(const scroll of [0,127,263]){
   const old=await page.locator('.ag-optical-layer').evaluate(c=>c.toDataURL());await page.locator('#stage').evaluate((e,y)=>{e.scrollTop=y},scroll);
   if(scroll&&!before)await page.waitForFunction(old=>document.querySelector('.ag-optical-layer').toDataURL()!==old,old);
   else await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const result=await registration(page);report.cases.push({before,scroll,...result});
   if(!before){assert(result.maxError<=1,JSON.stringify(result));assert.deepEqual(result.bitmap,result.lens.map(v=>Math.ceil(v*dpr)));assert.deepEqual(result.scene,result.sceneBox.map(v=>Math.ceil(v*dpr)));assert(result.contrast>=4.5);}
  }
  const prefix=before?'before':'after';console.log('Registered',prefix,'DPR',dpr);await page.screenshot({path:path.join(out,`registration-${prefix}-dpr${dpr}.png`),fullPage:true});
  await page.locator('.pinned').screenshot({path:path.join(out,`registration-${prefix}-edge-dpr${dpr}.png`)});
  await page.locator('#refraction').click();await page.screenshot({path:path.join(out,`registration-${prefix}-on-dpr${dpr}.png`),fullPage:true});await page.locator('#refraction').click();
  // Moving the source canvas without resizing must also be explicitly
  // invalidatable; fractional scene origin cannot be tied to stage origin.
  if(!before){await page.locator('.scene').evaluate(c=>c.style.left='11.75px');await page.evaluate(()=>optics.render());assert((await registration(page)).maxError<=1);
   const layer=page.locator('.ag-optical-layer'),off=await layer.evaluate(c=>c.toDataURL());await page.evaluate(()=>optics.setStrength(1));assert.notEqual(off,await layer.evaluate(c=>c.toDataURL()));
   await page.evaluate(()=>optics.setStrength(0));
   const client=await page.context().newCDPSession(page);await client.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:dpr===3?2:3,mobile:false});
   // CDP changes metrics without reliably dispatching a resolution event.
   // Simulate the resize notification delivered by an actual display change.
   await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
   await page.waitForFunction(()=>{const e=document.querySelector('.pinned'),r=e.getBoundingClientRect(),c=e.querySelector('canvas');return c.width===Math.ceil(r.width*devicePixelRatio)});assert((await registration(page)).maxError<=1);
   await page.evaluate(()=>{interaction.dispose();optics.dispose();geometry.dispose()});await page.locator('#stage').evaluate(e=>e.scrollTop=0);assert.equal(await page.locator('.ag-optical-layer').count(),0);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 fs.writeFileSync(path.join(out,'registration.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({cases:report.cases.length,beforeMax:Math.max(...report.cases.filter(c=>c.before).map(c=>c.maxError),0),afterMax:Math.max(...report.cases.filter(c=>!c.before).map(c=>c.maxError))}));
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
