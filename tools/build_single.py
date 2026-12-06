"""Inline maps.js and game.js into one self-contained HTML file for offline play (no sign-in or leaderboards)."""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text()
# Sign-in and leaderboards need the hosted site, so the single file leaves out everything marked online.
html, n = re.subn(r'<!--online-->.*?<!--/online-->', '', html, flags=re.S)
assert n >= 2 and 'src="online.js"' not in html, 'expected the online script and download link to be marked'
for name in ('maps.js', 'game.js'):
    js = (root / name).read_text().replace('</script', '<\\/script')
    html = html.replace(f'<script src="{name}"></script>', f'<script>\n{js}\n</script>')
out = root / 'dist' / 'underline.html'
out.write_text(html)
print(out, len(html), 'bytes')
