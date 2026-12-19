# Apple-inspired material laboratory

Start with the [reusable integration guide](INTEGRATION.md) for copyable DOM/owned-scene mounts, recipes, supported features and fallbacks. For engineering equations, individual experiments and verification guidelines, see [GUIDE.md](GUIDE.md). The single autonomous development roadmap is [issue #47](https://github.com/enlorik/frontend/issues/47).

This is a parallel material, not a change to the original photographic benchmark. The existing renderer remains intact. See [Apple's design session](https://developer.apple.com/videos/play/wwdc2025/219/) for the principles, not an implementation specification.

## Geometry contract
- One exact signed-distance field for a circular rounded rectangle, capsule, or circle.
- Inner shape is a constant inward offset: r_inner = r_outer - thickness, for rounded shapes with thickness <= radius.
- Nested direct children use the actual outer border thickness plus padding to derive radius.
- Browser border-width snapping is measured, not assumed.
- One CSS border; no pseudo-element bevels, inset shadows, or rim canvases.
- Continuous tangents and normals at straight-to-arc joins (G1); curvature itself is not continuous (G2). Sharp corners and medial-axis points have nonunique normals.
- Layout is for untransformed elements, with equal insets for nested children. Dynamic insertion/removal and fractional untransformed geometry are tested; arbitrary transforms remain outside the registration contract.
- Thickness is an explicit author token, not yet a size-adaptive optical effect.

## Verify
Run node glass/apple/test_geometry.mjs and python glass/apple/test_browser.py after installing Playwright/Chromium. Open demo.html via a local static server. The browser test inlines the same files to run network-free and exports screenshots at 390, 600, and 860 CSS pixels.

## Historical prototype phases (A01–A03)
These descriptions record the starting experiments, not current limitations or a second roadmap.

Phase 1: geometry and a quiet shell (this PR).
Phase 2: actual backdrop refraction, shared normal-driven highlights, adaptive tint/contrast/shadows and ambient color.
Phase 3: touch light, motion, morphing and size-dependent optics.
Phase 4: evaluate those principles on unfamiliar backgrounds and shapes.

The initial geometry-only demo was deliberately not an optical simulation. The unchanged photographic benchmark still guards the legacy material. No new reference-matching improvement is claimed.

## Historical phase 2 — first optical pass
Open optics.html via a static server. The renderer samples an explicit application-owned scene canvas; it cannot capture arbitrary DOM or video. Geometry normals drive a Snell-angle displacement, bilinear sampling, Fresnel-inspired narrow specular highlights, and a shallow scattering kernel. This is a screen-space approximation, not physical ray tracing or Apple's native implementation. Clear and regular variants differ in scatter and tint. Sampled background luminance/variance drives independent appearance, tint, shadow opacity and ambient shadow hue. Interior pixels are constrained to a 4.5:1 contrast floor against the assigned text color (not a general accessibility certification). Reduced-transparency preference selects an opaque fill. The demo redraws on resize or explicit invalidation, not continuous animation; scroll adaptivity, arbitrary DOM capture, device-pixel-resolution sampling and interaction physics remain future work.

Run python glass/apple/test_optics.py; screenshots and real displacement on/off comparison are verified at 860 and 390 CSS pixels. Original photo benchmark remains unchanged.

## Interactive material

Open [material.html](material.html) for the combined optics and behavior study. The same plane expands into a control group; pointer and keyboard input illuminate its interior and nearby glass. Material depth, scatter and shadow scale with surface size. Reduced-motion and reduced-transparency preferences are supported. See [the archived A12 acceptance notes](MATERIAL-CHECKLIST.md) for the historical milestone and [the integration matrix](INTEGRATION.md#feature-and-fallback-matrix) for current qualifications; `node glass/apple/test_material.cjs` runs desktop/mobile browser checks. The geometric study and original photographic benchmark remain separate.

## Shared material recipes (A05)

`presets.mjs` exposes immutable `MATERIAL_PRESETS` (`regular`, `clear`, `opaque`), validated `createMaterial(variant, overrides)` and numerical `MATERIAL_LIMITS`. The A05 legacy recipe retains the exact pre-refactor reference pixels; A07 defaults to a smooth height-derived normal, with `profile: "legacy"` available for controlled comparison. Opaque bypasses refraction, scattering and rim lighting, using the adaptive palette; it does not by itself change the OS motion/contrast preferences. A recipe's tint and ink pairs must support at least 4.6:1 at the fully tinted endpoint; this is not a full composited accessibility audit.

```js
import {createMaterial} from './presets.mjs';
import {mountGlassGeometry} from './geometry.mjs';
import {mountGlassOptics} from './optics.mjs';
const shallow = createMaterial('regular', {
  radius: 18, rimThickness: 1.5, depth: .75, ior: 1.4,
  tintLight: [240, 248, 255], tintOpacity: .26,
  light: [-.4, -.9], reflection: .7, elevation: .8
});
const geometry = mountGlassGeometry(stage, {
  materialFor: el => el.matches('.compact') ? shallow : el.dataset.lens || 'regular'
});
const optics = mountGlassOptics(stage, scene, geometry, {paintScene});
```

The same resolved recipe supplies both geometry and optics. Existing explicit `data-radius` / `data-rim` override its geometry defaults; capsule/nested modes remain supported. `depth` scales the bevel subject to the 18% short-side cap, `ior` alters the bending and grazing reflection, `profile` selects the validated smooth or legacy incidence mapping, `scatter` scales the five-tap blur, `tintOpacity` sets base tint before variance and contrast adjustment, `light` sets signed horizontal/vertical coefficients, `rimProfile` selects the single directional envelope or legacy two-band reference, `reflection` controls rim contribution, and `elevation` scales cast shadow. Invalid tokens, nonfinite values, and unusable fully tinted palettes fail early. `renderLens` also accepts a material name or a recipe directly; pass a shape created with the desired radius. Existing `clear:true` and `reduced:true` calls continue to work.

[BASELINE.json](BASELINE.json) freezes the actual A04 CI manifest, per-image SHA-256, dimensions and fixture values. The linked [CI run](https://github.com/enlorik/frontend/actions/runs/50327603313) contains the original screenshots (artifacts expire 2027-03-18); the source and frozen metadata remain reproducible after expiry. Python and Node Playwright intentionally used different Chromium versions; only compare matching manifest groups. The exact CPU golden hashes in `test_presets.mjs` preserve original pixel identity for 12 deterministic cases using explicit legacy options; screenshot evidence and real device evaluation remain separate.

## Dynamic surface lifecycle

Geometry and scene optics track lens insertion, removal and material/geometry attribute changes within their mounted roots. Resize observers follow only current surfaces; removed elements release their optical canvas and restore the mount-owned CSS variables, color/shadow and appearance attributes. Hidden zero-size elements are not sampled. The interaction layer locates current surfaces on each input event. On unmount, dispose interaction, then optics, then geometry; disposal is idempotent and subsequent mutations cannot remount them. The caller still owns the stage, scene canvas and layout; canvas-local transforms remain outside the scene contract; A09 covers fractional registration.

## Smooth edge-height optics (A07)

The original linear incidence is retained as a controlled baseline; the smooth height derivative has zero slope-change at both ends and preserves the same peak incidence. In the 10 CSS-pixel bevel test (IOR 1.45, strength 1), legacy/smooth peak offsets are both 9.104 px; onset slopes are 0.467 / <0.001 and rim slopes 4.007 / 0.0042. The mean shifts across 101 radial samples are 3.065 / 3.257 px. Across tested strengths and IORs the offset remains below 4 bevel widths; center displacement is zero and all nine checkerboard frequency/phase combinations retain measurable refraction and interior contrast >=4.5:1. These are CPU measurements, not Apple optical constants or a full accessibility audit. The geometry CI artifact records the complete profile samples and grid metrics in `edge-profiles.json`; the original A05 exact hashes are tested with the legacy profile. See [the tutorial](GUIDE.md#2-derive-a-lens-from-the-edge-normal).

## Scene registration and display density (A09)

Optics now measures the scene canvas's actual CSS box instead of the stage's border box. Scene and lens bitmaps use device resolution; shape, rim, blur and offsets remain in CSS pixels. Fractional bitmap rounding maps onto the exact CSS dimensions, and source sampling uses texel centers. Border/padding, sticky lenses in a scrolling stage, source offsets and DPR 1/2/3 are covered by independent pixel assertions in `test_registration.cjs`. The [scrolling grid](registration.html) isolates these cases; it is a registration fixture, not the application showcase or scroll-edge treatment.

`paintScene(ctx,width,height)` still receives CSS dimensions, with the drawing transform already set. Give the scene canvas an explicit CSS size and no canvas-local border, padding or transforms. Scroll, scene resizing and display-resolution changes invalidate optics. For direct `renderLens` calls, `pixelRatio` sets output density and `sceneScaleX/Y` describe source pixels per CSS pixel. `registration:'legacy'` deliberately preserves the old DPR-1 raster arithmetic for the frozen reference fixtures; mounting uses corrected sampling. Twelve original hashes remain unchanged through that explicit comparison mode. DPR increases CPU and memory cost. Subsequent A16/A20 evaluated GPU and caching; real-phone performance remains unmeasured. One local Node 24 CPU-only 160×64 CSS-pixel fixture (15 warm samples per density) measured median 28.7 ms on the pre-A09 CSS-pixel renderer, 30.1 ms at DPR 1, 112.7 ms at DPR 2, and 281.7 ms at DPR 3; maximum/p95 (15 samples) 42.6, 51.0, 137.1 and 323.0 ms respectively. Full-density CPU rendering is a correctness reference, not a 60 Hz performance claim; see A20/A21 below for caching and the measured quality policy.

## Single directional rim (A08)

The active optical renderer resolves the same rim thickness as the mounted geometry (or the recipe for standalone rendering), capped at two-thirds of bevel depth so the compact band never enters the neutral core. The signed-distance quartic gives a single bright-or-dark band: half-maximum width ≈1.08 × effective rim thickness (1.62 CSS px at T=1.5). Highlight and shade are smoothly directional and bounded; shade scales transmitted RGB instead of mixing in a second gray inner line. `rimProfile: "legacy"` preserves the old two-band model and A05 hashes when combined with `profile: "legacy"` and render option `registration: "legacy"`. Synthetic flat light/dark/blue scenes with rounded cards and capsules test zero center change, no pure-white clipping, intact coverage/contrast and continuous tangential lighting; `rim-lighting.json` records the analytical and raster comparisons. CSS-only shell styling is unchanged; A09 subsequently corrects DPR registration.

## Local adaptive regular appearance (A10)

Regular (not clear) controls maintain independent per-surface state. Compact surfaces (short side ≤88px and area ≤24,000 CSS px²) switch from light to dark below local linear luminance 0.22 and from dark to light above 0.34 after 160ms of sustained evidence; initial threshold 0.28. A pending decision is canceled when the new sample no longer crosses the threshold, and a one-shot delayed invalidation rechecks a resting scene. Large regular surfaces hold the palette selected on mount or recipe change, while actual scene variance, base tint, interior contrast correction and ambient shadow remain live. Call `optics.resetAppearance(element)` (or omit the element for all lenses) at an intentional palette reset. For regular material, one contrast tint strength is computed from local RGB extrema, applied throughout the surface, and residual correction precedes directional rim lighting. The tint rule does not switch at the instantaneous threshold, avoiding a second source of flicker and removing the rejected inset contrast slab; extreme opposite-polarity backdrops necessarily transmit less light variation, so the owner can explicitly reset if a different palette is appropriate. Clear/explicit opaque policies remain separate. `renderLens` returns `appearanceState`, `meanLuminance`, `variance`, `baseTint`, `surfaceTint` and `heldAppearance`; pass previous state and a monotonic `now` in ms to persist the decision when rendering directly. Omitting prior state keeps standalone rendering deterministic. Legacy comparison mode remains stateless.

The [appearance laboratory](appearance.html) and `test_appearance.cjs` exercise local light/dark, near-threshold alternating samples, sustained brightness change, stable panels, variance, palette reset and cleanup. The pure state tests include rapidly alternating extreme samples; CI records actual browser screenshots against fixed A09 optics. These A10 measurements are interior contrast tests, not composited WCAG or motion/performance guarantees; A12 and A23 below report later scoped browser checks.

## Clear-media group policy (A11)

Use `createControlGroup(root, { variant: 'clear', mediaBackdrop: true, primary: saveButton })` from `control-group.mjs`, then pass its stable `materialFor` resolver to `mountGlassGeometry`. The app explicitly declares a media backdrop; ordinary groups default to regular. The resolver rejects a mixed-family child and an out-of-group/other-family primary action. One selected native control receives a teal accent recipe; other controls use the neutral base. Clear media uses white foreground, low base tint, no scatter, and a bounded local contrast dimmer across the same lens before the rim. It never dims the entire scene, or duplicates semantic controls. The existing generic clear swatch is kept as a low-scatter demo, not a recommendation to mix it into regular groups.

The [media lab](media.html) compares both variants over the same original painted scene; tests measure fine-detail transmission, contrast, fixed media ink, tint locality, family validation, keyboard activation, rim continuity and disposal. A dark 70-code-level fine checker transmits 63 red levels through clear vs 6 through regular; a bright flat scene requires a 0.576 tint for 4.631:1 interior contrast. These are deliberately selected fixtures, not a universal promise of greater transmission; see A12 and A23 below for later scoped composited edge/interaction contrast and desktop browser tests (physical device testing remains unavailable).

## Composited contrast and user preferences (A12)

Touch illumination is painted above the optical canvas and below the semantic text, including plain button text nodes. The light material uses white contact light; dark material uses a muted tint chosen against the actual ink so a white label does not wash out. Focus uses a temporary two-color indicator, independent of the decorative single optical rim; opaque pressed state uses a dashed border. The analytic bevel remains decorative: do not place critical text on the grazing highlight.

The [contrast laboratory](accessibility.html) offers a native checkbox calling `optics.setOpaquePreference(boolean)`; `getOpaquePreference()` reads the explicit application choice. It combines with OS reduced-transparency, more-contrast and forced-colors requests (the user toggle never overrides an OS request for solid material). The owner may persist this preference independently. Solid mode keeps the same controls and shapes, disables refraction/touch-light and paints a solid CSS fill and ink-colored border. Forced colors use system Canvas/CanvasText/ButtonText/Highlight and hide optical bitmaps; no forced-color-adjust opt-out is used for the real interface.

`test_accessibility.cjs` compares actual composited screenshots to the same screenshots with text hidden and to an independent white-on-black glyph coverage mask, reporting WCAG ratios for fully covered glyph cores (not anti-aliased fringes). It measures top/bottom decorative rim, focus strokes and solid border contrast, not merely the renderer's interior metric. Tests exercise pointer, nearby light, keyboard, manual solid mode, OS contrast/reduced transparency and forced-colors on matching viewport/DPR. These are scoped browser fixtures, not a blanket WCAG certification or real device proof.

- [Native DOM fallback laboratory](backdrop.html): progressive CSS blur with explicit palette, solid preference and backdrop-root pixel fixtures; no true displacement. Run `node test_backdrop.mjs` and `node test_backdrop.cjs` (Playwright Chromium) for actual paired probes and interaction checks.

- [Controlled SVG displacement lab](svg.html): experimental source-only shape map; run `node test_svg_displacement.mjs` and `node test_svg_displacement.cjs` after installing Playwright Chromium, WebKit and Firefox; inspect the actual pixel capability report before enabling.

- [WebGL2 evaluation](material.html?backend=webgl2): explicit experiment over the same original material study; the ordinary URL remains CPU. `node test_webgl.mjs` verifies CPU fallback; `node test_webgl.cjs` records Chromium software GL parity, rim/corner and alpha error, DPR 1/2/3, complete upload/draw/readback timings, context loss, actual paired screenshots and contrast. See the [backend tutorial](GUIDE.md#evaluate-webgl2-for-an-owned-scene). Do not promote the GPU path based on syntax support or software timing alone.

- [Field archive / scroll chrome](scroll-chrome.html): native selectable reading content with optional pinned header, localized top/bottom fades and one adaptive sidebar/toolbar group. `?baseline=1` shows the ordinary solid/nonsticky comparison; `?unpinned` retains fades with a nonsticky header. Run `node test_scroll_chrome.mjs` and `node test_scroll_chrome.cjs` for state, paired pixels, keyboard/selection, preferences and scroll timing. [Integration guide](GUIDE.md#scroll-edges-and-responsive-floating-chrome).

- [Light instrument / native components](native-controls.html): interactive button, bookmark icon, toggle, range, radio indicator, grouped navigation and expandable disclosure on shared native-DOM glass planes. `?baseline=1` shows the same controls with solid material. `node test_native_controls.mjs` and `node test_native_controls.cjs` check behavior, actual paired rim/contrast pixels and dynamic scene timing; [integration guide](GUIDE.md#native-controls-on-shared-glass-planes).

- [Current meter / owned-scene cache](cache.html): an opt-in exact ray-map and scene-readback reuse study; `?baseline=1` uses uncached CPU rendering. `node test_cache.mjs` and `node test_cache.cjs` verify pixel equality at multiple densities, dynamic source invalidation, relative translation, batching, bounded bytes and disposal; [integration guide](GUIDE.md#owned-scene-and-exact-ray-map-caching).

- [Tidal dial / bounded material motion](motion.html): one shared shape and optical-strength transition with a critically damped spring, actual native actions, rapid reversal and reduced motion; `?baseline=1` is instantaneous/fixed-strength comparison and `?probe=0.5` freezes matching geometry for an optical comparison, not a simulated frame timestamp. `node test_motion.mjs` and `node test_motion.cjs` record pure invariants, actual whole/rim pairs, interaction/contrast and measured WebGL/frame timing; CPU fallback snaps instead of animating. [Integration guide](GUIDE.md#bounded-shape-and-optical-motion).

- [Current observatory / performance matrix](profile.html?count=12&mode=webgl): repeatable 1/4/12 simultaneous lenses, scroll/resize/interaction, desktop DPR1 and mobile-width DPR3, WebGL/cached CPU/native blur/solid tiers. `node test_quality_policy.mjs` and `node test_profile.cjs` record actual screenshots, contrast, frame/update percentiles, memory estimates and the conservative measured quality decision. [Integration guide](GUIDE.md#profile-a-workload-then-choose-quality).

### Original application showcase
Open [Tidelight](showcase.html): an original Adriatic coastal field journal, with three independent views (procedural harbour media, selectable field notes and a directional contrast chart), responsive navigation, real saved-study preferences and manual opaque mode. The ordinary Harbour and Light Chart paths use solid chrome until the optical workload is qualified; use the **Inspect optical glass (slower)** link or [explicit optical harbour](showcase.html?scene=media&optical=1) / [chart](showcase.html?scene=stripes&optical=1) to inspect refraction. Add `?scene=stripes&baseline=1` for the matched solid control or `&fallback=1` for the unconditional safe solid fallback; `&fallback=blur` is the opt-in native blur diagnostic. The clear media group uses a coherent 65% dark tint and zero scatter for contrast headroom on the bright glints. CI retains matching 860/390 DPR1 whole/rim captures, measured contrast, stripe detail and actual browser interaction timings in `showcase.json`.

### Browser verification
The separate optical-glass matrix workflow runs Chromium, Playwright WebKit and Firefox on Linux: 390/620/960 CSS px crossed with DPR 1/2/3 for the stripe chart, plus representative media and notes views. It retains actual solid/optical/native fallback PNGs and rim crops, measured glyph contrast and transmission, real keyboard/navigation/solid preference tests, frame samples, renderer parity or exact CPU fallback and environment metadata. To run one browser: `GLASS_MATRIX_ENGINE=webkit node test_showcase.cjs` after installing the matching Playwright browser. These are desktop engine/density tests, **not physical iOS Safari or real mobile GPU proof**.

### Frozen regression gate (A24)

The matrix compares all 22 fixed metric cases per engine against accepted main commit `7d49553`, with 16 fixed Chromium visual references (whole-screen overviews at half CSS resolution and native-pixel group/rim PNGs) plus two ordinary DPR3 solid rim comparisons. Actual full-size before/after screenshots remain in the [original main artifacts](https://github.com/enlorik/frontend/actions/runs/50546270719) and current CI; `A24-BASELINE.json` records original capture hashes and environments. Run `python test_regression.py --engine chromium` after the matrix (Pillow required for the image comparison). No CI regeneration: any intentional optical change needs explicit review of the fixed comparison and new evidence, not a threshold/baseline update to suppress failure.
