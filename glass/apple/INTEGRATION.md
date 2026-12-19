# Reuse the optical glass material

This is an original web design system with an independently derived screen-space lens. It is not Apple's renderer, an Apple interface, or the porcelain photographic benchmark. The [engineering tutorial](GUIDE.md) explains the math and [issue #47](https://github.com/enlorik/frontend/issues/47) records verification and remaining limitations.

## Choose a starting point

Serve the repository root over HTTP (ES modules are not intended to be loaded from `file://`):

```sh
python -m http.server 8000
```

Open the matching path at `http://localhost:8000/glass/apple/`. These are repository-relative demo links, not a claim that a public deployment is configured.

| Try | What it demonstrates |
| --- | --- |
| [Tidelight Harbour](showcase.html?scene=media), [Field notes](showcase.html?scene=notes), [Light chart](showcase.html?scene=stripes) | Original application layout, ordinary content, safe chrome, real navigation and preferences |
| [Harbour optical](showcase.html?scene=media&optical=1), [Chart optical](showcase.html?scene=stripes&optical=1) | Deliberate full-density CPU refraction inspection; not the ordinary performance policy |
| [Material](material.html), [WebGL opt-in](material.html?backend=webgl2) | Shared geometry, bend, rim, touch light, expansion; reference vs GPU experiment |
| [Appearance](appearance.html), [Media](media.html), [Contrast](accessibility.html) | Adaptive regular, clear-media groups, post-composition legibility and system preferences |
| [DOM blur](backdrop.html), [SVG displacement](svg.html), [Registration](registration.html) | Actual backdrop root behavior, controlled-source displacement and fractional DPR/scroll registration |
| [Scroll chrome](scroll-chrome.html), [Native controls](native-controls.html), [Motion](motion.html) | Native text and controls, sticky header fades, bounded opt-in motion |
| [Cache](cache.html), [Performance](profile.html?count=12&mode=webgl) | Invalidation, exact reuse, 1/4/12-lens workload selection |

Copy the modules and CSS from `glass/apple/` together, preserving their relative imports. The package is private: no npm publication or stable third-party versioning is claimed.

## 1. Native DOM — safe default

Use one plane around a group of live controls. The following file can live in `glass/apple/` or an equivalent directory with the library files. The label is ordinary HTML and selecting text does not duplicate or capture the page. A solid surface is the initial policy; only set `qualifiedBlur: true` after measuring actual backdrop pixels on the target deployment.

```html
<link rel="stylesheet" href="./geometry.css">
<link rel="stylesheet" href="./backdrop.css">
<nav id="toolbar" aria-label="Sections">
  <div data-glass data-lens="regular" data-dom-glass
       data-dom-appearance="light" data-radius="capsule">
    <a href="#overview">Overview</a>
    <a href="#details">Details</a>
  </div>
</nav>
<main>
  <h2 id="overview">Overview</h2>
  <p>Ordinary readable, selectable content.</p>
  <h2 id="details">Details</h2>
</main>
<script type="module">
import {mountGlassGeometry} from './geometry.mjs';
import {mountGlassBackdrop} from './backdrop.mjs';
import {mountGlassInteraction} from './interaction.mjs';

export function mountDomChrome(root, {qualifiedBlur = false} = {}) {
  const geometry = mountGlassGeometry(root);
  const backdrop = mountGlassBackdrop(root, geometry, {
    allowBackdrop: qualifiedBlur
  });
  const interaction = mountGlassInteraction(root, backdrop);
  return {
    setSolid: value => backdrop.setOpaquePreference(value),
    dispose() {
      interaction.dispose();
      backdrop.dispose();
      geometry.dispose();
    }
  };
}

const chrome = mountDomChrome(document.querySelector('#toolbar'));
// Call chrome.setSolid(true) from your persisted preference.
// On framework view removal: chrome.dispose().
</script>
```

Use `data-dom-appearance="dark"` for dark chrome and set page typography, layout, spacing and hit areas in your own styles. Don't put the toolbar inside an opacity/filter/mask/backdrop-filter ancestor when it must sample content outside that ancestor. Never attach both the native DOM and optical mounts to the same material element. CSS blur softens what is already painted; it cannot bend a stripe, capture arbitrary DOM, or guarantee a particular look across engines.

## 2. Owned scene — opt-in optical lens

Use this route only when your application paints the source canvas and has qualified the intended density/workload. The scene canvas is decorative; the text and action stay native. In an unqualified production path, keep your ordinary scene and use the DOM solid example above instead.

