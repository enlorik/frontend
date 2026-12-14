# Directional control rim absorption

Base 48de49229c3bbf895e46aa02a5092a1ada830468 (merged PR #19; official CI SSIM 0.9114021473, MAE 4.0307994419). Local Chromium at 768×1024 using reconstructed visual DOM/CSS and the merged joint parameters; immutable JPEG verified as Git blob 325760690b72e20ac0a4a2011208a2310eddc68f. Local baseline differs slightly from the official browser/font environment.

124 complete screenshot candidates: 100 coordinate-search candidates across outer shell, secondary rim, mint selection, knobs and slider track (four sides, five opacity choices per side); then 24 directional inset-shadow candidates on shell pseudo-elements. Screened using full-frame MAE, within-five, exact match, and fixed approximate rounded-boundary masks, within 5px of the control edges. Masks can overlap and are not an independent holdout; apparent improvements in neighboring shell/track pixels may be caused by changes to selected segment or knob edges. Final candidate rerendered and measured including SSIM. Screening permitted tiny tolerance losses (0.02 percentage points within-five, 0.01 exact and 0.035 RGB regional MAE); final selected result improves or preserves all listed metrics. The second sweep did not yield an accepted additional layer.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.02670373 | 4.00377019 |
| SSIM | 0.91147866 | 0.91279858 |
| Within-five (%) | 73.06976318 | 73.07459513 |
| Exact (%) | 6.05621338 | 6.05621338 |
| Combined control rim MAE | 10.28557317 | 9.79271000 |
| Shell rim MAE | 10.24762594 | 9.88358217 |
| Selected segment rim MAE | 19.94181853 | 16.83447229 |
| Knob rim MAE | 12.48232119 | 11.01484480 |
| Slider track rim MAE | 7.31998158 | 7.16699553 |

Chosen CSS preserves the top highlight while adding dark green-grey left, bottom and right rims to the mint selection; knob bottom and right edges receive neutral green-grey absorption, with a warmer rose variant. No changes to shared outer button shells, slider track, geometry or other optics; those tested changes were rejected. Reusable theme mirrors the benchmark rules. Existing regression guard unchanged; new fixed regional metrics and computed-style checks added. This is a local in-sample fit, not independent visual generalization; official CI must validate before merge.
