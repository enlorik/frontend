# Full-frame material search

Base: b67b3773096030d3d4c569df5a14d942247bce99. Local Chromium, 768 × 1024, device scale factor 1, same reference crop from the original comparison; complete screenshot reconstruction from fetched active benchmark CSS, geometry, controls and native labels. Local rendering differs slightly from CI (baseline SSIM 0.892116 versus CI 0.891461); CI is authoritative. No reference pixels included in renderer. Single coordinate sweep of 46 candidates varying shared material parameters only; no per-panel geometry or paint adjustments, no text edits. Objective: MAE - 40 * change in SSIM - .02 * change in within-five percentage, rejecting regressions using the existing CI thresholds. The four final metrics were all improved in paired local runs.

| Metric | Baseline | Candidate |
|---|---:|---:|
| RGB MAE | 4.52265379 | 4.30383216 |
| SSIM | 0.89211598 | 0.89614449 |
| Within 5 RGB levels (%) | 68.83926392 | 70.89017232 |
| Exact RGB (%) | 5.99835714 | 6.02900187 |

The primary shadow moves from (9,12) to (12,15), blur 21→26 and alpha .12→.09. Secondary moves from (15,23) to (19,29), blur 21→16 and spread -3→0. Outer rim opacity and inner highlight inset are fitted jointly. Candidate shared by independent benchmark and reusable theme. Local screen has no holdout reference; do not claim independent perceptual generalization. Full CI is required before merge.