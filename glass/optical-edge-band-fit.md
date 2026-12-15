# Optical edge-band refinement

Base 5d1702f1752e86a470d2d40ce3a1447a55572974, merged PR #25. Official CI baseline: SSIM 0.9181035533, MAE 3.7781401740. Local Chromium 768×1024, visual fixture reconstructed from the fetched benchmark's effective CSS and default-state DOM. The baseline screenshot matches the previous local PR #25 candidate exactly (zero RGB differences across the full frame). The local environment differs from the official CI rasterization; the original JPEG is used for offline scoring only.

102 full-frame candidate screenshots across two coordinate passes, plus baseline and final renders. Search varied existing rim-depth absorption width/inset/color/direction, cool transmission width and opacity, glint width/inset/radius/opacity, and outer border side opacity. Scoring objective global MAE + .4 * all-rim MAE + .08 * (left + top + upper-right + lower-right MAE) - .015 * within-five percentage-point change. Regional masks follow fixed rounded-rectangle geometry. Screening allowed up to .025 pp loss in within-five, .015 pp loss in exact, and .12 RGB error increase in an individual rim region; final selected render improves every listed metric. Initial 31-candidate result lowered MAE but slightly regressed SSIM, so the search continued; final SSIM was measured on the full frame.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.75471200 | 3.74168057 |
| SSIM | 0.91852292 | 0.91876936 |
| Within five (%) | 74.26770528 | 74.33268229 |
| Exact (%) | 6.07948303 | 6.08050028 |
| All rim MAE | 6.39131298 | 6.28632942 |
| Left rim MAE | 7.35047671 | 7.03224697 |
| Top rim MAE | 5.72937063 | 5.69582362 |
| Top-right corner MAE | 6.15395246 | 6.13266998 |
| Lower-right corner MAE | 8.06947383 | 7.66920581 |
| Bottom rim MAE | 6.23947164 | 6.07684538 |

Selected changes: soften left absorption .23→.15, strengthen upper-right depth .05→.12, widen the cool Screen channel 1→2px while lowering its opacity .15→.05, widen the white lower-right glint 4→6px and shift it outward (1→0px inset) with .65→.8 opacity. Outer left tint .06→.02 and bottom tint .10→.18. Shared radius-relative CSS, no panel-specific geometry or reference pixels at runtime. Local computed-style check confirmed mask clip/composite, noninteractive pointer behavior, insets, blend modes and thicknesses; full standalone theme suite still requires CI. All-rim MAE added as a diagnostic only, existing regression thresholds unchanged. This is a modest in-sample fit, not a physical ray-traced refraction model or independent holdout.