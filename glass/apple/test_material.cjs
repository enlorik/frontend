const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=__dirname,out=path.join(root,'results');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(data)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});try{
 const page=await browser.newPage({deviceScaleFactor:1});const errors=[],captures=[];page.on('pageerror',e=>errors.push(String(e)));
 for(const width of [860,620,390]){
  await page.setViewportSize({width,height:1000});await page.goto(`http://127.0.0.1:${server.address().port}/material.html`);await page.waitForFunction(()=>window.optics);
  if(width===620) assert(await page.evaluate(() => {
  const canvas=document.querySelector('.scene'), box=canvas.getBoundingClientRect();
  const [light,dark]=[...document.querySelectorAll('.sample')].map(e=>{
    const r=e.getBoundingClientRect();
    const x=Math.floor((r.left+r.width/2-box.left)*canvas.width/box.width);
    const y=Math.floor((r.top+r.height/2-box.top)*canvas.height/box.height);
    return canvas.getContext('2d').getImageData(x,y,1,1).data.slice(0,3).reduce((a,b)=>a+b)/3;
  });
  return light-dark>50;
}),'Side-by-side samples must sit over different backdrops');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  assert.equal(await page.locator('[data-appearance=light]').count(),2);assert.equal(await page.locator('[data-appearance=dark]').count(),2);
  assert(await page.evaluate(()=>[...document.querySelectorAll('[data-lens]')].every(e=>+e.dataset.contrast>=4.5)));
  const control=page.locator('.morph-trigger'),bounds=await control.boundingBox();await page.mouse.move(bounds.x+20,bounds.y+20);await page.mouse.down();
  assert.equal(await page.locator('[data-energized=true]').count(),1);const planeBounds=await page.locator('.morph-plane').boundingBox();assert(Math.abs(parseFloat(await page.locator('.morph-plane').evaluate(e=>e.style.getPropertyValue('--touch-x')))-(bounds.x+20-planeBounds.x))<1);
  await page.evaluate(()=>window.dispatchEvent(new Event('pointercancel')));assert.equal(await page.locator('[data-energized]').count(),0);await page.mouse.move(1,1);await page.mouse.up();
  const layer=page.locator('.ag-optical-layer').first(),before=await layer.evaluate(c=>c.toDataURL());await page.locator('#off').click();assert.notEqual(before,await layer.evaluate(c=>c.toDataURL()));await page.locator('#on').click();
  const trigger=page.locator('.morph-trigger');await trigger.focus();await page.keyboard.down('Enter');assert.equal(await page.locator('[data-energized=true]').count(),1);await page.keyboard.up('Enter');
  await page.waitForFunction(()=>document.querySelector('.morph-plane').dataset.open==='true');await page.waitForTimeout(500);assert(await page.locator('#glass-menu').isVisible());
  const box=await page.locator('.morph-plane').boundingBox();assert(box.height>=200);await page.screenshot({path:path.join(out,`material-open-${width}.png`),fullPage:true});
  captures.push({file:`material-open-${width}.png`,viewport:page.viewportSize(),dpr:await page.evaluate(()=>devicePixelRatio),state:'expanded'});
  await page.keyboard.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert(await page.locator('#glass-menu').isHidden());
  await trigger.click();await page.locator('.menu-action').first().click();assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.match(await trigger.innerText(),/Focus/);
  // A collapsed accessibility state can precede the end of the CSS morph.
  // Wait for stable actual geometry and the matching optical canvas, not just aria-expanded.
  await page.waitForFunction(()=>{
   const plane=document.querySelector('.morph-plane'),r=plane.getBoundingClientRect(),canvas=plane.querySelector('.ag-optical-layer');
   return plane.dataset.open==='false'&&r.height<=60&&r.width<=240.5&&canvas.width===Math.ceil(r.width)&&canvas.height===Math.ceil(r.height)&&plane.getAnimations({subtree:true}).every(a=>a.playState!=='running');
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.screenshot({path:path.join(out,`material-${width}.png`),fullPage:true});
  captures.push({file:`material-${width}.png`,viewport:page.viewportSize(),dpr:await page.evaluate(()=>devicePixelRatio),state:'collapsed'});
 }
 // Test explicit opaque even when OS transparency preference is not engaged.
 await page.evaluate(()=>{const lens=document.querySelector('[data-lens]');lens.dataset.lens='opaque';optics.setStrength(1)});
 const opaqueLayer=page.locator('.ag-optical-layer').first(),opaqueBefore=await opaqueLayer.evaluate(c=>c.toDataURL());
 await page.evaluate(()=>optics.setStrength(0));
 assert.equal(await opaqueLayer.evaluate(c=>c.toDataURL()),opaqueBefore,'Opaque lens must not displace scene');
 await page.evaluate(()=>{document.querySelector('[data-lens]').dataset.lens='regular';optics.setStrength(1)});
 // Ensure a single custom recipe reaches both geometry and optics at mount.
 assert(await page.evaluate(async()=>{
  const {createMaterial}=await import('./presets.mjs'),{mountGlassGeometry}=await import('./geometry.mjs');
  const root=document.createElement('div'),el=document.createElement('button');el.dataset.glass='';el.dataset.lens='clear';el.style.width='100px';el.style.height='48px';root.append(el);document.body.append(root);
  const preset=createMaterial('clear',{radius:8,rimThickness:2}),g=mountGlassGeometry(root,{materialFor:()=>preset});
  const result=g.geometryOf(el).outer.radius===8&&g.geometryOf(el).thickness===2&&g.materialOf(el)===preset;
  g.dispose();root.remove();return result;
 }),'A custom prescription must supply both shared geometry and material');
 // Add and remove a lens after mounting: no caller remount or manual invalidation.
 await page.evaluate(()=>{
  const el=document.createElement('button');el.id='late-lens';el.dataset.glass='';el.dataset.lens='regular';el.dataset.radius='9';el.style.width='110px';el.style.height='44px';el.style.color='red';el.style.setProperty('--ag-radius','5px');el.textContent='Late lens';document.querySelector('.sample').append(el);
 });
 await page.waitForFunction(()=>document.querySelector('#late-lens .ag-optical-layer')?.width>1);
 assert(await page.evaluate(()=>geometry.geometryOf(document.querySelector('#late-lens')).outer.radius===9));
 const late=page.locator('#late-lens');await late.focus();await page.keyboard.down('Enter');assert.equal(await late.getAttribute('data-energized'),'true');await page.keyboard.up('Enter');
 await late.evaluate(e=>{e.dataset.radius='13'});
 await page.waitForFunction(()=>geometry.geometryOf(document.querySelector('#late-lens')).outer.radius===13);
 await late.evaluate(e=>{e.hidden=true});
 await page.waitForFunction(()=>document.querySelector('#late-lens .ag-optical-layer').hidden);
 await late.evaluate(e=>{e.hidden=false});
 await page.waitForFunction(()=>!document.querySelector('#late-lens .ag-optical-layer').hidden);
 await late.evaluate(e=>{window.detachedLens=e;e.remove()});
 await page.waitForFunction(()=>!detachedLens.querySelector('.ag-optical-layer')&&!geometry.geometryOf(detachedLens));
 assert(await page.evaluate(()=>detachedLens.style.color==='red'&&detachedLens.style.getPropertyValue('--ag-radius')==='5px'&&!detachedLens.hasAttribute('data-appearance')));
 await page.evaluate(()=>document.querySelector('.sample').append(detachedLens));
 await page.waitForFunction(()=>detachedLens.querySelector('.ag-optical-layer')?.width>1);
 await late.evaluate(e=>{e.removeAttribute('data-lens')});
 await page.waitForFunction(()=>!detachedLens.querySelector('.ag-optical-layer'));
 await late.evaluate(e=>{e.dataset.lens='regular'});
 await page.waitForFunction(()=>detachedLens.querySelector('.ag-optical-layer')?.width>1);
 await late.evaluate(e=>e.remove());
 await page.waitForFunction(()=>!detachedLens.querySelector('.ag-optical-layer'));
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#stage').dataset.reducedMotion==='true');
 assert.equal(await page.locator('.morph-plane').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
 const session=await page.context().newCDPSession(page);await session.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
 await page.waitForFunction(()=>document.querySelector('#stage').dataset.reducedTransparency==='true');
 assert.equal(await page.locator('[data-lens]').first().evaluate(e=>getComputedStyle(e,'::after').display),'none');
 await page.evaluate(()=>{interaction.dispose();optics.dispose();geometry.dispose();interaction.dispose();optics.dispose();geometry.dispose();document.querySelector('.sample').append(detachedLens)});await page.waitForTimeout(100);assert.equal(await page.locator('.ag-optical-layer').count(),0);assert(await page.evaluate(()=>!geometry.geometryOf(detachedLens)));assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'material-manifest.json'),JSON.stringify({browser:'chromium',version:browser.version(),platform:process.platform,commit:process.env.GITHUB_SHA??null,captures},null,2)+'\n');
 console.log('Material passed at 860, 620 and 390: displacement, appearance, contrast, keyboard lighting, morph, selection, Escape, reduced motion, cleanup.');
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
