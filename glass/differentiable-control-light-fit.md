# Differentiable inverse control lighting

Base 54db9163619ecf1d88a2cf58eb18379795d1fd24, merged PR #33. This is the analytic stage of the inverse-rendering architecture, complementary to the evolutionary/browser search. For fixed geometry, the unclamped source-over mixture is affine in the light weights: B + sum(phi_i * c_i * (L_i - B)), so the exact Jacobian is phi_i * (L_i - B). Four surface directions, seven Gaussian distance bands and three material-specific palette colors define 84 nonnegative weights per shared material (shell, raised, track). Five robust reweighted nonnegative least-squares steps, ridge 40. The renderer caps total opacity at .65 and never samples a reference image. Fixed geometry, affine surrogate; this is not differentiable ray tracing or a gradient through Chromium.

Training: segmented shell, tabs, mint switch shell; selected segment and mint knob; slider track. Options shell, rose switch shell, rose knob and thumb excluded from coefficient estimation. The thumb did not generalize and is not mounted. The excluded regions were used during gain selection, so they are not a fully independent holdout. Runtime is shared by the benchmark and optional reusable API. Resize observer, pointer transparency and cleanup. The browser remains the acceptance gate. Reference pixels are offline-only.

Local full-frame fixture reconstructed from PR33 source, same locally measured baseline as PR33's candidate. Initial exhaustive numerical gain screening timed out; the completed fit used ridge 40 and three numerical gains, then six real Chromium gain configurations. Final selected gains shell .8, raised .5, track .75. Inline-script rerender exactly matched the winning browser candidate after correcting the local fixture's broad canvas removal on resize (production panel code does not do that). All nine overlays have transparent centers.

| Metric | Local base | Local final |
| --- | ---: | ---: |
| MAE | 3.47512054 | 3.37239710 |
| SSIM | 0.92680743 | 0.93062046 |
| Within five (%) | 75.71881612 | 76.60776774 |
| Exact (%) | 6.14662170 | 6.15386963 |
| Segment shell rim | 9.692634 | 7.689000 |
| Selected segment rim | 11.409688 | 9.047087 |
| Tabs shell rim | 7.827674 | 5.647351 |
| Options shell rim (excluded-fit) | 6.144903 | 4.793645 |
| Rose shell rim (excluded-fit) | 8.092618 | 6.405319 |
| Rose knob rim (excluded-fit) | 9.573692 | 7.455416 |
| Thumb rim (not mounted) | 7.558339 | 7.670182 |

The unmounted thumb region still changes slightly from the track overlay nearby. The benchmark now validates nine additional runtime geometry overlays; existing static image/source guard, network restrictions and numeric regression thresholds remain unchanged. No exact integrated official CI score yet; local fixture is approximate and no independent reference layout is available. The reusable API assumes a positioned border-box element and uniform rounded-rectangle or percentage ellipse geometry. High-DPI rendering and full physical refraction remain future work.

Reproduce coefficients offline from the independent PR33 render:

    python glass/tools/fit_control_light.py --base glass/results/render.png --reference glass/reference/original.jpeg --out /tmp/control-light.json

Use the baseline before mounting this patch; the fit tool exports candidate weights only, not a validated renderer patch. Future architecture: differentiate pigment/geometry/shadow parameters jointly, then validate with actual Chromium and independent layouts.