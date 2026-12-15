# Porcelain glass

- `benchmark/index.html`: independent interactive HTML/CSS reconstruction, 768 × 1024, with fitted Gaussian-like gradients and a measured paper gradient.
- `reference/original.jpeg`: original benchmark (git blob 325760690b72e20ac0a4a2011208a2310eddc68f).
- `archive/`: earlier independent CSS and precision/calibrated versions, including reference-derived material/glyph layers. Never scored as reusable renderers.
- `theme/`: reusable normalized Gaussian pigment and glass surface tokens, independent of the benchmark layout.
- `tools/evaluate.py`: render and measure exact RGB agreement, <=1/<=5 tolerance, MAE, RMSE and SSIM.

Run: `pip install -r glass/requirements.txt && python -m playwright install chromium && python glass/tools/evaluate.py`.

The previous local CSS v2 measured about 87.46% SSIM. This is not exact pixel accuracy. The first benchmark CI establishes its own environment-specific baseline. No promise of exact recovery from a JPEG: compression, rasterization, unknown fonts and lighting may prevent exact equality without copying pixels. Keep improving the low-dimensional model, not the reference.

Reference pixels may be sampled offline to fit shared, interpretable parameters; no runtime reference reads, residual maps, embedded image data, position-specific pixel lookup tables or memorized glyph bitmaps in the scored renderer. Keep native controls and validate unseen layouts. Goal: exact match at native size, while remaining reusable.

## Reusable surface API

```html
<link rel="stylesheet" href="./theme/glass.css">
<article class="glass-surface" id="card" style="padding:24px">Your content</article>
<script type="module">
import {paint,mountGlassSurface} from './theme/glass.js';
const card=document.querySelector('#card');
paint(card);
const dispose=mountGlassSurface(card);
</script>
```

Use a normal positioned border-box surface, with caller-owned layout and content. `mountGlassSurface` inserts the five decorative layers, mounts the procedural profile, and returns an idempotent cleanup callback. Optional `paintControlOptics` applies the shared analytic control lighting. See `theme/demo.html` for responsive native content.

The self-contained benchmark bundles the canonical optical JavaScript and latest shared material CSS (selector aliases adapt the fixed benchmark layout). Edit `theme/glass.css` / `theme/glass.js`, then run `python glass/tools/sync_theme.py`; CI checks synchronization. Benchmark geometry, pigment locations, native label fits and some earlier CSS still remain benchmark-specific; its SSIM is not an independent arbitrary-layout theme score.
