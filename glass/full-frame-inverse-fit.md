# Full-frame inverse rendering

Base 930aaee305646d2ad392848f77dbf62beed89bcc, merged PR #32. Official base SSIM .9253063851; MAE 3.5599301656; within-five 74.94099935%.

The new optimizer evaluates the entire real Chromium frame rather than isolated region objectives. 81 numeric parameters across 13 bounded groups cover seven panel geometries, coupled two-lobe cast shadows, material-specific shadow pigments, outer bevel, optical mask widths/blur, control shadows and the recessed joint. Each candidate gets a clean document so canvas geometry recomputes. A full-frame RGB MAE plus luminance edge error proxy ranks candidates; the top 12 are rerendered and scored with exact SSIM, MAE, within-five and exact agreement. Only candidates strictly improving SSIM and MAE with no decrease in either pixel metric can be exported. The reference is loaded after initial browser rendering, never sent to the browser. External network is blocked, static image/source guard and benchmark regression thresholds unchanged. Native interactive states are independently checked by CI.

Local direct Git checkout was unavailable (DNS), so a full-frame HTML/CSS/JS fixture was reconstructed from benchmark source and earlier locally verified native control fixture. No raster background or reference pixels were embedded. Baseline differs from official PR32 by mean 0.055239 RGB, largely in text and small control/rim regions. 100 seeded search proposals yielded 97 distinct actual full-frame Chromium trial screenshots and 12 finalist rerenders; all 12 passed the four-metric gate. Exact winning CSS was inserted into the real benchmark. The local baseline is approximate; integrated CI must confirm.

| Metric | Local baseline | Local winner | Official-baseline-adjusted estimate |
| --- | ---: | ---: | ---: |
| MAE | 3.55350282 | 3.47512054 | 3.48142158 |
| SSIM | 0.92524691 | 0.92680743 | 0.92690142 |
| Within five (%) | 74.92052714 | 75.71881612 | 75.74234009 |
| Exact (%) | 6.09868368 | 6.14662170 | 6.14662170 |

Adjusted estimate is an offline diagnostic using official base plus fixture delta, not a rendered or integrated result. No independent holdout. Benchmark-specific geometry and jointly fitted CSS remain in benchmark; reusable theme is unchanged for now.

## Run

    python glass/tools/optimize_frame.py --out glass/results/frame-fit --trials 120

The defaults describe the PR32 parameter center, which reproduces the initial local search. After applying a patch, future searches should provide an updated JSON group configuration via --groups (same schema as default_groups) rather than assuming old centers equal current CSS. The tool writes report.json, baseline.png, candidate.png and candidate.css only for an accepted candidate. It never applies the proposal automatically. Exit 2 means no acceptable candidate, not an execution error. CHROMIUM_PATH can select a local browser. CI workflow also supports an optional manually dispatched search budget (up to 1000); no scheduled workflow is added.

Local synthetic test: exact recovery of a two-pixel shift, rejection when the starting image already matches exactly, and rejection of an embedded image. The test passed in real Chromium and is included in regular CI. An initial local synthetic-origin navigation was blocked by the container; final tested implementation uses about:blank and set_content with network blocked.

The next aggressive target is a stronger model for controls and typography and a wider joint search that also includes pigment gradients and procedural bevel coefficients. 95% remains a target, not a guaranteed outcome.