# Interactive Maps for GTA 6

**English** · [Русский](README.ru.md) · [Español](README.es.md) · [中文](README.zh.md)

An unofficial fan map of Leonida for Grand Theft Auto VI: unique weapons, collectible cards, missables chapter by chapter, secrets and animals, with routes you can plan and tick off. Static site, no server, no build step.

> **Unofficial fan project.** Not affiliated with or endorsed by Rockstar Games or Take-Two Interactive. Grand Theft Auto and related names are trademarks of Take-Two Interactive. The map image belongs to Rockstar Games and is **not** part of this repository: the site loads full-resolution tiles of the official printable map from a separate repository ([WartBan/gta6-map-tiles](https://github.com/WartBan/gta6-map-tiles), taken down on the rights holder's request), falling back to Rockstar's own hosted preview, or your local copy.

## What it does

- **Layers:** unique weapons, missables (chapters 1–5), collectible cards, Kenton's treasures, cocaine flamingos, WAiNK scans, Ahol street art, hidden packages, collections (meditation, murals, watches, magazines, Wyman's cars…), secrets & easter eggs, animals, unique vehicles (rare spawns, themed sets, requests, rewards; whether each stays yours). Each layer has sub-filters by kind (card set, collection set, weapon type) and its own progress.
- **Chapters:** pick the chapter you are in. "Only what my chapter allows" hides the rest; spoiler mode blurs or hides markers from later chapters.
- **Point-of-no-return warnings:** the panel shows the chapter's lock mission and how many missables you have not collected yet; the *Missables* tab lists them with deadlines.
- **Marker passport:** sources with links, status (confirmed by two or more sources / one source / sources disagree / unconfirmed), chapter range, missable flag, how exact the position is, buttons *Collected*, *Found it here*, *Not here*, *+ To route*, and a field for exact in-game coordinates.
- **Routes:** recommended routes by chapter and county, plus your own. Order is computed with nearest neighbour + 2-opt + Or-opt from a start point you pick; reorder by hand; car / boat / helicopter (water crossings count when a local map is used).
- **Shareable state:** layers, chapter, language, open marker, route and view live in the URL.
- **Languages:** Russian, English, Spanish, Simplified Chinese (UI). Marker texts are English and Russian for now and fall back to English.
- **Offline / install:** works as a PWA from GitHub Pages; can also be installed as a Windows app through Claude with an overlay mode (always on top, opacity, click-through, hotkeys Alt+Shift+M / Alt+Shift+C).
- **Map labels in your language:** place names are drawn by the app over the map (official Rockstar names where they exist, English otherwise), covering the printed English label.
- **Your own full-resolution map:** in any browser pick the tiles folder made by `tools/make_tiles.py`; in the installed desktop app point it at a folder on disk once. Nothing is uploaded.

## Honest limits

- Positions are **approximate**. Guides describe places in words, so a marker sits in its named area (read from the official map) unless someone checked it in game. The passport says which.
- No marker data is copied from MapGenie, GTABase, GTABoss or any other map site. Facts come from public guides, retold in our own words, each with its source link. For categories with hundreds of spots (stunt jumps, flamingos, street art…) the app links to those maps with the right filter.

## Run locally

```bash
python -I tools/serve.py 8137
# open http://127.0.0.1:8137
```

### Full-resolution map (optional)

1. Download the official map yourself from <https://www.rockstargames.com/VI/media> → *Leonida Map & Cover Art Poster* → Download.
2. Unzip it and cut tiles: `python -I tools/make_tiles.py path/to/map.jpg` (add `--fit x0,y0,x1,y1` if your copy has a frame).
3. Tiles land in `map-local/`, which git ignores. The app picks them up automatically (see `config.js`, the one place that says where the map comes from).

## Performance

Markers are drawn on a canvas, clustered per zoom level, culled with a spatial grid; long lists are virtualized; layers and languages load on demand. Budget: p95 frame under 16.7 ms with 10,000 markers. `tools/perf.html#auto` measures it with synthetic markers. Last run (Chrome, laptop): 10,000 markers p95 **1.1 ms**, 20,000 markers p95 **1.4 ms**, index build ≈ 2 ms. Drawing time only; the base image is composited by the GPU.

## Data

`data/markers/*.json`, one file per layer; format in [data/SCHEMA.md](data/SCHEMA.md). Area anchors are in `data/areas.json`, chapters and their points of no return in `data/chapters.json`. If something is wrong, open an issue with the marker id and a source; the app's *More → My marker corrections* exports what you marked locally.

## Licence

Code: MIT ([LICENSE](LICENSE)). Our own marker texts: CC BY 4.0 ([DATA-LICENSE.md](DATA-LICENSE.md)). The map image, names and trademarks belong to their owners and are not licensed here.

The default base map is the in-game map: **GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org**, used unchanged from a copy in [WartBan/gta6-map-tiles](https://github.com/WartBan/gta6-map-tiles) (`gtadb/day/`). Rockstar's poster with district names stays available as the other base (settings → Base map).

Marker positions: most spots come from open data — **Map data from Open GTA 6 Map (fbritoferreira), CC BY 4.0** — https://github.com/fbritoferreira/gta6 (converted to game metres, matched to our items by name and area, and checked against our own readings of guide-video frames), and building-level spots from **GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org**. Each card links to the exact source entry. Russian place names are the ones the game shows on its own map (read off gameplay of the Russian version; `data/names-game.json`, with where each was read).

Built with Claude (Anthropic) as an experiment in what an AI assistant can make end to end.
