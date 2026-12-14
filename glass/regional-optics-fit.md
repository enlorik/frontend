# Regional optical comparison: typography and masked specular glint

Base c0d4ae760e2ee65356dc49ecde50e829503f4c5e, PR #14 merged. Official baseline SSIM 0.90520126 and MAE 4.21641032. The supplied JPEG was verified against the immutable repository Git blob 325760690b72e20ac0a4a2011208a2310eddc68f. Local Chromium 768×1024 reconstructed visual DOM/CSS, same reference and previous fitted rules; font/renderer differences from CI remain material. Five sequential experiments (47+39+7+23+21 = 137 complete candidate renders). Initial ordinary border and text searches allowed existing CI tolerances; final masked-glint and left-rim searches required no worsening of global MAE, SSIM, within-five tolerance and no material exact-match regression. Final rerender improves all four. Fixed regional masks measure text pixels near dark reference glyphs, straight left rims within 6px of the rounded-rectangle boundary, and lower-right arcs within 7px. The new evaluator reports these separately, without changing the existing regression gate.

| Metric | Local base | Local candidate |
| --- | ---: | ---: |
| Global MAE | 4.169539 | 4.147262 |
| SSIM | 0.905857 | 0.906260 |
| Within five (%) | 71.338272 | 71.456528 |
| Exact (%) | 6.035614 | 6.037140 |
| Text RGB MAE | 33.366927 | 33.065340 |
| Text mean RGB channel spread | 6.745184 | 5.291258 |
| Text chroma MAE | 2.525809 | 2.718193 |
| Straight left rim MAE | 8.089819 | 7.844999 |
| Lower-right corner MAE | 10.774298 | 8.970518 |

Text channel spread target 5.015631. Prior official screenshot had mean spread 36.214558 on same mask (local baseline 6.745184), so official font compositing is important. Mean spread and RGB text MAE improve locally, but pixelwise chroma MAE worsens slightly; not a claim that every text metric improved. Text filter and compositor hint are scoped to text, excluding active tab state. The new radius-relative radial white glint uses a 4px masked annulus and Screen blend mode; decorative element is aria-hidden and non-interactive. Left outer tint is softened while secondary rim moves inward by one CSS pixel (inset 5→4, existing radius retained as fitted). Brighter full-perimeter borders were not selected. No reference data in runtime, no per-panel changes. Standalone theme includes optional glint and text classes. Official CI must confirm all results before merge; no independent visual holdout.