```html
<link rel="stylesheet" href="./geometry.css">
<link rel="stylesheet" href="./material.css">
<style>
.stage { position: relative; isolation: isolate; min-height: 240px; padding: 24px; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1; }
.stage [data-glass] { background: transparent; border-color: transparent; }
.ag-optical-layer { position: absolute; z-index: -1; pointer-events: none; }
</style>
<div id="stage" class="stage">
  <canvas class="scene" aria-hidden="true"></canvas>
  <button data-glass data-lens="regular" data-radius="capsule" type="button" id="toggle">
    Reverse stripes
  </button>
</div>
<script type="module">
import {createMaterial} from './presets.mjs';
import {mountGlassGeometry} from './geometry.mjs';
import {mountGlassOptics, createCachedCpuBackend} from './optics.mjs';
import {mountGlassInteraction} from './interaction.mjs';

const stage = document.querySelector('#stage');
const scene = stage.querySelector('.scene');
const button = stage.querySelector('#toggle');
let reversed = false;

const quiet = createMaterial('regular', {
  radius: 22, rimThickness: 1.5, depth: .8, ior: 1.4,
  tintLight: [245, 249, 253], tintDark: [18, 27, 42],
  tintOpacity: .26, scatter: .8, reflection: .8, elevation: .8
});
const geometry = mountGlassGeometry(stage, {materialFor: () => quiet});
const backend = createCachedCpuBackend({maxBytes: 8 * 1024 * 1024});
const optics = mountGlassOptics(stage, scene, geometry, {
  backend, cacheScene: true,
  paintScene(ctx, width, height) {
    ctx.fillStyle = reversed ? '#153647' : '#dbe9df';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = reversed ? '#dbe9df' : '#153647';
    for (let x = 0; x < width; x += 24) ctx.fillRect(x, 0, 8, height);
  }
});
const feedback = mountGlassInteraction(stage, optics);
function toggle() {
  reversed = !reversed;
  button.setAttribute('aria-pressed', String(reversed));
  optics.invalidateScene();
}
button.setAttribute('aria-pressed', 'false');
button.addEventListener('click', toggle);

// Call optics.invalidateGeometry() when an external layout moves the lens.
// Call optics.setOpaquePreference(true) for a manual solid preference.
// On view removal:
function dispose() {
  button.removeEventListener('click', toggle);
  feedback.dispose();
  optics.dispose();
  backend.dispose();
  geometry.dispose();
}
</script>
```

The mount owns canvas resolution, lens bitmaps and observers; your app owns the source contents and the CSS layout. Use untransformed, borderless/padding-free scene canvas coordinates. Do not copy pixels from uncontrolled DOM, cross-origin resources or proprietary screenshots. Leave native focus indicators visible. When using a stateful WebGL backend, replace the cache construction with `createWebGLSceneBackend()` from `webgl-renderer.mjs`, inspect `getStatus()`, and dispose it after the optical mount. CPU fallback is deterministic, not necessarily fast; choose solid instead for unqualified interactive workloads.

## 3. Material recipes, not per-element outline tricks

```js
import {createMaterial} from './presets.mjs';

const compact = createMaterial('regular', {
  radius: 18, rimThickness: 1.25, depth: .7, ior: 1.4,
  scatter: .8, tintOpacity: .27, reflection: .7, elevation: .65
});
const clearMedia = createMaterial('clear', {
  appearancePolicy: 'media', tintOpacity: .65,
  tintLight: [18, 27, 42], tintDark: [18, 27, 42],
  inkLight: [255, 255, 255], inkDark: [255, 255, 255]
});
const opaque = createMaterial('opaque', {
  tintLight: [245, 249, 253], tintDark: [18, 27, 42]
});
```

| Knob | Intuition | Guardrail |
| --- | --- | --- |
| radius & rimThickness | one silhouette and analytic band, concentric inner geometry | CSS pixel units; radius clamps to half short side |
| depth & ior | increase optical bevel and bend | too much tears stripes; verify neutral center and corners |
| scatter | softens transmitted detail | clear default is zero; regular is better for ordinary controls |
| tintOpacity & palette | legibility, not fake white outline | validated light/dark ink endpoints ≥4.6:1, still measure actual composite ≥4.5:1 |
| light, reflection, elevation | single directional rim and shadow | avoid a glowing double outline; use the same geometry |
| appearancePolicy | regular adaptive hysteresis or clear fixed media ink | media policy only on clear; use one material family per group |

