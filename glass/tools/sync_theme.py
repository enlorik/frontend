"""Synchronize self-contained benchmark material blocks from the reusable theme.

The benchmark keeps its own layout and fitted typography; the optical JS and
selected material CSS have a single editable source in theme/. No network or
reference image is needed to bundle them.
"""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS_START, CSS_END = '/* BEGIN SHARED MATERIAL */', '/* END SHARED MATERIAL */'
JS_START, JS_END = '// BEGIN SHARED OPTICS', '// END SHARED OPTICS'
ALIASES = [
    ('.glass-surface.glass-rose-mint', '.panel.p4'),
    ('.glass-surface.glass-rose', '.panel.p7'),
    ('.glass-surface', '.panel'),
    ('.glass-segment-mint', '.seg .selected'),
    ('.glass-knob.glass-slider-thumb', '.thumb'),
    ('.glass-joint-recessed', '.d1'),
    ('.glass-track .glass-slider-thumb', '.track .thumb'),
]

def extract(text, start, end):
    if text.count(start) != 1 or text.count(end) != 1:
        raise ValueError(f'Expected exactly one {start} and {end}')
    before, tail = text.split(start)
    body, after = tail.split(end)
    return before, body.strip(), after

def replace_block(text, start, end, body):
    before, _, after = extract(text, start, end)
    return before + start + '\n' + body.strip() + '\n' + end + after

def synchronize(html, css, js):
    _, material, _ = extract(css, CSS_START, CSS_END)
    for old, new in ALIASES:
        material = material.replace(old, new)
    anchor = '/** Procedural bevel profile.'
    if js.count(anchor) != 1:
        raise ValueError('Missing unique optical module anchor')
    optics = re.sub(r'^export ', '', js[js.index(anchor):], flags=re.M).strip()
    if re.search(r'data:image|<\s*(img|canvas|svg)\b|\burl\s*\(', material + optics, re.I):
        raise ValueError('Shared material violates independent renderer source guard')
    html = replace_block(html, CSS_START, CSS_END, material)
    return replace_block(html, JS_START, JS_END, optics)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    path = ROOT/'benchmark/index.html'
    current = path.read_text()
    expected = synchronize(current, (ROOT/'theme/glass.css').read_text(), (ROOT/'theme/glass.js').read_text())
    if args.check:
        if current != expected:
            raise SystemExit('Shared material drift: run python glass/tools/sync_theme.py')
        print('Benchmark material and optical renderer match the reusable theme.')
    else:
        path.write_text(expected)
        print('Synchronized benchmark material and optics from theme.')

if __name__ == '__main__':
    main()
