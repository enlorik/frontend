// Use native details/summary as the disclosure primitive. No intermediary
// role, duplicate button, or custom keyboard simulation.
export function mountGlassDisclosure(details){
 if(details?.tagName!=='DETAILS')throw new TypeError('Expected native details');
 const summary=details.querySelector(':scope > summary');
 if(!summary)throw new TypeError('Expected direct summary');
 const doc=details.ownerDocument,abort=new AbortController(),options={signal:abort.signal};
 function close({restoreFocus=false}={}){
  if(!details.open)return;
  details.open=false;
  if(restoreFocus)summary.focus();
 }
 details.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&details.open){event.preventDefault();event.stopPropagation();close({restoreFocus:true});}
 },options);
 doc.addEventListener('pointerdown',event=>{if(details.open&&!details.contains(event.target))close();},options);
 return {close,dispose(){abort.abort();}};
}
