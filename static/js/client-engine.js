/**
 * Fast Client-side Color Quantization & Dithering Engine.
 * Supports Item Sorters (22 items), Illuminators (TrueColor RGB),
 * and Mindustry Canvases (8-color @canvas and 16-color @large-canvas).
 */

const CLIENT_ITEMS = [
  { name: "copper", id: 0, hex: "#d99d73", rgb: [217, 157, 115], lab: [69.55, 17.38, 30.75], category: "serpulo", ru: "Медь" },
  { name: "lead", id: 1, hex: "#8c7fa9", rgb: [140, 127, 169], lab: [55.70, 13.68, -20.49], category: "serpulo", ru: "Свинец" },
  { name: "metaglass", id: 2, hex: "#ebeef5", rgb: [235, 238, 245], lab: [94.06, 0.27, -3.72], category: "serpulo", ru: "Метастекло" },
  { name: "graphite", id: 3, hex: "#b2c6d2", rgb: [178, 198, 210], lab: [79.23, -5.25, -9.21], category: "serpulo", ru: "Графит" },
  { name: "sand", id: 4, hex: "#f7cba4", rgb: [247, 203, 164], lab: [84.62, 11.23, 25.59], category: "serpulo", ru: "Песок" },
  { name: "coal", id: 5, hex: "#272727", rgb: [39, 39, 39], lab: [16.27, 0.00, 0.00], category: "serpulo", ru: "Уголь" },
  { name: "titanium", id: 6, hex: "#8da1e3", rgb: [141, 161, 227], lab: [67.08, 3.42, -37.40], category: "serpulo", ru: "Титан" },
  { name: "thorium", id: 7, hex: "#f9a3c7", rgb: [249, 163, 199], lab: [75.05, 38.31, -5.62], category: "serpulo", ru: "Торий" },
  { name: "scrap", id: 8, hex: "#777777", rgb: [119, 119, 119], lab: [50.12, 0.00, 0.00], category: "serpulo", ru: "Металлолом" },
  { name: "silicon", id: 9, hex: "#53565c", rgb: [83, 86, 92], lab: [36.87, -0.47, -3.60], category: "serpulo", ru: "Кремний" },
  { name: "plastanium", id: 10, hex: "#cbd97f", rgb: [203, 217, 127], lab: [84.14, -18.72, 42.66], category: "serpulo", ru: "Пластаний" },
  { name: "phase-fabric", id: 11, hex: "#f4ba6e", rgb: [244, 186, 110], lab: [79.94, 13.90, 47.93], category: "serpulo", ru: "Фазовая ткань" },
  { name: "surge-alloy", id: 12, hex: "#f3e979", rgb: [243, 233, 121], lab: [90.57, -13.06, 56.40], category: "serpulo", ru: "Кинетический сплав" },
  { name: "spore-pod", id: 13, hex: "#7457ce", rgb: [116, 87, 206], lab: [44.75, 38.25, -57.85], category: "serpulo", ru: "Споровая капсула" },
  { name: "blast-compound", id: 14, hex: "#ff795e", rgb: [255, 121, 94], lab: [65.41, 51.52, 41.52], category: "serpulo", ru: "Взрывчатая смесь" },
  { name: "pyratite", id: 15, hex: "#ffaa5f", rgb: [255, 170, 95], lab: [76.54, 25.86, 53.64], category: "serpulo", ru: "Пиротит" },
  { name: "beryllium", id: 16, hex: "#3a8f64", rgb: [58, 143, 100], lab: [54.06, -37.52, 17.15], category: "erekir", ru: "Бериллий" },
  { name: "tungsten", id: 17, hex: "#768a9a", rgb: [118, 138, 154], lab: [56.76, -4.43, -11.08], category: "erekir", ru: "Вольфрам" },
  { name: "oxide", id: 18, hex: "#e4ffd6", rgb: [228, 255, 214], lab: [97.52, -18.72, 17.51], category: "erekir", ru: "Оксид" },
  { name: "carbide", id: 19, hex: "#89769a", rgb: [137, 118, 154], lab: [52.79, 14.54, -16.58], category: "erekir", ru: "Карбид" },
  { name: "fissile-matter", id: 20, hex: "#5e988d", rgb: [94, 152, 141], lab: [59.60, -22.37, 0.44], category: "erekir", ru: "Делящийся материал" },
  { name: "dormant-cyst", id: 21, hex: "#df824d", rgb: [223, 130, 77], lab: [62.77, 32.32, 45.41], category: "erekir", ru: "Спящая циста" }
];

