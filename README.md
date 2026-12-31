# Drawbridges of the World

A map of drawbridges and other movable bridges. For each one it shows where it is, how it moves, whether it still opens for boats, and when it was built if that is known.

https://kevinkrzynowek.com/projects/drawbridges/

If a bridge is wrong or missing, open an issue here or use the report button on the map.

## Running it

There is nothing to install. Start a web server in this folder:

    python3 -m http.server

Then open http://localhost:8000.

## Data

The bridges are in the `data` folder:

- `bridges.json`: name, type, location and status of every bridge
- `facts.json`: waterway, year built, other names and details, in the same order
- `cards`: sources and photos
- `pages`: the web address of every bridge

You can also download the list as a CSV file from the dashboard on the map.

## Planned

- Google Street View inside the map

## Credits

The bridge list is by Kevin Krzynowek, built partly from [OpenStreetMap](https://www.openstreetmap.org/copyright), [Bridgehunter](https://www.bridgehunter.com/), [Brückenweb](https://www.brueckenweb.de/) and [Movable Bridges in the British Isles](https://movablebridges.org.uk/). It is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

- Street map: OpenFreeMap, OpenMapTiles, OpenStreetMap contributors
- Map software: MapLibre GL JS
- Photos: Wikimedia Commons and Panoramax, credited on each photo
- Aerial photos: the mapping agencies named under each one
- Font: Archivo (SIL Open Font License)
- Icons: Lucide (ISC License)
