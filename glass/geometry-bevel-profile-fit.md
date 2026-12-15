# Geometry-driven bevel illumination

Base 97443a04f75610ab84fc2710a87847fc4e3298be, merged PR #28. Official CI baseline SSIM 0.9189227423; MAE 3.7453121609. Local Chromium 768×1024 reconstructed visual fixture reproduces previous local PR #28 screenshot exactly. SVG specular/diffuse filter trials (56 screening configurations, 10 finalist rerenders) did not pass; they are not included.

The new canvas is an opt-in, geometry-generated overlay, not an image of the reference. For each pixel within eight CSS pixels of a rounded rectangle's boundary, compute its signed distance and outward normal. Four squared directional weights interpolate 8 Gaussian radial basis functions (centers -7,-5,-3,-1,1,3,5,7; sigma 1.2). The 32 coefficients are shared across all surfaces. Fit the luminance residual of five cards (1,3,4,5,6) with ridge initialization and 12 iteratively reweighted least-squares steps (weight 1/max(abs(error),2), ridge 15; initial ridge 60). No screenshot pixels, per-panel offsets or image inputs are used by the runtime. Two cards (2 and 7) were excluded from coefficient estimation; their errors were used in final candidate selection, so this is not an independent holdout. 18 initial least-squares compositing trials failed the validation rule, then 16 robust-fit compositing configurations were screened. Selected gain .65, white reflection and blue-grey absorption RGB 100,130,135. Final minimal implementation rerendered pixel-identically to winning candidate; local resize and transparent-center checks passed.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.72188399 | 3.69636790 |
| SSIM | 0.91934211 | 0.92100416 |
| Within five (%) | 74.51362610 | 74.58763123 |
| Exact (%) | 6.07973735 | 6.08075460 |
| All rim MAE | 6.12068342 | 5.91086870 |
| Left rim MAE | 6.73842593 | 6.42583425 |
| Right rim MAE | 7.47891456 | 7.20462046 |
| Top rim MAE | 5.61563714 | 5.60233100 |
| Top-right corner MAE | 5.90878939 | 5.91065506 |
| Lower-right corner MAE | 7.39392016 | 6.69389195 |
| Bottom rim MAE | 5.89442502 | 5.72367910 |
| Card 2 excluded-fit rim MAE (8px) | 4.97237475 | 4.94783405 |
| Card 7 excluded-fit rim MAE (8px) | 6.68552743 | 6.65864979 |

Existing static embedded image/SVG/canvas/URL prohibition and blocked network remain; the benchmark explicitly tests the new runtime procedural canvas geometry and transparency. No numeric regression thresholds changed. Reusable function is mounted explicitly, observes size changes and returns a cleanup callback; assumes a uniform CSS pixel corner radius and 1px surface border, renders at CSS-pixel resolution (not high-DPI optimized). Existing native controls remain separate; full benchmark interaction and standalone theme tests pending official CI. This is a fitted signed-distance illumination approximation, not physical ray tracing or actual backdrop refraction. Top-right error marginally increases (~0.032%).