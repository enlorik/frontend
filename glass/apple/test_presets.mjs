import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createMaterial,getMaterial,MATERIAL_PRESETS} from './presets.mjs';
import {glassGeometry} from './geometry.mjs';
import {renderLens,lensSample} from './optics.mjs';

const frame={width:144,height:96,data:new Uint8ClampedArray(144*96*4)};
for(let y=0;y<96;y++)for(let x=0;x<144;x++)frame.data.set([(x*13+y*7)%256,(y*29+x)%256,x*y%256,255],(y*144+x)*4);
const fixtures=[
 [{x:24,y:16,width:96,height:64},20,[
 '7245403872d96b7dd60c4104ead2198b735468284d9333651bb611fcae69fba0',
 '6628876948641d92b173b049c946f7043977fffb9cebf10ace167997abeea8ba',
 '45f70ea770963a1ac2b65503abaa311d75a456c802a018687b79061c3528432a',
 'e5040028baf7a5e907de706bbed1c61c37c61dd36854e801e47c58922fa50490']],
 [{x:2,y:4,width:30,height:30},15,[
 '71091e2b91e5f026cf421cb2eca77006f08dd1646f69e9b9e233b54ee0fd6c6b',
 'f8da0ba3e15fe651d6db40c84619e06c71465f555ab7bcffc264fdc27ba58588',
 'd39983e41d6fb67d57f1facc3b55de3471e42200ef2d23c01986bd2dc5e5895b',
 'c308ce04ffda10aa77f6c0021caa0b5becce86a7706281d0a924eedc19e45636']],
 [{x:49.4,y:19.2,width:63.6,height:25.4},12.7,[
 '30c993621d77fd7f8ba9f691b298f31724eab218a35d6378ff22016565419db0',
 '80188f0dd9d65b75c1d774763483b496de7261c0f232cc8ad7ad7a74e80edee9',
 '25beb6fa86eab1088ecf7022149bb5ebcd62de0fbbba75794098524587bac66f',
 'a38b70367da900cad5a4a11d8086acab869f21bb20166ad9a347530160928c36']]
];
// Frozen from c1aa88c before refactoring. Test exact CPU pixels, not browser-dependent screenshot hashes.
for(const [rect,radius,hashes] of fixtures){
 const shape=glassGeometry(rect.width,rect.height,{radius}).outer;
 for(const [i,opt] of [{},{material:'clear'},{material:'opaque'},{strength:0}].entries()){
  // Keep all frozen pre-A07 hashes on the original optics and raster mapping.
  const out=renderLens(frame,rect,shape,{...opt,registration:'legacy',material:createMaterial(opt.material??'regular',{profile:'legacy',rimProfile:'legacy'})});
  assert.equal(createHash('sha256').update(out.pixels).digest('hex'),hashes[i]);
 }
 assert.deepEqual(renderLens(frame,rect,shape,{clear:true}).pixels,renderLens(frame,rect,shape,{material:'clear'}).pixels);
 assert.deepEqual(renderLens(frame,rect,shape,{reduced:true}).pixels,renderLens(frame,rect,shape,{material:'opaque',strength:2}).pixels);
}
const [rect,radius]=fixtures[0],shape=glassGeometry(rect.width,rect.height,{radius}).outer;
const light=[.6,.8];
const custom=createMaterial('regular',{radius:8,rimThickness:2,depth:.5,ior:1.75,scatter:.2,tintLight:[245,250,255],light,reflection:.5,elevation:0});
light[0]=0;
assert.equal(custom.light[0],.6);assert(Object.isFrozen(custom.light));assert(Object.isFrozen(custom));
assert.equal(getMaterial(custom),custom);assert.equal(getMaterial(),MATERIAL_PRESETS.regular);
assert.equal(MATERIAL_PRESETS.regular.radius,24);assert.equal(MATERIAL_PRESETS.clear.scatter,0);
const changed=renderLens(frame,rect,shape,{material:custom});
assert.notDeepEqual(changed.pixels,renderLens(frame,rect,shape).pixels);
assert.equal(changed.shadowAlpha,0);assert.equal(changed.shadowDepth,0);assert.equal(changed.shadowSpread,0);
assert(changed.minimumContrast>=4.5);
for(const invalid of [{depth:0},{ior:0},{radius:NaN},{scatter:Infinity},{light:[1]},{light:Array(2)},{tintLight:[16,16,16]},{tintDark:[255,255,255]},{tintOpacity:2},{unknown:1},{elevation:-1},{profile:'unknown'},{rimProfile:'unknown'}]){
 assert.throws(()=>createMaterial('regular',invalid));
}
assert.throws(()=>getMaterial('nonexistent'));
assert.throws(()=>getMaterial({variant:'regular'}));
assert.throws(()=>renderLens(frame,rect,shape,{strength:NaN}));
assert.throws(()=>lensSample(shape,0,0,{bevel:0}));
// Explicitly reject invalid coordinate/density contracts instead of silently
// allocating an invalid raster or mixing legacy arithmetic with high DPR.
for(const options of [{pixelRatio:0},{pixelRatio:NaN},{sceneScaleX:Infinity},{sceneScaleY:-1},{registration:'unknown'},{registration:'legacy',pixelRatio:2},{registration:'legacy',sceneScaleX:2}]){
 assert.throws(()=>renderLens(frame,rect,shape,options),RangeError);
}
assert.throws(()=>renderLens(frame,{...rect,x:NaN},shape),RangeError);
const scaled=renderLens(frame,{...rect,width:63.6,height:25.4},glassGeometry(63.6,25.4,{radius:12.7}).outer,{pixelRatio:3,sceneScaleX:1,sceneScaleY:1});
assert.deepEqual([scaled.width,scaled.height],[191,77]);
console.log('Material presets: 12 exact pre-refactor CPU hashes, explicit opaque, independent custom tokens, invalid-value constraints passed');

// The public compatibility facade and the owned-scene backend share one reference implementation.
const facade=await import('./optics.mjs'),cpu=await import('./cpu-renderer.mjs'),appearance=await import('./appearance.mjs'),profile=await import('./optical-profile.mjs');
assert.equal(facade.renderLens,cpu.cpuSceneBackend.render);
assert.equal(facade.resolveAppearance,appearance.resolveAppearance);
assert.equal(facade.lensSample,profile.lensSample);
