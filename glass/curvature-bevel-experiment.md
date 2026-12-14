# Curvature-scaled bevel experiment

Starting point: merged PR #9 (full SSIM 0.89146064; RGB MAE 4.56951269). Local Chromium at 768 × 1024, isolated seven panels with existing geometry, Gaussian pigment and paper values reconstructed from benchmark source. Reference is the full-resolution original-photo crop supplied in the comparison. No text or controls rendered during this experiment. Rounded-rectangle signed distance masks within 7px of the boundary, excluding divider and switch intersections; fit five panels and hold out the last two for this iteration (not globally unseen). Coordinate search of rim opacity, inner highlight opacity, radius-dependent inset and lower reflection width/opacity; training objective includes corner error. Stronger top/left outlines did not improve the training objective. Chosen shared candidate: top opacity .06, left .10, inset 3px + .05 × (radius - 32px) clamped to 1–6px, lower reflection 5px at .35. 

| Mask | Baseline RGB MAE | Candidate RGB MAE |
|---|---:|---:|
| Training rims | 7.38208 | 7.33178 |
| Held-out rims | 8.35458 | 8.22033 |
| All rim pixels | 7.66022 | 7.58591 |
| All corner pixels | 8.18859 | 8.17479 |

Small improvements, not a physical Fresnel shader or proof of full-render improvement. Local Chrome rasterization can vary slightly; full benchmark CI required. Same CSS changes in reusable theme and independent benchmark. No raster assets copied.