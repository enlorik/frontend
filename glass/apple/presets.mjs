// One immutable material recipe shared by geometry and the optical renderer.
// All lengths are CSS pixels; depth/scatter/reflection/elevation are dimensionless gains.
const materialDefaults = {
 radius:24,rimThickness:1.5,depth:1,ior:1.45,scatter:1,tintOpacity:.23,profile:'smooth',rimProfile:'single',appearancePolicy:'adaptive',
 tintLight:[248,250,253],tintDark:[18,27,42],inkLight:[19,34,48],inkDark:[255,255,255],
 light:[-.55,-.83],reflection:1,elevation:1
};
export const MATERIAL_LIMITS=Object.freeze({
 radius:Object.freeze([0,256]),rimThickness:Object.freeze([.1,16]),
 depth:Object.freeze([.1,3]),ior:Object.freeze([1,2.5]),scatter:Object.freeze([0,3]),
 tintOpacity:Object.freeze([.1,.65]),reflection:Object.freeze([0,1.5]),elevation:Object.freeze([0,2]),
 strength:Object.freeze([0,2])
});
export const relativeLuminance=rgb=>rgb.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const x=relativeLuminance(a),y=relativeLuminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const materialRecipes=new WeakSet();
function rangeValue(name,value,[min,max]){
 if(!Number.isFinite(value)||value<min||value>max)throw new RangeError(name+' must be finite and in ['+min+', '+max+']');
 return value;
}
export function validateOpticalStrength(value){return rangeValue('strength',value,MATERIAL_LIMITS.strength)}
export function validateProfile(value){if(value!=='legacy'&&value!=='smooth')throw new RangeError('Unknown edge profile: '+value);return value;}
export function validateRimProfile(value){if(value!=='legacy'&&value!=='single')throw new RangeError('Unknown rim profile: '+value);return value;}
function vectorValue(name,value,count,min,max,integer=false){
 if(!Array.isArray(value)||value.length!==count||Array.from(value).some(v=>!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v))))throw new RangeError('Invalid '+name);
 return Object.freeze([...value]);
}
export function createMaterial(variant='regular',overrides={}){
 if(!['regular','clear','opaque'].includes(variant))throw new RangeError('Unknown glass variant: '+variant);
 if(!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw new TypeError('Expected material overrides');
 for(const name of Object.keys(overrides))if(!Object.hasOwn(materialDefaults,name))throw new TypeError('Unknown material token: '+name);
 const recipe={...materialDefaults,...(variant==='clear'?{scatter:0,tintOpacity:.10}:{}),...overrides,variant};
 for(const [name,limits] of Object.entries(MATERIAL_LIMITS))if(name!=='strength')rangeValue(name,recipe[name],limits);
 for(const name of ['tintLight','tintDark','inkLight','inkDark'])recipe[name]=vectorValue(name,recipe[name],3,0,255,true);
 recipe.light=vectorValue('light',recipe.light,2,-1,1);
 validateProfile(recipe.profile);validateRimProfile(recipe.rimProfile);
 if(!['adaptive','media'].includes(recipe.appearancePolicy)||recipe.appearancePolicy==='media'&&variant!=='clear')throw new RangeError('Media appearance is reserved for clear material');
 // The opaque endpoint must be capable of reaching the existing interior
 // contrast target; otherwise the renderer's tint adjustment cannot succeed.
 for(const mode of ['Light','Dark'])if(ratio(recipe['tint'+mode],recipe['ink'+mode])<4.6)throw new RangeError('Tint/ink contrast below 4.6:1 in '+mode+' palette');
 Object.freeze(recipe);materialRecipes.add(recipe);return recipe;
}
export const MATERIAL_PRESETS=Object.freeze(Object.fromEntries(['regular','clear','opaque'].map(v=>[v,createMaterial(v)])));
export function getMaterial(value='regular'){
 if(value&&typeof value==='object'&&materialRecipes.has(value))return value;
 if(typeof value==='string'&&Object.hasOwn(MATERIAL_PRESETS,value))return MATERIAL_PRESETS[value];
 throw new TypeError('Expected a preset name or a recipe from createMaterial()');
}
