// The one place to configure where the base map comes from.
// The map image is NOT part of this repository (see .gitignore and README).
//
// Positions in data/*.json are normalized [u, v] in the REFERENCE frame:
// the official Leonida map poster as Rockstar shows it on rockstargames.com/VI/media
// (2805 x 3840 preview). The poster matches the in-game map closely (coastlines agree to
// about 16 m), so the frame is tied to game coordinates in metres by one affine map, `world`.
// A tile set that states its own game coordinates (meta.json `world`) lines up by itself;
// any other copy of the poster is lined up with `fit`: the pixel box in that image where
// the reference frame's corners (0,0) and (1,1) fall.
export const CONFIG = {
  version: '0.4.0',
  map: {
    ref: { w: 2805, h: 3840 },
    // [u, v] -> game [x, y] in metres (x east, y north): x = a*u + b*v + c, y = d*u + e*v + f.
    // Fitted by matching the poster's coastline to the in-game map (tools/fit_poster.py).
    world: { uv: [15373.6, 2.6, -11299.9, 1.7, -21013.2, 11302.5] },
    // Metres per reference pixel (15.37 km / 2805 px)
    metersPerRef: 5.48,
    // Tried in order; the first one that loads is used. `base` groups them for the base-map switch.
    sources: [
      // The in-game map: GTA VI Map Tiles (CC BY 4.0) from https://map.gtadb.org,
      // a local copy for development, then the copy in our tiles repository
      { id: 'local-game', base: 'game', type: 'tiles', meta: 'map-local/gtadb/day/meta.json', palette: 'game' },
      { id: 'game', base: 'game', type: 'tiles', meta: 'https://wartban.github.io/gta6-map-tiles/gtadb/day/meta.json', palette: 'game' },
      // Tiles you cut yourself from the official printable map: tools/make_tiles.py
      { id: 'local-tiles', base: 'poster', type: 'tiles', meta: 'map-local/tiles/meta.json' },
      // A single local image (any size of the same map)
      { id: 'local-image', base: 'poster', type: 'image', url: 'map-local/leonida.jpg', fit: null },
      // The official printable map cut into tiles, hosted in its own repository so a takedown
      // touches only the image: https://github.com/WartBan/gta6-map-tiles
      { id: 'hosted-tiles', base: 'poster', type: 'tiles', meta: 'https://wartban.github.io/gta6-map-tiles/tiles/meta.json' },
      // Rockstar's own hosted preview (not copied: loaded straight from Rockstar)
      {
        id: 'rockstar',
        base: 'poster',
        type: 'image',
        url: 'https://www.rockstargames.com/VI/_next/static/media/Leonida_Map_Poster.08ir77j-.26ny.jpg?akim=1&imdensity=1&imwidth=3840',
        fit: null
      }
    ]
  },
  languages: ['ru', 'en', 'es', 'zh'],
  defaultLang: 'ru',
  chapters: [1, 2, 3, 4, 5],
  storageKey: 'im6.v1',
  // Performance budget (checked by tools/perf.html)
  budget: { markers: 10000, frameMsP95: 16.7, firstRenderMs: 1500 }
};
