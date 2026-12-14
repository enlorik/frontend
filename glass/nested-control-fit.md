# Nested glass controls: full-frame optimization

Baseline main: b1da82039b45619f17c2e8ee8b5b420f7ddef0e1; official PR #11 SSIM 0.8954891456, RGB MAE 4.35069105. Local paired experiment used the complete 768×1024 reconstructed screenshot DOM/CSS and reference crop from the supplied comparison, with the merged material settings restored. Local baseline differs slightly from the official browser/font environment. No per-component layout/text changes, no reference pixels in renderer. Single coordinate sweep of 32 complete screenshot variants varying nested control rim opacity, corner inset, contact shadow, selected-segment shadow and slider groove. Accepted candidates must not worsen MAE, SSIM, or within-five tolerance relative to local baseline and may lose at most 0.1 percentage points exact match. Objective MAE - 40 * delta SSIM - .02 * delta within-five percentage.

| Metric | Local base | Local candidate |
| --- | ---: | ---: |
| MAE | 4.3038321601 | 4.2360738118 |
| SSIM | 0.8961444851 | 0.8982632724 |
| Within-five (%) | 70.8901723226 | 71.0027058919 |
| Exact (%) | 6.0290018717 | 6.0290018717 |

The candidate weakens the white outlines, makes inner corner radii concentric, widens the shadow of the mint selection, moves the knob shadow, and softens the recessed slider. Reusable class variants are added to the independent theme, with a styled native button in the demo and checks for its border and decorative pointer transparency. The local screenshot fit is not a test of the standalone theme or independent visual holdout. Official CI must validate the exact benchmark and the reusable theme before merging.