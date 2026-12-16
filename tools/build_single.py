"""Inline maps.js and game.js into one self-contained HTML file for offline play (no sign-in, leaderboards or city editor)."""
import pathlib, re
from urllib.parse import quote
root = pathlib.Path(__file__).resolve().parent.parent
# The page asks for each script by a name carrying a hash of its contents (game.js?v=1a2b3c4d), so a browser
# that cached an older copy fetches the new one as soon as the page changes, instead of up to ten minutes later.
import hashlib
page = (root / 'index.html').read_text()
for name in ('maps.js', 'game.js', 'editor.js', 'online.js'):
    v = hashlib.sha256((root / name).read_bytes()).hexdigest()[:8]
    page, n = re.subn(r'src="' + re.escape(name) + r'(\?v=[0-9a-f]+)?"', f'src="{name}?v={v}"', page)
    assert n == 1, name
(root / 'index.html').write_text(page)
html = page
# Sign-in and leaderboards need the hosted site, so the single file leaves out everything marked online.
html, n = re.subn(r'<!--online-->.*?<!--/online-->', '', html, flags=re.S)
assert n >= 2 and 'src="online.js' not in html and 'src="editor.js' not in html, 'expected the online scripts and the PNG icons to be marked'
# The tab icon travels inside the file.
svg = (root / 'favicon.svg').read_text().strip()
assert 'href="favicon.svg"' in html
html = html.replace('href="favicon.svg"', 'href="data:image/svg+xml,' + quote(svg, safe=' =:/') + '"')
for name in ('maps.js', 'game.js'):
    js = (root / name).read_text().replace('</script', '<\\/script')
    html, n = re.subn(r'<script src="' + re.escape(name) + r'(\?v=[0-9a-f]+)?"></script>', lambda _: f'<script>\n{js}\n</script>', html)
    assert n == 1, name
out = root / 'dist' / 'underline.html'
out.write_text(html)
print(out, len(html), 'bytes')
