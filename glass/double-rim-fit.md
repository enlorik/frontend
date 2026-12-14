# Double-rim directional reflection search

Baseline: b697ca4ba5d28c07b1bdbb3f1baffe45850e9801 (merged PR #12; official CI SSIM 0.8976176474, RGB MAE 4.28293991). Local full-frame Chromium render at 768 × 1024, device scale factor 1, using the active benchmark's reconstructed visual DOM/CSS, prior merged material and control parameters, and the full-resolution original-photo crop supplied in the comparison. The local baseline differs slightly from the official browser/font environment. The original image is used only for offline scoring.

A sequential coordinate search evaluated 54 complete render candidates: eight directional inset-shadow options on each of the two concentric rim layers; six additional short-range cast-shadow options; four directional border-color candidates for each side of both layers. The shared parameter set was updated when the objective improved (MAE - 40 * delta SSIM - 0.02 * delta within-five percentage), and candidates regressing any of the four metrics relative to the starting baseline were rejected. No per-panel positions, paint fields, text, or control geometry changed. Extra contact-shadow candidates did not improve the objective and were rejected.

| Metric | Local base | Local candidate |
| --- | ---: | ---: |
| RGB MAE | 4.2360687256 | 4.1936755710 |
| SSIM | 0.8982729924 | 0.9033130402 |
| Within 5 RGB levels (%) | 71.0020701090 | 71.2614695231 |
| Exact RGB match (%) | 6.0290018717 | 6.0309092204 |

The selected material adds oppositely offset soft white reflections, with a lightly tinted top/left near bevel and white highlights on the deeper ring. The CSS is shared between the independent benchmark and reusable surface theme; it is a directional lighting approximation, not physical ray tracing. The local experiment is an in-sample fit to the supplied reference, not an independent visual holdout or an official CI result. Existing regression guard and theme tests remain unchanged; the official comparison must pass before merge.
