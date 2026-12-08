# Marker data schema (v1)

Each layer is one file `data/markers/<layer>.json`:

```json
{ "layer": "unique-weapons", "version": 1, "items": [ ITEM, ... ] }
```

ITEM:

```json
{
  "id": "uw-donnies-hl-38",
  "layer": "unique-weapons",
  "county": "mariana",
  "area": "key-lento",
  "pos": null,
  "posQuality": "area",
  "game": null,
  "chapter": { "from": 1, "to": 1 },
  "missable": true,
  "status": "confirmed",
  "char": null,
  "kind": "pistol",
  "text": {
    "en": { "title": "Donnie's H&L .38", "where": "Trunk of Donnie's red car at his trailer", "how": "During Don Gone, open the trunk before the car is destroyed", "note": "" },
    "ru": { "title": "Donnie's H&L .38", "where": "Багажник красной машины Донни у трейлера", "how": "В миссии Don Gone открыть багажник до уничтожения машины", "note": "" }
  },
  "src": [ { "name": "Screen Rant", "url": "https://..." } ]
}
```

Rules
- `id`: stable, lowercase kebab-case, prefixed by layer (uw-, card-, mis-, sec-, ani-, col-).
- `county`: one of mariana, vice-dale, kelly, leonard, lummox, unknown. `area`: kebab-case of the most specific named place the sources give (key-lento, permit-keys, hamlet, port-gellhorn, vice-beach, ...), or "unknown".
- `pos`: normalized [x, y] on the base map (0..1, origin top-left). Leave `null` unless placed by a maintainer; the app then places the marker near the area anchor and labels it "approximate".
- `posQuality`: "area" (district-level only), "approx" (spot described in words), "exact" (checked in game).
- `game`: exact in-game coordinates {x, y, z} if a player ever records them, else null.
- `chapter.from`: first chapter it can be obtained (null if unknown). `chapter.to`: last chapter it can be obtained, or null if it stays available to the end / after the story.
- `missable`: true only if a source says it is lost after some point.
- `status`: confirmed = at least two independent sources agree; single = one source; disputed = sources disagree (explain in note); unconfirmed = mentioned without a usable location.
- `char`: "jason" or "lucia" if only one character can get it, else null.
- `text`: write in your own words. Never copy sentences from a guide. Short: title, where (location), how (what to do), note (conflicts, conditions).
- `src`: every source you used for this item, with the exact page URL.
- Never take coordinates or pin data from proprietary map sites (MapGenie, GTABase, GTABoss and the like): facts from them in words only.
  The one exception is openly licensed data, used with credit: Open GTA 6 Map and GTADB landmarks, both CC BY 4.0 (see DATA-LICENSE.md).

## Other data files

- `positions.json` — spots per item id: `pos` ([u, v] in the reference frame), `world` (game metres, x east, y north),
  `quality` (`data`: open data, Open GTA 6 Map, CC BY 4.0; `landmark`: on the building the text names, GTADB landmarks,
  CC BY 4.0; `shot`: read by us off a guide-video frame; `approx`: placed by hand from the guides' words), `basis`
  (per language), `src` (the spot's own source, shown first on the card), `from` (source entry id).
- `names-game.json` — place names exactly as the game prints them on its map, per language, with where each was read
  (`seen`; `shown` keeps the game's capitals). `names-ours.json` — our Russian rendering in the game's style for places
  whose game name has not been read yet. `tools/build_areas.py` builds `areas.json` from both (`nameFrom: game | ours`).
- `markers/vehicles.json` — the "Unique vehicles" layer. Items as in the other layers, plus `set` (themed set name) and
  `vehicle`: `class` (car | bike | boat | plane | heli | other), `keep` (lost-ch1 | register-moses | kept |
  lost-after-mission | stays = cannot be registered | unknown) and `keepNote` per language; the card turns `keep` into
  "will it stay yours" for the chosen chapter (Chapter 1: lost at the switch; later: register with Moses or at a
  Pay 'n' Spray). `refs`: `{item, layer, kind, vehicle?}` — an item of another layer that this layer shows too, with
  its own sub-filter kind, never as a second point.
- `positions.json` `pending` — item ids whose exact spot is found but still being checked; their cards say so.
- `missions.json` — story mission titles as the game shows them per language (`ruStatus: official` = read in the game,
  `likely` = read in the game and matched to the mission by its content, `guides` = not read by us, but given alike by at
  least two independent Russian guide sites checked against the titles we did read), with `seen` and, for `guides`, `src`.
