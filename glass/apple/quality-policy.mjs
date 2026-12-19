// Named, measured workloads only. Never infer speed or real backdrop
// support from user-agent strings or API presence.
export const FRAME_BUDGET=16.7;
const modes=['webgl','cpu','blur','solid'];
const workloads=['scroll','resize','interaction'];
export function chooseGlassQuality(rows,{forceSolid=false,budget=FRAME_BUDGET}={}){
 if(!Array.isArray(rows)||typeof forceSolid!=='boolean'||!Number.isFinite(budget)||budget<=0)throw new TypeError('Invalid quality inputs');
 if(forceSolid)return {mode:'solid',reason:'user or system preference',withinBudget:null};
 const candidates=new Map();
 for(const r of rows){
  if(!modes.includes(r.mode)||candidates.has(r.mode)||typeof r.verified!=='boolean')throw new TypeError('Invalid or duplicate quality row');
  const valid=workloads.every(k=>{const x=r.workloads?.[k];return x&&Number.isFinite(x.update?.p95)&&x.update.p95>=0&&Number.isFinite(x.droppedRatio)&&x.droppedRatio>=0&&x.droppedRatio<=1});
  if(!valid)throw new TypeError('Missing workload measurements');
  candidates.set(r.mode,r);
 }
 const passes=r=>r?.verified&&workloads.every(k=>r.workloads[k].update.p95<=budget&&r.workloads[k].droppedRatio<=.1);
 for(const mode of modes)if(passes(candidates.get(mode)))return {mode,reason:'measured update and frame budget',withinBudget:true};
 // A failed measurement is not a license to promise fast blur. Solid is the
 // lower-complexity accessible fallback even when the runner misses 60Hz.
 return {mode:'solid',reason:candidates.size?'no verified tier meets the budget':'no matching measured workload',withinBudget:false};
}
