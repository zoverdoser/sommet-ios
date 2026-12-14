export const ROUTE_CONTOUR_LAYER_SCRIPT = `
const elevationTileSize = 256;
const elevationTiles = new Map();

function getElevationTile(z, x, y) {
  const worldSize = 2 ** z;
  if (y >= worldSize) return Promise.resolve(null);
  const key = [z, x % worldSize, y].join('/');
  const cached = elevationTiles.get(key);
  if (cached) return cached;

  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = elevationTileSize;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, elevationTileSize, elevationTileSize);
        const heights = new Float32Array(elevationTileSize ** 2);
        for (let i = 0; i < heights.length; i++) {
          const p = i * 4;
          heights[i] = data[p] * 256 + data[p + 1] + data[p + 2] / 256 - 32768;
        }
        resolve(heights);
      } catch (error) { reject(error); }
    };
    image.onerror = reject;
    image.src = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + key + '.png';
  }).catch(() => {
    if (elevationTiles.get(key) === promise) elevationTiles.delete(key);
    return null;
  });
  elevationTiles.set(key, promise);
  if (elevationTiles.size > 64) elevationTiles.delete(elevationTiles.keys().next().value);
  return promise;
}

async function contourSamples(coords, cells) {
  const { x, y, z } = coords;
  const dataZoom = Math.min(z, 15);
  const scale = 2 ** (z - dataZoom);
  const dataX = Math.floor(x / scale), dataY = Math.floor(y / scale);
  const size = elevationTileSize / scale;
  const offsetX = (x % scale) * size, offsetY = (y % scale) * size;
  const east = offsetX + size > elevationTileSize - 1;
  const south = offsetY + size > elevationTileSize - 1;
  // Share the next tile's edge samples so lines match across canvas tiles.
  const tiles = await Promise.all([
    getElevationTile(dataZoom, dataX, dataY),
    east ? getElevationTile(dataZoom, dataX + 1, dataY) : null,
    south ? getElevationTile(dataZoom, dataX, dataY + 1) : null,
    east && south ? getElevationTile(dataZoom, dataX + 1, dataY + 1) : null,
  ]);
  if (!tiles[0]) return null;
  function heightAt(x, y) {
    const tile = tiles[2 * Number(y === elevationTileSize) + Number(x === elevationTileSize)];
    return tile ? tile[(y % elevationTileSize) * elevationTileSize + (x % elevationTileSize)] : NaN;
  }

  const stride = cells + 1;
  const samples = new Float32Array(stride ** 2);
  for (let row = 0; row <= cells; row++) {
    for (let col = 0; col <= cells; col++) {
      const px = offsetX + col * size / cells, py = offsetY + row * size / cells;
      const x0 = Math.floor(px), x1 = Math.ceil(px);
      const y0 = Math.floor(py), y1 = Math.ceil(py);
      const top = heightAt(x0, y0) * (1 - (px - x0)) + heightAt(x1, y0) * (px - x0);
      const bottom = heightAt(x0, y1) * (1 - (px - x0)) + heightAt(x1, y1) * (px - x0);
      samples[row * stride + col] = top * (1 - (py - y0)) + bottom * (py - y0);
    }
  }
  return samples;
}

function drawElevationContours(canvas, samples, cells, interval) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.height = elevationTileSize * pixelRatio;
  const context = canvas.getContext('2d');
  context.scale(pixelRatio, pixelRatio);
  const regular = new Path2D(), major = new Path2D();
  const step = elevationTileSize / cells;
  const stride = cells + 1;
  const cornerX = [0, 1, 1, 0], cornerY = [0, 0, 1, 1];

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const i = row * stride + col;
      const heights = [samples[i], samples[i + 1], samples[i + stride + 1], samples[i + stride]];
      const min = Math.min(...heights), max = Math.max(...heights);
      // Omit bathymetry. The layer depicts land contours above sea level.
      const first = Math.max(1, Math.floor(min / interval) + 1);
      for (let band = first; band * interval <= max; band++) {
        const level = band * interval;
        const edges = [];
        for (let a = 0; a < 4; a++) {
          const b = (a + 1) % 4;
          if ((heights[a] < level) === (heights[b] < level)) continue;
          const fraction = (level - heights[a]) / (heights[b] - heights[a]);
          edges.push([
            (col + cornerX[a] + fraction * (cornerX[b] - cornerX[a])) * step,
            (row + cornerY[a] + fraction * (cornerY[b] - cornerY[a])) * step,
          ]);
        }
        const path = band % 5 === 0 ? major : regular;
        const connect = (a, b) => {
          path.moveTo(edges[a][0], edges[a][1]);
          path.lineTo(edges[b][0], edges[b][1]);
        };
        if (edges.length === 2) connect(0, 1);
        if (edges.length === 4) {
          // Resolve saddle cells using the interpolated center elevation.
          const highCenter = heights.reduce((total, h) => total + h, 0) / 4 >= level;
          const nearFirstCorner = highCenter === (heights[0] >= level);
          connect(0, nearFirstCorner ? 1 : 3);
          connect(2, nearFirstCorner ? 3 : 1);
        }
      }
    }
  }
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(127, 86, 57, 0.52)';
  context.lineWidth = 0.7;
  context.stroke(regular);
  context.strokeStyle = 'rgba(127, 86, 57, 0.75)';
  context.lineWidth = 1.1;
  context.stroke(major);
}

const routeContourPane = map.createPane('routeContours');
routeContourPane.style.zIndex = '250';
routeContourPane.style.pointerEvents = 'none';
const routeContours = L.gridLayer({
  pane: 'routeContours', minZoom: 7, maxZoom: 19,
  attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen terrain</a>',
});
routeContours.createTile = function(coords, done) {
  const canvas = document.createElement('canvas');
  const { z } = coords;
  const cells = z < 13 ? 32 : 64;
  const interval = z <= 8 ? 500 : z <= 10 ? 200 : z <= 12 ? 100 : z <= 14 ? 50 : z <= 16 ? 20 : 10;
  // CyclOSM includes contours from this zoom. Fill in its overview levels only.
  const samples = z >= 11 && map.hasLayer(cyclosm) ? Promise.resolve(null) : contourSamples(coords, cells);
  samples.then(values => {
    if (canvas.isConnected && values) drawElevationContours(canvas, values, cells, interval);
  }).finally(() => { if (canvas.isConnected) done(null, canvas); });
  return canvas;
};
routeContours.addTo(map);
map.on('baselayerchange', () => routeContours.redraw());
`;
