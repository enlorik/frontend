# Single dielectric edge experiment

The existing benchmark and main renderer are unchanged. This branch runs a separate experiment that removes the panel pseudo-element rims, five decorative layers, old procedural profile and calibrated residual rim. It keeps panel pigments, cast shadows, control optics and native interaction unchanged.

A generalized superellipse corner joins the straight edges with a continuous normal, with zero limiting curvature for p>2. A circular optical cross-section supplies the 3D normal; exact unpolarized dielectric Fresnel, Snell bending and a compact approximate exit-caustic lobe determine three optical basis families. One nonnegative source-over mixture fits light and absorption colors. This is a screen-space thin-shell approximation, not physical ray tracing or actual sampled background refraction. Corner exponent, thickness, offset and lobe roughness are searched; index is fixed at 1.45. No reference raster enters runtime.

The fitting tool captures a bare browser frame, calibrates against the immutable reference, withholds perimeter segments, then independently renders six finalists. The artifact includes the generated standalone HTML, exact browser render, baseline, regional metrics and a magnified corner comparison. Per-panel pigment/light coefficients are still benchmark-specific; generalization on entirely new shapes has not been established. Keep the existing official acceptance thresholds; do not promote the experimental renderer solely because its edge-specific objective improves.

References: https://www.pbr-book.org/4ed/Reflection_Models/Dielectric_BSDF ; https://www.cs.cornell.edu/~srm/publications/EGSR07-btdf.html ; https://kube.io/blog/liquid-glass-css-svg/
