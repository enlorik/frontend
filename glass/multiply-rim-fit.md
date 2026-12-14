# Multiply edge structure and typography

Base e11840f3ecf308abf29a65735584c27347024e78, merged PR #15. Official base SSIM 0.90618754, MAE 4.15147230. Three local sweeps (43 + 50 + 47 = 140 candidate renders) using Chromium at 768 × 1024, local reconstruction of the benchmark DOM/CSS and the immutable supplied reference. Final exact candidate re-rendered with rejected experimental layers removed. Local environment/reconstructed DOM differ slightly from official CI; official validation remains necessary. The selection rule required non-regression from baseline in MAE, SSIM, within-five, allowed at most 0.005 percentage points exact-match loss and 0.08 lower-right corner MAE loss, and optimized relevant regional error. This is in-sample optimization, not an independent holdout.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.14718289 | 4.13417138 |
| SSIM | 0.90626332 | 0.90761333 |
| Within-five (%) | 71.45690918 | 71.46250407 |
| Exact (%) | 6.03713989 | 6.03548686 |
| Top rim MAE | 6.45293318 | 6.05281663 |
| Top-right corner MAE | 6.83312604 | 6.50165837 |
| Left rim MAE | 7.84499908 | 7.84499908 |
| Bottom rim MAE | 6.86765734 | 6.86765734 |
| Lower-right corner MAE | 8.96438144 | 8.96438144 |
| Text RGB MAE | 33.06533988 | 32.94296014 |
| Text mean RGB spread | 5.29125772 | 4.88449655 |
| Text chroma MAE | 2.71819338 | 3.07878953 |
| Control label MAE | 34.90739059 | 34.90739059 |

A+B: a separate 2px annulus, Multiply compositing, top linear gradient and radius-relative top-right radial gradient. The existing Screen layer is kept after it. Broad and narrow bottom darkening, stronger left darkening, and alternate border strengths did not earn inclusion. C: neutral heading and copy ink selected; font sizes, weights, spacing, and family alternatives did not earn inclusion. Text color spread is closer to reference mean 5.01563 but pixelwise chroma MAE worsens, so no claim of improvement in all typography metrics or of a matching font. The tiny exact-match reduction is within the unchanged official regression tolerance. The existing optical rules and regional diagnostics remain intact; three new regional MAE diagnostics and native theme checks added. Local Chromium computed mask properties verified: exclude, exclude; content-box, border-box; multiply; pointer-events none; padding 2px. No runtime reference pixels.