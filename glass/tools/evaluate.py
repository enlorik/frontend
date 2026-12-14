"""Measure the independent renderer only, with the reference loaded after rendering."""
import argparse, hashlib, io, json, os, re
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from skimage.metrics import structural_similarity
ROOT = Path(__file__).resolve().parents[1]
def render(html):
    if re.search(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(', html, re.I):
        raise ValueError('Benchmark currently permits only CSS/HTML; no raster/URL surfaces')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'], **({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}))
        page = browser.new_page(viewport={'width':768,'height':1024},device_scale_factor=1)
        page.route('**/*', lambda route: route.abort())
        page.set_content(html.replace('new URLSearchParams(location.search)', "new URLSearchParams('capture=1&mode=css')"))
        page.evaluate('document.fonts.ready')
        page.evaluate('document.body.classList.add("capture")')
        screenshot = page.screenshot(animations='disabled')
        # Smoke-test native states after taking the baseline.
        page.locator('.seg2').click()
        assert page.locator('.seg2').get_attribute('aria-pressed') == 'true'
        page.locator('.sw1').click()
        assert page.locator('.sw1').get_attribute('aria-checked') == 'false'
        page.locator('.sw2').click()
        assert page.locator('.sw2').get_attribute('aria-checked') == 'false'
        page.locator('.opt2').click()
        assert page.locator('.opt2').get_attribute('aria-pressed') == 'true'
        page.locator('.tab3').click()
        assert 'tab-active' in page.locator('.tab3').get_attribute('class')
        page.locator('.slider-input').fill('25')
        assert abs(page.locator('.thumb').evaluate('(e) => parseFloat(e.style.left)') - 56) < 0.001
        for width in (375, 600, 1024):
            page.set_viewport_size({'width':width,'height':900})
            expected_width = min(width, 768)
            # set_viewport_size can return before the browser dispatches resize.
            page.wait_for_function(
                """expected => {
                    const frame = document.querySelector('#frame');
                    return frame && Math.abs(frame.getBoundingClientRect().width - expected) < 1;
                }""",
                arg=expected_width,
                timeout=3000,
            )
            box = page.locator('#frame').bounding_box()
            assert box is not None and abs(box['width'] - expected_width) < 1
            assert page.locator('.sw2').bounding_box()['x'] >= 0
        browser.close()
        return np.asarray(Image.open(io.BytesIO(screenshot)).convert('RGB'))
def metrics(ref, actual):
    if ref.shape != actual.shape: raise ValueError(f'Size mismatch: {ref.shape} vs {actual.shape}')
    d = np.abs(ref.astype(np.int16)-actual.astype(np.int16)); maximum=d.max(axis=2)
    return {'exact_pixels_percent':float(100*np.mean(maximum==0)), 'within_1_percent':float(100*np.mean(maximum<=1)), 'within_5_percent':float(100*np.mean(maximum<=5)), 'MAE':float(d.mean()), 'RMSE':float(np.sqrt(np.mean(d.astype(float)**2))), 'SSIM':float(structural_similarity(ref,actual,channel_axis=2,data_range=255)), 'pixels':int(maximum.size)}
def save_comparison(ref, base, actual, prev, current, destination):
    """Make a full-resolution comparison without altering any scored pixels."""
    if base.shape != ref.shape or actual.shape != ref.shape:
        raise ValueError(f'Comparison image shapes differ: {ref.shape}, {base.shape}, {actual.shape}')
    height, width = ref.shape[:2]
    gap, header = 12, 72
    sheet = Image.new('RGB', (3 * width + 4 * gap, height + header + gap), '#f4f1ed')
    draw = ImageDraw.Draw(sheet)
    title = ImageFont.load_default(size=20)
    detail = ImageFont.load_default(size=15)
    unchanged = np.array_equal(base, actual)
    panels = [
        ('Original photo', 'JPEG reference', ref),
        ('Before | base branch', f"{prev['exact_pixels_percent']:.2f}% exact", base),
        ('After | this PR', f"{current['exact_pixels_percent']:.2f}% exact"
         + (' | no visual change' if unchanged else ''), actual),
    ]
    for i, (label, note, pixels) in enumerate(panels):
        x = gap + i * (width + gap)
        draw.text((x, 13), label, font=title, fill='#242b28')
        draw.text((x, 41), note, font=detail, fill='#41534c')
        sheet.paste(Image.fromarray(pixels), (x, header))
    sheet.save(destination)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--html',type=Path,default=ROOT/'benchmark/index.html')
    parser.add_argument('--out',type=Path,default=ROOT/'results')
    parser.add_argument('--compare',type=Path)
    args=parser.parse_args()
    actual=render(args.html.read_text())
    raw=(ROOT/'reference/original.jpeg').read_bytes()
    blob=hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()
    if blob != '325760690b72e20ac0a4a2011208a2310eddc68f':
        raise ValueError(f'Immutable reference changed: {blob}')
    ref=np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'))
    m=metrics(ref,actual)
    # Fixed before tuning: first 80 rows are bare paper above all seven panels.
    paper_rows = slice(0, 80)
    paper_error = ref[paper_rows].astype(np.int16) - actual[paper_rows].astype(np.int16)
    m['top_paper_MAE'] = float(np.abs(paper_error).mean())
    args.out.mkdir(parents=True,exist_ok=True)
    Image.fromarray(actual).save(args.out/'render.png')
    Image.fromarray(np.minimum(np.abs(ref.astype(np.int16)-actual.astype(np.int16))*5,255).astype(np.uint8)).save(args.out/'diff.png')
    (args.out/'metrics.json').write_text(json.dumps(m,indent=2)+'\n');print(json.dumps(m,indent=2))
    summary='## Glass: independent renderer\n\n| Metric | Value |\n|---|---:|\n'+''.join(f'| {k} | {v:.5f} |\n' for k,v in m.items())
    summary+='\nExact pixel match is the 100% target; SSIM and tolerance are diagnostic, not equivalent.\n'
    failed=False
    if args.compare:
        prev=json.loads(args.compare.read_text())
        with Image.open(args.compare.with_name('render.png')) as base_image:
            base = np.asarray(base_image.convert('RGB'))
        save_comparison(ref, base, actual, prev, m, args.out/'comparison.png')
        summary+='\nVisual comparison: open the glass-accuracy artifact and view comparison.png.\n'
        summary+='\nSame-environment comparison with base branch:\n\n'+''.join(f'- {k}: {m[k]-prev[k]:+.5f}\n' for k in ('exact_pixels_percent','within_5_percent','MAE','SSIM','top_paper_MAE') if k in prev)
        failed=m['MAE']>prev['MAE']+0.02 or m['SSIM']<prev['SSIM']-0.0005 or m['within_5_percent']<prev['within_5_percent']-0.2 or m['exact_pixels_percent']<prev['exact_pixels_percent']-0.2
        if failed: summary+='\n**Regression guard failed.**\n'
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write(summary)
    if failed: raise SystemExit(1)
if __name__=='__main__':main()
