# Cast-shadow refinement: paired complete browser screenshots

Base 61fddd31457f89e412657fe51df1a47901faaba3 (merged PR #17). Official baseline SSIM 0.9090347302, MAE 4.1248533461. Local Chromium full-frame visual reconstruction from the active benchmark CSS/DOM at 768 × 1024, device scale factor 1; reference JPEG verified against immutable Git blob 325760690b72e20ac0a4a2011208a2310eddc68f. Local baseline differs from prior local PR #17 screenshot by only 0.0007074 average RGB levels; official browser/font environment still differs.

Two coordinate sweeps, 82 complete candidate screenshots, followed by final rerender. Changed only shared two-layer exterior shadow offsets, blur, spread, opacity, and candidate neutral/rose shade RGB. Objective: full MAE + 0.2 * exterior MAE - 20 * SSIM delta - 0.01 * within-five percentage-point delta. Candidates could not regress baseline MAE or SSIM and could lose at most .05 percentage points within-five or .02 pp exact. Exterior diagnostic is the union outside all seven rounded panels with nearest signed distance strictly between 2 and 65 pixels (includes paper and overlapping shadow fields). No reference pixels used at runtime. Local final improves all four global metrics.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.12075763 | 4.05552758 |
| SSIM | 0.90911125 | 0.90979961 |
| Within-five (%) | 71.52086894 | 72.83134460 |
| Exact (%) | 6.03828430 | 6.05481466 |
| Exterior shadow MAE | 2.79964378 | 2.61969956 |

Near shadow: (12,15), blur 26, spread -2, alpha .09 → (12,20), blur 14, spread 0, alpha .06. Far shadow: (19,29), blur 16, alpha .12 → (23,29), blur 22, alpha .12; spread remains 0. Color alternatives did not earn inclusion. Existing rim and control CSS, DOM, theme tests, and CI regression guard unchanged. The final candidate is selected on combined objective rather than maximum SSIM alone (another candidate reached 0.91028503 but had worse MAE, within-five and exterior error). In-sample reference fitting; no independent visual holdout. Official CI must validate the exact benchmark before merge.
