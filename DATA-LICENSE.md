# Data licence

The marker texts in `data/` (titles, descriptions, notes) are our own words and are licensed under
[Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).

They retell facts about the game reported by public guides; every item lists its sources, and credit for
those findings goes to them. Approximate area anchors in `data/areas.json` were read by eye from the
official Leonida map published by Rockstar Games; the map itself is not included or licensed here.
Game names and trademarks belong to Rockstar Games / Take-Two Interactive.

`data/positions.json` (marker spots) adapts third-party open data, also under CC BY 4.0:
- **Map data from Open GTA 6 Map (fbritoferreira), CC BY 4.0** — https://github.com/fbritoferreira/gta6.
  Changes: their map units converted to game metres (gx = x*32 - 16384, gy = 16384 - y*32) and matched to our items.
- **GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org** (rolux/gtadb.org), for spots placed on a named building.
Each spot keeps a link to its source entry (`src`, `from`). Spots marked `quality: shot` were read by us off guide-video frames.
