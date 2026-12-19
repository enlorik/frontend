# Historical Apple material acceptance notes (through A12)

> Archived milestone notes, not an active checklist. The only current roadmap and acceptance record is [issue #47](https://github.com/enlorik/frontend/issues/47); see [INTEGRATION.md](INTEGRATION.md) for the current supported features, fallback decisions, known limits and reusable examples. Later PRs evaluated WebGL2 and SVG, added exact CPU caching, native scroll chrome and bounded motion, and ran the three-browser matrix. Physical-device validation and arbitrary DOM/video refraction remain unverified or outside the current contract.

Sources: [Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/), [Materials HIG](https://developer.apple.com/design/human-interface-guidelines/materials). These describe design behavior, not Apple's proprietary rendering algorithm. The supplied images guide the thin concentric edge, transparent interior, mint ambient influence and soft cast shadow; they are not sampled into the renderer. The annotated first image is a visual reference, not an official Apple specification.

## What had been implemented by A12

- One rounded-rectangle SDF and concentric inner offset, inherited from phase 1; G1 continuity, not G2.
- Real displacement of an application-owned canvas backdrop, driven by the surface normal. Refraction on/off changes sampled pixels independently of the source images.
- Geometry-directed specular lighting, independent light/dark selection, variance-sensitive tint and shadows, ambient-colored cast shadows, inherited from phase 2.
- Larger controls have a broader lens profile, more scattering and deeper shadows.
- One clipped touch-light pool starting at pointer coordinates; nearby surfaces receive attenuated light. Keyboard activation uses the control center. Release, cancellation and window blur clear feedback.
- One expanding control plane, keeping the same optical surface and geometry throughout. ResizeObserver recalculates shape and refraction during expansion.
- Accessible expanded state, hidden collapsed content, Escape dismissal, selection and focus restoration.
- Reduced motion removes transitions; reduced transparency disables illumination and selects an opaque optical fill.
- Separate desktop and mobile checks of geometry, actual lensing, appearance, interior contrast and interaction. No SSIM improvement claim.
- Device-resolution scene and lens sampling, exact CSS-box registration and sticky-scroll fixtures at DPR 1/2/3. See `registration.html` and `test_registration.cjs`; this does not implement scroll-edge dissolution.
- Independent regular-material compact hysteresis and dwell, stable large-surface palette with explicit reset, and local variance/tint/shadow adjustments; see the appearance lab and tests. Composited contrast audit and explicit opaque preference are tested separately below.
- Explicit single-family clear-media group, fixed white foreground, local coherent dimmer, and one selected primary accent; see the media lab and same-scene transmission tests.

- Composited glyph contrast fixtures in pointer/keyboard/nearby/more-contrast/forced-colors states; manual opaque preference, solid ink-colored border and independent focus indicator. See contrast lab; not blanket WCAG/device certification.

## What remained at A12 (historical snapshot)

- GPU acceleration and cached scene/shape maps. Device-resolution CPU rendering has higher pixel/memory cost; real-device performance remains unmeasured.
- Optical materialization controlled by a physical spring, deformable contact geometry and explicit scroll-edge dissolution. Current morph interpolates layout geometry; it does not simulate gel physics.
- Arbitrary DOM/video backdrops. Current renderer can only sample its explicit scene canvas. Captured scroll invalidates that scene, but this is not a general DOM scroll-edge material.
- Perceptual comparison on busy text/photo scenes, performance measurements on real phones and Safari, and general accessibility audit. Interior contrast testing excludes the bevel and illumination overlay.

## Deliberate exclusions (still applicable)

- Optimizing the old photographic SSIM score to judge this material.
- Adding stacked bright rim layers to resemble the reference more closely.
- Calling a screen-space approximation Apple's native Liquid Glass or a physically accurate renderer.

## Reproduce the original milestone

Serve the repository and open `glass/apple/material.html`. Install browser checks with `npm install --prefix glass/apple`, then `npx --prefix glass/apple playwright install chromium` and run `node glass/apple/test_material.cjs`. Set `CHROMIUM_PATH` to an installed Chromium/Edge executable when needed. Screenshots are written to `glass/apple/results/`; CI uploads them separately from the photographic benchmark.

Local validation includes Edge/Chromium registration at DPR 1/2/3 with borders, padding, fractional lens/source dimensions and sticky scrolling. Fixed before/after screenshots and independent pixel assertions are recorded in `registration.json`; original CPU compatibility hashes are preserved with explicit legacy registration. CI status is recorded per PR; real-device Safari remains unverified.
