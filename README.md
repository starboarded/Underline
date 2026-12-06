# Underline

A calm transit-drawing game on real city maps: draw lines between stations, run trains, and keep every station moving one week at a time.

**Play:** https://starboarded.github.io/Underline/

- Eight cities with real coastlines and rivers (GSHHG coastlines, WDBII rivers, via basemap-data-hires).
- Standard mode ends when a station stays overcrowded too long; relaxed mode never ends.
- Progress saves in the browser as you play.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page: styles, menu and HUD markup. |
| `game.js` | The game. |
| `maps.js` | City water maps. |
| `dist/underline.html` | Single-file build for offline play. |
| `tools/build_single.py` | Rebuilds `dist/underline.html` from the files above. |

After changing `index.html`, `game.js` or `maps.js`, run:

```bash
python3 tools/build_single.py
```

GitHub Pages serves the repository root of `main` as is; there is no build step on the server.
