# Chromatic bevel profile

Base c30857291d3c102afe273121774999f23dcb09d6, merged PR #29. This experiment uses an isolated local Chromium compositing harness, not a local full repository checkout (direct Git cloning unavailable). Official PR #28 CI screenshot is used only as the unchanged background in the offline harness. Reconstructing the existing PR #29 geometry-driven canvas on top reproduced the official PR #29 screenshot exactly (0 RGB error, maximum difference 0). The proposed implementation contains no screenshot, image assets, pixel sampling or network access.

Fit a shared RGB residual on the same five training cards (1,3,4,5,6), excluding cards 2 and 7 from coefficient estimation. The signed-distance/normal Gaussian basis is unchanged from PR #29. Initial ridge 300, five robust reweighting steps with weight 1/max(mean absolute RGB residual,2), ridge 75. Separate mean luminance and zero-mean channel differences; selected gains .3 and .4 respectively, then multiplied by .75. Constant nominal background RGB 240,242,237 converts the signed RGB delta into a bounded source-over layer. These are geometry-only shared coefficients, not a per-pixel map. Initial 24 approximate compositing configurations and 87 separated luminance/chroma configurations screened offline, followed by nine full-frame local browser candidates and two baseline renders. Excluded cards were used during candidate selection; not an independent holdout.

| Metric | Official PR #29 / identical local base | Local browser candidate |
| --- | ---: | ---: |
| MAE | 3.71979607 | 3.70751868 |
| SSIM | 0.92058479 | 0.92079101 |
| Within five (%) | 74.58356222 | 74.70741272 |
| Exact (%) | 6.08062744 | 6.09181722 |
| All rim MAE | 5.91086870 | 5.81398316 |
| Left rim | 6.42583425 | 6.23274202 |
| Right rim | 7.20462046 | 7.25465255 |
| Top rim | 5.60233100 | 5.48253691 |
| Bottom rim | 5.72367910 | 5.59862082 |
| Top-right corner | 5.91065506 | 5.92661692 |
| Lower-right corner | 6.69389195 | 6.38256454 |
| Card 2 excluded-fit rim (8px) | 4.94783405 | 4.89631211 |
| Card 7 excluded-fit rim (8px) | 6.65864979 | 6.64149789 |

All seven individual card rim errors and four global metrics improve in the selected browser harness. Straight right and top-right regional errors worsen slightly; this is a modest fit, not a physical refraction model. The same 32 RGB triplets are used in benchmark and theme. Correction is composited into existing canvas via detached canvas, preserving one visible overlay per card, source guard, and numeric regression guard. Local benchmark harness used the same canvas operations and coefficient rounding; exact integrated source and full reusable theme tests are subject to official CI.