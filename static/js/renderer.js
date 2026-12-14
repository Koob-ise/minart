/**
 * Canvas Renderer with Mindustry Sorter & Illuminator Simulation, Zoom & Pan, and Pixel Inspector.
 */

class SchematicRenderer {
  constructor(canvas, wrapper) {
    this.canvas = canvas;
    this.wrapper = wrapper;
    this.ctx = canvas.getContext("2d");

    this.scale = 8;
    this.panX = 0;
    this.panY = 0;
    this.isDragging = false;
    this.startX = 0;
    this.startY = 0;

    this.showGrid = true;
    this.showBezels = true;
    this.mapNightMode = true;
    this.viewMode = "simulation"; // "simulation", "map", "pixel", "source"

    this.currentResult = null;
    this.sourceCanvas = null;
    this.liveDisplayActive = false;

    this.onHoverCallback = null;

    this.sorterSpritesReady = false;
    this.sorterCompositeCache = new Map();
    this.illuminatorBaseImg = null;
    this._initSprites();

    this._setupEvents();
  }

  _initSprites() {
    const items = [
      { name: "copper", hex: "#d99d73" },
      { name: "lead", hex: "#8c7fa9" },
      { name: "metaglass", hex: "#ebeef5" },
      { name: "graphite", hex: "#b2c6d2" },
      { name: "sand", hex: "#f7cba4" },
      { name: "coal", hex: "#272727" },
      { name: "titanium", hex: "#8da1e3" },
      { name: "thorium", hex: "#f9a3c7" },
      { name: "scrap", hex: "#777777" },
      { name: "silicon", hex: "#53565c" },
      { name: "plastanium", hex: "#cbd97f" },
      { name: "phase-fabric", hex: "#f4ba6e" },
      { name: "surge-alloy", hex: "#f3e979" },
      { name: "spore-pod", hex: "#7457ce" },
      { name: "blast-compound", hex: "#ff795e" },
      { name: "pyratite", hex: "#ffaa5f" },
      { name: "beryllium", hex: "#3a8f64" },
      { name: "tungsten", hex: "#768a9a" },
      { name: "oxide", hex: "#e4ffd6" },
      { name: "carbide", hex: "#89769a" },
      { name: "fissile-matter", hex: "#5e988d" },
      { name: "dormant-cyst", hex: "#df824d" }
    ];

    const loadImage = (src) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
          console.warn("Could not load sprite:", src);
          resolve(null);
        };
        img.src = src;
      });
    };

    const loadAll = async () => {
      try {
        const [
          sorterImg,
          invertedImg,
          illuminatorImg,
          microProcImg,
          logicProcImg,
          memoryCellImg,
          logicDispImg,
          largeLogicDispImg
        ] = await Promise.all([
          loadImage("/static/assets/sprites/sorter.png"),
          loadImage("/static/assets/sprites/inverted-sorter.png"),
          loadImage("/static/assets/sprites/illuminator.png"),
          loadImage("/static/assets/sprites/micro-processor.png"),
          loadImage("/static/assets/sprites/logic-processor.png"),
          loadImage("/static/assets/sprites/memory-cell.png"),
          loadImage("/static/assets/sprites/logic-display.png"),
          loadImage("/static/assets/sprites/large-logic-display.png")
        ]);

        if (illuminatorImg) {
          this.illuminatorBaseImg = illuminatorImg;
        }
        this.blockSprites = {
          "micro-processor": microProcImg,
          "logic-processor": logicProcImg,
          "memory-cell": memoryCellImg,
          "logic-display": logicDispImg,
          "large-logic-display": largeLogicDispImg
        };

        const itemImages = {};
        await Promise.all(items.map(async (item) => {
          const img = await loadImage(`/static/assets/sprites/items/item-${item.name}.png`);
          if (img) itemImages[item.name] = img;
        }));

        const createComposite = (baseImg, itemImg, itemHex, isInverted = false) => {
          const c = document.createElement("canvas");
          c.width = 32;
          c.height = 32;
          const ctx = c.getContext("2d");
          ctx.imageSmoothingEnabled = false;

          // 1. Fill base with item color (Mindustry's Fill.square underneath)
          if (itemHex) {
            ctx.fillStyle = itemHex;
            ctx.fillRect(0, 0, 32, 32);
          } else {
            ctx.fillStyle = isInverted ? "#2b2533" : "#242630";
            ctx.fillRect(0, 0, 32, 32);
          }

          // 2. Draw metallic sorter chassis with transparent center cutout
          if (baseImg) {
            ctx.drawImage(baseImg, 0, 0, 32, 32);
          }

          // 3. For inverted sorter, add subtle distinctive purple hue
          if (isInverted) {
            ctx.fillStyle = "rgba(139, 92, 246, 0.22)";
            ctx.fillRect(0, 0, 32, 32);
          }

          return c;
        };

        if (sorterImg) {
          this.sorterCompositeCache.set("sorter:none", createComposite(sorterImg, null, null, false));
        }
        if (invertedImg) {
          this.sorterCompositeCache.set("inverted-sorter:none", createComposite(invertedImg, null, null, true));
        }

        for (const item of items) {
          if (sorterImg) {
            this.sorterCompositeCache.set(`sorter:${item.name}`, createComposite(sorterImg, null, item.hex, false));
          }
          if (invertedImg) {
            this.sorterCompositeCache.set(`inverted-sorter:${item.name}`, createComposite(invertedImg, null, item.hex, true));
          }
        }

        this.sorterSpritesReady = true;
        if (this.currentResult) {
          this.render();
        }
      } catch (e) {
        console.warn("Sprite loading error:", e);
      }
    };

    loadAll();
  }

  _setupEvents() {
    this.wrapper.addEventListener("mousedown", (e) => {
      this.isDragging = true;
      this.startX = e.clientX - this.panX;
      this.startY = e.clientY - this.panY;
    });

    window.addEventListener("mouseup", () => {
      this.isDragging = false;
    });

    this.wrapper.addEventListener("mousemove", (e) => {
      if (this.isDragging) {
        this.panX = e.clientX - this.startX;
        this.panY = e.clientY - this.startY;
        this._updateTransform();
      }
      this._handleHover(e);
    });

    this.wrapper.addEventListener("wheel", (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.2 : 0.833;
      this.zoom(zoomFactor, e.clientX, e.clientY);
    }, { passive: false });

    // Touch support
    let touchStartDist = 0;
    this.wrapper.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        this.isDragging = true;
        this.startX = e.touches[0].clientX - this.panX;
        this.startY = e.touches[0].clientY - this.panY;
      } else if (e.touches.length === 2) {
        touchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    });

    this.wrapper.addEventListener("touchmove", (e) => {
      if (e.touches.length === 1 && this.isDragging) {
        this.panX = e.touches[0].clientX - this.startX;
        this.panY = e.touches[0].clientY - this.startY;
        this._updateTransform();
      } else if (e.touches.length === 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (touchStartDist > 0) {
          this.zoom(dist / touchStartDist);
          touchStartDist = dist;
        }
      }
    });

    this.wrapper.addEventListener("touchend", () => {
      this.isDragging = false;
    });
  }

  zoom(factor) {
    const isDisplaySim = this.currentResult && (this.currentResult.blockType === "display-micro" || this.currentResult.blockType === "large-display") && this.viewMode === "simulation";
    const maxScale = isDisplaySim ? 16 : 64;
    const newScale = Math.max(1, Math.min(maxScale, this.scale * factor));
    this.scale = newScale;
    this.render();
  }

  resetView() {
    this.panX = 0;
    this.panY = 0;
    if (this.currentResult) {
      const isDisplay = (this.currentResult.blockType === "display-micro" || this.currentResult.blockType === "large-display");
      const dInfo = this.currentResult.displayInfo;
      let totalW, totalH;
      if (this.viewMode === "map") {
        const margin = 4;
        totalW = this.currentResult.width + margin * 2;
        totalH = this.currentResult.height + margin * 2;
      } else if (isDisplay && this.viewMode === "simulation" && this.currentResult.schematicWidth) {
        totalW = this.currentResult.schematicWidth * 32;
        totalH = this.currentResult.schematicHeight * 32;
      } else if (isDisplay && dInfo) {
        totalW = dInfo.totalDispW || dInfo.displaySize;
        totalH = dInfo.totalDispH || dInfo.displaySize;
      } else {
        totalW = this.currentResult.width;
        totalH = this.currentResult.height;
      }
      const rect = this.wrapper.getBoundingClientRect();
      const fitW = (rect.width * 0.8) / totalW;
      const fitH = (rect.height * 0.8) / totalH;
      if (isDisplay && this.viewMode === "simulation") {
        this.scale = Math.max(1, Math.min(16, Math.floor(Math.min(fitW, fitH) * 4) || 1));
      } else {
        this.scale = Math.max(1, Math.min(32, Math.floor(Math.min(fitW, fitH)) || 1));
      }
    } else {
      this.scale = 12;
    }
    this._updateTransform();
    this.render();
  }

  _updateTransform() {
    this.canvas.style.transform = `translate(calc(-50% + ${this.panX}px), calc(-50% + ${this.panY}px))`;
  }

  _handleHover(e) {
    if (!this.currentResult || !this.onHoverCallback) return;
    const rect = this.canvas.getBoundingClientRect();
    const clientX = e.clientX;
    const clientY = e.clientY;

    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      this.onHoverCallback(null);
      return;
    }

    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;

    if (this.viewMode === "map") {
      const margin = 4;
      const w = this.currentResult.width;
      const h = this.currentResult.height;
      const totalTilesW = w + margin * 2;
      const totalTilesH = h + margin * 2;
      const tileX = Math.floor(relX * totalTilesW);
      const tileY = Math.floor(relY * totalTilesH);
      const artX = tileX - margin;
      const artY = tileY - margin;
      const mindustryY = h - 1 - artY;

      if (artX >= 0 && artX < w && artY >= 0 && artY < h) {
        const cellVal = this.currentResult.pixelGrid[artY][artX];
        const hexColor = this.currentResult.colorGrid[artY][artX];
        this.onHoverCallback({
          imgX: artX,
          imgY: artY,
          mindX: artX,
          mindY: mindustryY,
          cellVal: cellVal || "Блок",
          hexColor: hexColor || "#383a45",
          canvasInfo: null,
          displayInfo: null,
          mapInfo: {
            terrain: "Секторная карта",
            x: 100 + artX,
            y: 80 + mindustryY
          },
          blockType: this.currentResult.blockType
        });
      } else {
        this.onHoverCallback({
          imgX: tileX,
          imgY: tileY,
          mindX: tileX,
          mindY: totalTilesH - 1 - tileY,
          cellVal: null,
          hexColor: this.mapNightMode ? "#090b11" : "#181a23",
          canvasInfo: null,
          displayInfo: null,
          mapInfo: {
            terrain: "Поверхность карты (Базальт)",
            x: 100 + tileX - margin,
            y: 80 + (totalTilesH - 1 - tileY) - margin
          },
          blockType: "terrain"
        });
      }
      return;
    }

    const isCanvas = (this.currentResult.blockType === "canvas" || this.currentResult.blockType === "large-canvas");
    const isDisplay = (this.currentResult.blockType === "display-micro" || this.currentResult.blockType === "large-display");
    const dInfo = this.currentResult.displayInfo;

    if (isDisplay && dInfo) {
      if (this.viewMode === "simulation" && this.currentResult.blocks) {
        const schemW = this.currentResult.schematicWidth || 10;
        const schemH = this.currentResult.schematicHeight || 10;
        const canvasTileX = Math.floor(relX * schemW);
        const canvasTileY = Math.floor(relY * schemH);
        const mindustryX = canvasTileX;
        const mindustryY = schemH - 1 - canvasTileY;

        const blocks = this.currentResult.blocks;
        const getBlockSize = (b) => {
          const t = b.blockType || b.block_type;
          if (b.size) return b.size;
          if (t === "large-logic-display") return 6;
          if (t === "logic-display") return 3;
          if (t === "logic-processor") return 2;
          return 1;
        };

        let hitBlock = null;
        for (const b of blocks) {
          const bSize = getBlockSize(b);
          const bTileX0 = b.x - Math.floor((bSize - 1) / 2);
          const bTileY0 = b.y - Math.floor((bSize - 1) / 2);
          const bCanvasY0 = schemH - (bTileY0 + bSize);
          if (canvasTileX >= bTileX0 && canvasTileX < bTileX0 + bSize &&
              canvasTileY >= bCanvasY0 && canvasTileY < bCanvasY0 + bSize) {
            hitBlock = { block: b, size: bSize, tileX0: bTileX0, tileY0: bTileY0, canvasY0: bCanvasY0 };
            break;
          }
        }

        if (hitBlock) {
          const b = hitBlock.block;
          const bType = b.blockType || b.block_type;
          const isProc = (bType === "logic-processor" || bType === "micro-processor");
          if (isProc) {
            const isLogic = (bType === "logic-processor");
            const name = isLogic ? "Логический процессор (@logic-processor)" : "Микропроцессор (@micro-processor)";
            const targetStr = (b.gridX !== undefined && b.gridY !== undefined) ? ` -> Дисплей [${b.gridX + 1}, ${b.gridY + 1}]` : "";
            this.onHoverCallback({
              imgX: canvasTileX,
              imgY: canvasTileY,
              mindX: b.x,
              mindY: b.y,
              cellVal: name,
              hexColor: isLogic ? "#38bdf8" : "#f59e0b",
              canvasInfo: null,
              displayInfo: null,
              processorInfo: {
                type: name,
                x: b.x,
                y: b.y,
                target: targetStr
              },
              blockType: bType
            });
            return;
          } else {
            // Display Block
            const singleDispSize = dInfo.singleDispSize || (hitBlock.size === 6 ? 176 : 80);
            const pxRelX = Math.max(0, Math.min(0.999, (relX * schemW - hitBlock.tileX0) / hitBlock.size));
            const pxRelY = Math.max(0, Math.min(0.999, (relY * schemH - hitBlock.canvasY0) / hitBlock.size));
            const screenPxX = Math.floor(pxRelX * singleDispSize);
            const screenPxY = Math.floor(pxRelY * singleDispSize);
            const gx = b.gridX !== undefined ? b.gridX : 0;
            const gy = b.gridY !== undefined ? b.gridY : 0;
            const compX = gx * singleDispSize + screenPxX;
            const compY = (dInfo.rows - 1 - gy) * singleDispSize + screenPxY;

            const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
            let cellVal = lang === "ru" ? "Пиксель дисплея" : "Display Pixel";
            let hexColor = "#12141a";
            if (!this.liveDisplayActive && this.currentResult.pixelGrid && this.currentResult.pixelGrid.length === dInfo.totalDispH && this.currentResult.pixelGrid[compY] && this.currentResult.pixelGrid[compY][compX]) {
              cellVal = this.currentResult.pixelGrid[compY][compX];
              hexColor = this.currentResult.colorGrid[compY][compX];
            }
            this.onHoverCallback({
              imgX: compX,
              imgY: compY,
              mindX: screenPxX,
              mindY: singleDispSize - 1 - screenPxY,
              cellVal: cellVal,
              hexColor: hexColor,
              canvasInfo: null,
              displayInfo: {
                dispX: screenPxX,
                dispY: singleDispSize - 1 - screenPxY,
                type: `Дисплей [${gx + 1}, ${gy + 1}] (${singleDispSize}×${singleDispSize} px)`,
                procType: hitBlock.size === 6 ? "@logic-processor" : "@micro-processor"
              },
              blockType: bType
            });
            return;
          }
        } else {
          // Hover over empty schematic floor
          this.onHoverCallback({
            imgX: canvasTileX,
            imgY: canvasTileY,
            mindX: mindustryX,
            mindY: mindustryY,
            cellVal: null,
            hexColor: "#10131c",
            canvasInfo: null,
            displayInfo: null,
            blockType: "air"
          });
          return;
        }
      }

      const isLarge = this.currentResult.blockType === "large-display";
      const totalW = dInfo.totalDispW || dInfo.displaySize;
      const totalH = dInfo.totalDispH || dInfo.displaySize;
      const screenX = Math.floor(relX * totalW);
      const screenY = Math.floor(relY * totalH);
      const mindustryY = totalH - 1 - screenY;

      let cellVal = "Фон дисплея";
      let hexColor = "#12141a";
      let imgX = 0;
      let imgY = 0;

      if (dInfo.fitMode === "contain") {
        if (screenX >= dInfo.offsetX && screenX < dInfo.offsetX + dInfo.dispContentW &&
            screenY >= dInfo.offsetY && screenY < dInfo.offsetY + dInfo.dispContentH) {
          imgX = Math.floor((screenX - dInfo.offsetX) / dInfo.scale);
          imgY = Math.floor((screenY - dInfo.offsetY) / dInfo.scale);
          imgX = Math.max(0, Math.min(this.currentResult.width - 1, imgX));
          imgY = Math.max(0, Math.min(this.currentResult.height - 1, imgY));
          cellVal = this.currentResult.pixelGrid[imgY][imgX];
          hexColor = this.currentResult.colorGrid[imgY][imgX];
        }
      } else {
        imgX = Math.floor(screenX * (this.currentResult.width / totalW));
        imgY = Math.floor(screenY * (this.currentResult.height / totalH));
        imgX = Math.max(0, Math.min(this.currentResult.width - 1, imgX));
        imgY = Math.max(0, Math.min(this.currentResult.height - 1, imgY));
        cellVal = this.currentResult.pixelGrid[imgY][imgX];
        hexColor = this.currentResult.colorGrid[imgY][imgX];
      }

      this.onHoverCallback({
        imgX: screenX,
        imgY: screenY,
        mindX: screenX,
        mindY: mindustryY,
        cellVal: cellVal || "Пиксель дисплея",
        hexColor: hexColor || "#12141a",
        canvasInfo: null,
        displayInfo: {
          dispX: screenX,
          dispY: mindustryY,
          type: `${dInfo.cols || 1}×${dInfo.rows || 1} (${totalW}×${totalH} px)`,
          procType: isLarge ? "@logic-processor" : "@micro-processor"
        },
        blockType: this.currentResult.blockType
      });
      return;
    }

    const imgX = Math.floor(relX * this.currentResult.width);
    const imgY = Math.floor(relY * this.currentResult.height);

    if (imgX >= 0 && imgX < this.currentResult.width && imgY >= 0 && imgY < this.currentResult.height) {
      const cellVal = this.currentResult.pixelGrid[imgY][imgX];
      const hexColor = this.currentResult.colorGrid[imgY][imgX];
      const mindustryY = this.currentResult.height - 1 - imgY;
      let canvasInfo = null;

      if (isCanvas) {
        const cSize = this.currentResult.blockType === "canvas" ? 12 : 24;
        const bSize = this.currentResult.blockType === "canvas" ? 2 : 3;
        const gx = Math.floor(imgX / cSize);
        const gy = Math.floor(mindustryY / cSize);
        const schemX = bSize === 2 ? gx * 2 : (gx * 3 + 1);
        const schemY = bSize === 2 ? gy * 2 : (gy * 3 + 1);
        const px = imgX % cSize;
        const py = imgY % cSize;
        canvasInfo = { schemX, schemY, px, py, gx, gy };
      }

      this.onHoverCallback({
        imgX,
        imgY,
        mindX: imgX,
        mindY: mindustryY,
        cellVal,
        hexColor,
        canvasInfo,
        displayInfo: null,
        blockType: this.currentResult.blockType || "sorter"
      });
    } else {
      this.onHoverCallback(null);
    }
  }

  setData(result, sourceCanvas) {
    if (result) {
      result.pixelGrid = result.pixelGrid || result.pixel_grid;
      result.colorGrid = result.colorGrid || result.color_grid;
      result.blockType = result.blockType || result.block_type || "sorter";
    }
    this.currentResult = result;
    this.sourceCanvas = sourceCanvas;
    this.render();
  }

  render() {
    if (!this.currentResult) return;
    const res = this.currentResult;
    const w = res.width;
    const h = res.height;
    const pixelGrid = res.pixelGrid || res.pixel_grid;
    const colorGrid = res.colorGrid || res.color_grid;
    const blockType = res.blockType || res.block_type || "sorter";
    const displayInfo = res.displayInfo;
    const tileSize = Math.max(1, Math.round(this.scale));
    const isCanvas = (blockType === "canvas" || blockType === "large-canvas");
    const isDisplay = (blockType === "display-micro" || blockType === "large-display");
    const isIlluminator = (blockType === "illuminator");
    const isInverted = (blockType === "inverted-sorter");

    const renderW = (isDisplay && displayInfo) ? (displayInfo.totalDispW || displayInfo.displaySize) : w;
    const renderH = (isDisplay && displayInfo) ? (displayInfo.totalDispH || displayInfo.displaySize) : h;

    const tilePx = (isDisplay && this.viewMode === "simulation" && this.currentResult.schematicWidth)
      ? Math.max(12, Math.round(8 * this.scale))
      : tileSize;

    if (isDisplay && this.viewMode === "simulation" && this.currentResult.schematicWidth) {
      this.canvas.width = this.currentResult.schematicWidth * tilePx;
      this.canvas.height = this.currentResult.schematicHeight * tilePx;
    } else {
      this.canvas.width = renderW * tileSize;
      this.canvas.height = renderH * tileSize;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.viewMode === "source" && this.sourceCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.sourceCanvas, 0, 0, this.canvas.width, this.canvas.height);
      return;
    }

    if (this.viewMode === "map") {
      this._renderMapPreview(ctx, tileSize);
      return;
    }

    if (isDisplay && displayInfo) {
      // Ultra-fast buffer rendering via offscreen ImageData (< 2ms even for 704x704)
      if (!this._offscreenDisplayCanvas) {
        this._offscreenDisplayCanvas = document.createElement("canvas");
      }
      if (this._offscreenDisplayCanvas.width !== renderW || this._offscreenDisplayCanvas.height !== renderH) {
        this._offscreenDisplayCanvas.width = renderW;
        this._offscreenDisplayCanvas.height = renderH;
      }
      if (!this.liveDisplayActive) {
        const offCtx = this._offscreenDisplayCanvas.getContext("2d");
        const imgData = offCtx.createImageData(renderW, renderH);
        const data32 = new Uint32Array(imgData.data.buffer);
        // Fill background #12141a (0xFF1a1412 in little-endian ABGR)
        data32.fill(0xFF1a1412);

        const hexCache = new Map();
        const parseHexToAbgr = (hex) => {
          if (!hex) return 0xFF1a1412;
          let val = hexCache.get(hex);
          if (val !== undefined) return val;
          const r = parseInt(hex.slice(1, 3), 16) || 0;
          const g = parseInt(hex.slice(3, 5), 16) || 0;
          const b = parseInt(hex.slice(5, 7), 16) || 0;
          val = (255 << 24) | (b << 16) | (g << 8) | r;
          hexCache.set(hex, val);
          return val;
        };

        if (displayInfo.fitMode === "contain") {
          const offX = displayInfo.offsetX;
          const offY = displayInfo.offsetY;
          const scale = displayInfo.scale;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const hex = colorGrid[y][x];
              if (!hex) continue;
              const abgr = parseHexToAbgr(hex);
              const startX = Math.max(0, Math.min(renderW, Math.round(offX + x * scale)));
              const startY = Math.max(0, Math.min(renderH, Math.round(offY + y * scale)));
              const endX = Math.max(0, Math.min(renderW, Math.round(offX + (x + 1) * scale)));
              const endY = Math.max(0, Math.min(renderH, Math.round(offY + (y + 1) * scale)));
              for (let py = startY; py < endY; py++) {
                const row = py * renderW;
                for (let px = startX; px < endX; px++) {
                  data32[row + px] = abgr;
                }
              }
            }
          }
        } else {
          const stepX = renderW / w;
          const stepY = renderH / h;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const hex = colorGrid[y][x];
              if (!hex) continue;
              const abgr = parseHexToAbgr(hex);
              const startX = Math.max(0, Math.min(renderW, Math.round(x * stepX)));
              const startY = Math.max(0, Math.min(renderH, Math.round(y * stepY)));
              const endX = Math.max(0, Math.min(renderW, Math.round((x + 1) * stepX)));
              const endY = Math.max(0, Math.min(renderH, Math.round((y + 1) * stepY)));
              for (let py = startY; py < endY; py++) {
                const row = py * renderW;
                for (let px = startX; px < endX; px++) {
                  data32[row + px] = abgr;
                }
              }
            }
          }
        }
        offCtx.putImageData(imgData, 0, 0);
      }

      // Simulation mode for display schematic: renders the in-game schematic with bezels & processors
      if (this.viewMode === "simulation" && this.currentResult.blocks) {
        this._renderDisplaySchematic(ctx, tilePx);
        return;
      }

      // Blit crisp pixelated image to canvas (Pixel-art mode)
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._offscreenDisplayCanvas, 0, 0, this.canvas.width, this.canvas.height);

      if (this.showBezels) {
        // Draw prominent multi-display bezels and screen badges
        const singleW = displayInfo.singleDispSize * tileSize;
        const singleH = displayInfo.singleDispSize * tileSize;
        const cols = displayInfo.cols || 1;
        const rows = displayInfo.rows || 1;

        // Outer boundary frame around whole video wall
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = Math.max(4, Math.floor(tileSize * 0.6));
        ctx.strokeRect(0, 0, this.canvas.width, this.canvas.height);

        if (cols > 1 || rows > 1) {
          // High-contrast dark bezel gap between screens
          ctx.strokeStyle = "#090d16";
          ctx.lineWidth = Math.max(4, Math.floor(tileSize * 0.6));
          ctx.beginPath();
          for (let c = 1; c < cols; c++) {
            const sx = c * singleW;
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, this.canvas.height);
          }
          for (let r = 1; r < rows; r++) {
            const sy = r * singleH;
            ctx.moveTo(0, sy);
            ctx.lineTo(this.canvas.width, sy);
          }
          ctx.stroke();

          // Metallic bezel seam highlights
          ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let c = 1; c < cols; c++) {
            const sx = c * singleW;
            ctx.moveTo(sx - 1, 0);
            ctx.lineTo(sx - 1, this.canvas.height);
            ctx.moveTo(sx + 1, 0);
            ctx.lineTo(sx + 1, this.canvas.height);
          }
          for (let r = 1; r < rows; r++) {
            const sy = r * singleH;
            ctx.moveTo(0, sy - 1);
            ctx.lineTo(this.canvas.width, sy - 1);
            ctx.moveTo(0, sy + 1);
            ctx.lineTo(this.canvas.width, sy + 1);
          }
          ctx.stroke();

          // Screen badges in top-left of each individual display
          let screenNum = 1;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const bx = c * singleW + 8;
              const by = r * singleH + 8;
              const badgeText = `📺 Дисплей ${screenNum}`;
              ctx.font = "11px -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif";
              const tw = ctx.measureText(badgeText).width;

              ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
              if (ctx.roundRect) {
                ctx.beginPath();
                ctx.roundRect(bx, by, tw + 14, 20, 4);
                ctx.fill();
              } else {
                ctx.fillRect(bx, by, tw + 14, 20);
              }
              ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
              ctx.lineWidth = 1;
              if (ctx.roundRect) {
                ctx.beginPath();
                ctx.roundRect(bx, by, tw + 14, 20, 4);
                ctx.stroke();
              } else {
                ctx.strokeRect(bx, by, tw + 14, 20);
              }

              ctx.fillStyle = "#e2e8f0";
              ctx.fillText(badgeText, bx + 7, by + 14);
              screenNum++;
            }
          }
        }
      }
    } else {
      // Sorters, Illuminators, Canvases
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const cell = pixelGrid[y][x];
          const hex = colorGrid[y][x];
          const px = x * tileSize;
          const py = y * tileSize;

          if (!cell) {
            continue;
          }

          if (this.viewMode === "pixel" || isCanvas || tileSize < 6) {
            ctx.fillStyle = hex;
            ctx.fillRect(px, py, tileSize, tileSize);
          } else if (isIlluminator) {
            this._drawIlluminatorTile(ctx, px, py, tileSize, hex);
          } else {
            this._drawSorterTile(ctx, px, py, tileSize, cell, hex, isInverted);
          }
        }
      }
    }

    // Grid lines & Canvas block seams
    if (this.showGrid) {
      if (isCanvas) {
        const cSize = blockType === "canvas" ? 12 : 24;
        // Fine pixel grid
        if (tileSize >= 6) {
          ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= w; x++) {
            if (x % cSize !== 0) {
              ctx.moveTo(x * tileSize, 0);
              ctx.lineTo(x * tileSize, h * tileSize);
            }
          }
          for (let y = 0; y <= h; y++) {
            if (y % cSize !== 0) {
              ctx.moveTo(0, y * tileSize);
              ctx.lineTo(w * tileSize, y * tileSize);
            }
          }
          ctx.stroke();
        }

        // Heavy canvas block boundaries
        ctx.strokeStyle = "rgba(35, 30, 40, 0.9)";
        ctx.lineWidth = Math.max(1, Math.min(4, Math.floor(tileSize * 0.3)));
        ctx.beginPath();
        for (let x = 0; x <= w; x += cSize) {
          ctx.moveTo(x * tileSize, 0);
          ctx.lineTo(x * tileSize, h * tileSize);
        }
        for (let y = 0; y <= h; y += cSize) {
          ctx.moveTo(0, y * tileSize);
          ctx.lineTo(w * tileSize, y * tileSize);
        }
        ctx.stroke();

        // Outer chassis border
        ctx.strokeStyle = "#5a5468";
        ctx.lineWidth = Math.max(2, Math.floor(tileSize * 0.4));
        ctx.strokeRect(0, 0, w * tileSize, h * tileSize);

      } else if (isDisplay) {
        if (tileSize >= 4) {
          ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 0; x <= w; x++) {
            ctx.moveTo(x * tileSize, 0);
            ctx.lineTo(x * tileSize, h * tileSize);
          }
          for (let y = 0; y <= h; y++) {
            ctx.moveTo(0, y * tileSize);
            ctx.lineTo(w * tileSize, y * tileSize);
          }
          ctx.stroke();
        }

        if (this.showBezels) {
          // Dark display screen frame
          ctx.strokeStyle = "#252936";
          ctx.lineWidth = Math.max(3, Math.floor(tileSize * 0.4));
          ctx.strokeRect(0, 0, w * tileSize, h * tileSize);

          // Screen bezel cyan accent
          ctx.strokeStyle = "rgba(79, 148, 255, 0.35)";
          ctx.lineWidth = 1;
          ctx.strokeRect(1, 1, w * tileSize - 2, h * tileSize - 2);
        }

      } else if (tileSize >= 8) {
        ctx.strokeStyle = "rgba(0, 0, 0, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= w; x++) {
          ctx.moveTo(x * tileSize, 0);
          ctx.lineTo(x * tileSize, h * tileSize);
        }
        for (let y = 0; y <= h; y++) {
          ctx.moveTo(0, y * tileSize);
          ctx.lineTo(w * tileSize, y * tileSize);
        }
        ctx.stroke();
      }
    }
  }

  _drawSorterTile(ctx, x, y, size, itemName, itemHex, isInverted = false) {
    let cleanItem = itemName;
    if (cleanItem && typeof cleanItem === "string") {
      if (cleanItem.startsWith("@")) cleanItem = cleanItem.slice(1);
      if (cleanItem.startsWith("item-")) cleanItem = cleanItem.slice(5);
      cleanItem = cleanItem.toLowerCase();
    }

    const blockPrefix = isInverted ? "inverted-sorter" : "sorter";
    const cacheKey = `${blockPrefix}:${cleanItem || "none"}`;

    // 1. Authentic composited Mindustry sprite (metallic sorter chassis + item icon)
    if (this.sorterCompositeCache && this.sorterCompositeCache.has(cacheKey)) {
      const sprite = this.sorterCompositeCache.get(cacheKey);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, x, y, size, size);
      return;
    }

    // 2. Base sorter sprite with center item indicator fallback
    const baseKey = `${blockPrefix}:none`;
    if (this.sorterCompositeCache && this.sorterCompositeCache.has(baseKey)) {
      const baseSprite = this.sorterCompositeCache.get(baseKey);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(baseSprite, x, y, size, size);

      if (itemHex) {
        const half = size / 2;
        const r = Math.max(2, Math.floor(size * 0.22));
        ctx.fillStyle = itemHex;
        ctx.beginPath();
        ctx.arc(x + half, y + half, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      return;
    }

    // 3. Procedural chassis fallback (if sprites are loading or offline)
    ctx.fillStyle = isInverted ? "#433947" : "#383a45";
    ctx.fillRect(x, y, size, size);

    ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    ctx.fillRect(x, y, size, 1);
    ctx.fillRect(x, y, 1, size);

    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(x, y + size - 1, size, 1);
    ctx.fillRect(x + size - 1, y, 1, size);

    const inset = Math.max(1, Math.floor(size * 0.15));
    const innerSize = size - (inset * 2);
    ctx.fillStyle = isInverted ? "#231e28" : "#1e2029";
    ctx.fillRect(x + inset, y + inset, innerSize, innerSize);

    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    const midY = y + Math.floor(size / 2);
    ctx.fillRect(x + inset, midY, innerSize, 1);

    if (itemHex) {
      const half = size / 2;
      const r = Math.max(2, Math.floor(size * 0.28));
      ctx.fillStyle = itemHex;
      ctx.beginPath();
      ctx.moveTo(x + half, y + half - r);
      ctx.lineTo(x + half + r, y + half);
      ctx.lineTo(x + half, y + half + r);
      ctx.lineTo(x + half - r, y + half);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  _drawIlluminatorTile(ctx, x, y, size, lightHex) {
    if (this.illuminatorBaseImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.illuminatorBaseImg, x, y, size, size);
    } else {
      ctx.fillStyle = "#2c2e38";
      ctx.fillRect(x, y, size, size);

      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(x, y, size, 1);
      ctx.fillRect(x, y, 1, size);
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(x, y + size - 1, size, 1);
      ctx.fillRect(x + size - 1, y, 1, size);
    }

    const half = size / 2;
    const cx = x + half;
    const cy = y + half;
    const radius = Math.max(2, size * 0.35);

    // Glowing bulb with radial gradient
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.35, lightHex);
    grad.addColorStop(1.0, lightHex);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright bulb glint
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.beginPath();
    ctx.arc(cx - radius * 0.25, cy - radius * 0.25, Math.max(1, radius * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }

  _renderDisplaySchematic(ctx, tileSize) {
    const res = this.currentResult;
    const schemW = res.schematicWidth || 10;
    const schemH = res.schematicHeight || 10;
    const dInfo = res.displayInfo;
    const singleDispSize = dInfo ? dInfo.singleDispSize : (res.blockType === "large-display" ? 176 : 80);
    const gridRows = dInfo ? (dInfo.rows || 1) : 1;

    // 1. Draw Blueprint Floor Background
    ctx.fillStyle = "#10131c";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Fine tile grid
    ctx.strokeStyle = "rgba(42, 53, 76, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= schemW; x++) {
      ctx.moveTo(x * tileSize, 0);
      ctx.lineTo(x * tileSize, schemH * tileSize);
    }
    for (let y = 0; y <= schemH; y++) {
      ctx.moveTo(0, y * tileSize);
      ctx.lineTo(schemW * tileSize, y * tileSize);
    }
    ctx.stroke();

    // Blueprint schematic border
    ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, schemW * tileSize - 2, schemH * tileSize - 2);

    const blocks = res.blocks || [];
    const getBlockSize = (b) => {
      const t = b.blockType || b.block_type;
      if (b.size) return b.size;
      if (t === "large-logic-display") return 6;
      if (t === "logic-display" || t === "hyper-processor" || t === "overdrive-dome") return 3;
      if (t === "logic-processor" || t === "memory-bank" || t === "overdrive-projector") return 2;
      return 1;
    };

    const displays = [];
    const processors = [];
    for (const b of blocks) {
      const t = b.blockType || b.block_type;
      if (t === "logic-display" || t === "large-logic-display") {
        displays.push(b);
      } else if (t === "micro-processor" || t === "logic-processor" || t === "hyper-processor") {
        processors.push(b);
      }
    }

    // Deduce gridX and gridY for displays if missing
    let minDispCx = Infinity, minDispCy = Infinity;
    const dispSize = displays.length > 0 ? getBlockSize(displays[0]) : 3;
    for (const d of displays) {
      if (d.x < minDispCx) minDispCx = d.x;
      if (d.y < minDispCy) minDispCy = d.y;
    }
    for (const d of displays) {
      if (d.gridX === undefined) {
        d.gridX = Math.round((d.x - minDispCx) / dispSize);
        d.gridY = Math.round((d.y - minDispCy) / dispSize);
      }
    }

    // 2. Draw Logic Link Lines (drawn underneath blocks)
    ctx.save();
    for (const p of processors) {
      const pSize = getBlockSize(p);
      const pTileX0 = p.x - Math.floor((pSize - 1) / 2);
      const pTileY0 = p.y - Math.floor((pSize - 1) / 2);
      const procCxPx = (pTileX0 + pSize / 2) * tileSize;
      const procCyPx = (schemH - (pTileY0 + pSize / 2)) * tileSize;

      // Find target display
      let targetDisp = null;
      if (p.targetDispCx !== undefined && p.targetDispCy !== undefined) {
        targetDisp = displays.find(d => d.x === p.targetDispCx && d.y === p.targetDispCy);
      }
      if (!targetDisp && p.links && p.links[0]) {
        const link = p.links[0];
        const ldx = Array.isArray(link) ? link[1] : link.dx;
        const ldy = Array.isArray(link) ? link[2] : link.dy;
        const tCx = p.x + ldx;
        const tCy = p.y + ldy;
        targetDisp = displays.find(d => d.x === tCx && d.y === tCy);
      }
      if (!targetDisp && p.gridX !== undefined && p.gridY !== undefined) {
        targetDisp = displays.find(d => d.gridX === p.gridX && d.gridY === p.gridY);
      }
      if (!targetDisp && displays.length > 0) {
        targetDisp = displays[0];
      }

      if (targetDisp) {
        const dSize = getBlockSize(targetDisp);
        const dTileX0 = targetDisp.x - Math.floor((dSize - 1) / 2);
        const dTileY0 = targetDisp.y - Math.floor((dSize - 1) / 2);
        const dispCxPx = (dTileX0 + dSize / 2) * tileSize;
        const dispCyPx = (schemH - (dTileY0 + dSize / 2)) * tileSize;

        // Glowing outer glow
        ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
        ctx.lineWidth = Math.max(3, Math.floor(tileSize * 0.12));
        ctx.beginPath();
        ctx.moveTo(procCxPx, procCyPx);
        ctx.lineTo(dispCxPx, dispCyPx);
        ctx.stroke();

        // High-tech dashed link line
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = Math.max(1.5, Math.floor(tileSize * 0.05));
        ctx.setLineDash([Math.max(3, tileSize * 0.15), Math.max(3, tileSize * 0.15)]);
        ctx.beginPath();
        ctx.moveTo(procCxPx, procCyPx);
        ctx.lineTo(dispCxPx, dispCyPx);
        ctx.stroke();
        ctx.setLineDash([]);

        // Connection node glow dots
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(procCxPx, procCyPx, Math.max(2, tileSize * 0.08), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(dispCxPx, dispCyPx, Math.max(2, tileSize * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Draw Memory Cells (if any)
    const memCellSprite = this.blockSprites && this.blockSprites["memory-cell"];
    for (const b of blocks) {
      const t = b.blockType || b.block_type;
      if (t === "memory-cell" || t === "memory-bank") {
        const mSize = t === "memory-bank" ? 2 : 1;
        const mTileX0 = b.x - Math.floor((mSize - 1) / 2);
        const mTileY0 = b.y - Math.floor((mSize - 1) / 2);
        const bx = mTileX0 * tileSize;
        const by = (schemH - (mTileY0 + mSize)) * tileSize;
        const bw = mSize * tileSize;
        if (memCellSprite) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(memCellSprite, bx, by, bw, bw);
        } else {
          ctx.fillStyle = "#3a4052";
          ctx.fillRect(bx, by, bw, bw);
        }
      }
    }

    // 4. Draw Display Blocks
    for (const d of displays) {
      const dSize = getBlockSize(d);
      const dTileX0 = d.x - Math.floor((dSize - 1) / 2);
      const dTileY0 = d.y - Math.floor((dSize - 1) / 2);
      const bx = dTileX0 * tileSize;
      const by = (schemH - (dTileY0 + dSize)) * tileSize;
      const bw = dSize * tileSize;
      const bh = dSize * tileSize;

      const sx = d.gridX * singleDispSize;
      const sy = (gridRows - 1 - d.gridY) * singleDispSize;

      this._drawDisplayBlock(ctx, bx, by, bw, bh, this._offscreenDisplayCanvas, sx, sy, singleDispSize, singleDispSize, this.showBezels, d.gridX, d.gridY, tileSize);
    }

    // 4. Draw Processor Blocks
    for (const p of processors) {
      const pSize = getBlockSize(p);
      const pTileX0 = p.x - Math.floor((pSize - 1) / 2);
      const pTileY0 = p.y - Math.floor((pSize - 1) / 2);
      const bx = pTileX0 * tileSize;
      const by = (schemH - (pTileY0 + pSize)) * tileSize;
      const bw = pSize * tileSize;
      const bh = pSize * tileSize;
      const isLogic = (pSize === 2);

      this._drawProcessorBlock(ctx, bx, by, bw, bh, isLogic, tileSize);
    }
  }

  _drawDisplayBlock(ctx, x, y, w, h, screenCanvas, sx, sy, sw, sh, showBezels, gx, gy, tileSize) {
    if (!showBezels) {
      // Seamless display: continuous artwork edge-to-edge
      ctx.imageSmoothingEnabled = false;
      if (screenCanvas) {
        ctx.drawImage(screenCanvas, sx, sy, sw, sh, x, y, w, h);
      }
      return;
    }

    const isLargeDisp = (w >= tileSize * 5);
    const dispSprite = this.blockSprites && (isLargeDisp ? this.blockSprites["large-logic-display"] : this.blockSprites["logic-display"]);
    if (dispSprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(dispSprite, x, y, w, h);
      const bezel = Math.max(2, Math.round(w * (isLargeDisp ? (8 / 192) : (8 / 96))));
      const innerX = x + bezel;
      const innerY = y + bezel;
      const innerW = w - bezel * 2;
      const innerH = h - bezel * 2;
      if (screenCanvas) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(screenCanvas, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
      }
      return;
    }

    // Realistic Mindustry Logic Display Bezel
    // 1. Outer metallic chassis
    ctx.fillStyle = "#1e222d";
    ctx.fillRect(x, y, w, h);

    // Bevel highlights
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(x, y, w, 2);
    ctx.fillRect(x, y, 2, h);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(x, y + h - 2, w, 2);
    ctx.fillRect(x + w - 2, y, 2, h);

    // Corner rivets
    const rSize = Math.max(1.5, Math.floor(tileSize * 0.08));
    ctx.fillStyle = "#4a5568";
    ctx.fillRect(x + 3, y + 3, rSize, rSize);
    ctx.fillRect(x + w - 3 - rSize, y + 3, rSize, rSize);
    ctx.fillRect(x + 3, y + h - 3 - rSize, rSize, rSize);
    ctx.fillRect(x + w - 3 - rSize, y + h - 3 - rSize, rSize, rSize);

    // 2. Recessed screen border
    const bezel = Math.max(3, Math.floor(tileSize * 0.22));
    const innerX = x + bezel;
    const innerY = y + bezel;
    const innerW = w - bezel * 2;
    const innerH = h - bezel * 2;

    ctx.fillStyle = "#0c0e14";
    ctx.fillRect(innerX - 1, innerY - 1, innerW + 2, innerH + 2);

    // 3. Draw screen content
    ctx.imageSmoothingEnabled = false;
    if (screenCanvas) {
      ctx.drawImage(screenCanvas, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
    }

    // 4. Subtle screen gloss / glass reflection
    ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
    ctx.beginPath();
    ctx.moveTo(innerX, innerY);
    ctx.lineTo(innerX + innerW, innerY);
    ctx.lineTo(innerX, innerY + innerH * 0.45);
    ctx.closePath();
    ctx.fill();

    // 5. Green status LED on bezel
    const ledR = Math.max(1.5, Math.floor(tileSize * 0.06));
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(x + bezel / 2, y + h - bezel / 2, ledR, 0, Math.PI * 2);
    ctx.fill();

    // Badge label if large enough
    if (tileSize >= 20) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.font = "bold 9px monospace";
      const lbl = `[${gx + 1},${gy + 1}]`;
      const tw = ctx.measureText(lbl).width;
      ctx.fillRect(innerX + 4, innerY + 4, tw + 6, 13);
      ctx.fillStyle = "#38bdf8";
      ctx.fillText(lbl, innerX + 7, innerY + 14);
    }
  }

  _drawProcessorBlock(ctx, x, y, w, h, isLogic, tileSize) {
    const procSprite = this.blockSprites && (isLogic ? this.blockSprites["logic-processor"] : this.blockSprites["micro-processor"]);
    if (procSprite) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(procSprite, x, y, w, h);
      return;
    }

    // Outer Chassis
    ctx.fillStyle = isLogic ? "#2b2d39" : "#24252e";
    ctx.fillRect(x, y, w, h);

    // Bevel highlights & shadow
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x + w - 1, y, 1, h);

    // Inner recessed chip bay
    const inset = Math.max(2, Math.floor(w * 0.14));
    const innerW = w - inset * 2;
    const innerH = h - inset * 2;
    ctx.fillStyle = "#16171f";
    ctx.fillRect(x + inset, y + inset, innerW, innerH);

    // Circuit trace lines
    ctx.strokeStyle = isLogic ? "rgba(56, 189, 248, 0.25)" : "rgba(245, 158, 11, 0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.moveTo(x + inset, cy);
    ctx.lineTo(x + w - inset, cy);
    ctx.moveTo(cx, y + inset);
    ctx.lineTo(cx, y + h - inset);
    ctx.stroke();

    // Glowing logic crystal core
    const coreR = Math.max(2, Math.floor(w * (isLogic ? 0.24 : 0.2)));
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    if (isLogic) {
      coreGrad.addColorStop(0, "#e0f2fe");
      coreGrad.addColorStop(0.4, "#38bdf8");
      coreGrad.addColorStop(1, "#0284c7");
    } else {
      coreGrad.addColorStop(0, "#fef3c7");
      coreGrad.addColorStop(0.4, "#f59e0b");
      coreGrad.addColorStop(1, "#b45309");
    }
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();

    // Center glint
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx - coreR * 0.3, cy - coreR * 0.3, Math.max(1, coreR * 0.3), 0, Math.PI * 2);
    ctx.fill();

    // Status LEDs
    const ledR = Math.max(1, Math.floor(tileSize * 0.05));
    ctx.fillStyle = "#22c55e"; // Power OK
    ctx.beginPath();
    ctx.arc(x + inset * 0.6, y + inset * 0.6, ledR, 0, Math.PI * 2);
    ctx.fill();

    if (isLogic) {
      ctx.fillStyle = "#38bdf8"; // Logic link active
      ctx.beginPath();
      ctx.arc(x + w - inset * 0.6, y + h - inset * 0.6, ledR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _renderMapPreview(ctx, tileSize) {
    const { width: w, height: h, pixelGrid, colorGrid, blockType, displayInfo } = this.currentResult;
    const margin = 4;
    const mapW = w + margin * 2;
    const mapH = h + margin * 2;
    const isIlluminator = (blockType === "illuminator");
    const isInverted = (blockType === "inverted-sorter");
    const isCanvas = (blockType === "canvas" || blockType === "large-canvas");
    const isDisplay = (blockType === "display-micro" || blockType === "large-display");
    const isNight = isIlluminator ? this.mapNightMode : false;

    this.canvas.width = mapW * tileSize;
    this.canvas.height = mapH * tileSize;

    // 1. Draw Mindustry Map Terrain Floor (Basalt / Dark Sector Ground)
    const baseFloor = isNight ? "#090b11" : "#181a23";
    ctx.fillStyle = baseFloor;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Procedural deterministic terrain noise & tiles
    const hash = (x, y) => {
      let n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };

    for (let ty = 0; ty < mapH; ty++) {
      for (let tx = 0; tx < mapW; tx++) {
        const rnd = hash(tx, ty);
        const px = tx * tileSize;
        const py = ty * tileSize;

        // Subtle tile variations
        if (rnd > 0.65) {
          ctx.fillStyle = isNight ? "rgba(255, 255, 255, 0.025)" : "rgba(255, 255, 255, 0.04)";
          ctx.fillRect(px, py, tileSize, tileSize);
        } else if (rnd < 0.25) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.15)";
          ctx.fillRect(px, py, tileSize, tileSize);
        }

        // Small rock pebbles / ground flecks
        if (rnd > 0.88 && tileSize >= 8) {
          ctx.fillStyle = isNight ? "#1a1f2c" : "#2d3345";
          const rSize = Math.max(1, Math.floor(tileSize * 0.15));
          ctx.fillRect(px + (rnd * 10 % (tileSize - 2)), py + (rnd * 20 % (tileSize - 2)), rSize, rSize);
        }
      }
    }

    // Mindustry Map chunk grid lines (every 8 tiles)
    ctx.strokeStyle = isNight ? "rgba(56, 189, 248, 0.07)" : "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= mapW; x += 8) {
      ctx.moveTo(x * tileSize, 0);
      ctx.lineTo(x * tileSize, mapH * tileSize);
    }
    for (let y = 0; y <= mapH; y += 8) {
      ctx.moveTo(0, y * tileSize);
      ctx.lineTo(mapW * tileSize, y * tileSize);
    }
    ctx.stroke();

    // 2. Draw Map Blocks as 1 solid tile/pixel of their respective color
    // In Mindustry, on the map/minimap, sorters and illuminators appear as exact 1-tile solid pixels of their configured color!
    const artPxX = margin * tileSize;
    const artPxY = margin * tileSize;
    const artPxW = w * tileSize;
    const artPxH = h * tileSize;

    if (isDisplay && this._offscreenDisplayCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._offscreenDisplayCanvas, artPxX, artPxY, artPxW, artPxH);
    } else {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const cell = pixelGrid[y][x];
          const hex = colorGrid[y][x];
          if (!cell || !hex) continue;

          const bx = (margin + x) * tileSize;
          const by = (margin + y) * tileSize;

          ctx.fillStyle = hex;
          ctx.fillRect(bx, by, tileSize, tileSize);
        }
      }

      // If grid enabled and zoomed in enough, draw subtle map tile borders
      if (this.showGrid && tileSize >= 8) {
        ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
        ctx.lineWidth = 1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (!pixelGrid[y][x]) continue;
            const bx = (margin + x) * tileSize;
            const by = (margin + y) * tileSize;
            ctx.strokeRect(bx, by, tileSize, tileSize);
          }
        }
      }
    }

    // 3. Authentic Mindustry Map HUD Radar Badge (top-right corner of map)
    this._drawMapHudOverlay(ctx, mapW, mapH, tileSize);
  }

  _drawMapHudOverlay(ctx, mapW, mapH, tileSize) {
    if (this.canvas.width < 160 || this.canvas.height < 120) return;
    const hudW = Math.min(180, this.canvas.width - 20);
    const hudH = 50;
    const hudX = this.canvas.width - hudW - 10;
    const hudY = 10;

    ctx.save();
    ctx.fillStyle = "rgba(13, 16, 24, 0.88)";
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(hudX, hudY, hudW, hudH, 6);
      ctx.fill();
    } else {
      ctx.fillRect(hudX, hudY, hudW, hudH);
    }
    ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
    ctx.lineWidth = 1;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(hudX, hudY, hudW, hudH, 6);
      ctx.stroke();
    } else {
      ctx.strokeRect(hudX, hudY, hudW, hudH);
    }

    // Mini radar circle
    const radarCx = hudX + 24;
    const radarCy = hudY + 25;
    const radarR = 16;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
    ctx.beginPath();
    ctx.arc(radarCx, radarCy, radarR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radarCx, radarCy, radarR * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(radarCx - radarR, radarCy); ctx.lineTo(radarCx + radarR, radarCy);
    ctx.moveTo(radarCx, radarCy - radarR); ctx.lineTo(radarCx, radarCy + radarR);
    ctx.stroke();

    // Radar blip
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(radarCx + 4, radarCy - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // HUD Text
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 10px monospace";
    ctx.fillText("КАРТА СЕКТОРА", hudX + 48, hudY + 18);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "9px monospace";
    ctx.fillText(`X: 124  Y: 96  •  1:${tileSize}`, hudX + 48, hudY + 32);
    ctx.fillText("Mindustry v7/v8", hudX + 48, hudY + 44);
    ctx.restore();
  }
}

window.SchematicRenderer = SchematicRenderer;

