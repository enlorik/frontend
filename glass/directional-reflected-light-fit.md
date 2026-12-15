# Directional reflected light

Base 8fad9a8bce0466c1e00a508b668a843253a7a13d, merged PR #27. Official CI baseline: SSIM 0.9185919066 and MAE 3.7634785970. Local Chromium 768×1024 reconstructed visual fixture reproduces the previous local PR #27 render exactly (zero RGB difference). The initial coordinate sweep tested directional inset and exterior shadows, width, opacity and placement. It timed out before completing the last parameters; an independent eight-candidate follow-up rendered and scored simplified CSS on the full frame with SSIM. The final choice uses no extra absorption pseudo-element and was selected using global MAE + .55 * all-rim MAE among candidates improving MAE, SSIM, within-five and losing no more than .002 percentage points of exact match, with a .09 RGB regional regression limit. All six directional rim regions improve in the final render.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.74005042 | 3.72188399 |
| SSIM | 0.91901128 | 0.91934211 |
| Within five (%) | 74.34082031 | 74.51362610 |
| Exact (%) | 6.08088175 | 6.07973735 |
| All rim MAE | 6.27257875 | 6.12068342 |
| Left rim MAE | 7.02149798 | 6.73842593 |
| Right rim MAE | 7.72045746 | 7.47891456 |
| Top rim MAE | 5.69527972 | 5.61563714 |
| Top-right corner MAE | 6.00165837 | 5.90878939 |
| Lower-right corner MAE | 7.63796022 | 7.39392016 |
| Bottom rim MAE | 6.08189588 | 5.89442502 |

A single geometry-relative decorative layer adds soft cool inner reflection along the left and right, a white top reflection, and a subtle white exterior halo toward the top and left. The layer is placed before the existing Multiply/Screen rim stack and does not intercept pointer events. This approximates reflected light with CSS shadows; it is not physical ray tracing or actual refractive sampling. The reference is used offline for scoring only. Local browser verified positioning, pointer transparency, aria-hidden and stacking. Full standalone suite and official CI benchmark remain pending. Existing regression guard unchanged. Exact agreement decreases by .001144 percentage points; in-sample fit, no independent holdout.