Recipes are immutable and validated. Pass a single recipe or resolver through `mountGlassGeometry`; `data-radius` / `data-rim` can override geometry defaults. For more than one media action use the group API in [Media](media.html) and the [guide](GUIDE.md#3-treat-the-environment-as-an-input), not independent lenses under each button. The showcase's stronger clear tint is a measured contrast tradeoff, not universal media styling.

## Feature and fallback matrix

| Capability | Verified scope | Conservative fallback / constraint |
| --- | --- | --- |
| Geometry / concentric corners | rounded rectangle/capsule/circle, fractional CSS dimensions, dynamic insert/remove, one rim | G1 tangent continuity, not G2 curvature; arbitrary transforms outside registration contract |
| CPU refraction | owned scene; regular, clear, opaque; DPR1–3, adaptive tint, smooth normals | explicit optical mode, no automatic DOM/video capture |
| Cached CPU | bounded exact ray maps and scene readback/bitmap reuse | explicit source invalidation; no automatic capture of changed callbacks |
| WebGL2 | same lens parameters, parity, context-loss/unsupported fallback | opt-in; actual backend status, synchronous upload/readback; Firefox environment used CPU |
| Native DOM blur | actual filtered stripe detail measured in CI Chromium | WebKit/Firefox headless tests did not attenuate stripe fixture; use solid unless deployment pixels qualify |
| SVG displacement | controlled source group, pixel oracle and neutral guard | opt-in; Firefox tested below displacement gate; disabled/undistorted fallback |
| Clear media | fixed white ink, coherent tint, selective accent group | dark tint may substantially reduce transmission; opaque if contrast fails |
| Adaptive regular | local luminance/variance, compact hysteresis, stable large palette | explicit reset on intentional theme change; fully tinted endpoint is not complete WCAG proof |
| Navigation/scroll/focus | native controls/anchors, text selection, sticky header/fade, responsive layout | ordinary content, solid preference suppresses fades; no nested optical plane per row |
| Motion | bounded spring and explicit WebGL trial | snap for reduced motion or CPU fallback; no universal animation-rate promise |
| Accessibility | measured glyph core contrast, forced colors, reduced transparency/motion, pointer cancellation, native keyboard | manual solid setting even where OS query unavailable; review your own labels/controls |
| Performance | named 1/4/12-lens workloads, frame/update p50/p95, drops, retained resources | `chooseGlassQuality` requires measured verification; unknown/unqualified workload selects solid |
| Browser matrix | Linux Playwright Chromium, WebKit and Firefox at 390/620/960 and DPR1–3 | actual native blur and WebGL status reported; WebKit emulation is **not** iOS Safari or a physical phone |

## Qualification and change history

- A01–A08: public research, geometry, immutable recipes, smooth ray profile, directional single rim; historical CPU golden hashes and baseline preserved.
- A09–A14: DPR registration, adaptive/clear appearance, composited contrast, backend seam and real DOM fallback.
- A15–A21: independently measured SVG/WebGL experiments, native scroll/control/motion, cache and workload matrix; high-density CPU cost is real.
- A22–A23: original Tidelight journal and actual three-engine density test; solid fallback when blur cannot be established.
- A24: fixed accepted before/after metrics and screenshot reference, ordinary-route solid policy, separate optical and native diagnostic modes.
- A25: integration examples and the feature/limitation matrix; final completion evidence belongs to issue #47.

Known limits: no physical iPhone/iPad Android GPU verification; no production 60Hz certification; no arbitrary DOM capture, cross-origin video renderer or native Apple parity; no published npm package; no curvature-continuous superellipse; no proof that other backgrounds, fonts or custom labels satisfy contrast. Full-density CPU can miss the frame target even with caching, and a fallback may not meet 60Hz either. CSS filter support must be established by rendered pixels. Actual contrast and meaningful focus/state cues depend on the application.

Run the matrix and compare the fixed reference before adopting changes (from repository root):

```sh
npm install --prefix glass/apple --package-lock=false
npx --prefix glass/apple playwright install chromium firefox webkit
python -m pip install Pillow==11.3.0
GLASS_MATRIX_ENGINE=chromium node glass/apple/test_showcase.cjs
python glass/apple/test_regression.py --engine chromium
# Repeat both commands with firefox and webkit.
```

For renderer contracts, equations and individual fixtures see [GUIDE.md](GUIDE.md). Do not regenerate the frozen [A04](BASELINE.json) or [A24](A24-BASELINE.json) references to conceal a failure; publish actual matching viewport/DPR whole/rim evidence, environment, measured transmission and contrast, state/focus and performance. If your deployment cannot be qualified, use solid native chrome.
