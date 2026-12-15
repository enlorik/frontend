# Native typography inverse optimizer

Base 1f3f025fca504af69da369fbb6bfb8398f3d9e15, merged PR #30. Goal: progress toward 95% SSIM while preserving live semantic text and the independent renderer.

## Results and limitations

Local direct Git checkout was unavailable (DNS). A typography-only Chromium harness reproduced the benchmark's native label styles exactly when round-tripping explicit parameters. The unchanged official PR #30 screenshot was used offline to estimate the underlying background by removing its old glyphs; no reference pixels were used to construct that background. The final candidate was rerendered directly in Chromium against the estimated background. Its local baseline is approximate, not pixel-identical to official CI (mean RGB difference 0.066074). The CSS is applied only to benchmark labels; reusable theme defaults are intentionally unchanged until fitting shared typography on multiple layouts.

88 coordinate/grid browser renders and 120 seeded joint perturbation renders, 13 labels per render (2704 region configurations including repeated configurations). Search covers family, weight, font size, tracking, horizontal/vertical scale and subpixel x/y translation. Final browser rerender:

| Metric | Local baseline | Local candidate |
| --- | ---: | ---: |
| MAE | 3.70245192 | 3.61673355 |
| SSIM | 0.92096925 | 0.92298990 |
| Within five (%) | 74.70957438 | 74.72012838 |
| Exact (%) | 6.09181722 | 6.09207153 |

Official PR #30: SSIM .92079101, MAE 3.70751868. Estimated typography-harness region improvements include inactive segment 16.4114 → 10.2484, first copy line 19.9527 → 18.4830, second copy line 22.2644 → 20.1990. The mint switch is unchanged. No independent holdout; integrated score and all native control tests require CI. No renderer image inputs, no change to regression thresholds.

## Run the optimizer

From repository root, with the existing benchmark dependencies and Chromium installed:

    python glass/tools/optimize_typography.py --out glass/results/type-fit

Optional --quick --trials 0 for 26 grid screenshots; normal mode is 84 grid screenshots plus 120 seeded trials. CHROMIUM_PATH may select an installed Chromium binary. The new offline tool reads actual computed styles, verifies pixel-identical baseline round-trip, loads the reference only after baseline capture, blocks network, runs candidate CSS on real full HTML, and emits report.json, candidate.png and candidate.css only if all four global metric gates pass (MAE and SSIM strictly improve; tolerance and exact do not decrease). It does not apply the output automatically. The source guard is unchanged. The new tool is a full-benchmark version of the isolated search, not an assertion that it has already run against integrated main locally.

Local synthetic smoke test: deliberately altered .seg2 font weight and shifted .tab1; 26 real browser candidates recovered .seg2 to zero regional error, reduced .tab1 from 16.8617 to 7.3549, all other eleven regions remained zero. Global MAE .06492318 → .01515071, SSIM .99894963 → .99971794. The tool accepted and exported CSS. Real benchmark confirmation remains pending.

Next: use the same search infrastructure on controls with geometry and optical parameter groups, then fit shared theme styles on unseen layout sizes. 95% is a target, not a guaranteed outcome.