# Apple-inspired material laboratory — phase 1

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
