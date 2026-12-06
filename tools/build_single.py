"""Inline maps.js and game.js into one self-contained HTML file for offline play."""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text()
for name in ('maps.js', 'game.js'):
    js = (root / name).read_text().replace('</script', '<\\/script')
    html = html.replace(f'<script src="{name}"></script>', f'<script>\n{js}\n</script>')
out = root / 'dist' / 'underline.html'
out.write_text(html)
print(out, len(html), 'bytes')
