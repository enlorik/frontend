# Inner control reflection fit

Base 8650a16eba25bb3d6073b4205da6c65e15ddd579 (merged PR #20; official CI SSIM 0.9127447691 and MAE 4.007737478). Local Chromium at 768×1024, visual DOM/CSS reconstructed from the fetched benchmark. The local baseline differs from the official screenshot by 0.0199462 average RGB levels, with exact agreement (zero RGB difference) in the combined control-rim mask. Reference JPEG used for offline scoring only.

138 full-frame candidates explored inner white reflection direction, inset (1–3px), opacity (.25/.5/.75) on selected segment and knobs, and white/cool/neutral color and opacity on the existing control shell inner rim. An additional 36 full-frame inset-shadow candidates did not improve the selected objective. Final candidate rerendered after both sweeps. Objective was global MAE + .12 * combined control-rim MAE - .01 * change in within-five percentage points. Screening allowed at most .015 pp loss in within-five and .01 pp loss in exact-match percentage. Existing official regression guard unchanged.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.00364176 | 4.00171577 |
| SSIM | 0.91282128 | 0.91303393 |
| Within-five (%) | 73.07484945 | 73.08451335 |
| Exact (%) | 6.05646769 | 6.05583191 |
| Combined control rim MAE | 9.79247438 | 9.75065025 |
| Selected segment rim MAE | 16.83447229 | 16.40783979 |
| Shell rim MAE | 9.88227453 | 9.87271481 |
| Knob rim MAE | 11.02004049 | 10.98765182 |
| Track rim MAE | 7.17173112 | 7.17173112 |

The small winning change adds a white bottom-only inner lip at 1px inset on the selected segment, while reducing the shell's lower and right inner-reflection opacity from .2 to .15. No knob reflection variant earned inclusion. Selection theme uses a low-specificity relative-position default to anchor the noninteractive pseudo-element; caller positioning may override it. The benchmark remains independently editable, and the standalone theme checks validate the computed reflection style. This is a small in-sample gain, not independent generalization or a dramatic visual change; exact match decreases slightly and official CI must validate before merge.
