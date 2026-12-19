// One normalized coordinate drives real geometry and optical strength.
// Exact critically damped integration (no Euler instability at low frame rates).
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function springStep({progress, velocity}, target, seconds, omega = 18) {
  if (![progress, velocity, target, seconds, omega].every(Number.isFinite) ||
      progress < 0 || progress > 1 || Math.abs(velocity) > 1000 || ![0, 1].includes(target) || seconds < 0 || omega < 1 || omega > 100)
    throw new RangeError('Invalid spring state');
  if (seconds > 60) return {progress: target, velocity: 0};
  const d = progress - target, c = velocity + omega * d, decay = Math.exp(-omega * seconds);
  // A suspended tab may resume after a very long interval. Avoid 0 * Infinity.
  if (decay === 0) return {progress: target, velocity: 0};
  const value = target + (d + c * seconds) * decay;
  let next = (velocity - omega * c * seconds) * decay;
  const bounded = clamp(value, 0, 1);
  if (bounded !== value || (bounded === 0 && next < 0) || (bounded === 1 && next > 0)) next = 0;
  if (Math.abs(bounded - target) < .001 && Math.abs(next) < .04)
    return {progress: target, velocity: 0};
  return {progress: bounded, velocity: next};
}
export function motionRecipe(progress) {
  if (!Number.isFinite(progress) || progress < 0 || progress > 1) throw new RangeError('Invalid motion progress');
  return {width: 166 + 102 * progress, height: 52 + 112 * progress,
    radius: 25 - 5 * progress, strength: .65 + .55 * progress};
}
// The application owns apply(): a single update sets CSS dimensions/radius and
// strength, without transforms, duplicated canvases or independent timers.
export function mountGlassMotion(apply, {expanded = false, instant = false} = {}) {
  if (typeof apply !== 'function' || typeof expanded !== 'boolean' || typeof instant !== 'boolean')
    throw new TypeError('Expected motion callback and boolean options');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let target = Number(expanded), state = {progress: target, velocity: 0}, raf = 0,
    last = 0, disposed = false;
  const settled = () => state.progress === target && state.velocity === 0;
  const snapshot = () => ({...state, target, settled: settled()});
  const emit = () => apply(snapshot());
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
  function snap() { stop(); state = {progress: target, velocity: 0}; emit(); }
  function frame(now) {
    raf = 0; if (disposed) return;
    state = springStep(state, target, Math.max(0, now - last) / 1000);
    last = now; emit();
    if (!disposed && !settled() && !raf) raf = requestAnimationFrame(frame);
    else if (!raf) last = 0;
  }
  function setExpanded(value) {
    if (typeof value !== 'boolean') throw new TypeError('Expected boolean motion target');
    if (disposed || target === Number(value)) return;
    target = Number(value);
    if (instant || media.matches) snap();
    else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function preference() { if (!disposed && media.matches && !settled()) snap(); }
  media.addEventListener('change', preference);
  emit();
  return {setExpanded, getState: snapshot, setInstant(value) {
    if(typeof value !== 'boolean')throw new TypeError('Expected boolean instant policy');
    if(disposed||instant===value)return;instant=value;if(instant&&!settled())snap();
  }, dispose() {
    if (disposed) return; disposed = true; stop(); media.removeEventListener('change', preference);
  }};
}
