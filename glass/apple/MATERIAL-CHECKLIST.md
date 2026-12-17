# Apple material acceptance

Sources: [Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/), [Materials HIG](https://developer.apple.com/design/human-interface-guidelines/materials). These describe design behavior, not Apple's proprietary rendering algorithm. The supplied images guide the thin concentric edge, transparent interior, mint ambient influence and soft cast shadow; they are not sampled into the renderer. The annotated first image is a visual reference, not an official Apple specification.

## Must have — implemented

- One rounded-rectangle SDF and concentric inner offset, inherited from phase 1; G1 continuity, not G2.
- Real displacement of an application-owned canvas backdrop, driven by the surface normal. Refraction on/off changes sampled pixels independently of the source images.
- Geometry-directed specular lighting, independent light/dark selection, variance-sensitive tint and shadows, ambient-colored cast shadows, inherited from phase 2.
- Larger controls have a broader lens profile, more scattering and deeper shadows.
- One clipped touch-light pool starting at pointer coordinates; nearby surfaces receive attenuated light. Keyboard activation uses the control center. Release, cancellation and window blur clear feedback.
- One expanding control plane, keeping the same optical surface and geometry throughout. ResizeObserver recalculates shape and refraction during expansion.
- Accessible expanded state, hidden collapsed content, Escape dismissal, selection and focus restoration.
- Reduced motion removes transitions; reduced transparency disables illumination and selects an opaque optical fill.
- Separate desktop and mobile checks of geometry, actual lensing, appearance, interior contrast and interaction. No SSIM improvement claim.

## Nice to have — not yet accepted

- Full device-pixel-resolution sampling and GPU acceleration. Current CPU sampling is at CSS-pixel resolution.
- Optical materialization controlled by a physical spring, deformable contact geometry and explicit scroll-edge dissolution. Current morph interpolates layout geometry; it does not simulate gel physics.
- Arbitrary DOM/video backdrops. Current renderer can only sample its explicit scene canvas. Captured scroll invalidates that scene, but this is not a general DOM scroll-edge material.
- Perceptual comparison on busy text/photo scenes, performance measurements on real phones and Safari, and general accessibility audit. Interior contrast testing excludes the bevel and illumination overlay.

## Not worth doing yet

- Optimizing the old photographic SSIM score to judge this material.
- Adding stacked bright rim layers to resemble the reference more closely.
- Calling a screen-space approximation Apple's native Liquid Glass or a physically accurate renderer.

## Reproduce

Serve the repository and open `glass/apple/material.html`. Install browser checks with `npm install --prefix glass/apple`, then `npx --prefix glass/apple playwright install chromium` and run `node glass/apple/test_material.cjs`. Set `CHROMIUM_PATH` to an installed Chromium/Edge executable when needed. Screenshots are written to `glass/apple/results/`; CI uploads them separately from the photographic benchmark.

Local validation: Edge/Chromium at 860 and 390 CSS pixels; canonical geometry invariants; refraction on/off, independent appearance, interior contrast, expanded geometry, keyboard feedback, selection, Escape, reduced motion/transparency and disposal. CI and real-device Safari remain unverified.