const CLIENT_CANVAS_8 = [
  { index: 0, name: "#362944", hex: "#362944", rgb: [54, 41, 68], lab: [19.24, 12.06, -13.06], ru: "Тёмно-фиолетовый" },
  { index: 1, name: "#c45d9f", hex: "#c45d9f", rgb: [196, 93, 159], lab: [51.52, 49.34, -18.72], ru: "Пурпурный" },
  { index: 2, name: "#e39aac", hex: "#e39aac", rgb: [227, 154, 172], lab: [70.08, 29.56, 4.41], ru: "Светло-розовый" },
  { index: 3, name: "#f0dab1", hex: "#f0dab1", rgb: [240, 218, 177], lab: [88.08, 1.25, 23.36], ru: "Кремовый" },
  { index: 4, name: "#6461c2", hex: "#6461c2", rgb: [100, 97, 194], lab: [44.75, 23.47, -49.65], ru: "Индиго" },
  { index: 5, name: "#2ba9b4", hex: "#2ba9b4", rgb: [43, 169, 180], lab: [63.63, -29.23, -15.42], ru: "Бирюзовый" },
  { index: 6, name: "#93d4b5", hex: "#93d4b5", rgb: [147, 212, 181], lab: [80.57, -29.13, 10.37], ru: "Мятный" },
  { index: 7, name: "#f0f6e8", hex: "#f0f6e8", rgb: [240, 246, 232], lab: [96.09, -4.95, 6.34], ru: "Белый" }
];

const CLIENT_LARGE_CANVAS_16 = [
  { index: 0, name: "#452b3f", hex: "#452b3f", rgb: [69, 43, 63], lab: [21.84, 17.06, -7.56], ru: "Тёмно-бордовый" },
  { index: 1, name: "#8a5865", hex: "#8a5865", rgb: [138, 88, 101], lab: [43.15, 22.84, 3.48], ru: "Пыльно-лиловый" },
  { index: 2, name: "#e08d51", hex: "#e08d51", rgb: [224, 141, 81], lab: [65.98, 26.68, 44.57], ru: "Охра" },
  { index: 3, name: "#fabf61", hex: "#fabf61", rgb: [250, 191, 97], lab: [80.89, 12.28, 54.19], ru: "Тёплый жёлтый" },
  { index: 4, name: "#f5eeb0", hex: "#f5eeb0", rgb: [245, 238, 176], lab: [93.18, -7.86, 31.78], ru: "Светло-кремовый" },
  { index: 5, name: "#2c5e3b", hex: "#2c5e3b", rgb: [44, 94, 59], lab: [36.21, -27.34, 15.34], ru: "Хвойный зелёный" },
  { index: 6, name: "#609c4f", hex: "#609c4f", rgb: [96, 156, 79], lab: [59.43, -33.43, 33.74], ru: "Травяной зелёный" },
  { index: 7, name: "#c6cc54", hex: "#c6cc54", rgb: [198, 204, 84], lab: [79.62, -18.72, 54.51], ru: "Оливково-лаймовый" },
  { index: 8, name: "#78c2d6", hex: "#78c2d6", rgb: [120, 194, 214], lab: [74.52, -18.34, -18.15], ru: "Небесно-голубой" },
  { index: 9, name: "#5479b0", hex: "#5479b0", rgb: [84, 121, 176], lab: [50.84, 1.48, -34.78], ru: "Синий сланец" },
  { index: 10, name: "#56546e", hex: "#56546e", rgb: [86, 84, 110], lab: [36.87, 5.86, -13.06], ru: "Графитовый" },
  { index: 11, name: "#839fa6", hex: "#839fa6", rgb: [131, 159, 166], lab: [63.63, -9.18, -7.89], ru: "Серо-бирюзовый" },
  { index: 12, name: "#e0d3c8", hex: "#e0d3c8", rgb: [224, 211, 200], lab: [85.52, 2.76, 6.78], ru: "Пепельно-серый" },
  { index: 13, name: "#f05b5b", hex: "#f05b5b", rgb: [240, 91, 91], lab: [57.19, 57.84, 32.55], ru: "Красный" },
  { index: 14, name: "#8f325f", hex: "#8f325f", rgb: [143, 50, 95], lab: [35.21, 44.51, 1.25], ru: "Винно-малиновый" },
  { index: 15, name: "#eb6c98", hex: "#eb6c98", rgb: [235, 108, 152], lab: [58.82, 54.12, 1.44], ru: "Ярко-розовый" }
];

