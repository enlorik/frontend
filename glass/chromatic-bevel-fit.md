# Chromatic bevel light: full-frame paired experiment

Base 308c3700388200da5c7a96051784862e9b65ab20; official CI SSIM 0.9026684214, MAE 4.240462833. Local Chromium full-frame visual reconstruction at 768 × 1024, with PR #11–13 CSS and the supplied original-photo crop. Local baseline differs from CI because the visual DOM/CSS is reconstructed and the browser/font environment differs; CI is authoritative. Reference pixels are used only for offline scoring.

Two coordinate sweeps, 36 and 32 candidates respectively. First sweep tested additional pigment-tinted inset shadows and color-mixed borders; only a subtle tinted bottom highlight improved the objective. Second sweep tested directional offset, blur and alpha of existing inset reflections and outer/inner border colors, seeded with that first improvement. Objective MAE - 40 * delta SSIM - .02 * delta within-five percentage, rejecting any candidate regressing any of four baseline metrics. Final candidate rerendered and scored; no geometry, text, base pigment or reference assets altered.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| RGB MAE | 4.1935916477 | 4.1695590549 |
| SSIM | 0.9033237665 | 0.9058470561 |
| Within 5 RGB levels (%) | 71.2622324626 | 71.3378906250 |
| Exact RGB match (%) | 6.0309092204 | 6.0356140137 |

Winner: outer bottom border tinted by existing material edge RGB instead of white; inner bottom rim lightly mixes pigment with white, directional deeper highlight shifted 1px right and shallow bottom reflection softened. These are CSS approximations, not measured physical refraction. No independent visual holdout. Official benchmark and reusable theme checks must pass before merge.
