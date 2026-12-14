# Directional bevel experiment

The prior optical rim (PR #8) improved full benchmark SSIM from 0.874485 to 0.887949 and full RGB MAE from 4.97743 to 4.60099, with all checks passing.

This follow-up models illumination of a rounded bevel using an offset inset highlight (a CSS approximation to normal-dependent lighting, not a ray tracer), a weaker neutral reflection, and a less visible top/left secondary ring. Parameters are shared across surface geometry; no reference pixels are rendered.

Local Chromium experiment: same seven isolated panel geometry and pigment fields, same rounded-rectangle signed-distance masks as the previous experiment. Fit on five panels, reserve the tall mint and rose panels as a geometry/color holdout for this iteration. These are not globally unseen images, because PR #8 used all seven. Two coordinate-descent sweeps minimized RGB MAE on the training core only.

| Region | PR #8 | Candidate |
|---|---:|---:|
| Training rim core | 7.74623 | 7.38398 |
| Held-out rim core | 8.65987 | 8.35376 |
| All rim cores | 8.00758 | 7.66139 |
| Exterior shadows | 4.40614 | 4.40614 |
| Combined regional MAE | 6.02875 | 5.90134 |

The actual full benchmark and reusable theme CSS are updated together. The isolated test excludes text and controls; full-render CI must pass before merging. Existing native controls and immutable JPEG are unchanged.
