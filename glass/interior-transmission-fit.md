# Interior transmission and optical joint refinement

Base 5effdd118618781aac474927c7281974877c9e1a, merged PR #18. Official CI baseline: SSIM 0.9097230955 and MAE 4.0596232944. Local Chromium 768×1024, visual DOM/CSS reconstructed from the fetched benchmark; the immutable JPEG was verified as Git blob 325760690b72e20ac0a4a2011208a2310eddc68f. The local baseline differs from the official screenshot by only 0.0199462 average RGB levels; local and official interior-only MAE were both 1.81533747.

78 full-frame radial/linear surface-glaze candidates failed to improve the selection objective with its non-regression constraints. They are rejected, not included. An offline two-lobe directional-light fit was also investigated. Pixel profiles at the upper internal joint showed excessive brightness below the seam and insufficient brightness above it. The second experiment screened 25 actual Chromium screenshot candidates using MAE, within-five, exact agreement and fixed seam-region MAE, then rerendered and evaluated the winning candidate using the full SSIM calculation. Its guard required MAE improvement, no worse SSIM and at most 0.01 percentage-point loss in within-five/exact; the final winner improved all four.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.05552758 | 4.02674527 |
| SSIM | 0.90979961 | 0.91147403 |
| Within-five (%) | 72.83134460 | 73.07090759 |
| Exact (%) | 6.05481466 | 6.05634054 |
| Interior joint MAE | 5.20199126 | 3.98834598 |
| Unobstructed interior MAE | 1.81533747 | 1.81171895 |

Selected upper joint: 3px optical layer, positioned one pixel upward; pale top reflection, darker transmitted tint and softer directional shadow below. Lower joint: replace the upper green shadow with a soft white reflection. Reusable joint styles are geometry-independent. The fixed seam mask measures x=51..359 and y=235..263 or 334..365. Existing external rim, cast-shadow and pigment rules unchanged. No reference pixels included in the runtime and no regression threshold changes. In-sample local comparison, not a held-out reference. Official benchmark and reusable theme checks must pass before merge.
