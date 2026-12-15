# Shared material source and slider stacking

Base db25401154212045089220206c105aa9c69a98b4, merged PR #34. Official base SSIM .9307175550. The benchmark previously duplicated optical functions and coefficients. They were verified identical to the module before extraction. It now bundles theme/glass.js's canonical optical implementation and the shared final panel/shadow/rim/selected/slider/joint rules from theme/glass.css. The sync tool checks marked blocks in CI. This is a generated self-contained benchmark, not a full CSS import; earlier CSS, per-panel gradient/geometry and typography are still benchmark-specific. The reusable demo now mounts the same control and panel optical APIs and no longer requires hand-written decoration spans.

New mountGlassSurface automatically creates the five existing layers in the same order, delegates to mountOpticalProfile, preserves content and returns idempotent cleanup. The benchmark uses it too. Existing static spans are supported as an all-or-none stack. Local test on the reconstructed full-frame fixture showed identical pixels between hand-written and generated spans, with its existing equivalent profile renderer. Independent local DOM lifecycle test used a stub profile mount; full actual module focus/resize/cleanup and synchronization are checked in CI.

Rendering fix: the track's canvas had z-index 2 and painted a stripe over the slider thumb. Raise the thumb to z-index 3 and increase shared track gain .75 to 1 after testing nine combinations of shell and track gain plus baseline and stacking-only (11 browser renders). Selected configuration improved all four metrics in the reconstructed local frame; local baseline matches prior PR34 local candidate exactly, not the official CI image.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.37239710 | 3.37048594 |
| SSIM | 0.93062046 | 0.93078090 |
| Within five (%) | 76.60776774 | 76.62200928 |
| Exact (%) | 6.15386963 | 6.15475972 |
| Thumb regional MAE | 7.67018238 | 7.40166996 |

Existing runtime source guard and numerical thresholds unchanged. Integrated official CI pending. This is primarily an architectural convergence and small bug fix, not a large 95% score jump. Future work: remove remaining duplicated CSS, use native layout benchmark variations and fit actual transmission/refraction.