const CLIENT_ITEMS_BY_NAME = {};
CLIENT_ITEMS.forEach(i => CLIENT_ITEMS_BY_NAME[i.name] = i);
CLIENT_CANVAS_8.forEach(i => CLIENT_ITEMS_BY_NAME[i.name] = i);
CLIENT_LARGE_CANVAS_16.forEach(i => CLIENT_ITEMS_BY_NAME[i.name] = i);

const CLIENT_BAYER_4 = [
  [ 0/16 - 0.5,  8/16 - 0.5,  2/16 - 0.5, 10/16 - 0.5],
  [12/16 - 0.5,  4/16 - 0.5, 14/16 - 0.5,  6/16 - 0.5],
  [ 3/16 - 0.5, 11/16 - 0.5,  1/16 - 0.5,  9/16 - 0.5],
  [15/16 - 0.5,  7/16 - 0.5, 13/16 - 0.5,  5/16 - 0.5]
];

function clientRgbToLab(r, g, b) {
  let nr = r / 255.0;
  let ng = g / 255.0;
  let nb = b / 255.0;

  nr = nr > 0.04045 ? Math.pow((nr + 0.055) / 1.055, 2.4) : nr / 12.92;
  ng = ng > 0.04045 ? Math.pow((ng + 0.055) / 1.055, 2.4) : ng / 12.92;
  nb = nb > 0.04045 ? Math.pow((nb + 0.055) / 1.055, 2.4) : nb / 12.92;

  let x = (nr * 0.4124564 + ng * 0.3575761 + nb * 0.1804375) / 0.95047;
  let y = (nr * 0.2126729 + ng * 0.7151522 + nb * 0.0721750) / 1.00000;
  let z = (nr * 0.0193339 + ng * 0.1191920 + nb * 0.9503041) / 1.08883;

  let fx = x > 0.008856 ? Math.cbrt(x) : (7.787 * x) + (16 / 116);
  let fy = y > 0.008856 ? Math.cbrt(y) : (7.787 * y) + (16 / 116);
  let fz = z > 0.008856 ? Math.cbrt(z) : (7.787 * z) + (16 / 116);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function toHex(r, g, b) {
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

class ClientEngine {
  constructor() {
    this.activePalette = CLIENT_ITEMS.slice();
    this.currentBlockType = "sorter";
    this._colorCache = new Map();
  }

  setPalette(category, disabledSet = new Set(), blockType = "sorter") {
    this.currentBlockType = blockType;
    this._colorCache.clear();
    if (blockType === "canvas") {
      this.activePalette = CLIENT_CANVAS_8.slice();
      return;
    }
    if (blockType === "large-canvas") {
      this.activePalette = CLIENT_LARGE_CANVAS_16.slice();
      return;
    }

    let base = CLIENT_ITEMS;
    if (category === "serpulo") base = CLIENT_ITEMS.filter(i => i.category === "serpulo");
    else if (category === "erekir") base = CLIENT_ITEMS.filter(i => i.category === "erekir");
    
    this.activePalette = base.filter(i => !disabledSet.has(i.name));
    if (this.activePalette.length === 0) {
      this.activePalette = CLIENT_ITEMS.slice(0, 1);
    }
  }

  findNearestItem(r, g, b, metric = "cielab") {
    const ir = r < 0 ? 0 : (r > 255 ? 255 : Math.round(r));
    const ig = g < 0 ? 0 : (g > 255 ? 255 : Math.round(g));
    const ib = b < 0 ? 0 : (b > 255 ? 255 : Math.round(b));
    const key = (ir << 16) | (ig << 8) | ib;
    const cached = this._colorCache.get(key);
    if (cached) return cached;

    let bestDist = Infinity;
    let bestItem = this.activePalette[0];

    if (metric === "cielab") {
      const [l, a, bVal] = clientRgbToLab(ir, ig, ib);
      for (let i = 0; i < this.activePalette.length; i++) {
        const item = this.activePalette[i];
        const dl = item.lab[0] - l;
        const da = item.lab[1] - a;
        const db = item.lab[2] - bVal;
        const d = dl * dl + da * da + db * db;
        if (d < bestDist) {
          bestDist = d;
          bestItem = item;
        }
      }
    } else {
      for (let i = 0; i < this.activePalette.length; i++) {
        const item = this.activePalette[i];
        const dr = item.rgb[0] - ir;
        const dg = item.rgb[1] - ig;
        const db = item.rgb[2] - ib;
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bestDist) {
          bestDist = d;
          bestItem = item;
        }
      }
    }
    this._colorCache.set(key, bestItem);
    return bestItem;
  }

  processImage(sourceCanvas, opts) {
    const isCanvas = (opts.blockType === "canvas" || opts.blockType === "large-canvas");
    const isDisplay = (opts.blockType === "display-micro" || opts.blockType === "large-display");
    const isLarge = (opts.blockType === "large-display");
    const gridCols = Math.max(1, Math.min(16, opts.gridCols || 1));
    const gridRows = Math.max(1, Math.min(16, opts.gridRows || 1));
    let w, h, gridW, gridH, schemW, schemH;

    if (opts.blockType === "canvas") {
      const cSize = 12;
      const bSize = 2;
      gridW = gridCols;
      gridH = gridRows;
      w = gridW * cSize;
      h = gridH * cSize;
      schemW = gridW * bSize;
      schemH = gridH * bSize;
    } else if (opts.blockType === "large-canvas") {
      const cSize = 24;
      const bSize = 3;
      gridW = gridCols;
      gridH = gridRows;
      w = gridW * cSize;
      h = gridH * cSize;
      schemW = gridW * bSize;
      schemH = gridH * bSize;
    } else if (isDisplay) {
      const singleDispPixels = isLarge ? 176 : 80;
      if (gridCols > 1 || gridRows > 1) {
        gridW = Math.min(8, gridCols);
        gridH = Math.min(8, gridRows);
      } else if (opts.width <= 8 && opts.height <= 8) {
        gridW = Math.min(8, Math.max(1, opts.width));
        gridH = Math.min(8, Math.max(1, opts.height));
      } else {
        gridW = Math.min(8, Math.max(1, Math.round(opts.width / singleDispPixels)));
        gridH = Math.min(8, Math.max(1, Math.round(opts.height / singleDispPixels)));
      }
      w = gridW * singleDispPixels;
      h = gridH * singleDispPixels;
      schemW = gridW * (isLarge ? 6 : 3) + 2;
      schemH = gridH * (isLarge ? 6 : 3);
    } else {
      w = Math.max(1, Math.min(128, opts.width));
      h = Math.max(1, Math.min(128, opts.height));
      gridW = w;
      gridH = h;
      schemW = w;
      schemH = h;
    }

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = w;
    tempCanvas.height = h;
    const ctx = tempCanvas.getContext("2d", { willReadFrequently: true });

    const bFilter = Math.round(opts.brightness * 100);
    const cFilter = Math.round(opts.contrast * 100);
    const sFilter = Math.round(opts.saturation * 100);
    ctx.filter = `brightness(${bFilter}%) contrast(${cFilter}%) saturate(${sFilter}%)`;

    ctx.imageSmoothingEnabled = (opts.resample !== "nearest");
    if (ctx.imageSmoothingEnabled) {
      ctx.imageSmoothingQuality = "high";
    }

    if (isDisplay && opts.keepAspect && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
      const scale = Math.min(w / sourceCanvas.width, h / sourceCanvas.height);
      const dw = Math.max(1, Math.round(sourceCanvas.width * scale));
      const dh = Math.max(1, Math.round(sourceCanvas.height * scale));
      const dx = Math.floor((w - dw) / 2);
      const dy = Math.floor((h - dh) / 2);
      ctx.drawImage(sourceCanvas, dx, dy, dw, dh);
    } else {
      ctx.drawImage(sourceCanvas, 0, 0, w, h);
    }
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const bufR = new Float32Array(w * h);
    const bufG = new Float32Array(w * h);
    const bufB = new Float32Array(w * h);
    const bufA = new Uint8Array(w * h);

    for (let i = 0; i < w * h; i++) {
      bufR[i] = data[i * 4];
      bufG[i] = data[i * 4 + 1];
      bufB[i] = data[i * 4 + 2];
      bufA[i] = data[i * 4 + 3];
    }

    const pixelGrid = Array.from({ length: h }, () => new Array(w).fill(null));
    const colorGrid = Array.from({ length: h }, () => new Array(w).fill(null));
    const itemCounts = {};
    let totalBlocks = isCanvas ? (gridW * gridH) : (isDisplay ? (gridW * gridH * 2) : 0);
    let totalAir = 0;

    const isIlluminator = (opts.blockType === "illuminator");
    const ditherAlgo = opts.ditherAlgorithm;
    const strength = opts.ditherStrength;
    const alphaMode = opts.alphaMode;
    const alphaThresh = opts.alphaThreshold;
    const bgItemName = opts.backgroundItem;

    if (isIlluminator || isDisplay) {
      // TrueColor Illuminator & Logic Display mode
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (bufA[idx] < alphaThresh) {
            if (alphaMode === "fill") {
              pixelGrid[y][x] = "rgba(0,0,0,255)";
              colorGrid[y][x] = "#000000";
              itemCounts["#000000"] = (itemCounts["#000000"] || 0) + 1;
              totalBlocks++;
            } else {
              totalAir++;
            }
            continue;
          }

          const r = Math.max(0, Math.min(255, Math.round(bufR[idx])));
          const g = Math.max(0, Math.min(255, Math.round(bufG[idx])));
          const b = Math.max(0, Math.min(255, Math.round(bufB[idx])));
          const hex = toHex(r, g, b);

          pixelGrid[y][x] = `rgba(${r},${g},${b},255)`;
          colorGrid[y][x] = hex;
          const countKey = isIlluminator ? "RGB Свечение" : "TrueColor RGB";
          itemCounts[countKey] = (itemCounts[countKey] || 0) + 1;
          totalBlocks++;
        }
      }
    } else if (ditherAlgo === "bayer4" || ditherAlgo === "bayer8") {
      const spread = (isCanvas ? 32.0 : 48.0) * strength;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (bufA[idx] < alphaThresh) {
            if (alphaMode === "fill") {
              const bg = isCanvas ? this.activePalette[0] : (CLIENT_ITEMS_BY_NAME[bgItemName] || this.activePalette[0]);
              pixelGrid[y][x] = bg.name;
              colorGrid[y][x] = bg.hex;
              itemCounts[bg.name] = (itemCounts[bg.name] || 0) + 1;
              if (!isCanvas) totalBlocks++;
            } else {
              if (!isCanvas) totalAir++;
            }
            continue;
          }

          const patternVal = CLIENT_BAYER_4[y % 4][x % 4] * spread;
          const r = Math.max(0, Math.min(255, bufR[idx] + patternVal));
          const g = Math.max(0, Math.min(255, bufG[idx] + patternVal));
          const b = Math.max(0, Math.min(255, bufB[idx] + patternVal));

          const nearest = this.findNearestItem(r, g, b, opts.colorMetric);
          pixelGrid[y][x] = nearest.name;
          colorGrid[y][x] = nearest.hex;
          itemCounts[nearest.name] = (itemCounts[nearest.name] || 0) + 1;
          if (!isCanvas) totalBlocks++;
        }
      }
    } else if (ditherAlgo === "floyd_steinberg" || ditherAlgo === "atkinson") {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (bufA[idx] < alphaThresh) {
            if (alphaMode === "fill") {
              const bg = isCanvas ? this.activePalette[0] : (CLIENT_ITEMS_BY_NAME[bgItemName] || this.activePalette[0]);
              pixelGrid[y][x] = bg.name;
              colorGrid[y][x] = bg.hex;
              itemCounts[bg.name] = (itemCounts[bg.name] || 0) + 1;
              if (!isCanvas) totalBlocks++;
            } else {
              if (!isCanvas) totalAir++;
            }
            continue;
          }

          const oldR = Math.max(0, Math.min(255, bufR[idx]));
          const oldG = Math.max(0, Math.min(255, bufG[idx]));
          const oldB = Math.max(0, Math.min(255, bufB[idx]));

          const nearest = this.findNearestItem(oldR, oldG, oldB, opts.colorMetric);
          pixelGrid[y][x] = nearest.name;
          colorGrid[y][x] = nearest.hex;
          itemCounts[nearest.name] = (itemCounts[nearest.name] || 0) + 1;
          if (!isCanvas) totalBlocks++;

          const errR = (oldR - nearest.rgb[0]) * strength;
          const errG = (oldG - nearest.rgb[1]) * strength;
          const errB = (oldB - nearest.rgb[2]) * strength;

          if (ditherAlgo === "floyd_steinberg") {
            if (x + 1 < w) {
              const nIdx = idx + 1;
              bufR[nIdx] += errR * (7/16); bufG[nIdx] += errG * (7/16); bufB[nIdx] += errB * (7/16);
            }
            if (y + 1 < h) {
              if (x - 1 >= 0) {
                const nIdx = (y + 1) * w + (x - 1);
                bufR[nIdx] += errR * (3/16); bufG[nIdx] += errG * (3/16); bufB[nIdx] += errB * (3/16);
              }
              const nIdx1 = (y + 1) * w + x;
              bufR[nIdx1] += errR * (5/16); bufG[nIdx1] += errG * (5/16); bufB[nIdx1] += errB * (5/16);
              if (x + 1 < w) {
                const nIdx2 = (y + 1) * w + (x + 1);
                bufR[nIdx2] += errR * (1/16); bufG[nIdx2] += errG * (1/16); bufB[nIdx2] += errB * (1/16);
              }
            }
          } else {
            const wAtk = 1 / 8;
            const distribute = (targetX, targetY) => {
              if (targetX >= 0 && targetX < w && targetY >= 0 && targetY < h) {
                const targetIdx = targetY * w + targetX;
                bufR[targetIdx] += errR * wAtk;
                bufG[targetIdx] += errG * wAtk;
                bufB[targetIdx] += errB * wAtk;
              }
            };
            distribute(x + 1, y);
            distribute(x + 2, y);
            distribute(x - 1, y + 1);
            distribute(x, y + 1);
            distribute(x + 1, y + 1);
            distribute(x, y + 2);
          }
        }
      }
    } else {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          if (bufA[idx] < alphaThresh) {
            if (alphaMode === "fill") {
              const bg = isCanvas ? this.activePalette[0] : (CLIENT_ITEMS_BY_NAME[bgItemName] || this.activePalette[0]);
              pixelGrid[y][x] = bg.name;
              colorGrid[y][x] = bg.hex;
              itemCounts[bg.name] = (itemCounts[bg.name] || 0) + 1;
              if (!isCanvas) totalBlocks++;
            } else {
              if (!isCanvas) totalAir++;
            }
            continue;
          }

          const nearest = this.findNearestItem(bufR[idx], bufG[idx], bufB[idx], opts.colorMetric);
          pixelGrid[y][x] = nearest.name;
          colorGrid[y][x] = nearest.hex;
          itemCounts[nearest.name] = (itemCounts[nearest.name] || 0) + 1;
          if (!isCanvas) totalBlocks++;
        }
      }
    }

    let displayInfo = null;
    let blocks = null;
    if (isDisplay) {
      const singleDispSize = isLarge ? 176 : 80;
      const totalDispW = gridW * singleDispSize;
      const totalDispH = gridH * singleDispSize;
      const fitMode = opts.fitMode || "contain";
      let scale = 1;
      let dispContentW = totalDispW;
      let dispContentH = totalDispH;
      let offsetX = 0;
      let offsetY = 0;
      if (fitMode === "contain") {
        scale = Math.min(totalDispW / w, totalDispH / h);
        dispContentW = Math.round(w * scale);
        dispContentH = Math.round(h * scale);
        offsetX = Math.floor((totalDispW - dispContentW) / 2);
        offsetY = Math.floor((totalDispH - dispContentH) / 2);
      }
      displayInfo = {
        cols: gridW,
        rows: gridH,
        singleDispSize,
        totalDispW,
        totalDispH,
        displaySize: totalDispW,
        fitMode,
        scale,
        dispContentW,
        dispContentH,
        offsetX,
        offsetY
      };

      const dispSizeTiles = isLarge ? 6 : 3;
      const procBlockType = "micro-processor";
      const procSize = 1;
      const dispAnchorOff = isLarge ? 2 : 1;

      const occupied = new Set();
      for (let cy = 0; cy < gridH; cy++) {
        for (let cx = 0; cx < gridW; cx++) {
          for (let tx = cx * dispSizeTiles; tx < (cx + 1) * dispSizeTiles; tx++) {
            for (let ty = cy * dispSizeTiles; ty < (cy + 1) * dispSizeTiles; ty++) {
              occupied.add(`${tx},${ty}`);
            }
          }
        }
      }

      const tempBlocks = [];
      const searchR = dispSizeTiles * 2 + 6;

      for (let cy = 0; cy < gridH; cy++) {
        for (let cx = 0; cx < gridW; cx++) {
          const dispCx = cx * dispSizeTiles + dispAnchorOff;
          const dispCy = cy * dispSizeTiles + dispAnchorOff;

          tempBlocks.push({
            blockType: isLarge ? "large-logic-display" : "logic-display",
            x: dispCx,
            y: dispCy,
            size: dispSizeTiles,
            gridX: cx,
            gridY: cy
          });

          let bestPos = null;
          let bestScore = Infinity;

          for (let dy = -searchR; dy <= searchR; dy++) {
            for (let dx = -searchR; dx <= searchR; dx++) {
              const px = dispCx + dx;
              const py = dispCy + dy;
              let canPlace = true;
              for (let bx = 0; bx < procSize; bx++) {
                for (let by = 0; by < procSize; by++) {
                  if (occupied.has(`${px + bx},${py + by}`)) {
                    canPlace = false;
                    break;
                  }
                }
                if (!canPlace) break;
              }
              if (canPlace) {
                const procCenterCX = px + (procSize - 1) / 2.0;
                const procCenterCY = py + (procSize - 1) / 2.0;
                let dist = Math.hypot(procCenterCX - dispCx, procCenterCY - dispCy);
                let score = dist;
                if (cy === 0 && procCenterCY > dispCy) score += 0.5;
                if (cy === gridH - 1 && gridH > 1 && procCenterCY < dispCy) score += 0.5;
                if (score < bestScore) {
                  bestScore = score;
                  bestPos = [px, py];
                }
              }
            }
          }

          if (!bestPos) {
            bestPos = [gridW * dispSizeTiles + 1, cy * dispSizeTiles];
          }

          const [px, py] = bestPos;
          for (let bx = 0; bx < procSize; bx++) {
            for (let by = 0; by < procSize; by++) {
              occupied.add(`${px + bx},${py + by}`);
            }
          }

          const ldx = dispCx - px;
          const ldy = dispCy - py;
          tempBlocks.push({
            blockType: procBlockType,
            x: px,
            y: py,
            size: procSize,
            links: [["display1", ldx, ldy]],
            targetDispCx: dispCx,
            targetDispCy: dispCy,
            gridX: cx,
            gridY: cy
          });
        }
      }

      const getBounds = (b) => {
        const off = Math.floor((b.size - 1) / 2);
        return [b.x - off, b.x - off + b.size - 1, b.y - off, b.y - off + b.size - 1];
      };

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const b of tempBlocks) {
        const [x0, x1, y0, y1] = getBounds(b);
        if (x0 < minX) minX = x0;
        if (x1 > maxX) maxX = x1;
        if (y0 < minY) minY = y0;
        if (y1 > maxY) maxY = y1;
      }

      const shiftX = -minX;
      const shiftY = -minY;
      for (const b of tempBlocks) {
        b.x += shiftX;
        b.y += shiftY;
        if (b.targetDispCx !== undefined) {
          b.targetDispCx += shiftX;
          b.targetDispCy += shiftY;
        }
      }

      schemW = maxX - minX + 1;
      schemH = maxY - minY + 1;
      blocks = tempBlocks;
    }

    return {
      width: w,
      height: h,
      schematicWidth: schemW,
      schematicHeight: schemH,
      gridW,
      gridH,
      blockType: opts.blockType,
      displayInfo,
      blocks,
      pixelGrid,
      colorGrid,
      itemCounts,
      totalBlocks,
      totalAir
    };
  }
}

window.ClientEngine = ClientEngine;

