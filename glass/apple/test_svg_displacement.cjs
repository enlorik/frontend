const {chromium,webkit,firefox}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':'text/html');res.end(data)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const report={platform:process.platform,commit:process.env.GITHUB_SHA??null,cases:[],captures:[],unavailable:[]};try{
 for(const [name,type] of Object.entries({chromium,webkit,firefox})){
  let browser;try{browser=await type.launch();}catch(e){report.unavailable.push({name,error:String(e)});continue;}
  try{for(const width of [860,390]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(`http://127.0.0.1:${server.address().port}/svg.html`);await page.waitForFunction(()=>window.svgGlass);
   // Register this synthetic pixel probe to whole device pixels before
   // either capture: locator screenshots otherwise include an extra CSS
   // card-background row/column for fractional box origins (even before
   // displacement), which is not an optical source coordinate.
   await page.evaluate(()=>document.querySelectorAll('.mount').forEach(el=>{
    const box=el.getBoundingClientRect();
    el.style.left=(Math.round(box.left)-box.left)+'px';el.style.top=(Math.round(box.top)-box.top)+'px';
   }));
   assert.equal(await page.locator('#enabled').getAttribute('aria-pressed'),'false');await page.waitForTimeout(150);
   const prefix=`svg-${name}-${width}`,before=await page.locator('#ramp').screenshot({path:path.join(out,prefix+'-before-ramp.png')});
   const labelBox=await page.locator('.caption').boundingBox();await page.screenshot({path:path.join(out,prefix+'-before.png')});const lineBefore=await page.locator('#line').screenshot({path:path.join(out,prefix+'-before-edge.png')});
   await page.locator('#enabled').focus();await page.keyboard.press('Enter');await page.waitForTimeout(200);
   const after=await page.locator('#ramp').screenshot({path:path.join(out,prefix+'-after-ramp.png')});
   assert.deepEqual(await page.locator('.caption').boundingBox(),labelBox);await page.screenshot({path:path.join(out,prefix+'-after.png')});const lineAfter=await page.locator('#line').screenshot({path:path.join(out,prefix+'-after-edge.png')});
   const metrics=await page.evaluate(async({pngs,label})=>{
    const decode=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};};
    const [a,b,lineA,lineB]=await Promise.all(pngs.map(decode)),pixel=(im,x,y)=>Array.from(im.data.slice((y*im.w+x)*4,(y*im.w+x)*4+3)),map=svgGlass.mounts[1].getMap();
    if(a.w!==240||a.h!==112||b.w!==240||b.h!==112)throw new Error("Unregistered ramp crop");
    let centerMax=0,edgeSignal=0,baselineError=0,reverseSteps=0,minStep=Infinity,clipGuardMax=0;const points=[];
    for(const [x,y] of [[1,56],[238,56],[120,1],[120,110],[9,9],[230,9],[9,102],[230,102]]){
     const idx=(y*map.width+x)*4,expected=[(map.data[idx]-128)*map.scale/255,(map.data[idx+1]-128)*map.scale/255];
     const p=pixel(a,x,y),q=pixel(b,x,y),delta=[q[0]-p[0],(q[1]-p[1])/2];
     edgeSignal+=Math.hypot(...delta);points.push({x,y,expected,delta,error:Math.hypot(delta[0]-expected[0],delta[1]-expected[1])});
    }
    for(let y=40;y<72;y++)for(let x=85;x<155;x++){const p=pixel(a,x,y),q=pixel(b,x,y);centerMax=Math.max(centerMax,...p.map((v,i)=>Math.abs(v-q[i])));baselineError=Math.max(baselineError,Math.abs(p[0]-x),Math.abs(p[1]-2*y),Math.abs(p[2]-120));}
    // An actual ramp must not reverse along a straight edge (quantized
    // one-level noise is allowed). This catches visibly folded linework.
    for(const [length,at,channel] of [[240,i=>[i,56],0],[112,i=>[120,i],1]]){
     // The first/last pixel can straddle the round clip or fractional layout.
     // With a neutral silhouette guard, demand that these raster boundary
     // pixels stay unchanged; test monotonicity on all fully interior steps.
     for(const i of [0,length-1]){const [x,y]=at(i),p=pixel(a,x,y),q=pixel(b,x,y);clipGuardMax=Math.max(clipGuardMax,...p.map((v,k)=>Math.abs(v-q[k])));}
     for(let i=2;i<length-1;i++){
      const [x,y]=at(i),[u,v]=at(i-1),step=pixel(b,x,y)[channel]-pixel(b,u,v)[channel];
      minStep=Math.min(minStep,step);if(step< -1)reverseSteps++;
     }
    }
    const lum=rgb=>rgb.reduce((s,v,i)=>{v/=255;return s+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0);
    const labelContrast=[lineA,lineB].map(im=>{
     // Foreground glyph cores are near-white and well inside the caption.
     // Sample the caption's padded, text-free left stripe for background.
     const bg=[];let cores=0,minCore=1;
     for(let y=Math.ceil(56-label.height/2+6);y<56+label.height/2-6;y++){
      bg.push(lum(pixel(im,Math.round(120-label.width/2+5),y)));
      for(let x=Math.ceil(120-label.width/2+12);x<120+label.width/2-12;x++){
       const rgb=pixel(im,x,y);if(rgb.every(v=>v>=250)){cores++;minCore=Math.min(minCore,lum(rgb));}
      }
     }
     return {cores,contrast:(minCore+.05)/(Math.max(...bg)+.05)};
    });
    const symmetry=Math.max(Math.abs(points[0].delta[0]+points[1].delta[0]),Math.abs(points[2].delta[1]+points[3].delta[1]));
    return {centerMax,baselineError,reverseSteps,minStep,clipGuardMax,labelContrast,symmetry,effectiveStrength:map.ray.strength,edgeSignal:edgeSignal/points.length,meanError:points.reduce((s,p)=>s+p.error,0)/points.length,points};
   },{pngs:[before,after,lineBefore,lineAfter].map(b=>b.toString('base64')),label:labelBox});
   const supported=metrics.baselineError<=2&&metrics.centerMax<=2&&metrics.edgeSignal>=1.5&&metrics.meanError<=2.5&&metrics.reverseSteps===0&&metrics.clipGuardMax<=8&&metrics.symmetry<=2.5;
   assert(metrics.labelContrast.every(v=>v.cores>=8&&v.contrast>=4.5),JSON.stringify(metrics.labelContrast));
   const timings=await page.evaluate(()=>{const t=[];for(let i=0;i<8;i++){const start=performance.now();svgGlass.mounts[0].setStrength(i%2?.34:.2);t.push(performance.now()-start);}t.sort((a,b)=>a-b);return {mapRebuildP50:t[3],mapRebuildP95:t[7]};});
   report.cases.push({name,version:browser.version(),width,dpr:1,supported,metrics,timings,errors});report.captures.push({name,width,dpr:1,viewport:page.viewportSize(),prefix});
   assert.deepEqual(errors,[]);await page.evaluate(()=>{svgGlass.mounts.forEach(m=>{m.dispose();m.dispose()})});assert.equal(await page.locator('filter[id^="ag-displacement-"]').count(),0);
   await page.close();
  }}finally{await browser.close();}
 }
 }finally{server.close();fs.writeFileSync(path.join(out,'svg-displacement.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.cases.map(c=>({name:c.name,width:c.width,supported:c.supported,center:c.metrics.centerMax,shift:c.metrics.edgeSignal,error:c.metrics.meanError}))));}
 assert(report.cases.some(c=>c.supported),'No tested engine passed the pixel oracle; do not promote displacement');assert.equal(report.unavailable.length,0,'Browser matrix launch failure; unsupported pixel behavior is not a launch failure');
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
