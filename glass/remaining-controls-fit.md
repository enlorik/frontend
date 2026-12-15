# Remaining control typography and directional reflections

Base d61882b6ae821380f24fa437a72a042c6b0e134f (merged PR #23; official SSIM 0.9146164352, MAE 3.950961643). Local Chromium at 768×1024, visual DOM/CSS reconstructed from the fetched benchmark. The local baseline's pixels in all eight target boxes agree with the official PR #23 artifact on regional mean absolute error. Local screening used cropped browser screenshots, coordinate sweeps over five font stacks, sizes, weights, spacing, positions, color, directional inner rims and rose knob contact shadow. A separate rose switch search was needed to avoid hiding its regression in the shared switch objective. The exact final style rules were rerendered and scored over the full frame. Local computed-style fixture verified typography, directional border colors, pointer transparency, selected tab color, native focus and isolation of the rose knob shadow. The full standalone theme suite is still subject to CI.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.94745763 | 3.83656226 |
| SSIM | 0.91468709 | 0.91739126 |
| Within five (%) | 73.14669291 | 73.17466736 |
| Exact (%) | 6.05990092 | 6.05913798 |
| Tab label box MAE | 16.808868 | 11.477610 |
| Option label box MAE | 12.922688 | 11.012389 |
| Mint switch label box MAE | 15.236754 | 10.277800 |
| Rose switch label box MAE | 18.455247 | 13.900683 |
| Tab shell region MAE | 9.350712 | 7.658144 |
| Option shell region MAE | 6.246867 | 5.735518 |
| Mint switch region MAE | 6.857038 | 6.166980 |
| Rose switch region MAE | 7.939565 | 7.283773 |

The boxes include adjacent background and may overlap; these are regional RGB errors, not independent readability scores or pure glyph masks. The selected candidate reduces global MAE and improves SSIM and within-five agreement while exact agreement falls by 0.000763 percentage points, within the unchanged guard. Tabs use Inter Display 19px/300; options and mint switch use Inter Display 20px/400; rose switch uses Inter 20px/300. Benchmark-specific alignment remains in benchmark CSS, not reusable layout. Directional shell rims and rose-specific knob contact shadow are reusable modifiers; active tabs retain their original green ink. Reference pixels are only used offline. No independent holdout; official CI must validate before merge.
