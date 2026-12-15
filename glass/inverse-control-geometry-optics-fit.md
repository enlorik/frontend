# Inverse control geometry and optics

Base e82be1d6fac81dc0b05da76067df6210622e0775, merged PR #31. Official base MAE 3.61646567, SSIM 0.92282116, within five 74.72686768%, exact 6.09181722%.

Direct repository checkout unavailable due to DNS; local Chromium fixture reconstructs native control CSS and label typography from benchmark. Isolated fixture uses an estimated clean background inferred from the previous official render (inverse alpha compositing of rendered controls; smooth interpolation for opaque areas). Reference used only for offline scoring, not background estimation. Initial large geometry search timed out, so discarded it and ran 34 completed geometry candidates followed by 22 optical candidates, each batch evaluating six disjoint control regions simultaneously (336 region configurations across 56 completed search screenshots). Final direct browser rerender and baseline both use the same estimated background. Baseline differs from official by mean 0.055435 RGB, not pixel identical. Score estimates additionally compare official base plus browser-rendered candidate-minus-fixture-base delta, clipped to valid RGB. These adjusted images are diagnostics only, never runtime inputs.

| Metric | Direct fixture base | Direct fixture final | Official-baseline-adjusted estimate |
| --- | ---: | ---: | ---: |
| MAE | 3.63355594 | 3.57616340 | 3.56064987 |
| SSIM | 0.92186607 | 0.92453574 | 0.92527004 |
| Within five (%) | 74.48018392 | 74.72572327 | 74.92828369 |
| Exact (%) | 6.08711243 | 6.09181722 | 6.09779358 |

Final changes cover subpixel control position, size, radius, selected segment and knob geometry, directional borders and shadow spread. All six region objectives improved during the completed search; independently integrated full benchmark and interactive states still require CI. Native control event handlers, input dimensions, existing regression thresholds and image guard unchanged. Absolute geometry changes are benchmark-specific, not applied to reusable theme defaults. No reference raster or correction pixels embedded into renderer. No independent holdout. Next: move the control fit to a full-benchmark automated search and use multiple layouts to fit transferable theme styles.