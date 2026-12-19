import {prepareLens,lensResult} from './lens-state.mjs';
import {renderLens} from './cpu-renderer.mjs';
import {boundary} from './geometry.mjs';

const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_source;
uniform vec3 u_shape,u_tint,u_ink,u_ambient;
uniform vec2 u_css,u_origin,u_sceneScale,u_outputScale,u_sceneSize,u_light;
uniform vec4 u_ray,u_rim;
uniform ivec4 u_flags;
uniform bool u_coherent;
out vec4 outPixel;
float lum(vec3 rgb){vec3 v=rgb/255.;vec3 l=mix(pow((v+.055)/1.055,vec3(2.4)),v/12.92,lessThanEqual(v,vec3(.04045)));return dot(l,vec3(.2126,.7152,.0722));}
float ratio(vec3 a,vec3 b){float x=lum(a),y=lum(b);return (max(x,y)+.05)/(min(x,y)+.05);}
vec3 readScene(vec2 p){
 vec2 texel=u_flags.x==1?p:p*u_sceneScale-.5;
 return texture(u_source,(texel+.5)/u_sceneSize).rgb*255.;
}
float smooth01(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}
float paletteContrast(vec3 rgb){float x=lum(rgb),y=lum(u_ink);return lum(u_tint)>y?(x+.05)/(y+.05):(y+.05)/(x+.05);}
float neededTint(vec3 rgb,float minimum){
 if(paletteContrast(mix(rgb,u_tint,minimum))>=4.6)return minimum;
 float lo=minimum,hi=1.;
 for(int i=0;i<9;i++){float m=(lo+hi)*.5;if(paletteContrast(mix(rgb,u_tint,m))>=4.6)hi=m;else lo=m;}
 return hi;
}
void main(){
 vec2 local=gl_FragCoord.xy/u_outputScale,p=local-u_css*.5;
 vec2 q=abs(p)-(u_shape.xy*.5-u_shape.z),a=max(q,0.);
 float l=length(a),d=l+min(max(q.x,q.y),0.)-u_shape.z;
 float coverage=min(u_outputScale.x,u_outputScale.y);
 if(d*coverage>=.5){outPixel=vec4(0.);return;}
 vec2 signP=mix(vec2(1.),vec2(-1.),lessThan(p,vec2(0.)));
 vec2 normal=l>0.?a/l*signP:(q.x>=q.y?vec2(signP.x,0.):vec2(0.,signP.y));
 float t=clamp(1.+d/u_ray.x,0.,1.);
 float v=smooth01(t),slope=(.94/sqrt(1.-.94*.94))*v*v*v;
 float sinI=u_flags.y==1?t*.94:slope/sqrt(1.+slope*slope);
 float cosI=sqrt(1.-sinI*sinI),sinT=sinI/u_ray.y,cosT=sqrt(1.-sinT*sinT);
 float shift=u_ray.x*tan(asin(sinI)-asin(sinT))*u_ray.z*1.6;
 float rs=(cosI-u_ray.y*cosT)/(cosI+u_ray.y*cosT),rp=(u_ray.y*cosI-cosT)/(u_ray.y*cosI+cosT),fresnel=(rs*rs+rp*rp)*.5;
 vec2 sampleAt=u_origin+(u_flags.x==1?gl_FragCoord.xy-.5:local)-normal*shift;
 vec3 rgb=readScene(sampleAt);
 if(u_ray.w>0.&&u_flags.w==0){
  float blur=u_ray.w;
  rgb=(rgb+readScene(sampleAt+vec2(blur,0.))+readScene(sampleAt-vec2(blur,0.))+readScene(sampleAt+vec2(0.,blur))+readScene(sampleAt-vec2(0.,blur)))/5.;
 }
 rgb=mix(rgb,u_tint,u_coherent?neededTint(rgb,u_rim.z):u_rim.z);
 if(u_flags.w==0&&u_flags.z==1){
  float lit=clamp(dot(u_light,normal)+.15,0.,1.),opposite=clamp(-dot(u_light,normal),0.,1.);
  float r=(d+.65)/.55,ir=(d+2.2)/.72,rim=exp(-.5*r*r),inner=exp(-.5*ir*ir);
  float spec=clamp((.15+.72*lit)*rim*(.7+fresnel)*u_rim.y,0.,1.);
  rgb=mix(mix(rgb,u_ambient*(u_rim.w>0.?.32:.62),inner*opposite*.30*u_rim.y),vec3(255.),spec);
 }else if(u_flags.w==0){
  float z=(-d+.5*u_rim.x)/(2.*u_rim.x);
  if(z>0.&&z<1.&&u_rim.y>0.){
   float envelope=16.*z*z*(1.-z)*(1.-z),dir=clamp(dot(u_light,normal),-1.,1.);
   float spec=clamp(envelope*(.14+.61*smooth01(max(0.,dir)))*(.70+fresnel)*u_rim.y,0.,.78);
   float shade=clamp(envelope*.13*smooth01(max(0.,-dir))*u_rim.y,0.,.20);
   rgb=mix(rgb*(1.-shade),vec3(255.),spec);
  }
 }
 if(d < -u_ray.x&&!u_coherent&&ratio(rgb,u_ink)<4.6){
  float lo=0.,hi=1.;for(int i=0;i<9;i++){float m=(lo+hi)*.5;if(ratio(mix(rgb,u_tint,m),u_ink)>=4.6)hi=m;else lo=m;}rgb=mix(rgb,u_tint,hi);
 }
 outPixel=vec4(rgb/255.,smooth01(.5-d*coverage));
}`;

function makeProgram(gl){
 const shaders=[];
 const compile=(type,source)=>{const s=gl.createShader(type);if(!s)throw Error('Shader allocation failed');shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Shader compilation failed');return s;};
 let program;
 try{const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();if(!program)throw Error('Program allocation failed');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Program link failed');return program;}
 catch(e){if(program)gl.deleteProgram(program);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}
}

// An explicitly owned, stateful experimental backend. The caller owns its
// lifetime; ordinary mounts continue to use the CPU default. A failed or lost
// context falls back for the entire call, without mixing GPU/CPU pixels.
export function createWebGLSceneBackend({canvasFactory=()=>globalThis.document?.createElement('canvas')}={}){
 let canvas,gl,program,source,target,fb,vao,loc={},available=false,disposed=false,lastUsed='cpu',reason='not initialized',renderer=null;
 let targetW=0,targetH=0,sourceW=0,sourceH=0;
 function release(){
  if(gl&&!gl.isContextLost()){
   if(source)gl.deleteTexture(source);if(target)gl.deleteTexture(target);if(fb)gl.deleteFramebuffer(fb);if(vao)gl.deleteVertexArray(vao);if(program)gl.deleteProgram(program);
  }
  canvas?.removeEventListener?.('webglcontextlost',onLost);
  program=source=target=fb=vao=null;gl=null;canvas=null;available=false;
 }
 function onLost(){available=false;reason='WebGL context lost';}
 function fail(e){reason=String(e?.message??e);release();}
 try{
  canvas=canvasFactory();gl=canvas?.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,preserveDrawingBuffer:false});
  if(!gl)throw Error('WebGL2 unavailable');
  canvas.addEventListener?.('webglcontextlost',onLost);
  const debug=gl.getExtension('WEBGL_debug_renderer_info');renderer=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
  program=makeProgram(gl);source=gl.createTexture();target=gl.createTexture();fb=gl.createFramebuffer();vao=gl.createVertexArray();
  if(!source||!target||!fb||!vao)throw Error('WebGL allocation failed');
  gl.useProgram(program);gl.bindVertexArray(vao);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.PACK_ALIGNMENT,1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D,target);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
  for(const key of ['source','shape','tint','ink','ambient','css','origin','sceneScale','outputScale','sceneSize','light','ray','rim','flags','coherent'])loc[key]=gl.getUniformLocation(program,'u_'+key);
  available=true;reason=null;
 }catch(e){fail(e);}
 function gpu(frame,state){
  const {w,h,shape,cssWidth,cssHeight,outputScaleX,outputScaleY,sceneScaleX,sceneScaleY,rect,ray,blur,thickness,reflection,surfaceTint,dark,integerRaster,recipe,opaque,coherent,tint,ink,ambient,lightX,lightY,bevel,contrast}=state;
  if(gl.isContextLost())throw Error('WebGL context lost');
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if(Math.max(w,h,frame.width,frame.height)>max)throw Error('WebGL texture size unsupported');
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,target);
  if(w!==targetW||h!==targetH){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);targetW=w;targetH=h;}
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete lens framebuffer');
  gl.bindTexture(gl.TEXTURE_2D,source);
  const bytes=new Uint8Array(frame.data.buffer,frame.data.byteOffset,frame.data.byteLength);
  if(frame.width!==sourceW||frame.height!==sourceH){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,frame.width,frame.height,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);sourceW=frame.width;sourceH=frame.height;}
  else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,frame.width,frame.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  gl.uniform1i(loc.source,0);gl.uniform3f(loc.shape,shape.width,shape.height,shape.radius);
  for(const [key,val] of [['tint',tint],['ink',ink],['ambient',ambient]])gl.uniform3fv(loc[key],val);
  for(const [key,val] of [['css',[cssWidth,cssHeight]],['origin',[rect.x,rect.y]],['sceneScale',[sceneScaleX,sceneScaleY]],['outputScale',[outputScaleX,outputScaleY]],['sceneSize',[frame.width,frame.height]],['light',[lightX,lightY]]])gl.uniform2fv(loc[key],val);
  gl.uniform4f(loc.ray,ray.bevel,ray.ior,ray.strength,blur);gl.uniform4f(loc.rim,thickness,reflection,surfaceTint,dark?1:0);
  gl.uniform4i(loc.flags,integerRaster?1:0,recipe.profile==='legacy'?1:0,recipe.rimProfile==='legacy'?1:0,opaque?1:0);gl.uniform1i(loc.coherent,coherent?1:0);
  gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLES,0,3);
  const pixels=new Uint8ClampedArray(w*h*4);
  // gl row zero is our logical top row because the fragment and source use
  // the same orientation. No canvas compositing or premultiplied-alpha roundtrip.
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixels.buffer));
  if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL lens draw/readback failed');
  let minimum=21;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(boundary(shape,(x+.5)/outputScaleX-cssWidth/2,(y+.5)/outputScaleY-cssHeight/2).distance>=-bevel)continue;
   const k=(y*w+x)*4;minimum=Math.min(minimum,contrast([pixels[k],pixels[k+1],pixels[k+2]]));
  }
  return lensResult(state,pixels,minimum);
 }
 return {getStatus:()=>({available,disposed,lastUsed,reason,renderer}),render(frame,rect,shape,options={}){
  if(available&&!disposed){
   const state=prepareLens(frame,rect,shape,options);
   try{const result=gpu(frame,state);lastUsed='webgl2';return result;}catch(e){fail(e);}
  }
  lastUsed='cpu';return renderLens(frame,rect,shape,options);
 },dispose(){if(disposed)return;disposed=true;reason='disposed';release();}};
}
