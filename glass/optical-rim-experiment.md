# Measured optical rim experiment

Source: the supplied full-resolution three-panel comparison (768 × 1024 per panel). Base and after were byte-identical; exact RGB agreement 5.9354%, SSIM 0.874485, global RGB MAE 4.97743. The new rim is procedural CSS, not reference pixels.

Local Chromium isolated seven-panel reconstruction, using existing fitted paints and geometry, with labels/controls omitted. Scored rounded-rectangle signed-distance masks: within 22 px of the closest rim, no deeper than 9 px inside, excluding first-panel divisions and a switch overlap; core ≤7 px from rim; exterior >7 px. The isolated base matches the uploaded baseline to 0.0803 average RGB levels over the mask. Shared parameters searched by coordinate descent with fixed geometry and paints.

| Region | Isolated base MAE | Candidate MAE |
| --- | ---: | ---: |
| Core | 9.67224 | 8.00758 |
| Exterior | 5.81960 | 4.40614 |
| Combined | 7.48030 | 6.02875 |

The candidate changes rim opacity, true inset corner radii, soft highlights and pigment-tinted cast shadows. No changes to text or control behavior. These results are isolated-region fitting evidence, not full-render CI results; run existing benchmark and theme tests before merge. The JPEG itself is immutable. The theme and inline benchmark use matching rim rules; rose surfaces use the glass-rose modifier in the reusable theme.
