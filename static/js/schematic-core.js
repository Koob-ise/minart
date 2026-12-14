/**
 * Mindustry Schematic (.msch) Binary & Schemacode Core Client-Side Engine.
 * 
 * 100% Client-Side serialization and parsing:
 * - Full compliance with Mindustry v7/v8 .msch binary format (zlib + Java DataOutputStream)
 * - Mindcode Schemacode definition parsing & code generation
 * - TrueColor Illuminator encoding (RGBA 32-bit packing)
 * - Erekir Canvas bit-packed palette encoding (8-color & 16-color)
 * - Logic Display MLOG compiler with 2D greedy rectangle meshing and multi-processor link packing
 * - Zero server overhead: 100% computed inside the browser
 */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MindustryCore = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Item definitions matching Mindustry v7/v8
  const ITEMS = [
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

  const ITEMS_BY_NAME = {};
  const ITEMS_BY_ID = {};
  for (const item of ITEMS) {
    ITEMS_BY_NAME[item.name] = item;
    ITEMS_BY_ID[item.id] = item;
  }

  // Official Mindustry v7/v8 block construction resource costs
  const BLOCK_BUILD_COSTS = {
    "sorter": { copper: 2, lead: 2 },
    "inverted-sorter": { copper: 2, lead: 2 },
    "illuminator": { lead: 8, graphite: 12, silicon: 8 },
    "canvas": { silicon: 10, beryllium: 10 },
    "large-canvas": { silicon: 20, beryllium: 20 },
    "logic-display": { lead: 100, silicon: 50, metaglass: 50 },
    "large-logic-display": { lead: 200, silicon: 150, metaglass: 100, "phase-fabric": 75 },
    "micro-processor": { copper: 90, lead: 50, silicon: 50 },
    "logic-processor": { lead: 320, silicon: 80, graphite: 60, thorium: 50 },
    "memory-cell": { graphite: 30, silicon: 30 },
    "memory-bank": { graphite: 80, silicon: 80, "phase-fabric": 30 }
  };

  function computeBuildCost(blocks, fallbackCounts = null) {
    const totals = {};
    if (Array.isArray(blocks) && blocks.length > 0) {
      for (const b of blocks) {
        const bType = b.block_type || "sorter";
        const cost = BLOCK_BUILD_COSTS[bType];
        if (!cost) continue;
        for (const [res, amt] of Object.entries(cost)) {
          totals[res] = (totals[res] || 0) + amt;
        }
      }
      return totals;
    }
    if (fallbackCounts && typeof fallbackCounts === "object") {
      for (const [bType, count] of Object.entries(fallbackCounts)) {
        const cost = BLOCK_BUILD_COSTS[bType];
        if (!cost || !count) continue;
        for (const [res, amt] of Object.entries(cost)) {
          totals[res] = (totals[res] || 0) + amt * count;
        }
      }
    }
    return totals;
  }

  // --- Binary Serialization Helpers ---

  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder("utf-8");

  function writeUtf(str) {
    const bytes = textEncoder.encode(str || "");
    if (bytes.length > 65535) {
      throw new Error("String exceeds maximum writeUTF length (65535 bytes)");
    }
    const buf = new Uint8Array(2 + bytes.length);
    buf[0] = (bytes.length >> 8) & 0xff;
    buf[1] = bytes.length & 0xff;
    buf.set(bytes, 2);
    return buf;
  }

  function readUtf(view, state) {
    const len = view.getUint16(state.offset, false);
    state.offset += 2;
    const strBytes = new Uint8Array(view.buffer, view.byteOffset + state.offset, len);
    state.offset += len;
    return textDecoder.decode(strBytes);
  }

  function packPosition(x, y) {
    return (((x & 0xffff) << 16) | (y & 0xffff)) | 0;
  }

  function unpackPosition(pos) {
    const u = pos >>> 0;
    let x = (u >>> 16) & 0xffff;
    let y = u & 0xffff;
    if (x >= 0x8000) x -= 0x10000;
    if (y >= 0x8000) y -= 0x10000;
    return [x, y];
  }

  function packRgba(r, g, b, a = 255) {
    return (((r & 0xff) << 24) | ((g & 0xff) << 16) | ((b & 0xff) << 8) | (a & 0xff)) | 0;
  }

  function unpackRgba(val) {
    const u = val >>> 0;
    const r = (u >>> 24) & 0xff;
    const g = (u >>> 16) & 0xff;
    const b = (u >>> 8) & 0xff;
    const a = u & 0xff;
    return [r, g, b, a];
  }

  function packCanvasData(pixelIndices, canvasSize, bitsPerPixel) {
    const totalBytes = Math.ceil((canvasSize * canvasSize * bitsPerPixel) / 8);
    const data = new Uint8Array(totalBytes);
    for (let i = 0; i < pixelIndices.length; i++) {
      const palIdx = pixelIndices[i];
      const bitOffset = i * bitsPerPixel;
      for (let k = 0; k < bitsPerPixel; k++) {
        if ((palIdx >> k) & 1) {
          const word = (bitOffset + k) >> 3;
          const bit = (bitOffset + k) & 7;
          data[word] |= (1 << bit);
        }
      }
    }
    return data;
  }

  function unpackCanvasData(data, canvasSize, bitsPerPixel) {
    const pixels = [];
    const totalPixels = canvasSize * canvasSize;
    for (let i = 0; i < totalPixels; i++) {
      const bitOffset = i * bitsPerPixel;
      let val = 0;
      for (let k = 0; k < bitsPerPixel; k++) {
        const word = (bitOffset + k) >> 3;
        const bit = (bitOffset + k) & 7;
        if (data[word] & (1 << bit)) {
          val |= (1 << k);
        }
      }
      pixels.push(val);
    }
    return pixels;
  }

  // --- Zlib Compression & Decompression ---

  async function compressZlib(uint8Array) {
    if (typeof CompressionStream !== "undefined") {
      const cs = new CompressionStream("deflate");
      const writer = cs.writable.getWriter();
      writer.write(uint8Array);
      writer.close();
      const chunks = [];
      const reader = cs.readable.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      return concatUint8Arrays(chunks);
    }
    throw new Error("CompressionStream ('deflate') is not supported in this environment");
  }

  async function decompressZlib(uint8Array) {
    if (typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate");
      const writer = ds.writable.getWriter();
      writer.write(uint8Array);
      writer.close();
      const chunks = [];
      const reader = ds.readable.getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      return concatUint8Arrays(chunks);
    }
    throw new Error("DecompressionStream ('deflate') is not supported in this environment");
  }

  function concatUint8Arrays(arrays) {
    let totalLen = 0;
    for (let i = 0; i < arrays.length; i++) {
      totalLen += arrays[i].length;
    }
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (let i = 0; i < arrays.length; i++) {
      out.set(arrays[i], offset);
      offset += arrays[i].length;
    }
    return out;
  }

  function uint8ArrayToBase64(bytes) {
    let binary = "";
    const len = bytes.byteLength;
    const chunkSize = 16384;
    for (let i = 0; i < len; i += chunkSize) {
      const sub = bytes.subarray(i, Math.min(i + chunkSize, len));
      binary += String.fromCharCode.apply(null, sub);
    }
    return btoa(binary);
  }

  function base64ToUint8Array(b64) {
    const clean = b64.replace(/[\s\r\n]+/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  // --- Dynamic ByteBuffer for Serialization ---

  class ByteBuffer {
    constructor() {
      this.chunks = [];
    }

    writeUint8(val) {
      const buf = new Uint8Array(1);
      buf[0] = val & 0xff;
      this.chunks.push(buf);
    }

    writeInt16(val) {
      const buf = new Uint8Array(2);
      const view = new DataView(buf.buffer);
      view.setInt16(0, val, false);
      this.chunks.push(buf);
    }

    writeUint16(val) {
      const buf = new Uint8Array(2);
      const view = new DataView(buf.buffer);
      view.setUint16(0, val, false);
      this.chunks.push(buf);
    }

    writeInt32(val) {
      const buf = new Uint8Array(4);
      const view = new DataView(buf.buffer);
      view.setInt32(0, val, false);
      this.chunks.push(buf);
    }

    writeBytes(bytes) {
      if (bytes && bytes.length > 0) {
        this.chunks.push(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      }
    }

    writeUtf(str) {
      this.chunks.push(writeUtf(str));
    }

    getUint8Array() {
      return concatUint8Arrays(this.chunks);
    }
  }

  // --- Processor Config Packing ---

  async function buildProcessorConfig(code, links) {
    const enc = new TextEncoder();
    const codeBytes = enc.encode(code || "");
    const buf = new ByteBuffer();
    buf.writeUint8(1); // Version 1
    buf.writeInt32(codeBytes.length);
    buf.writeBytes(codeBytes);
    buf.writeInt32(links ? links.length : 0);
    if (links) {
      for (const [name, dx, dy] of links) {
        const nBytes = enc.encode(name);
        buf.writeUint16(nBytes.length);
        buf.writeBytes(nBytes);
        buf.writeInt16(dx);
        buf.writeInt16(dy);
      }
    }
    const raw = buf.getUint8Array();
    return await compressZlib(raw);
  }

  async function parseProcessorConfig(compressedBytes) {
    const raw = await decompressZlib(compressedBytes);
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const state = { offset: 0 };
    const version = view.getUint8(state.offset++);
    const codeLen = view.getInt32(state.offset, false);
    state.offset += 4;
    const codeBytes = new Uint8Array(raw.buffer, raw.byteOffset + state.offset, codeLen);
    state.offset += codeLen;
    const code = textDecoder.decode(codeBytes);

    const linksCount = view.getInt32(state.offset, false);
    state.offset += 4;
    const links = [];
    for (let i = 0; i < linksCount; i++) {
      const nl = view.getUint16(state.offset, false);
      state.offset += 2;
      const nBytes = new Uint8Array(raw.buffer, raw.byteOffset + state.offset, nl);
      state.offset += nl;
      const name = textDecoder.decode(nBytes);
      const dx = view.getInt16(state.offset, false);
      state.offset += 2;
      const dy = view.getInt16(state.offset, false);
      state.offset += 2;
      links.push([name, dx, dy]);
    }
    return { version, code, links };
  }

  // --- MindustrySchematic Class ---

  class MindustrySchematic {
    constructor({ width = 1, height = 1, name = "Art Schematic", description = "Generated by MinArt (Client-Side)", blocks = [], labels = [] } = {}) {
      this.width = width;
      this.height = height;
      this.name = name;
      this.description = description;
      this.blocks = blocks;
      this.labels = labels;
    }

    async toMschBytes() {
      if (this.width > 128 || this.height > 128) {
        throw new Error(`Schematic too large (${this.width}x${this.height}). Mindustry max is 128x128.`);
      }

      // Collect unique block types
      const typeList = [];
      for (const b of this.blocks) {
        const t = b.block_type || "sorter";
        if (!typeList.includes(t)) {
          typeList.push(t);
        }
      }
      if (!typeList.length) typeList.push("sorter");

      // Build contentMap for items
      const usedItems = {};
      for (const b of this.blocks) {
        if (b.item_name && ITEMS_BY_NAME[b.item_name]) {
          const item = ITEMS_BY_NAME[b.item_name];
          usedItems[item.name] = item.id;
        }
      }
      let contentMapStr = "{}";
      const sortedEntries = Object.entries(usedItems).sort((a, b) => a[1] - b[1]);
      if (sortedEntries.length > 0) {
        contentMapStr = "{0:{" + sortedEntries.map(([k, v]) => `${k}:${v}`).join(",") + "}}";
      }

      const tags = {
        name: this.name || "Art",
        description: this.description || "",
        contentMap: contentMapStr
      };
      if (this.labels && this.labels.length > 0) {
        tags["labels"] = JSON.stringify(this.labels);
      }

      const buf = new ByteBuffer();
      buf.writeInt16(this.width);
      buf.writeInt16(this.height);

      // Tags count & map
      const tagEntries = Object.entries(tags);
      buf.writeUint8(tagEntries.length);
      for (const [k, v] of tagEntries) {
        buf.writeUtf(k);
        buf.writeUtf(v);
      }

      // Block types list
      buf.writeUint8(typeList.length);
      for (const t of typeList) {
        buf.writeUtf(t);
      }

      // Total blocks
      buf.writeInt32(this.blocks.length);

      // Encode each block
      for (const b of this.blocks) {
        const bType = b.block_type || "sorter";
        const typeIdx = typeList.indexOf(bType);
        buf.writeUint8(typeIdx >= 0 ? typeIdx : 0);
        buf.writeInt32(packPosition(b.x, b.y));

        if (b.processor_code !== undefined && b.processor_code !== null) {
          // Compressed processor bytecode
          let cfgBytes = b.canvas_data;
          if (!cfgBytes) {
            cfgBytes = await buildProcessorConfig(b.processor_code, b.processor_links || []);
          }
          buf.writeUint8(14); // ByteArray
          buf.writeInt32(cfgBytes.length);
          buf.writeBytes(cfgBytes);
        } else if (b.canvas_data !== undefined && b.canvas_data !== null) {
          // Canvas bit-packed byte[]
          buf.writeUint8(14);
          buf.writeInt32(b.canvas_data.length);
          buf.writeBytes(b.canvas_data);
        } else if (bType === "illuminator" && b.color_rgba) {
          // IntConfiguration: RGBA color
          const [r, g, b_val, a] = b.color_rgba;
          buf.writeUint8(1);
          buf.writeInt32(packRgba(r, g, b_val, a !== undefined ? a : 255));
        } else if (b.item_name && ITEMS_BY_NAME[b.item_name]) {
          // ContentConfiguration (5): ITEM (0), item_id (short)
          const itemId = ITEMS_BY_NAME[b.item_name].id;
          buf.writeUint8(5);
          buf.writeUint8(0);
          buf.writeInt16(itemId);
        } else {
          // Empty configuration
          buf.writeUint8(0);
        }

        buf.writeUint8((b.direction || 0) & 0x03);
      }

      const rawPayload = buf.getUint8Array();
      const compressed = await compressZlib(rawPayload);
      const header = new Uint8Array([0x6d, 0x73, 0x63, 0x68, 0x01]); // 'msch\x01'
      return concatUint8Arrays([header, compressed]);
    }

    async toBase64() {
      const bytes = await this.toMschBytes();
      return uint8ArrayToBase64(bytes);
    }

    toSchemacode() {
      const safeDesc = (this.description || "Generated by MinArt")
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\r?\n/g, "\\n");
      const lines = [
        "schematic",
        `    name = "${(this.name || "Art").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`,
        `    description = "${safeDesc}"`,
        `    dimensions = (${this.width}, ${this.height})`
      ];

      if (this.labels && this.labels.length > 0) {
        for (const l of this.labels) {
          lines.push(`    tag = "${String(l).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
        }
      }
      lines.push("    target = 8\n");

      const sorted = [...this.blocks].sort((a, b) => b.y - a.y || a.x - b.x);
      const blockCoords = new Set(sorted.map(b => `${b.x},${b.y}`));
      const coordToLabel = new Map();
      const usedLabels = new Set();

      for (const b of sorted) {
        if (!b.processor_links || b.processor_links.length === 0) continue;
        for (const [linkName, dx, dy] of b.processor_links) {
          const tx = b.x + dx;
          const ty = b.y + dy;
          const key = `${tx},${ty}`;
          if (!blockCoords.has(key) || coordToLabel.has(key)) continue;
          let candidate = String(linkName || "link").replace(/[^a-zA-Z0-9_]/g, "_");
          if (!/^[a-zA-Z_]/.test(candidate)) candidate = `b_${candidate}`;
          let finalLabel = candidate;
          let suffix = 2;
          while (usedLabels.has(finalLabel)) {
            finalLabel = `${candidate}_${suffix++}`;
          }
          usedLabels.add(finalLabel);
          coordToLabel.set(key, finalLabel);
        }
      }

      for (const b of sorted) {
        const bType = b.block_type || "sorter";
        const key = `${b.x},${b.y}`;
        const labelPrefix = coordToLabel.has(key) ? `${coordToLabel.get(key)}: ` : "";
        const posStr = `(${String(b.x).padStart(3)}, ${String(b.y).padStart(3)})`;

        if (b.processor_code !== undefined && b.processor_code !== null) {
          lines.push(`    ${labelPrefix}@${bType} at ${posStr} processor`);
          if (b.processor_links && b.processor_links.length > 0) {
            const linkEntries = [];
            for (const [linkName, dx, dy] of b.processor_links) {
              const tKey = `${b.x + dx},${b.y + dy}`;
              const targetLabel = coordToLabel.get(tKey);
              if (targetLabel) {
                linkEntries.push(targetLabel === linkName ? targetLabel : `${targetLabel} as ${linkName}`);
              }
            }
            if (linkEntries.length > 0) {
              lines.push("        links");
              for (const entry of linkEntries) {
                lines.push(`            ${entry}`);
              }
              lines.push("        end");
            }
          }
          const safeCode = String(b.processor_code).replace(/"""/g, '\\"\\"\\"');
          lines.push('        mlog = """');
          for (const codeLine of safeCode.split(/\r?\n/)) {
            lines.push(codeLine ? `            ${codeLine}` : "");
          }
          lines.push('        """');
          lines.push("    end");
          continue;
        }

        let cfg = "";
        if (b.canvas_data) {
          cfg = ` # canvas data (${b.canvas_data.length} bytes)`;
        } else if (bType === "illuminator" && b.color_rgba) {
          const [r, g, b_val, a] = b.color_rgba;
          cfg = ` color rgba(${r}, ${g}, ${b_val}, ${a !== undefined ? a : 255})`;
        } else if (b.item_name) {
          cfg = ` item @${b.item_name}`;
        }
        lines.push(`    ${labelPrefix}@${bType} at ${posStr}${cfg}`);
      }
      lines.push("end");
      return lines.join("\n");
    }

    static async fromMschBytes(data) {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      if (bytes.length < 5) throw new Error("File too short for a Mindustry schematic");
      const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
      if (magic !== "msch") throw new Error("Not a valid Mindustry schematic (missing 'msch' header)");
      const version = bytes[4];
      if (version !== 1) throw new Error(`Unsupported schematic version: ${version}`);

      const decompressed = await decompressZlib(bytes.subarray(5));
      const view = new DataView(decompressed.buffer, decompressed.byteOffset, decompressed.byteLength);
      const state = { offset: 0 };

      const width = view.getInt16(state.offset, false);
      state.offset += 2;
      const height = view.getInt16(state.offset, false);
      state.offset += 2;

      const tagsCount = view.getUint8(state.offset++);
      const tags = {};
      for (let i = 0; i < tagsCount; i++) {
        const k = readUtf(view, state);
        const v = readUtf(view, state);
        tags[k] = v;
      }

      const typesCount = view.getUint8(state.offset++);
      const typeList = [];
      for (let i = 0; i < typesCount; i++) {
        typeList.push(readUtf(view, state));
      }

      const blocksCount = view.getInt32(state.offset, false);
      state.offset += 4;

      const blocks = [];
      for (let i = 0; i < blocksCount; i++) {
        const typeIdx = view.getUint8(state.offset++);
        const blockType = typeIdx < typeList.length ? typeList[typeIdx] : "sorter";
        const packedPos = view.getInt32(state.offset, false);
        state.offset += 4;
        const [x, y] = unpackPosition(packedPos);

        const cfgType = view.getUint8(state.offset++);
        let itemName = null;
        let colorRgba = null;
        let canvasData = null;
        let processorCode = null;
        let processorLinks = null;

        if (cfgType === 1) {
          // IntConfiguration: RGBA color
          const colorInt = view.getInt32(state.offset, false);
          state.offset += 4;
          colorRgba = unpackRgba(colorInt);
        } else if (cfgType === 5) {
          // ContentConfiguration
          const contentType = view.getUint8(state.offset++);
          const contentId = view.getInt16(state.offset, false);
          state.offset += 2;
          if (contentType === 0 && ITEMS_BY_ID[contentId]) {
            itemName = ITEMS_BY_ID[contentId].name;
          }
        } else if (cfgType === 0) {
          // Empty
        } else if (cfgType === 2) {
          state.offset += 8;
        } else if (cfgType === 3) {
          state.offset += 4;
        } else if (cfgType === 4) {
          const hasStr = view.getUint8(state.offset++);
          if (hasStr) readUtf(view, state);
        } else if (cfgType === 10) {
          state.offset += 1;
        } else if (cfgType === 14) {
          // ByteArray
          const length = view.getInt32(state.offset, false);
          state.offset += 4;
          const payload = new Uint8Array(decompressed.buffer, decompressed.byteOffset + state.offset, length);
          state.offset += length;
          if (["micro-processor", "logic-processor", "hyper-processor"].includes(blockType)) {
            try {
              const parsed = await parseProcessorConfig(payload);
              processorCode = parsed.code;
              processorLinks = parsed.links;
              canvasData = payload;
            } catch (e) {
              canvasData = payload;
            }
          } else {
            canvasData = payload;
          }
        }

        const direction = view.getUint8(state.offset++);

        blocks.push({
          x,
          y,
          block_type: blockType,
          item_name: itemName,
          color_rgba: colorRgba,
          canvas_data: canvasData,
          processor_code: processorCode,
          processor_links: processorLinks,
          direction
        });
      }

      let labels = [];
      if (tags["labels"]) {
        try {
          const parsedLabels = JSON.parse(tags["labels"]);
          if (Array.isArray(parsedLabels)) labels = parsedLabels.map(String);
        } catch (e) {}
      }

      return new MindustrySchematic({
        width,
        height,
        name: tags["name"] || "Imported Schematic",
        description: tags["description"] || "",
        blocks,
        labels
      });
    }

    static async fromBase64(base64Str) {
      const bytes = base64ToUint8Array(base64Str);
      return await MindustrySchematic.fromMschBytes(bytes);
    }

    static fromSchemacode(text) {
      const lines = text.split("\n");
      let width = 0;
      let height = 0;
      let name = "Schemacode Art";
      let description = "";
      const labels = [];
      const blocks = [];
      const labeledBlocks = new Map();
      let currentProc = null;
      let inLinks = false;
      let inMlog = false;
      let mlogLines = [];

      for (let rawLine of lines) {
        if (inMlog) {
          if (rawLine.trim() === '"""') {
            inMlog = false;
            if (currentProc) {
              // Strip common 12-space indent if present
              const nonEmpty = mlogLines.filter(l => l.trim().length > 0);
              const minIndent = nonEmpty.length > 0
                ? Math.min(...nonEmpty.map(l => (l.match(/^ */) || [""])[0].length))
                : 0;
              currentProc.processor_code = mlogLines.map(l => l.slice(minIndent)).join("\n");
            }
            mlogLines = [];
            continue;
          }
          mlogLines.push(rawLine.replace(/\\"\\"\\"/g, '"""'));
          continue;
        }

        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;

        if (currentProc) {
          if (inLinks) {
            if (line === "end") {
              inLinks = false;
              continue;
            }
            const mLink = line.match(/^([a-zA-Z0-9_]+)(?:\s+as\s+([a-zA-Z0-9_]+))?$/);
            if (mLink) {
              currentProc._pendingLinks.push({ targetLabel: mLink[1], linkName: mLink[2] || mLink[1] });
            }
            continue;
          }
          if (line === "links") {
            inLinks = true;
            continue;
          }
          if (line === 'mlog = """') {
            inMlog = true;
            mlogLines = [];
            continue;
          }
          if (line === "end") {
            currentProc = null;
            continue;
          }
        }

        let m = line.match(/^name\s*=\s*"([^"]*)"/);
        if (m) { name = m[1]; continue; }

        m = line.match(/^description\s*=\s*"([^"]*)"/);
        if (m) { description = m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'); continue; }

        m = line.match(/^tag\s*=\s*"([^"]*)"/);
        if (m) { if (m[1]) labels.push(m[1]); continue; }

        m = line.match(/^dimensions\s*=\s*\((\d+)\s*,\s*(\d+)\)/);
        if (m) {
          width = parseInt(m[1], 10);
          height = parseInt(m[2], 10);
          continue;
        }

        m = line.match(/^labels\s*=\s*\[([^\]]*)\]/);
        if (m) {
          const rawL = m[1].split(",");
          for (const item of rawL) {
            const clean = item.trim().replace(/^["']|["']$/g, "");
            if (clean) labels.push(clean);
          }
          continue;
        }

        m = line.match(/^(?:([a-zA-Z0-9_]+)\s*:\s*)?@([a-zA-Z0-9_-]+)\s+at\s+\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)(.*)$/);
        if (m) {
          const blockLabel = m[1] || null;
          const blockType = m[2];
          const x = parseInt(m[3], 10);
          const y = parseInt(m[4], 10);
          const tail = m[5].trim();

          let itemName = null;
          let colorRgba = null;

          const mItem = tail.match(/item\s+@([a-zA-Z0-9_-]+)/);
          if (mItem) itemName = mItem[1];

          const mColor = tail.match(/color\s+rgba\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\)/);
          if (mColor) {
            colorRgba = [
              parseInt(mColor[1], 10),
              parseInt(mColor[2], 10),
              parseInt(mColor[3], 10),
              parseInt(mColor[4], 10)
            ];
          }

          const blk = {
            x,
            y,
            block_type: blockType,
            item_name: itemName,
            color_rgba: colorRgba,
            direction: 0
          };
          if (tail === "processor" || tail.startsWith("processor ")) {
            blk.processor_code = "";
            blk.processor_links = [];
            blk._pendingLinks = [];
            currentProc = blk;
          }
          if (blockLabel) labeledBlocks.set(blockLabel, blk);
          blocks.push(blk);
        }
      }

      for (const blk of blocks) {
        if (!blk._pendingLinks) continue;
        for (const { targetLabel, linkName } of blk._pendingLinks) {
          const target = labeledBlocks.get(targetLabel);
          if (target) {
            blk.processor_links.push([linkName, target.x - blk.x, target.y - blk.y]);
          }
        }
        delete blk._pendingLinks;
      }

      if (width === 0 || height === 0) {
        let maxX = 0, maxY = 0;
        for (const b of blocks) {
          if (b.x > maxX) maxX = b.x;
          if (b.y > maxY) maxY = b.y;
        }
        width = Math.max(1, maxX + 1);
        height = Math.max(1, maxY + 1);
      }

      return new MindustrySchematic({
        width,
        height,
        name,
        description,
        blocks,
        labels
      });
    }

    static async fromAny(raw) {
      if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
        return await MindustrySchematic.fromMschBytes(raw);
      }
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed.startsWith("bXNja")) {
          return await MindustrySchematic.fromBase64(trimmed);
        }
        if (trimmed.startsWith("schematic") || trimmed.includes("dimensions =") || trimmed.includes("@sorter at")) {
          return MindustrySchematic.fromSchemacode(trimmed);
        }
        // Try base64 fallback
        try {
          return await MindustrySchematic.fromBase64(trimmed);
        } catch (e) {
          return MindustrySchematic.fromSchemacode(trimmed);
        }
      }
      throw new Error("Unsupported input format for schematic parsing");
    }
  }

  // --- Logic Display MLOG Greedy Meshing Compiler ---

  function greedyRectMesh(grid, w, h) {
    const visited = new Uint8Array(w * h);
    const rects = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (visited[idx] || grid[y][x] < 0) continue;
        const colorIdx = grid[y][x];

        let wSpan = 1;
        while (x + wSpan < w && !visited[y * w + (x + wSpan)] && grid[y][x + wSpan] === colorIdx) {
          wSpan++;
        }

        let hSpan = 1;
        let canExpand = true;
        while (y + hSpan < h && canExpand) {
          for (let xi = x; xi < x + wSpan; xi++) {
            if (visited[(y + hSpan) * w + xi] || grid[y + hSpan][xi] !== colorIdx) {
              canExpand = false;
              break;
            }
          }
          if (canExpand) hSpan++;
        }

        for (let yi = y; yi < y + hSpan; yi++) {
          for (let xi = x; xi < x + wSpan; xi++) {
            visited[yi * w + xi] = 1;
          }
        }
        rects.push([x, y, wSpan, hSpan, colorIdx]);
      }
    }
    return rects;
  }

  function generateDisplayMlog(colorGrid, displaySize = 80, backgroundHex = null, flushInterval = 200, fitMode = "contain") {
    const h = colorGrid.length;
    const w = h > 0 ? colorGrid[0].length : 0;
    if (w === 0 || h === 0) {
      return { instructions: ["drawflush display1\n"], stats: {} };
    }

    const uniqueColors = {};
    const colorCounts = {};
    const idxToInfo = [];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hex = colorGrid[y][x] || "#000000";
        colorCounts[hex] = (colorCounts[hex] || 0) + 1;
        if (uniqueColors[hex] === undefined) {
          const r = parseInt(hex.slice(1, 3), 16) || 0;
          const g = parseInt(hex.slice(3, 5), 16) || 0;
          const b = parseInt(hex.slice(5, 7), 16) || 0;
          const idx = idxToInfo.length;
          uniqueColors[hex] = idx;
          idxToInfo.push({ rgb: [r, g, b], hex });
        }
      }
    }

    let bgHex = backgroundHex;
    if (!bgHex || uniqueColors[bgHex] === undefined) {
      let maxC = -1;
      for (const [k, count] of Object.entries(colorCounts)) {
        if (count > maxC) {
          maxC = count;
          bgHex = k;
        }
      }
    }
    const bgIdx = uniqueColors[bgHex] !== undefined ? uniqueColors[bgHex] : 0;

    const grid = Array.from({ length: h }, () => new Int32Array(w));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hex = colorGrid[y][x] || "#000000";
        grid[y][x] = uniqueColors[hex];
      }
    }

    const rects = greedyRectMesh(grid, w, h);

    let scaleX, scaleY, offsetX = 0, offsetY = 0, dispContentW = displaySize, dispContentH = displaySize;
    if (fitMode === "contain") {
      const scale = Math.min(displaySize / w, displaySize / h);
      dispContentW = Math.round(w * scale);
      dispContentH = Math.round(h * scale);
      offsetX = Math.floor((displaySize - dispContentW) / 2);
      offsetY = Math.floor((displaySize - dispContentH) / 2);
      scaleX = scale;
      scaleY = scale;
    } else {
      scaleX = displaySize / w;
      scaleY = displaySize / h;
    }

    const rectsByColor = {};
    for (const [rx, ry, rw, rh, cIdx] of rects) {
      if (!rectsByColor[cIdx]) rectsByColor[cIdx] = [];
      const dispX = offsetX + Math.round(rx * scaleX);
      const dispY = offsetY + Math.round((h - (ry + rh)) * scaleY);
      const dispW = Math.max(1, Math.round((rx + rw) * scaleX) - Math.round(rx * scaleX));
      const dispH = Math.max(1, Math.round((ry + rh) * scaleY) - Math.round(ry * scaleY));
      rectsByColor[cIdx].push([dispX, dispY, dispW, dispH]);
    }

    if (fitMode === "contain") {
      if (!rectsByColor[bgIdx]) rectsByColor[bgIdx] = [];
      if (offsetY > 0) {
        rectsByColor[bgIdx].push([0, 0, displaySize, offsetY]);
        const topY = offsetY + dispContentH;
        const topH = displaySize - topY;
        if (topH > 0) rectsByColor[bgIdx].push([0, topY, displaySize, topH]);
      }
      if (offsetX > 0) {
        rectsByColor[bgIdx].push([0, offsetY, offsetX, dispContentH]);
        const rightX = offsetX + dispContentW;
        const rightW = displaySize - rightX;
        if (rightW > 0) rectsByColor[bgIdx].push([rightX, offsetY, rightW, dispContentH]);
      }
    }

    const instructions = [];
    let linesSinceFlush = 0;

    // Sort colors by rectangle count descending so dominant/background colors are drawn first
    const sortedColors = Object.entries(rectsByColor).sort((a, b) => b[1].length - a[1].length);

    for (const [cIdxStr, spanList] of sortedColors) {
      const cIdx = parseInt(cIdxStr, 10);
      const { rgb } = idxToInfo[cIdx];
      const [r, g, b] = rgb;
      instructions.push(`draw color ${r} ${g} ${b} 255 0 0`);
      linesSinceFlush++;

      for (const [dx, dy, dw, dh] of spanList) {
        instructions.push(`draw rect ${dx} ${dy} ${dw} ${dh} 0 0`);
        linesSinceFlush++;

        if (linesSinceFlush >= flushInterval) {
          instructions.push("drawflush display1");
          linesSinceFlush = 0;
          instructions.push(`draw color ${r} ${g} ${b} 255 0 0`);
          linesSinceFlush++;
        }
      }
    }

    while (instructions.length && instructions[instructions.length - 1].startsWith("draw color")) {
      instructions.pop();
    }
    if (!instructions.length || instructions[instructions.length - 1] !== "drawflush display1") {
      instructions.push("drawflush display1");
    }

    return {
      instructions,
      stats: {
        displaySize,
        totalRectangles: rects.length,
        totalInstructions: instructions.length,
        distinctColors: idxToInfo.length,
        backgroundHex: bgHex
      }
    };
  }

  // --- High-Level Client-Side Schematic Generator ---

  async function generateClientSchematicData(clientResult, opts = {}) {
    const {
      pixelGrid,
      colorGrid,
      width: w,
      height: h,
      blockType,
      itemCounts,
      totalBlocks,
      totalAir
    } = clientResult;

    const schematicName = opts.schematicName || "Mindustry Art";
    const schematicTags = opts.schematicTags || [];
    const isCanvas = (blockType === "canvas" || blockType === "large-canvas");
    const isDisplay = (blockType === "display-micro" || blockType === "large-display");
    const isIlluminator = (blockType === "illuminator");

    let schematicWidth = w;
    let schematicHeight = h;
    const blocks = [];
    let fullMlog = null;

    if (isDisplay) {
      const isLarge = (blockType === "large-display");
      const dispBlockType = isLarge ? "large-logic-display" : "logic-display";
      const dispPixels = isLarge ? 176 : 80;
      const dispSizeTiles = isLarge ? 6 : 3;
      const gridCols = Math.max(1, opts.gridCols || 1);
      const gridRows = Math.max(1, opts.gridRows || 1);

      const totalW = gridCols * dispPixels;
      const totalH = gridRows * dispPixels;

      // Composite grid
      let bgHex = "#000000";
      const colorCounts = {};
      for (const row of colorGrid) {
        for (const c of row) {
          if (c) colorCounts[c] = (colorCounts[c] || 0) + 1;
        }
      }
      let maxC = -1;
      for (const [k, count] of Object.entries(colorCounts)) {
        if (count > maxC) { maxC = count; bgHex = k; }
      }

      const compositeGrid = Array.from({ length: totalH }, () => new Array(totalW).fill(bgHex));
      const fitMode = opts.fitMode || "contain";

      if (w > 0 && h > 0) {
        if (fitMode === "contain") {
          const scale = Math.min(totalW / w, totalH / h);
          const cw = Math.round(w * scale);
          const ch = Math.round(h * scale);
          const offX = Math.floor((totalW - cw) / 2);
          const offY = Math.floor((totalH - ch) / 2);
          for (let cy = 0; cy < ch; cy++) {
            const srcY = Math.min(h - 1, Math.floor(cy / scale));
            for (let cx = 0; cx < cw; cx++) {
              const srcX = Math.min(w - 1, Math.floor(cx / scale));
              const val = colorGrid[srcY][srcX];
              if (val) compositeGrid[offY + cy][offX + cx] = val;
            }
          }
        } else {
          const scaleX = totalW / w;
          const scaleY = totalH / h;
          for (let cy = 0; cy < totalH; cy++) {
            const srcY = Math.min(h - 1, Math.floor(cy / scaleY));
            for (let cx = 0; cx < totalW; cx++) {
              const srcX = Math.min(w - 1, Math.floor(cx / scaleX));
              const val = colorGrid[srcY][srcX];
              if (val) compositeGrid[cy][cx] = val;
            }
          }
        }
      }

      const occupied = new Set();
      for (let cy = 0; cy < gridRows; cy++) {
        for (let cx = 0; cx < gridCols; cx++) {
          for (let tx = cx * dispSizeTiles; tx < (cx + 1) * dispSizeTiles; tx++) {
            for (let ty = cy * dispSizeTiles; ty < (cy + 1) * dispSizeTiles; ty++) {
              occupied.add(`${tx},${ty}`);
            }
          }
        }
      }

      const dispAnchorOff = isLarge ? 2 : 1;
      const mlogChunks = [];

      for (let cy = 0; cy < gridRows; cy++) {
        const imgRowStart = (gridRows - 1 - cy) * dispPixels;
        const imgRowEnd = imgRowStart + dispPixels;

        for (let cx = 0; cx < gridCols; cx++) {
          const imgColStart = cx * dispPixels;
          const imgColEnd = imgColStart + dispPixels;

          const subGrid = [];
          for (let r = imgRowStart; r < imgRowEnd; r++) {
            subGrid.push(compositeGrid[r].slice(imgColStart, imgColEnd));
          }

          const dispCx = cx * dispSizeTiles + dispAnchorOff;
          const dispCy = cy * dispSizeTiles + dispAnchorOff;

          blocks.push({
            x: dispCx,
            y: dispCy,
            block_type: dispBlockType,
            direction: 0
          });

          const { instructions } = generateDisplayMlog(subGrid, dispPixels, bgHex, 200, "stretch");

          // Processor chunking: keep each color intact on a single processor whenever possible
          const MAX_PER_PROC = 950;
          const chunks = [];
          if (instructions.length <= 999) {
            chunks.push(instructions);
          } else {
            // Group instructions into whole-color blocks first
            const colorGroups = [];
            let curGroup = [];
            for (const inst of instructions) {
              if (inst === "stop") continue;
              if (inst.startsWith("draw color") && curGroup.length > 0 && !curGroup[curGroup.length - 1].startsWith("drawflush")) {
                colorGroups.push(curGroup);
                curGroup = [inst];
              } else {
                curGroup.push(inst);
              }
            }
            if (curGroup.length > 0) colorGroups.push(curGroup);

            let curr = [];
            for (const grp of colorGroups) {
              if (curr.length > 0 && grp.length <= MAX_PER_PROC && curr.length + grp.length > MAX_PER_PROC) {
                if (curr[curr.length - 1] !== "drawflush display1") curr.push("drawflush display1");
                chunks.push(curr);
                curr = [];
              }

              let activeColor = null;
              for (const inst of grp) {
                if (inst.startsWith("draw color")) activeColor = inst;
                if (!curr.length && inst.startsWith("draw rect") && activeColor) curr.push(activeColor);
                curr.push(inst);
                if (curr.length >= MAX_PER_PROC) {
                  if (curr[curr.length - 1] !== "drawflush display1") curr.push("drawflush display1");
                  chunks.push(curr);
                  curr = [];
                }
              }
            }
            if (curr.length) {
              if (curr[curr.length - 1] !== "drawflush display1") curr.push("drawflush display1");
              chunks.push(curr);
            }
          }

          const searchR = dispSizeTiles * 2 + 6;
          for (const chunk of chunks) {
            let bestPos = null;
            let bestScore = Infinity;
            for (let dy = -searchR; dy <= searchR; dy++) {
              for (let dx = -searchR; dx <= searchR; dx++) {
                const px = dispCx + dx;
                const py = dispCy + dy;
                if (!occupied.has(`${px},${py}`)) {
                  const dist = Math.hypot(px - dispCx, py - dispCy);
                  let score = dist;
                  if (cy === 0 && py > dispCy) score += 0.5;
                  if (cy === gridRows - 1 && gridRows > 1 && py < dispCy) score += 0.5;
                  if (score < bestScore) {
                    bestScore = score;
                    bestPos = [px, py];
                  }
                }
              }
            }
            if (!bestPos) bestPos = [gridCols * dispSizeTiles + 1, cy * dispSizeTiles];

            const [px, py] = bestPos;
            occupied.add(`${px},${py}`);
            const dx = dispCx - px;
            const dy = dispCy - py;
            const procCode = 'print "https://minart.koob.me"\n' + chunk.join("\n") + "\n";
            mlogChunks.push(procCode);

            const procConfigBytes = await buildProcessorConfig(procCode, [["display1", dx, dy]]);
            blocks.push({
              x: px,
              y: py,
              block_type: "micro-processor",
              processor_code: procCode,
              processor_links: [["display1", dx, dy]],
              canvas_data: procConfigBytes,
              direction: 0
            });
          }
        }
      }

      // Normalize bounds
      function getBlockSize(bType) {
        if (bType === "large-logic-display") return 6;
        if (bType === "logic-display") return 3;
        return 1;
      }
      function getBounds(b) {
        const s = getBlockSize(b.block_type);
        const off = Math.floor((s - 1) / 2);
        return [b.x - off, b.x - off + s - 1, b.y - off, b.y - off + s - 1];
      }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const b of blocks) {
        const [x0, x1, y0, y1] = getBounds(b);
        if (x0 < minX) minX = x0;
        if (x1 > maxX) maxX = x1;
        if (y0 < minY) minY = y0;
        if (y1 > maxY) maxY = y1;
      }
      const shiftX = -minX;
      const shiftY = -minY;
      for (const b of blocks) {
        b.x += shiftX;
        b.y += shiftY;
      }
      schematicWidth = maxX - minX + 1;
      schematicHeight = maxY - minY + 1;
      fullMlog = mlogChunks.join("\n\n# --- NEXT PROCESSOR ---\n\n");

    } else if (isCanvas) {
      const isLarge = (blockType === "large-canvas");
      const cSize = isLarge ? 24 : 12;
      const bSize = isLarge ? 3 : 2;
      const bpp = isLarge ? 4 : 3;
      const gridW = Math.max(1, Math.round(w / cSize));
      const gridH = Math.max(1, Math.round(h / cSize));
      schematicWidth = gridW * bSize;
      schematicHeight = gridH * bSize;

      const CANVAS_8_HEXES = ["#362944", "#c45d9f", "#e39aac", "#f0dab1", "#6461c2", "#2ba9b4", "#93d4b5", "#f0f6e8"];
      const LARGE_CANVAS_16_HEXES = ["#452b3f", "#8a5865", "#e08d51", "#fabf61", "#f5eeb0", "#2c5e3b", "#609c4f", "#c6cc54", "#78c2d6", "#5479b0", "#56546e", "#839fa6", "#e0d3c8", "#f05b5b", "#8f325f", "#eb6c98"];
      const palHexList = isLarge ? LARGE_CANVAS_16_HEXES : CANVAS_8_HEXES;

      for (let gy = 0; gy < gridH; gy++) {
        const imgGy = (gridH - 1) - gy;
        for (let gx = 0; gx < gridW; gx++) {
          const imgGx = gx;
          const blockIndices = [];
          for (let py = 0; py < cSize; py++) {
            const currY = imgGy * cSize + py;
            for (let px = 0; px < cSize; px++) {
              const currX = imgGx * cSize + px;
              const cellName = pixelGrid[currY] ? pixelGrid[currY][currX] : null;
              let palIdx = 0;
              if (cellName && cellName.startsWith("#")) {
                const found = palHexList.indexOf(cellName.toLowerCase());
                if (found >= 0) palIdx = found;
              }
              blockIndices.push(palIdx);
            }
          }
          const packedData = packCanvasData(blockIndices, cSize, bpp);
          const sx = bSize === 2 ? gx * 2 : gx * 3 + 1;
          const sy = bSize === 2 ? gy * 2 : gy * 3 + 1;
          blocks.push({
            x: sx,
            y: sy,
            block_type: blockType,
            canvas_data: packedData,
            direction: 0
          });
        }
      }

    } else if (isIlluminator) {
      for (let imgY = 0; imgY < h; imgY++) {
        const mindY = h - 1 - imgY;
        for (let imgX = 0; imgX < w; imgX++) {
          const cell = pixelGrid[imgY][imgX];
          if (cell) {
            const parts = cell.replace("rgba(", "").replace(")", "").split(",");
            const alphaVal = parseInt(parts[3], 10);
            const rgba = [
              parseInt(parts[0], 10) || 0,
              parseInt(parts[1], 10) || 0,
              parseInt(parts[2], 10) || 0,
              Number.isNaN(alphaVal) ? 255 : alphaVal
            ];
            blocks.push({
              x: imgX,
              y: mindY,
              block_type: "illuminator",
              color_rgba: rgba,
              direction: 0
            });
          }
        }
      }
    } else {
      // Standard sorter / inverted-sorter
      for (let imgY = 0; imgY < h; imgY++) {
        const mindY = h - 1 - imgY;
        for (let imgX = 0; imgX < w; imgX++) {
          const cell = pixelGrid[imgY][imgX];
          if (cell) {
            blocks.push({
              x: imgX,
              y: mindY,
              block_type: blockType || "sorter",
              item_name: cell,
              direction: 0
            });
          }
        }
      }
    }

    const schematic = new MindustrySchematic({
      width: schematicWidth,
      height: schematicHeight,
      name: schematicName,
      description: "Generated by MinArt (Client-Side)",
      blocks,
      labels: schematicTags
    });

    const mschBytes = await schematic.toMschBytes();
    const schematicBase64 = uint8ArrayToBase64(mschBytes);
    const schemacode = schematic.toSchemacode();

    return {
      schematic,
      mschBytes,
      schematic_base64: schematicBase64,
      schemacode,
      mlog: fullMlog,
      pixel_grid: pixelGrid,
      color_grid: colorGrid,
      item_counts: itemCounts,
      total_blocks: blocks.length,
      total_air: totalAir,
      width: w,
      height: h,
      schematic_width: schematicWidth,
      schematic_height: schematicHeight
    };
  }

  // --- Client File Download Triggers ---

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function downloadMschBytes(bytes, filename = "art.msch") {
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    downloadBlob(blob, filename.endsWith(".msch") ? filename : filename + ".msch");
  }

  function downloadText(text, filename = "art.txt", mimeType = "text/plain;charset=utf-8") {
    const blob = new Blob([text], { type: mimeType });
    downloadBlob(blob, filename);
  }

  async function schematicToViewResult(schem) {
    const w = Math.max(1, schem.width);
    const h = Math.max(1, schem.height);

    const pixelGrid = Array.from({ length: h }, () => new Array(w).fill(null));
    const colorGrid = Array.from({ length: h }, () => new Array(w).fill(null));
    const itemCounts = {};
    const blockTypeCounts = {};

    for (const b of schem.blocks) {
      const bType = b.block_type || "sorter";
      blockTypeCounts[bType] = (blockTypeCounts[bType] || 0) + 1;
      const imgY = h - 1 - b.y;
      const imgX = b.x;

      let cellVal = null;
      let hexVal = null;

      if (b.item_name && ITEMS_BY_NAME[b.item_name]) {
        cellVal = b.item_name;
        hexVal = ITEMS_BY_NAME[b.item_name].hex;
        itemCounts[b.item_name] = (itemCounts[b.item_name] || 0) + 1;
      } else if (b.color_rgba) {
        const [r, g, bVal, a] = b.color_rgba;
        cellVal = `rgba(${r},${g},${bVal},${a !== undefined ? a : 255})`;
        hexVal = `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bVal.toString(16).padStart(2, "0")}`;
      } else if (b.canvas_data) {
        cellVal = bType;
        hexVal = "#362944";
      } else {
        cellVal = bType;
        hexVal = "#5a5468";
      }

      if (imgY >= 0 && imgY < h && imgX >= 0 && imgX < w) {
        pixelGrid[imgY][imgX] = cellVal;
        colorGrid[imgY][imgX] = hexVal;
      }
    }

    let primaryBlockType = "sorter";
    const bTypeEntries = Object.entries(blockTypeCounts);
    if (bTypeEntries.length > 0) {
      primaryBlockType = bTypeEntries.sort((a, b) => b[1] - a[1])[0][0];
    }

    let rendererBlockType = "sorter";
    if (["sorter", "inverted-sorter", "illuminator", "canvas", "large-canvas"].includes(primaryBlockType)) {
      rendererBlockType = primaryBlockType;
    } else if (blockTypeCounts["large-logic-display"]) {
      rendererBlockType = "large-display";
    } else if (blockTypeCounts["logic-display"]) {
      rendererBlockType = "display-micro";
    }

    let displayInfo = null;
    if (rendererBlockType === "large-display" || rendererBlockType === "display-micro") {
      const dispTargetType = rendererBlockType === "large-display" ? "large-logic-display" : "logic-display";
      const singleDispSize = rendererBlockType === "large-display" ? 176 : 80;
      const dispBlocks = schem.blocks.filter(b => b.block_type === dispTargetType);
      const uniqueXs = new Set(dispBlocks.map(b => b.x));
      const uniqueYs = new Set(dispBlocks.map(b => b.y));
      const cols = Math.max(1, uniqueXs.size);
      const rows = Math.max(1, uniqueYs.size);
      displayInfo = {
        singleDispSize,
        cols,
        rows,
        totalDispW: cols * singleDispSize,
        totalDispH: rows * singleDispSize,
        displaySize: singleDispSize,
        fitMode: "contain",
        offsetX: 0,
        offsetY: 0,
        scale: 1
      };
    }

    let mlogCode = "";
    for (const b of schem.blocks) {
      if (b.processor_code) {
        mlogCode = b.processor_code;
        break;
      }
    }

    const totalBlocks = schem.blocks.length;
    const totalAir = Math.max(0, (w * h) - totalBlocks);

    const b64 = await schem.toBase64();
    const schemacode = schem.toSchemacode();

    return {
      success: true,
      schematic_name: schem.name || "Mindustry Art",
      schematic_description: schem.description || "",
      schematic_tags: schem.labels || [],
      width: w,
      height: h,
      schematic_width: w,
      schematic_height: h,
      schematicWidth: w,
      schematicHeight: h,
      displayInfo,
      block_type: rendererBlockType,
      total_blocks: totalBlocks,
      total_air: totalAir,
      item_counts: itemCounts,
      block_type_counts: blockTypeCounts,
      pixel_grid: pixelGrid,
      color_grid: colorGrid,
      schematic_base64: b64,
      schemacode: schemacode,
      mlog: mlogCode,
      blocks: schem.blocks.map(b => ({
        x: b.x,
        y: b.y,
        block_type: b.block_type,
        direction: b.direction || 0,
        item_name: b.item_name,
        color_rgba: b.color_rgba,
        links: b.processor_links,
        code: b.processor_code
      }))
    };
  }

  // Exported Public API
  return {
    ITEMS,
    ITEMS_BY_NAME,
    ITEMS_BY_ID,
    BLOCK_BUILD_COSTS,
    computeBuildCost,
    writeUtf,
    readUtf,
    packPosition,
    unpackPosition,
    packRgba,
    unpackRgba,
    packCanvasData,
    unpackCanvasData,
    compressZlib,
    decompressZlib,
    uint8ArrayToBase64,
    base64ToUint8Array,
    buildProcessorConfig,
    parseProcessorConfig,
    greedyRectMesh,
    generateDisplayMlog,
    generateClientSchematicData,
    schematicToViewResult,
    downloadBlob,
    downloadMschBytes,
    downloadText,
    MindustrySchematic
  };
});
