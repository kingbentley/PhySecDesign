// What of one Leaflet tile layer is in sight and has come or is missing (version 6 story 2.7, part 3; E07-REQ-51, 52).
// `tell({ inSight, come, missing })` is called after a picture is asked for, comes or fails, and after the map moves.
// Leaflet asks for a picture that failed no second time while it stays on the map, so those in sight are asked for again
// when the person moves or zooms the map: without that a provider that is back would stay missing where one looks.

const keyOf = ({ x, y, z }) => `${z}:${x}:${y}`;

export function watchTiles(map, layer, { maxNativeZoom, tell }) {
  const tiles = new Map();
  let timer = 0;
  let hasMoved = false;

  /** The keys of the pictures that the map in sight is made of, and whether each is north of the world's edge. */
  function keysInSight() {
    const zoom = Math.min(Math.round(map.getZoom()), maxNativeZoom);
    const size = layer.getTileSize();
    // As Leaflet itself works out which pictures to ask for (GridLayer's `_getTiledPixelBounds`): a picture counted here
    // and never asked for would keep the line from ever going.
    const half = map.getSize().divideBy(2 * map.getZoomScale(map.getZoom(), zoom));
    const centre = map.project(map.getCenter(), zoom).floor();
    const first = centre.subtract(half).unscaleBy(size).floor();
    const last = centre.add(half).unscaleBy(size).ceil().subtract([1, 1]);
    const keys = [];
    for (let x = first.x; x <= last.x; x += 1) for (let y = Math.max(0, first.y); y <= Math.min(2 ** zoom - 1, last.y); y += 1) keys.push(keyOf({ x, y, z: zoom }));
    return keys;
  }

  function count() {
    const keys = keysInSight();
    const states = keys.map((key) => tiles.get(key)?.state);
    tell({ inSight: keys.length, come: states.filter((state) => state === 'come').length, missing: states.filter((state) => state === 'missing').length });
  }
  // After Leaflet has done all that it does for one event: it asks for several pictures in one turn.
  const soon = () => { window.clearTimeout(timer); timer = window.setTimeout(count); };

  const put = (state) => ({ coords, tile }) => { tiles.set(keyOf(coords), { state, tile }); soon(); };
  const gone = ({ coords }) => { tiles.delete(keyOf(coords)); soon(); };
  const heard = {
    tileloadstart: ({ coords, tile }) => { tiles.set(keyOf(coords), { state: 'asked', tile }); soon(); },
    // `tileerror` gives the element as `tile`, and so does `tileload`.
    tileload: put('come'),
    tileerror: put('missing'),
    tileunload: gone,
    tileabort: gone,
  };
  layer.on(heard);

  const movestart = () => { hasMoved = true; };
  const moveend = () => {
    if (hasMoved) {
      hasMoved = false;
      for (const key of keysInSight()) {
        const entry = tiles.get(key);
        if (entry?.state !== 'missing') continue;
        entry.state = 'asked';
        // The same address set again: the element asks for it anew.
        entry.tile.src = entry.tile.src;
      }
    }
    soon();
  };
  map.on('movestart', movestart);
  map.on('moveend', moveend);
  soon();

  return () => {
    window.clearTimeout(timer);
    layer.off(heard);
    map.off('movestart', movestart);
    map.off('moveend', moveend);
  };
}
