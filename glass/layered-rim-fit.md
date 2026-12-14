# Layered cool rim: paired full-frame experiment

Base 18d74d99fdec90b9a6df24f0200d0b0ac58df8cc (merged PR #16). Official base SSIM 0.9075368107, RGB MAE 4.1382670932. Local Chromium 768×1024, visual DOM/CSS reconstructed from active benchmark and prior fit files. The local base exactly reproduces the previous experiment's local final metrics, and the target rim-region MAEs equal official CI. Local full-frame font/rasterizer differences still exist. The supplied original JPEG was used offline for scoring only.

Two sequential searches, 74 + 65 = 139 candidate screenshots, followed by final rerenders. Search varied cool and neutral border RGB/opacity, separate Screen and Multiply annulus inset and width, upper-right gradient alpha/radius, and top/left pseudo-element positions. The objective was mean of left, top and upper-right rim MAE + twice full MAE - 40 * change in SSIM - .01 * change in within-five percentage. Candidate filters permitted no worse full MAE/SSIM than initial local base, at most .01 percentage points lower within-five, .005 pp lower exact, .025 RGB error higher per target rim and .05 higher lower-right error. All four global metrics and three target regions improve in the final selection; lower-right MAE increases slightly.

| Metric | Local base | Local candidate |
| --- | ---: | ---: |
| MAE | 4.13417138 | 4.12081570 |
| SSIM | 0.90761333 | 0.90910708 |
| Within-five (%) | 71.46250407 | 71.51985168 |
| Exact (%) | 6.03548686 | 6.03828430 |
| Left rim MAE | 7.84499908 | 7.50339201 |
| Top rim MAE | 6.05281663 | 6.01012044 |
| Top-right corner MAE | 6.50165837 | 6.43456329 |
| Lower-right corner MAE | 8.96438144 | 8.97044717 |
| Bottom rim MAE | 6.86765734 | 6.86765734 |
| Text RGB MAE | 32.94296014 | 32.94296014 |

Winner uses a cool pale-blue Screen annulus at 1px inset, another blue-grey Multiply annulus at 3px inset, both 1px wide; strengthens the existing top-right absorption and shifts the secondary pseudo rim 1px further inward on the left and 1px outward on top. Direct border color variants and broader recoloring did not improve the joint objective. These are geometry-relative CSS optical approximations, not measured physical refraction. No per-panel reference data or raster copying. Existing global CI guard unchanged; adds theme tests for the two new decorative layers and stacking order. The local result is in-sample, and official CI must validate before merge.
