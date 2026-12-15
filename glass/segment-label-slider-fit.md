# Segmented typography and slider optics

Base 43fc07ab283193042b00eef1200f373fa5cd3599, merged PR #22. Official CI baseline SSIM 0.9133719858, MAE 4.0090179443. Local Chromium 768×1024, visual DOM/CSS reconstructed from the fetched benchmark. The local baseline differs from the official PR #22 screenshot by 0.0199462 RGB levels on average; pixels in the combined segmented control/slider region (x70–344, y135–429) agree exactly. Local optimization uses reference JPEG only for scoring, not runtime rendering.

293 candidate parameter evaluations plus 16 baseline/final screenshot evaluations (309 screenshots total). Each trial renders the real browser DOM; screening screenshots crop the respective target region for speed. Final baseline/candidate are measured over the entire 768×1024 frame, with SSIM and the unchanged RGB tolerance definitions. Coordinate searches cover font family, size, weight, positioning, horizontal scale and tracking, selected text shadow, segmented shell and inner lip, mint fill opacity/shadow, track color/rim/recessed shadow, slider thumb shadow and fill. The selected opacity and additional inner lip candidates did not beat the existing fit; those were rejected.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 4.00492223 | 3.94745763 |
| SSIM | 0.91344850 | 0.91468709 |
| Within-five (%) | 73.01050822 | 73.14669291 |
| Exact (%) | 6.05697632 | 6.05990092 |
| Segmented control crop MAE | 9.41224937 | 8.28279031 |
| Slider crop MAE | 4.88702523 | 4.38111745 |
| Selected label MAE (existing CI mask) | 15.958367 | 12.071156 |
| Inactive label MAE (existing CI mask) | 30.769905 | 21.159048 |
| Segment join MAE (existing CI mask) | 6.347854 | 5.352273 |
| Slider interior MAE (existing CI mask) | 6.579683 | 6.312063 |

Winner uses distinct label font settings (Arial 17px/300; Inter Display 19px/300), benchmark-specific positioning and scale; brighter upper/left shell lip, adjusted mint shadow, softened track inset shadow, warmer/darker thumb fill and a more directional contact shadow. Reusable theme exposes layout-independent typography and shell/slider modifiers, keeps existing state colors and dimensions caller-owned, and does not change ordinary switch knob styles. Existing CI guard unchanged. The local experiment is an in-sample fit; official CI must validate the exact benchmark and standalone theme. No raster reference pixels in the renderer.
