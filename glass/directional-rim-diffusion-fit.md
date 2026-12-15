# Directional rim diffusion

Base 3657d3d5cdb36d36f98cb82f0d902ce7f3ffa2d5, merged PR #26. Official CI baseline: SSIM 0.9183499879 and RGB MAE 3.7651087443. Local Chromium 768×1024, visual fixture reconstructed from the fetched benchmark's effective CSS and default-state DOM; the local baseline exactly matches the previous local PR #26 screenshot (zero RGB difference). The official CI font/rasterization environment differs slightly.

86 full-frame candidate evaluations across two coordinate sweeps (48 + 38), followed by final rerenders. First sweep tested asymmetric mask padding, blur of existing optical bands, and extra directional highlights. Second tested glint axis lengths, center, alpha, falloff and right border/reflection opacity. Objective: MAE + .45 * all-rim MAE + .08 * sum of six directional regional MAEs - .012 * within-five percentage-point change. Screening allowed up to .015 pp loss in within-five, .01 pp loss in exact, and .025 RGB error increase in each regional mask. Final candidate required no regression in all four global metrics. Redundant experimental CSS was removed and the exact minimal final CSS rerendered and scored.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.74168057 | 3.74005042 |
| SSIM | 0.91876936 | 0.91901128 |
| Within five (%) | 74.33268229 | 74.34082031 |
| Exact (%) | 6.08050028 | 6.08088175 |
| All rim MAE | 6.28632942 | 6.27257875 |
| Left rim MAE | 7.03224697 | 7.02149798 |
| Right rim MAE | 7.73010634 | 7.72045746 |
| Top rim MAE | 5.69582362 | 5.69527972 |
| Top-right corner MAE | 6.13266998 | 6.00165837 |
| Lower-right corner MAE | 7.66920581 | 7.63796022 |
| Bottom rim MAE | 6.07684538 | 6.08189588 |

The gain is modest; bottom rim error increases 0.083%. Selected CSS blurs the Screen glint by 1.2px, narrows its vertical gradient axis to 1.0 times the radius, and varies the existing depth, channel and occlusion annulus widths by side; the outer Multiply occlusion also receives a .3px blur. No reference pixels included in the renderer. Local computed-style verification passed for all four masks' padding, filters, blend modes, composite, clip and pointer transparency. The new right-rim metric is diagnostic only; existing regression thresholds unchanged. Local comparison is an in-sample fit, not a held-out validation or physical ray tracing. The complete standalone theme suite and exact official benchmark remain subject to CI.
