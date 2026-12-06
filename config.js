// The one place to configure where the base map comes from.
// The map image is NOT part of this repository (see .gitignore and README).
//
// Positions in data/*.json are normalized [u, v] in the REFERENCE frame:
// the official Leonida map poster as Rockstar shows it on rockstargames.com/VI/media
// (2805 x 3840 preview). A different copy of the same map (the printable
// full-resolution file, your own tiles) is lined up with `fit`: the pixel box in
// that image where the reference frame's corners (0,0) and (1,1) fall.
export const CONFIG = {
  version: '0.3.0',
  map: {
    ref: { w: 2805, h: 3840 },
    // About how many metres one reference pixel covers on the poster (map ~10.9 x 16 km per PowerPyx).
    // A base with real geometry (the in-game map) sets its own metersPerRef and colour palette.
    metersPerRef: 5.2,
    // Tried in order; the first one that loads is used.
    sources: [
      // Tiles you cut yourself from the official printable map: tools/make_tiles.py
      { id: 'local-tiles', type: 'tiles', meta: 'map-local/tiles/meta.json' },
      // A single local image (any size of the same map)
      { id: 'local-image', type: 'image', url: 'map-local/leonida.jpg', fit: null },
      // The official printable map cut into tiles, hosted in its own repository so a takedown
      // touches only the image: https://github.com/WartBan/gta6-map-tiles
      { id: 'hosted-tiles', type: 'tiles', meta: 'https://wartban.github.io/gta6-map-tiles/tiles/meta.json' },
      // Rockstar's own hosted preview (not copied: loaded straight from Rockstar)
      {
        id: 'rockstar',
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
