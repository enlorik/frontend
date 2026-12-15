# Pigment-specific cast shadows and card text

Base 7aa7122ef49978b13dc0b911cef145e11f0b257a, merged PR #24. Official CI baseline: SSIM 0.9173627379, MAE 3.8390736050. Local Chromium 768×1024, visual DOM/CSS reconstructed from previously fetched benchmark and the merged PR #23/#24 rules. The new local baseline differs from the official PR #24 screenshot by 0.0199462 average RGB levels; title and first body line regions match exactly. Remaining body line rasterization differs slightly. The reference JPEG is only used for offline scoring.

Four search passes performed 635 screening screenshots including initial scores: 292 typography trials/initial measurements, 223 width-normalized typography trials/measurements, 41 full-frame shared shadow geometry trials/measurements, 79 pigment RGB trials/measurements. Final combined CSS rerendered and scored over the full frame. The geometry/color shadow objective is global MAE + .25 * exterior-shadow MAE. Body-text screening uses fixed regional RGB error. Title and second/third lines were left unchanged: alternate title/second-line fits did not beat the baseline, and a tiny third-line color improvement was discarded to preserve consistent text ink.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.83497789 | 3.75471200 |
| SSIM | 0.91743925 | 0.91852292 |
| Within five (%) | 73.17530314 | 74.26770528 |
| Exact (%) | 6.05913798 | 6.07948303 |
| Exterior shadow MAE | 2.61995858 | 2.41148055 |
| Mixed shadow right MAE | 4.23374741 | 1.91708075 |
| Mixed shadow bottom MAE | 6.36259579 | 3.72231801 |
| Rose shadow right MAE | 3.40503704 | 2.75377778 |
| Rose shadow bottom MAE | 2.82077052 | 3.05611390 |
| Card copy region MAE | 18.12036474 | 17.78542722 |
| First line region MAE | 15.25759229 | 14.35583742 |
| Heading region MAE | 9.24407339 | 9.24407339 |

Selected near shadow blur 14→8 px, neutral shade RGB 82,112,101→92,120,110, rose shade 134,94,83→134,75,65; mixed rose/mint pigment gets a warmer 115,55,38 instead of the neutral shadow. The rose-bottom box worsens despite overall shadow improvements; its regression is disclosed. First body line uses FreeSans 15.5px with adjusted horizontal scale and position. The reusable body rule uses this font setting at normal line-height and natural wrapping, without per-line position/transform. The mixed shadow is exposed as an opt-in material class. Local Chromium fixture passed computed shadow RGB, blur, font, wrapping and native focus checks; full standalone theme suite still requires CI. The local fit is in-sample, and FreeSans rasterization can differ across environments. All four global metrics improve in the local final screenshot; existing CI guard remains unchanged.
