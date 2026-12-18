import {createMaterial,getMaterial} from './presets.mjs';
// Original material policy: clear chrome is an explicit media decision, not a
// styling decoration for arbitrary layouts. one group => one optical family.
const media={appearancePolicy:'media',tintLight:[18,27,42],tintDark:[18,27,42],inkLight:[255,255,255],inkDark:[255,255,255]};
const accent={tintLight:[215,240,240],tintDark:[12,58,66]};
export function createControlGroup(root,{variant='regular',mediaBackdrop=false,primary=null}={}){
 if(!root||typeof root.contains!=='function')throw new TypeError('Expected control group root');
 if(!['regular','clear','opaque'].includes(variant))throw new RangeError('Unknown group material');
 if(variant==='clear'&&!mediaBackdrop)throw new RangeError('Clear groups require an explicit media backdrop');
 if(primary&&(!root.contains(primary)||primary.dataset?.lens!==variant))throw new RangeError('Primary action must belong to this material group');
 const base=variant==='clear'?createMaterial('clear',media):getMaterial(variant);
 const featured=variant==='clear'?createMaterial('clear',{...media,tintLight:accent.tintDark,tintDark:accent.tintDark,tintOpacity:.18})
  :createMaterial(variant,{...accent,tintOpacity:.34});
 const materialFor=el=>{
  if(!root.contains(el)||el.dataset?.lens!==variant)throw new RangeError('A group must use one material family');
  return el===primary?featured:base;
 };
 return Object.freeze({variant,base,primary:featured,materialFor});
}
