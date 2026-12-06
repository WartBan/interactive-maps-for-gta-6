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
- Never take coordinates or pin data from MapGenie, GTABase, GTABoss or any other map site. Facts in words only.
