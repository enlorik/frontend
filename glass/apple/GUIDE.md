# Optical glass: a practical web material tutorial

For application integration, recipes, capabilities and limitations, start with [INTEGRATION.md](INTEGRATION.md). This guide is the working engineering reference for [#47](https://github.com/enlorik/frontend/issues/47). Build a distinctive material with convincing light, geometry and interaction; do not reconstruct an Apple screen or treat Apple's design description as source code. The porcelain photographic benchmark and its SSIM/exact-RGB measurements belong to a separate material. No reference raster enters this renderer.

## 1. Start with a surface, not a gradient

**Observation:** a clear object is visible because it changes the light around its perimeter. If a rounded rectangle has the wrong corner geometry, adding more white outlines won't fix it.

**Question:** how do we give the optics and CSS the same shape?

**Answer:** use the canonical signed distance function in `geometry.mjs`. For half-size `b`, radius `r`, centered point `p`, set `q = abs(p) - (b - r)`. Then:

```text
d(p) = length(max(q, 0)) + min(max(q.x, q.y), 0) - r
n(p) = gradient(d)          // outward unit normal where defined
r_inner = max(0, r - inset)
```

Inside has negative distance; zero is the outline. The existing rounded rectangle is tangent-continuous at line/arc joins (G1), but curvature jumps there. A smoother superellipse or curvature-transition profile is an experiment, not a default substitution; compare geometry, inset constancy and actual visual corners before adopting it.

```js
import { glassGeometry, boundary } from './geometry.mjs';

const { outer, inner } = glassGeometry(240, 56, {
  radius: 28, thickness: 1.5
});
const sample = boundary(outer, 120, 0);
// sample.distance ≈ 0, sample.normal ≈ [1, 0]
```

A radius larger than half the shorter side is clamped. A true inset must also reduce box dimensions, not merely radius. Keep CSS and sampled optical geometry aligned under resize, zoom, fractional positions and DPR changes. Native content must not be distorted.

## 2. Derive a lens from the edge normal

**Observation:** plain blur looks like frosted plastic because it scatters light, but doesn't move recognizable background features around a curved edge.

**Question:** how can we actually bend those features?

**Answer:** consider an optical height profile across the inward edge distance. A sloping surface gives a changing surface normal and incidence angle. For an ideal air-to-glass interface, Snell's law is `sin(theta_t) = sin(theta_i) / eta`, where eta is relative refractive index. Our screen-space approximation samples the scene offset in the normal direction:

```text
t      = clamp(1 + d / bevel, 0, 1)
m      = 0.94 / sqrt(1 - 0.94^2)
slope  = m * (3*t^2 - 2*t^3)^3           // derivative of the height field
theta_i = atan(slope)                    // legacy: asin(0.94 * t)
theta_t = asin(sin(theta_i) / eta)
offset  = -normal * bevel * tan(theta_i - theta_t) * gain
color   = sample_bilinear(scene, position + offset)
```

Current `lensSample` uses gain 1.6 times strength and eta 1.45. They are artistic calibration inputs, not measured Apple material constants; the model omits the second refractive interface and real 3-D path length. The default smooth height derivative comes from integrating slope over distance: `h = bevel*m*(27*t^7/7 - 54*t^8/8 + 4*t^9 - 4*t^10/5)`. Its derivative vanishes in the center and the rate of change of slope vanishes at both ends; the legacy empirical incidence is retained as `profile: "legacy"` for repeatable comparison. Both profiles have the same maximum normal incidence at the rim. `test_profiles.mjs` measures peak/mean ray displacement, endpoint slopes, symmetry, seam continuity and multi-frequency/phase grid displacements; grid MAE is the magnitude of change, not visual error. Clamp optical parameters and avoid degenerate shape/zero-width division. The direction is a destination-to-source sampling convention, not a physical ray vector.

Use Fresnel-inspired reflection to reinforce the grazing edge. At normal incidence the reflectance of an ideal lossless dielectric is approximately `((eta - 1) / (eta + 1))^2`; the current code estimates unpolarized reflectance from both polarizations. Multiply a narrow distance envelope by directional lighting. The single rim uses `u = (-d + 0.5*T)/(2*T)`, `E = 16*u²*(1-u)²` for `0 < u < 1` (zero outside), where T is the resolved rim thickness capped so the band fits within the bevel. It peaks at `d = -0.5*T` and joins its zero endpoints with zero derivative. Both the highlight and opposite hue-preserving shade use this same compact envelope and the same outward unit normal; the signed light direction controls a smooth transition around corners. The old two-Gaussian rim remains selectable via `rimProfile: "legacy"` for comparisons. Do not outline every edge uniformly in white or paint multiple unrelated bevels. Test corners separately from straight edges.

```js
import { lensSample } from './optics.mjs';
const lens = lensSample(outer, 119, 0, { bevel: 10, ior: 1.45, strength: 1 });
// lens.dx, lens.dy: scene sampling offset in CSS pixels
// lens.fresnel: idealized reflectance term
```

### Parameters to understand independently

| Parameter | Controls | Failure when excessive |
| --- | --- | --- |
| Radius and inset | silhouette and concentric inner geometry | uneven borders, invalid tiny shapes |
| Bevel width | area where optical displacement develops | center distortion, thick plastic edge |
| Relative index / strength | magnitude of scene displacement | duplicated or torn-looking features |
| Scatter | softens transmitted detail | flat frosted panel |
| Tint | legibility plus material hue | opaque fill loses the scene |
| Rim lighting | directional silhouette cue | glowing neon outline |
| Shadow depth, spread, opacity | visual elevation and separation | muddy halos and apparent double border |

Start with neutral transmission, then add one layer at a time: refraction, scattering, tint, directional reflection, and shadow. Render foreground labels and focus indications after optical layers. For each stage keep a screenshot and a diagnostic on identical inputs.

## 3. Treat the environment as an input

The current `renderLens` samples the app-owned scene at sparse interior points and estimates mean luminance, variance and ambient RGB. WCAG relative luminance uses linearized sRGB (not arithmetic mean of RGB); contrast is `(L_high + .05)/(L_low + .05)`.

Regular compact controls start at a local linear-luminance threshold of 0.28. After mounting, a light control changes to dark only below 0.22, and a dark control changes to light only above 0.34, with 160 ms of sustained evidence. A single delayed invalidation confirms a resting scene; intervening changes cancel the pending decision. A large regular panel keeps its initial palette until its recipe changes or the application calls `optics.resetAppearance(panel)`. These thresholds are our artistic policy (compact = shorter side ≤88 CSS px and area ≤24,000 CSS px²), not Apple constants. Each lens owns its own history; a mounted panel still adapts local variance/tint/shadow and contrast on every redraw, even while its ink palette is stable. For regular material, a single conservative tint strength is derived from local RGB extrema and applied across the whole material before the rim; residual contrast correction occurs before rim lighting, avoiding a hard inset contour. This rule is independent of the instantaneous threshold, so it avoids an opacity jump during hysteresis; it necessarily reduces optical throughput on extreme opposite-polarity backgrounds, but keeps texture modulation rather than flattening every interior pixel to the same floor. It does not replace the full composited edge/interaction contrast audit. A tiny lens without interior samples uses its own center rather than a fictitious black backdrop. More textured content increases base tint and shadow through the existing variance terms. Keep the underlying content visible where possible. Measure actual post-composition foreground contrast rather than assume the renderer's interior metric proves accessibility.

Use regular optics for ordinary controls. The explicit clear-media group uses fixed white ink, no scattering, lower base tint and a scene-local contrast dimmer before rim shading; on bright media the necessary dimming can be strong, so clear is not a guarantee of higher transmission on every image. If the media loses meaning or the foreground states cannot stay readable, use another background/placement, regular or opaque. Bind one material family per group using `createControlGroup(root,{variant:'clear',mediaBackdrop:true,primary:saveButton})` and pass its `materialFor` to `mountGlassGeometry`. All group surfaces must declare that variant; only the chosen primary element receives the accent recipe. The [media laboratory](media.html) compares actual same-scene regular/clear groups at dusk and daylight; this is an owned procedural scene, not arbitrary DOM or video capture.

## 4. Mount the existing implementation

The present supported backend is an application-owned scene canvas, not automatic capture of arbitrary DOM. This example uses actual exports from main; see `material.html` for the styled interactive version.

```html
<link rel="stylesheet" href="./geometry.css">
<div id="glass-stage" style="position:relative;isolation:isolate;padding:40px;">
  <canvas id="scene" aria-hidden="true"
    style="position:absolute;inset:0;width:100%;height:100%;z-index:-1"></canvas>
  <button data-glass data-lens="regular" data-radius="capsule" type="button"
    style="isolation:isolate;background:transparent;border-color:transparent">
    Browse
  </button>
</div>
<style>
.ag-optical-layer { position:absolute; z-index:-1; pointer-events:none; }
</style>
<script type="module">
import { mountGlassGeometry } from './geometry.mjs';
import { mountGlassOptics } from './optics.mjs';
import { mountGlassInteraction } from './interaction.mjs';
const stage = document.querySelector('#glass-stage');
const geometry = mountGlassGeometry(stage);
const optics = mountGlassOptics(stage, stage.querySelector('#scene'), geometry, {
  paintScene(ctx, width, height) {
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, '#bededf');
    g.addColorStop(1, '#425b82');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    for (let x = 0; x < width; x += 16) ctx.fillRect(x, 0, 2, height);
  }
});
const feedback = mountGlassInteraction(stage, optics);
// Add material.css for the laboratory's contact-light styling, scoped to .stage.
// When removing the owning view:
function unmount() {
  feedback.dispose();
  optics.dispose();
  geometry.dispose();
}
</script>
```

The example shows the stable mounting contract; later A13/A16/A20 backend implementations retain that contract (see the backend and caching sections below). Always dispose all three mounts; geometry and optics now observe inserted and removed elements within their mounted roots. Scene painting should define the actual source coordinates; do not use pixels from a screenshot of a proprietary product.

## 5. Choose the renderer by what pixels you own

| Backend | Genuine displacement? | Appropriate scene | Tradeoff |
| --- | --- | --- | --- |
| Current CPU Canvas | Yes | our own painted canvas | deterministic reference, device-resolution sampling, readback and pixel-loop cost |
| CSS backdrop-filter blur/saturate | No, not by blur alone | ordinary live DOM behind a surface | useful portable fallback, backdrop-root restrictions |
| SVG displacement on owned painted content | Yes | controlled DOM/image source layer | map-driven and potentially portable; cannot magically sample arbitrary other DOM |
| SVG displacement in backdrop-filter | Potentially | browser-supported live backdrop | implementation-dependent; require actual pixel tests |
| WebGL texture sampler | Yes | app-owned image/canvas/video textures | GPU parallelism, texture/CORS/context-loss and device constraints |
| Opaque CSS fill | No | all | essential fallback and accessibility option |

For SVG maps, red and green can encode x/y offsets around a neutral midpoint; set color interpolation deliberately, generate from the shared geometry, and validate actual displacement in each engine. For arbitrary DOM, prefer correct ordinary content plus accessible CSS glass over a broken refraction hack. Never put an interactive duplicate in an accessibility tree. For video, evaluate an owned texture route, not screen capture; do not bypass media CORS restrictions.

## 6. Design the control layer

A good visual hierarchy has an ordinary readable content layer and a distinct floating functional layer. Navigation, search, toolbars and transient controls are good candidates. Nested controls within one glass group should have thin fills or indicators, not independent optical planes. Leave clear space at rest; use scroll-edge shading only when moving content threatens readability. Test busy text and photo-like backgrounds, not just gradients.

Interaction should make the material feel responsive without reducing usability: illuminate from the actual contact point, allow keyboard activation, preserve native inputs and focus, and keep an expanding control tied to its source. Use bounded spring-like shape and optical-strength interpolation only if frame timing holds. Respect reduced motion, reduced transparency (including a manual fallback on unsupported engines), and high contrast/forced colors.

## 7. Make quality measurable

Use a repeatable scene and compare both the full screenshot and edge crops at the same browser build, DPR, scene and viewport. Keep the original fixed baselines; an improvement on one scene is not evidence that corners or another background improved.

- Grid/ramp: compare sampled displacement against analytical prediction and refraction-off render; center should stay neutral.
- Flat color: separate lighting/tint from displacement; changing strength alone must not invent scene structure.
- Corners: compare mirrored normal directions, edge band thickness and join continuity; zoom only for diagnostics, check at normal size too.
- Busy text/stripes: inspect actual composition, including interaction highlights and focus; require >=4.5:1 for normal text and >=3:1 for necessary control/state cues (WCAG exceptions apply).
- Photos/media: compare transmission and legibility; compare clear versus regular without importing reference assets.
- Performance: measure cold/steady/scroll/resize for several lens counts, frame timing and cleanup; cache shape maps and scene snapshots independently. Move repeatedly without regenerating unchanged geometry.
- Browser checks: Chromium, WebKit and Firefox; verify rendered pixels rather than relying on `CSS.supports`. WebKit automation is not proof of physical iOS Safari.

Current tests and reproduction (root of repo):

```sh
node glass/apple/test_geometry.mjs
python -m pip install -r glass/requirements.txt
python -m playwright install chromium
python glass/apple/test_browser.py
python glass/apple/test_optics.py
npm install --prefix glass/apple --package-lock=false
npx --prefix glass/apple playwright install chromium
node glass/apple/test_material.cjs
python -m http.server 8000
# Open http://localhost:8000/glass/apple/material.html
```

Set `CHROMIUM_PATH` when appropriate for a locally installed executable. CI exports geometry/optics/material screenshots separately from the benchmark. See [the acceptance checklist](MATERIAL-CHECKLIST.md) for what main has actually implemented. Keep experiments isolated until checked and update issue #47 after merge; do not claim native Liquid Glass parity or complete accessibility based on a single contrast number.

## Further reading

- [Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/), [Materials HIG](https://developer.apple.com/design/human-interface-guidelines/materials), [SwiftUI design session](https://developer.apple.com/videos/play/wwdc2025/323/) — primary descriptions of intended behaviors; not the source of the renderer formulas.
- [Building Glass for the Web](https://aave.com/design/building-glass-for-the-web) — independent implementation tradeoffs for SVG displacement, media textures and Safari.
- [MDN displacement primitive](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap), [backdrop roots](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter), [canvas optimization](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas).
- [Rendering performance](https://web.dev/articles/rendering-performance), [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots).
- [WCAG contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast), [reduced transparency](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-transparency).

## Contrast after compositing (A12)

Use the [contrast laboratory](accessibility.html) and its paired browser captures, not a canvas-only luminance number. The touch layer belongs below text, even when the button label is a raw text node. The dark-side contact tint is limited against the same ink; white contact light over a dark glass surface can wash the label out. Do not locate a critical glyph on the decorative grazing highlight. Give focus an independent high-contrast indicator and retain the actual native control.

For explicit solid surfaces call `optics.setOpaquePreference(true)` (and `false` to restore adaptive optics unless OS preferences request solid mode). More-contrast, reduced transparency and forced colors all select solid mode. In forced colors use the system palette and hide raster optics rather than forcing authored colors. Keep text and controls intact and persist the user's manual choice in the application if desired. See README for the composited glyph-mask test and its limits.

### Owned-scene backend seam

The established optics.mjs imports and mount API remain compatible. Pure appearance policy lives in appearance.mjs, sampled geometry and rim in optical-profile.mjs, and the reference CPU rasterizer in cpu-renderer.mjs. A mount may accept a synchronous backend with render(frame, rect, shape, options), returning the same result as renderLens. The host owns the scene canvas, CSS-pixel-relative rect, density and appearance history; the backend receives pixels, geometry and explicit scales and must not mutate the host or retain resources. The reference CPU backend is stateless; the later opt-in cached CPU and WebGL2 backends use an explicit owner-disposed resource lifecycle (see below). None captures arbitrary DOM.

### Progressive native DOM fallback

When the application does not own the texture, use the separate `backdrop.mjs` mount and `backdrop.css` after `geometry.css`. Mark semantic elements with `data-glass data-lens="regular" data-dom-glass`, choose `data-dom-appearance="light"` or `"dark"`, and mount geometry, backdrop and interaction in that order. CSS blur softens the painted backdrop only; it is **not refraction**. Foreground links and controls stay native, with no DOM duplicate or canvas. The mount never estimates luminance from CSS class names: it uses the caller's explicit palette and chooses a conservative tint from black/white extremes to protect text contrast; use a fixed dark palette for clear media. A custom palette only allows as much transparency as its opaque endpoint can safely support.

```js
import {mountGlassGeometry} from './geometry.mjs';
import {mountGlassBackdrop} from './backdrop.mjs';
import {mountGlassInteraction} from './interaction.mjs';
const geometry = mountGlassGeometry(root);
const backdrop = mountGlassBackdrop(root, geometry);
const interaction = mountGlassInteraction(root, backdrop);
// manual opaque preference (even without an OS media query)
backdrop.setOpaquePreference(true);
// teardown; each mount is independent
interaction.dispose(); backdrop.dispose(); geometry.dispose();
```

The mount uses CSS feature detection, and selects solid mode when blur is missing, explicitly disabled (`allowBackdrop:false`), manually requested, or the OS requests reduced transparency, increased contrast or forced colors. CSS starts from a solid surface even before script initialization. Do not mix the owned-scene canvas and native DOM mount on the same element. A descendant cannot reliably sample behind an opacity/filter/mask/backdrop-filter ancestor ([MDN backdrop roots](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter#backdrop_root)); mount floating chrome outside such an ancestor or use the solid policy. Syntax support is not proof of actual pixels or platform behavior: the companion lab `backdrop.html` compares the same viewport with explicit solid/no-filter baselines, measures striped detail and root boundaries in Chromium, audits actual glyph-core contrast and checks native navigation, selection and disposal. The later A23 matrix below tests cross-engine pixels; physical-device validation remains separate.

### Experimental SVG displacement on a controlled source

The prototype in `svg-displacement.mjs` uses the analytic `lensSample` field rather than a hand-drawn map. It samples pixel centers in the shared rounded rectangle, uses a neutral 128 in red/green in the interior past the bevel, and applies a cubic smoothstep guard over the outermost min(3 CSS px, one-third bevel) to return to neutral displacement at the silhouette and exterior, then encodes signed CSS-pixel offsets as `128 + round(offset * 255 / scale)`. The PNG stores opaque channels. In the SVG filter, `color-interpolation-filters="sRGB"` prevents an unintended linear-RGB remapping; the component-transfer stage subtracts half a quantization step so 128 represents exactly 0.5 in the displacement formula. Quantization error before browser resampling is bounded by `scale/510`. A strong inward shift can fold a source ramp: the prototype limits requested strength by sampling the shared straight-edge normal derivative, with a 0.45 shift-slope ceiling and a 1.5× wider experimental bevel, and restricts a rounded-corner bevel to its radius. This is a deliberately conservative SVG policy; the guard addresses partially covered filter pixels and the CPU reference remains unchanged. The pixel oracle checks every fully interior axial ramp step and separately requires each first/last axis pixel to stay within eight code levels of the unchanged source. The prototype caps the map at four million pixels and rebuilds on strength changes; no performance superiority is assumed.

Mount on a single owned SVG source group in local coordinates 0..width and 0..height; the caller owns clipping and any separate tint/rim/shadow. Keep foreground HTML outside the group. `mountSvgDisplacement(svg, source, shape)` starts disabled (explicit opt-in via `setEnabled(true)`) and returns `setEnabled(false)` for the undistorted source, `setStrength()` and idempotent `dispose()` which restores the source's initial filter attribute. Do not mount it on arbitrary background DOM or claim it samples through backdrop roots. See [MDN displacement](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap) and [color interpolation](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/color-interpolation-filters).

The `svg.html` lab pairs actual disabled/enabled renders of an original line drawing and independent RGB coordinate ramp; `test_svg_displacement.cjs` measures actual direction/magnitude errors, neutral center, and label geometry in Chromium/WebKit/Firefox. An engine that fails the pixel oracle is reported unsupported (not a syntax-based success); the undistorted source is the safe alternative. Browser launch failure is separately reported and fails the matrix. This is not a tested production default; native DOM blur or solid remains the robust general fallback.

### Evaluate WebGL2 for an owned scene

The experimental `webgl-renderer.mjs` backend uploads the original CPU-owned scene frame as a texture and evaluates the same signed-distance boundary, smooth/legacy ray, scatter, tint, contrast and single Fresnel rim in an RGBA8 framebuffer. Shared `prepareLens` and `lensResult` retain the CPU palette, sampling registration, shadow and appearance state; there is no second set of material constants. The existing deterministic CPU renderer is the reference/default. A stateful backend must be owned and disposed by its caller:

```js
import {createWebGLSceneBackend} from './webgl-renderer.mjs';
const backend = createWebGLSceneBackend();
const optics = mountGlassOptics(stage, scene, geometry, {paintScene, backend});
// On unmount:
optics.dispose();
backend.dispose();
```

A missing/failed/lost context or unsupported texture size falls back to CPU for the whole render, without mixing output pixels. `backend.getStatus()` distinguishes actual WebGL output from fallback; do not infer support from API presence. The laboratory's `material.html?backend=webgl2` is explicit opt-in only. It still uploads and synchronously reads back the frame each render and audits actual output contrast, so it may be slower than CPU; this measures the cost of the current synchronous backend contract rather than promising zero-copy video. Do not select GPU automatically or claim hardware/device acceleration from software Chromium. Compare the original CPU and WebGL images, including edge/corner and coverage errors, appearance state, composited contrast, native interaction, loss/disposal and end-to-end p50/p95. Owned media texture integration and real-device tests remain separate; no arbitrary DOM or cross-origin media capture.

## Scroll edges and responsive floating chrome

Keep reading surfaces as ordinary selectable HTML. The [field archive](scroll-chrome.html) uses two glass groups: one optional sticky header inside a native scrollport, and one stationary navigation group outside it. The same four native links form a desktop sidebar or compact toolbar below the reader at the 620px breakpoint; the grid reserves its real area, so it never covers the reading text. The scrollport owns anchor/focus navigation; the nav does not duplicate controls.

```js
import {mountScrollChrome} from './scroll-chrome.mjs';
const scrollChrome = mountScrollChrome(shell, scrollport, {
  header, content, pinned: true, fadeDepth: 24
});
// On unmount:
scrollChrome.dispose();
```

Include `scroll-chrome.css` and mark the corresponding elements with `data-scroll-shell`, `data-scroll-viewport`, and `data-scroll-header`. Give the shell a plain reading background and set `--ag-scroll-edge-color` to its RGB components and (if the sticky header has top padding) `--ag-scroll-header-top-inset` to that padding, preventing clipped text from peeking above the glass. The pure edge state uses distance from each scroll limit to ramp the opacity from 0 to 1; the decorative gradient fades over 24 CSS px and has no pointer events. No mask is applied to the scroll content and there is no optical layer on an entry. One batched scroll listener and ResizeObserver update the header height, scrollbar gutter and edge strength. Sticky header blur is the independent native backdrop mount, not true refraction. Scroll padding and focus reveal reserve room for the header and fade; use `pinned:false` for the nonsticky variant. Set the application's solid preference on both the backdrop and scroll mounts; OS forced colors, more contrast and reduced transparency suppress the fades automatically. The scroll position and semantic controls remain unchanged when switching preference.

The browser fixture compares the same scroll positions and viewport/DPR in the unfaded/nonsticky baseline and new treatment, then toggles only fades for isolated pixel measurements, counts composited glyph cores, checks anchor/focus and native text selection, and records rAF timing during real scrolling. This is a scoped laboratory, not production performance or physical-device certification.

### Native controls on shared glass planes

The [Light instrument](native-controls.html) connects actual controls to an app-owned scene: a reset button, pressed-state bookmark icon, native checkbox switch, range input with an output, radio palette group, anchor navigation with `aria-current="location"`, and an expandable native `details/summary` disclosure. The material groups use the same `mountGlassGeometry`, `mountGlassBackdrop` and `mountGlassInteraction` APIs. Keep a single glass plane around the settings and navigation groups instead of painting a lens around each track, option or link. Native focus and checked states stay independent of the decorative pointer light. The keyboard range arrows, radio arrows, checkbox Space, native disclosure button and anchor navigation remain platform actions rather than synthesized click handlers.

Use `native-controls.css` for the native form styling and `mountGlassDisclosure(details)` when the disclosure should behave like an anchored popover (Escape restores focus to summary, outside pointer closes without stealing focus, the owner can explicitly close; dispose removes listeners). The native summary remains operable without that enhancement. Keep complex modal dialogs separate from nonmodal disclosures. In forced colors, the switch returns to native appearance; the DOM backdrop and solid policy are independent of control logic. The lab's `?baseline=1` uses the same controls with ordinary solid material; it is not an Apple interface or true displacement.

The Chromium fixture verifies actual composed text contrast, reset/button/range/switch/radio states, real native anchors, focus restoration, outside dismissal, preferences, cleanup and absence of nested lens groups. It records matched 860/390 DPR1 whole and control/edge captures, a controlled source stripe-detail probe with/without backdrop blur, and rAF timing during real background changes. The later A23 matrix verifies desktop browser engines and densities; real-device support remains unqualified.

## Owned scene and exact ray-map caching

For a deterministic application-owned backdrop, opt in to a retained scene readback and a bounded CPU ray map:

```js
import {createCachedCpuBackend, mountGlassOptics} from './optics.mjs';
const backend = createCachedCpuBackend({maxBytes: 8 * 1024 * 1024});
const optics = mountGlassOptics(stage, scene, geometry, {paintScene, backend, cacheScene: true});
optics.invalidateScene(); // content/palette/video frame changed
optics.invalidateGeometry(); // lens moved relative to the source, or both translated together
// On teardown:
optics.dispose(); backend.dispose();
```

The general `invalidate()` and `render()` calls retain their explicit repaint semantics. Stage/scene resizing, DPR changes and viewport resize refresh the source. Geometry-only observers and scroll batch updates into one rAF. Reuse an existing bitmap only when scene revision, **relative** lens position, exact geometry, material, strength, preference and DPR match; schedule pending appearance decisions even when the bitmap is reusable. Translating scene and lens together does not require repainting; translating just the lens does. The owner must declare dynamic source updates; do not enable scene caching for opaque callbacks whose inputs can change without notice. This is the deterministic CPU path, not an automatic GPU context-loss policy.

The exact Float64 ray map stores distance, normals, displacement and Fresnel, independent of source colours/positions. It keys the actual CSS shape, raster registration and optical parameters, admits a key only after repetition, uses a byte-bounded LRU and drops retained maps on backend disposal. Very large or one-use animated shapes use the reference calculation; no lower-DPR approximation is silently introduced. The default CPU facade remains stateless. `cache.html` compares identical actual native scene/lens renders at 390/860 and DPR 1/2/3 over translation, moving geometry and source changes; CI records real PNGs, contrast, update timings, retained bytes, reads/renders/reuses and checks exact raster identity. A21 measures simultaneous lenses and conservative fallback policy; caching alone does not establish a frame-rate guarantee.

## Bounded shape and optical motion

The [tidal dial](motion.html) is an opt-in study of one expanding owned-scene surface. A critically damped spring drives a normalized coordinate `p in [0,1]`; both the actual CSS dimensions/radius and optical strength come from `motionRecipe(p)`. For natural frequency `omega`, displacement from the current target `d`, initial velocity `v` and elapsed seconds `t`, the exact next displacement is `(d + (v + omega*d)*t) * exp(-omega*t)`. It works across uneven frame intervals without Euler integration instability. Bounds truncate outward velocity at the ends; reversing retains velocity rather than jumping to a fresh easing curve. The explicit reduced-motion policy snaps to the requested endpoint, also when the media preference changes mid-motion.

```js
import {mountGlassMotion, motionRecipe} from './motion.mjs';
const motion = mountGlassMotion(({progress}) => {
  const shape = motionRecipe(progress);
  plane.style.width = shape.width + 'px';
  plane.style.height = shape.height + 'px';
  plane.dataset.radius = String(shape.radius);
  optics.setStrength(shape.strength);
});
motion.setExpanded(true); // reverse with false; dispose on unmount
```

This example has one owned-scene lens because the existing optics strength setter is scene-wide. Do not mount it on arbitrary DOM or animate by scaling a pre-rendered bitmap. Use a reserved layout and one true focusable trigger; keep clipped choices out of tab order until the expanded shape settles, and return focus before hiding a focused choice. Pointer-cancel clears the existing shared touch-light state without activating an action. The solid/forced-color policy remains independent. The baseline uses instantaneous geometry and fixed strength 1, not a purported Apple animation; `?probe=0.5` is a static same-geometry comparison of the actual raster at midpoint strength. The browser test separately drives real rAF open/collapse/reversal and audits contrast, coverage, corner/edge difference, focus, reduced motion and CPU/frame timings. The first CPU candidate had p95 frame intervals over 220ms and is rejected as interactive motion. The revised isolated lab explicitly opts into the A16 WebGL backend and A20 static scene/bitmap reuse (the painted source remains immutable during motion), requires actual WebGL pixels and a scoped p50≤34ms / p95≤50ms frame-interval gate, and snaps instead of animating on CPU fallback or reduced motion. This is not a production 60Hz claim; A20/A21 handle caching and measured quality policy.

## Profile a workload, then choose quality

The [current observatory](profile.html?count=12&mode=webgl) is a controlled performance fixture, not a production screen: identical native controls and painted source are used for four tiers (WebGL2, cached CPU, real DOM blur, solid). Change `count=1|4|12` and `mode=webgl|cpu|blur|solid`. Every tier uses the same dimensions, labels, scrollport, scene changes and native interactions. Do not compare a desktop canvas frame time to a simulated phone GPU. The CI report names the runner CPU, OS, actual Chromium version and WebGL renderer; the mobile-width DPR3 run is **emulation**, not physical mobile hardware.

```js
import {chooseGlassQuality} from './quality-policy.mjs';
const selected = chooseGlassQuality(measuredRows, {forceSolid: userRequestsOpaque});
```

Supply only measurements for the matching workload and viewport/density. Each row has `mode`, `verified` (actual WebGL result or actual blur pixel attenuation, not just syntax), and `workloads.scroll|resize|interaction` with `update.p95` and `droppedRatio`. The selection uses p95 ≤16.7ms for every synchronous update workload and at most 10% estimated dropped frames, prefers measured optical tiers, then verified native blur, otherwise solid. User/system solid preference overrides all; unknown measurements also choose solid. If no tier meets the budget it explicitly reports failure instead of claiming solid guarantees 60Hz. Do not repeatedly switch tiers on one noisy sample; use the measured table as a conservative starting policy and profile the actual app/device.

`test_profile.cjs` records 8 post-warmup updates and 16 consecutive rAF intervals per workload (including deferred observer renders) and approximate missed 60Hz intervals, actual composited glyph cores, full and first/last-corner screenshots, and a stripe-detail probe with/without native blur. Synchronous update time includes actual canvas rendering/readback or native style/layout work; rAF intervals separately include scheduling, compositor effects and contention. Canvas and retained scene/map bytes are counted, WebGL texture bytes are an explicit lower-bound estimate (driver allocations are unknown), and JS heap is reported when supported. No frame timing or memory estimate is a physical-device guarantee.

### Compose a cohesive application (A22)
The [Tidelight journal](showcase.html) is an original composition, not a reconstruction of another interface. Use one owned optical plane for a group of media actions; use native DOM blur for actual selectable HTML and navigation; use an ordinary, opaque reading surface for body text. The compact navigation becomes a bottom toolbar rather than shrinking the desktop sidebar. Its three views share ordinary links and layout, with actual keyboard-operable controls and saved-study state persisted locally. The baseline uses the same scene and content with solid chrome. The clear media group keeps zero scatter and uses a coherent 65% dark tint for contrast headroom on small bright water glints; its transmission is intentionally lower than a generic clear surface. A conservative forced fallback uses solid chrome (`?fallback=1`); request the native blur diagnostic with `?fallback=blur` only after verifying rendered pixels on your deployment. CSS syntax support alone does not qualify blur; it is never refraction. `test_showcase.cjs` records matching screenshots and rim crops, measured text contrast and optical detail, plus native interaction and rAF cadence; software Chromium timings do not certify mobile hardware.

### Verify browser behavior, not browser names (A23)
Test the same owned scene and normal HTML on Chromium, Playwright WebKit and Firefox at actual screenshot DPR 1/2/3 and widths 390/620/960. Keep the solid baseline, CPU optical material, and native blur fallback at identical content/geometry. The matrix checks the pixel dimensions, glyph-core contrast, stripe transmission, native controls, pointer cancellation, saved and opaque preferences, cleanup and rAF timing. For blur, compare the actual filtered PNG with a second capture disabling only CSS backdrop filtering: syntax support is insufficient. Record measured versus syntax-only outcomes; Chromium’s previously qualified pixel behavior remains a hard gate. In every engine, independently verify the unqualified solid fallback at identical geometry, including its composited contrast, opacity, keyboard and rim capture. The opt-in diagnostic is deliberately not a promise of blur on every compositor. A small independent WebGL readback compares edge, corner and alpha against the CPU reference; absent or failed hardware is explicitly recorded and the resulting CPU bytes must be identical. See the separate matrix artifacts for engine/version, OS, UA, viewport, DPR and measurements.

Linux Playwright WebKit is not iOS Safari and a 390px viewport at DPR 3 is not a physical phone. Test a real iPhone through the same links if device access becomes available; until then the native DOM and opaque modes remain the supported conservative fallback and no mobile frame-rate or native renderer parity is claimed.

### Qualify the ordinary route and freeze visual evidence (A24)

Do not confuse an opt-in optical experiment with a fast default. Harbour and Light Chart use unconditional DOM solid surfaces on ordinary URLs, without mounting an optical canvas or backdrop blur; `?optical=1` or the explicit inspection link preserves the full-density CPU experiment. This applies at all sizes until a matching workload has been qualified; field notes retain the separate native DOM/scroll treatment. Compare ordinary 390px DPR3 URLs against their explicit optical captures in the same engine, assert no optical layer, actual glyph contrast, native keyboard focus, pointer cancellation, saved state and registration. Report synchronous update and rAF p95 separately; a solid fallback is not a guarantee of 60Hz, and the relative synchronous guard is intentionally tolerant of loaded CI runners.

The fixed accepted main reference is `A24-BASELINE.json` (original run 50546270719), independent of the historical `BASELINE.json`. Every engine checks all 22 initial state metric cases, including exact pixel/sample dimensions, group registration, mean/detail at the edge, center and corner, and contrast. Chromium additionally compares 8 half-CSS-resolution whole-screen overviews and 8 unscaled native group/rim crops from the actual accepted PNGs; two new ordinary DPR3 rims must match the accepted solid version. The native full PNGs are kept in the source/current CI artifacts, with SHA-256 provenance, and only the overview references are downsampled using BOX. A screenshot comparison never excuses a contrast or interaction failure. Browser version changes require review, not silent rebaselining. Existing registration, accessibility/status/focus, deterministic CPU goldens, profiles and parity tests remain required.
