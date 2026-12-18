# Apple-inspired material laboratory

For the engineering tutorial, optics equations, implementation examples, renderer tradeoffs and verification guidelines, see [GUIDE.md](GUIDE.md). The single autonomous development roadmap is [issue #47](https://github.com/enlorik/frontend/issues/47).

This is a parallel material, not a change to the original photographic benchmark. The existing renderer remains intact. See [Apple's design session](https://developer.apple.com/videos/play/wwdc2025/219/) for the principles, not an implementation specification.

## Geometry contract
- One exact signed-distance field for a circular rounded rectangle, capsule, or circle.
- Inner shape is a constant inward offset: r_inner = r_outer - thickness, for rounded shapes with thickness <= radius.
- Nested direct children use the actual outer border thickness plus padding to derive radius.
- Browser border-width snapping is measured, not assumed.
- One CSS border; no pseudo-element bevels, inset shadows, or rim canvases.
- Continuous tangents and normals at straight-to-arc joins (G1); curvature itself is not continuous (G2). Sharp corners and medial-axis points have nonunique normals.
- Layout is for untransformed elements, with equal insets for nested children. Extremely tiny shapes, arbitrary transforms and dynamic insertion require future handling.
- Thickness is an explicit author token, not yet a size-adaptive optical effect.

## Verify
Run node glass/apple/test_geometry.mjs and python glass/apple/test_browser.py after installing Playwright/Chromium. Open demo.html via a local static server. The browser test inlines the same files to run network-free and exports screenshots at 390, 600, and 860 CSS pixels.

## Roadmap
Phase 1: geometry and a quiet shell (this PR).
Phase 2: actual backdrop refraction, shared normal-driven highlights, adaptive tint/contrast/shadows and ambient color.
Phase 3: touch light, motion, morphing and size-dependent optics.
Phase 4: evaluate those principles on unfamiliar backgrounds and shapes.

This demo is deliberately not yet a Liquid Glass optical simulation. The unchanged photographic benchmark still guards the legacy material. No new reference-matching improvement is claimed.

## Phase 2 — first optical pass
Open optics.html via a static server. The renderer samples an explicit application-owned scene canvas; it cannot capture arbitrary DOM or video. Geometry normals drive a Snell-angle displacement, bilinear sampling, Fresnel-inspired narrow specular highlights, and a shallow scattering kernel. This is a screen-space approximation, not physical ray tracing or Apple's native implementation. Clear and regular variants differ in scatter and tint. Sampled background luminance/variance drives independent appearance, tint, shadow opacity and ambient shadow hue. Interior pixels are constrained to a 4.5:1 contrast floor against the assigned text color (not a general accessibility certification). Reduced-transparency preference selects an opaque fill. The demo redraws on resize or explicit invalidation, not continuous animation; scroll adaptivity, arbitrary DOM capture, device-pixel-resolution sampling and interaction physics remain future work.

Run python glass/apple/test_optics.py; screenshots and real displacement on/off comparison are verified at 860 and 390 CSS pixels. Original photo benchmark remains unchanged.

## Interactive material

Open [material.html](material.html) for the combined optics and behavior study. The same plane expands into a control group; pointer and keyboard input illuminate its interior and nearby glass. Material depth, scatter and shadow scale with surface size. Reduced-motion and reduced-transparency preferences are supported. See [the acceptance checklist](MATERIAL-CHECKLIST.md) for implemented principles, limits and reproduction steps; `node glass/apple/test_material.cjs` runs desktop/mobile browser checks. The geometric study and original photographic benchmark remain separate.
