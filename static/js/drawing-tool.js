/**
 * MinArt Pixel Art Drawing Studio.
 * Allows drawing pixel art directly in the browser with real-time in-game Mindustry preview.
 * Synchronously reflects blocks, illuminator lights, and map tiles at 60 FPS.
 */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DrawingStudio = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  class DrawingStudio {
    constructor() {
      this.modal = null;
      this.canvas = null;
      this.ctx = null;
      this.gridCanvas = null;
      this.gridCtx = null;
      this.container = null;
      this.previewCanvas = null;
      this.previewWrapper = null;
      this.previewRenderer = null;
      this.previewEngine = null;

      // Dimensions & Canvas State
      this.width = 32;
      this.height = 32;
      this.scale = 14;
      this.minScale = 4;
      this.maxScale = 48;
      this.showGrid = true;

      // Tools & Color State
      this.tool = "pencil"; // pencil, bucket, eraser, eyedropper
      this.brushSize = 1;
      this.currentColor = "#d99d73"; // default Copper
      this.currentColorName = "Медь (@copper)";
      this.isAir = false;
      this.isDrawing = false;
      this.lastDrawX = null;
      this.lastDrawY = null;

      // Undo / Redo stacks (ImageData)
      this.undoStack = [];
      this.redoStack = [];
      this.maxHistory = 30;

      // Preview settings
      this.blockType = "sorter";
      this.viewMode = "simulation"; // simulation, map, pixel
      this.syncTimer = null;
      this.latestResult = null;

      // Callbacks
      this.onApplyCallback = null;
      this.showToastCallback = null;
    }

    init(options = {}) {
      this.onApplyCallback = options.onApply || null;
      this.showToastCallback = options.showToast || console.log;

      this.modal = document.getElementById("drawingStudioModal");
      if (!this.modal) return;

      this.canvas = document.getElementById("drawingCanvas");
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      this.gridCanvas = document.getElementById("drawingGridCanvas");
      this.gridCtx = this.gridCanvas.getContext("2d");
      this.container = document.getElementById("studioCanvasContainer");

      this.previewCanvas = document.getElementById("studioPreviewCanvas");
      this.previewWrapper = document.getElementById("studioPreviewViewport");

      // Initialize SchematicRenderer & ClientEngine for Studio Live Preview
      if (window.SchematicRenderer && this.previewCanvas && this.previewWrapper) {
        this.previewRenderer = new window.SchematicRenderer(this.previewCanvas, this.previewWrapper);
        this.previewRenderer.viewMode = this.viewMode;
        this._copyMainRendererSprites();
      }
      if (window.ClientEngine) {
        this.previewEngine = new window.ClientEngine();
      }

      this._bindUI();
      this._buildPaletteSwatches();
      this.setDimensions(32, 32, false);
    }

    _copyMainRendererSprites() {
      if (!this.previewRenderer) return;
      if (window.renderer) {
        if (window.renderer.compositeImages && Object.keys(window.renderer.compositeImages).length > 0) {
          this.previewRenderer.compositeImages = window.renderer.compositeImages;
        }
        if (window.renderer.illuminatorBaseImg) {
          this.previewRenderer.illuminatorBaseImg = window.renderer.illuminatorBaseImg;
        }
      }
    }

    _bindUI() {
      // Close button & backdrop click
      const closeBtn = document.getElementById("closeDrawingStudioBtn");
      if (closeBtn) {
        closeBtn.addEventListener("click", () => this.close());
      }
      this.modal.addEventListener("click", (e) => {
        if (e.target === this.modal) this.close();
      });

      // Keyboard shortcuts inside studio
      window.addEventListener("keydown", (e) => {
        if (!this.isOpen()) return;
        if (e.key === "Escape") {
          this.close();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) {
            this.redo();
          } else {
            this.undo();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
          e.preventDefault();
          this.redo();
          return;
        }
        // Tool shortcuts
        const key = e.key.toLowerCase();
        if (key === "b") this.setTool("pencil");
        else if (key === "g") this.setTool("bucket");
        else if (key === "e") this.setTool("eraser");
        else if (key === "i") this.setTool("eyedropper");
      });

      // Preset dimensions
      const dimPills = document.querySelectorAll("#studioDimPills .studio-dim-pill");
      dimPills.forEach((pill) => {
        pill.addEventListener("click", () => {
          dimPills.forEach((p) => p.classList.remove("active"));
          pill.classList.add("active");
          const dim = parseInt(pill.dataset.dim, 10) || 32;
          this.setDimensions(dim, dim, true);
        });
      });

      // Tool buttons
      const toolMap = {
        toolPencil: "pencil",
        toolBucket: "bucket",
        toolEraser: "eraser",
        toolEyedropper: "eyedropper"
      };
      Object.entries(toolMap).forEach(([id, toolName]) => {
        const btn = document.getElementById(id);
        if (btn) {
          btn.addEventListener("click", () => this.setTool(toolName));
        }
      });

      // Brush sizes
      const brushBtns = document.querySelectorAll(".brush-size-btn");
      brushBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          brushBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.brushSize = parseInt(btn.dataset.size, 10) || 1;
        });
      });

      // Undo / Redo / Clear
      const undoBtn = document.getElementById("drawUndoBtn");
      const redoBtn = document.getElementById("drawRedoBtn");
      const clearBtn = document.getElementById("drawClearBtn");
      if (undoBtn) undoBtn.addEventListener("click", () => this.undo());
      if (redoBtn) redoBtn.addEventListener("click", () => this.redo());
      if (clearBtn) clearBtn.addEventListener("click", () => this.clearCanvas());

      // Grid toggle & Zoom buttons
      const gridToggleBtn = document.getElementById("drawGridToggleBtn");
      if (gridToggleBtn) {
        gridToggleBtn.addEventListener("click", () => {
          this.showGrid = !this.showGrid;
          gridToggleBtn.classList.toggle("active", this.showGrid);
          this._renderGrid();
        });
      }

      const zoomInBtn = document.getElementById("drawZoomInBtn");
      const zoomOutBtn = document.getElementById("drawZoomOutBtn");
      if (zoomInBtn) zoomInBtn.addEventListener("click", () => this.zoom(1.25));
      if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => this.zoom(0.8));

      // Container mouse wheel zoom
      if (this.container) {
        this.container.addEventListener("wheel", (e) => {
          e.preventDefault();
          if (e.deltaY < 0) {
            this.zoom(1.15);
          } else {
            this.zoom(0.85);
          }
        }, { passive: false });
      }

      // Custom Color Picker & Air button
      const customColorInput = document.getElementById("studioCustomColorInput");
      if (customColorInput) {
        customColorInput.addEventListener("input", (e) => {
          this.setColor(e.target.value, `Цвет RGB (${e.target.value})`, false);
        });
      }

      const airBtn = document.getElementById("studioAirBtn");
      if (airBtn) {
        airBtn.addEventListener("click", () => {
          this.setColor("rgba(0,0,0,0)", "Воздух (Пусто)", true);
        });
      }

      // Drawing Mouse & Touch Handlers
      this._bindDrawingEvents();

      // In-game view mode buttons (Blocks, Map, Pixel)
      const viewBtns = document.querySelectorAll(".studio-view-btn");
      viewBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          viewBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.viewMode = btn.dataset.mode;
          if (this.previewRenderer) {
            this.previewRenderer.viewMode = this.viewMode;
            this.previewRenderer.render();
          }
        });
      });

      // Block Type selector
      const blockSelect = document.getElementById("studioBlockTypeSelect");
      if (blockSelect) {
        blockSelect.addEventListener("change", (e) => {
          this.blockType = e.target.value;
          this.syncPreview(true);
        });
      }

      // Action buttons: Copy schematic, Apply, Download .msch
      const copyBtn = document.getElementById("studioCopyMschBtn");
      if (copyBtn) {
        copyBtn.addEventListener("click", () => this.copySchematic());
      }

      const applyBtn = document.getElementById("studioApplyBtn");
      if (applyBtn) {
        applyBtn.addEventListener("click", () => this.applyToMain());
      }

      const downloadBtn = document.getElementById("studioDownloadMschBtn");
      if (downloadBtn) {
        downloadBtn.addEventListener("click", () => this.downloadSchematic());
      }

      window.addEventListener("minartLanguageChanged", () => {
        this._buildPaletteSwatches();
        if (this.isOpen()) {
          this.syncPreview(false);
        }
      });
    }

    _bindDrawingEvents() {
      const getPos = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const x = Math.floor((clientX - rect.left) / (rect.width / this.width));
        const y = Math.floor((clientY - rect.top) / (rect.height / this.height));
        return {
          x: Math.max(0, Math.min(this.width - 1, x)),
          y: Math.max(0, Math.min(this.height - 1, y)),
          inside: clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
        };
      };

      const coordsBadge = document.getElementById("studioCoordsBadge");

      const onPointerDown = (e) => {
        const pos = getPos(e);
        if (!pos.inside) return;
        e.preventDefault();

        this._saveHistory();

        if (this.tool === "bucket") {
          this._floodFill(pos.x, pos.y, this.isAir ? null : this.currentColor);
          this.syncPreview(true);
          return;
        }

        if (this.tool === "eyedropper") {
          this._pickColor(pos.x, pos.y);
          return;
        }

        this.isDrawing = true;
        this.lastDrawX = pos.x;
        this.lastDrawY = pos.y;
        this._plotPixel(pos.x, pos.y);
        this.syncPreview(false);
      };

      const onPointerMove = (e) => {
        const pos = getPos(e);
        if (coordsBadge) {
          coordsBadge.textContent = `X: ${pos.x}, Y: ${pos.y}`;
        }

        if (!this.isDrawing) return;
        e.preventDefault();

        // Connect previous point and current point via Bresenham's line algorithm
        this._drawLine(this.lastDrawX, this.lastDrawY, pos.x, pos.y);
        this.lastDrawX = pos.x;
        this.lastDrawY = pos.y;
        this.syncPreview(false);
      };

      const onPointerUp = () => {
        if (this.isDrawing) {
          this.isDrawing = false;
          this.lastDrawX = null;
          this.lastDrawY = null;
          this.syncPreview(true);
        }
      };

      // Mouse events on canvas container
      this.canvas.addEventListener("mousedown", onPointerDown);
      window.addEventListener("mousemove", onPointerMove);
      window.addEventListener("mouseup", onPointerUp);

      // Touch events
      this.canvas.addEventListener("touchstart", onPointerDown, { passive: false });
      window.addEventListener("touchmove", onPointerMove, { passive: false });
      window.addEventListener("touchend", onPointerUp);
    }

    _plotPixel(x, y) {
      const half = Math.floor(this.brushSize / 2);
      for (let ox = 0; ox < this.brushSize; ox++) {
        for (let oy = 0; oy < this.brushSize; oy++) {
          const px = x - half + ox;
          const py = y - half + oy;
          if (px >= 0 && px < this.width && py >= 0 && py < this.height) {
            if (this.isAir || this.tool === "eraser") {
              this.ctx.clearRect(px, py, 1, 1);
            } else {
              this.ctx.fillStyle = this.currentColor;
              this.ctx.fillRect(px, py, 1, 1);
            }
          }
        }
      }
    }

    _drawLine(x0, y0, x1, y1) {
      if (x0 === null || y0 === null) {
        this._plotPixel(x1, y1);
        return;
      }
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;

      let curX = x0;
      let curY = y0;

      while (true) {
        this._plotPixel(curX, curY);
        if (curX === x1 && curY === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          curX += sx;
        }
        if (e2 < dx) {
          err += dx;
          curY += sy;
        }
      }
    }

    _floodFill(startX, startY, fillColorHex) {
      const imgData = this.ctx.getImageData(0, 0, this.width, this.height);
      const data32 = new Uint32Array(imgData.data.buffer);
      const w = this.width;
      const h = this.height;

      const startIndex = startY * w + startX;
      const targetColor = data32[startIndex];

      let fillColor32 = 0x00000000; // transparent
      if (fillColorHex) {
        const rgb = this._hexToRgb(fillColorHex);
        // Little-endian ABGR: A << 24 | B << 16 | G << 8 | R
        fillColor32 = (0xff << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0];
      }

      if (targetColor === fillColor32) return;

      const queue = [startIndex];
      const visited = new Uint8Array(w * h);
      visited[startIndex] = 1;

      while (queue.length > 0) {
        const idx = queue.pop();
        data32[idx] = fillColor32;

        const cx = idx % w;
        const cy = Math.floor(idx / w);

        // 4 directions
        const neighbors = [
          cx > 0 ? idx - 1 : -1,
          cx < w - 1 ? idx + 1 : -1,
          cy > 0 ? idx - w : -1,
          cy < h - 1 ? idx + w : -1
        ];

        for (const n of neighbors) {
          if (n !== -1 && !visited[n] && data32[n] === targetColor) {
            visited[n] = 1;
            queue.push(n);
          }
        }
      }

      this.ctx.putImageData(imgData, 0, 0);
    }

    _pickColor(x, y) {
      const pixel = this.ctx.getImageData(x, y, 1, 1).data;
      if (pixel[3] < 10) {
        this.setColor("rgba(0,0,0,0)", "Воздух (Пусто)", true);
      } else {
        const hex = "#" + ((1 << 24) + (pixel[0] << 16) + (pixel[1] << 8) + pixel[2]).toString(16).slice(1);
        const item = window.MindustryCore ? window.MindustryCore.ITEMS.find((it) => it.hex.toLowerCase() === hex.toLowerCase()) : null;
        const name = item ? `${item.ru} (@${item.name})` : `Цвет (${hex})`;
        this.setColor(hex, name, false);
      }
      this.setTool("pencil");
    }

    _hexToRgb(hex) {
      let clean = hex.replace("#", "");
      if (clean.length === 3) {
        clean = clean.split("").map((c) => c + c).join("");
      }
      const num = parseInt(clean, 16);
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }

    _buildPaletteSwatches() {
      const grid = document.getElementById("studioSwatchesGrid");
      if (!grid) return;
      grid.innerHTML = "";

      const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
      const items = (window.MindustryCore && window.MindustryCore.ITEMS) || [
        { name: "copper", hex: "#d99d73", ru: "Медь", en: "Copper" },
        { name: "lead", hex: "#8c7fa9", ru: "Свинец", en: "Lead" },
        { name: "metaglass", hex: "#ebeef5", ru: "Метастекло", en: "Metaglass" },
        { name: "graphite", hex: "#b2c6d2", ru: "Графит", en: "Graphite" },
        { name: "sand", hex: "#f7cba4", ru: "Песок", en: "Sand" },
        { name: "coal", hex: "#272727", ru: "Уголь", en: "Coal" },
        { name: "titanium", hex: "#8da1e3", ru: "Титан", en: "Titanium" },
        { name: "thorium", hex: "#f9a3c7", ru: "Торий", en: "Thorium" },
        { name: "scrap", hex: "#777777", ru: "Металлолом", en: "Scrap" },
        { name: "silicon", hex: "#53565c", ru: "Кремний", en: "Silicon" },
        { name: "plastanium", hex: "#cbd97f", ru: "Пластаний", en: "Plastanium" },
        { name: "phase-fabric", hex: "#f4ba6e", ru: "Фазовая ткань", en: "Phase Fabric" },
        { name: "surge-alloy", hex: "#f3e979", ru: "Кинетический сплав", en: "Surge Alloy" },
        { name: "spore-pod", hex: "#7457ce", ru: "Споры", en: "Spore Pod" },
        { name: "blast-compound", hex: "#ff795e", ru: "Взрывчатка", en: "Blast Compound" },
        { name: "pyratite", hex: "#ffaa5f", ru: "Пиротит", en: "Pyratite" },
        { name: "beryllium", hex: "#3a8f64", ru: "Бериллий", en: "Beryllium" },
        { name: "tungsten", hex: "#768a9a", ru: "Вольфрам", en: "Tungsten" },
        { name: "oxide", hex: "#e4ffd6", ru: "Оксид", en: "Oxide" },
        { name: "carbide", hex: "#89769a", ru: "Карбид", en: "Carbide" },
        { name: "fissile-matter", hex: "#5e988d", ru: "Делящийся мат.", en: "Fissile Matter" },
        { name: "dormant-cyst", hex: "#df824d", ru: "Спящая циста", en: "Dormant Cyst" }
      ];

      items.forEach((item) => {
        const itemLabel = lang === "ru" ? (item.ru || item.name) : (item.en || item.name || item.ru);
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.className = "studio-swatch-item";
        swatch.dataset.hex = item.hex;
        swatch.dataset.name = `${itemLabel} (@${item.name})`;
        swatch.title = `${itemLabel} (@${item.name}) — ${item.hex}`;

        swatch.innerHTML = `
          <span class="swatch-color" style="background-color: ${item.hex};"></span>
          <span class="swatch-label">${itemLabel}</span>
        `;

        swatch.addEventListener("click", () => {
          this.setColor(item.hex, `${itemLabel} (@${item.name})`, false);
        });

        grid.appendChild(swatch);
      });
    }

    setColor(colorHex, name, isAir = false) {
      this.currentColor = colorHex;
      this.currentColorName = name;
      this.isAir = isAir;

      const swatch = document.getElementById("activeColorSwatch");
      const nameEl = document.getElementById("activeColorName");
      const hexEl = document.getElementById("activeColorHex");
      const customInput = document.getElementById("studioCustomColorInput");
      const airBtn = document.getElementById("studioAirBtn");

      if (swatch) {
        if (isAir) {
          swatch.style.backgroundColor = "transparent";
          swatch.classList.add("air-pattern");
        } else {
          swatch.style.backgroundColor = colorHex;
          swatch.classList.remove("air-pattern");
        }
      }
      if (nameEl) nameEl.textContent = name;
      if (hexEl) hexEl.textContent = isAir ? "rgba(0,0,0,0)" : colorHex;
      if (!isAir && customInput && colorHex.startsWith("#")) {
        customInput.value = colorHex;
      }
      if (airBtn) {
        airBtn.classList.toggle("active", isAir);
      }

      // Highlight active swatch in list
      const swatches = document.querySelectorAll(".studio-swatch-item");
      swatches.forEach((s) => {
        const match = !isAir && s.dataset.hex.toLowerCase() === colorHex.toLowerCase();
        s.classList.toggle("active", match);
      });

      if (this.tool === "eraser" && !isAir) {
        this.setTool("pencil");
      }
    }

    setTool(toolName) {
      this.tool = toolName;
      const toolBtns = {
        pencil: document.getElementById("toolPencil"),
        bucket: document.getElementById("toolBucket"),
        eraser: document.getElementById("toolEraser"),
        eyedropper: document.getElementById("toolEyedropper")
      };

      Object.entries(toolBtns).forEach(([name, btn]) => {
        if (btn) btn.classList.toggle("active", name === toolName);
      });

      if (this.canvas) {
        this.canvas.className = `draw-cursor-${toolName}`;
      }
    }

    setDimensions(newW, newH, preserveContent = true) {
      const oldW = this.width;
      const oldH = this.height;

      let tempCanvas = null;
      if (preserveContent && this.canvas && oldW > 0 && oldH > 0) {
        tempCanvas = document.createElement("canvas");
        tempCanvas.width = oldW;
        tempCanvas.height = oldH;
        tempCanvas.getContext("2d").drawImage(this.canvas, 0, 0);
      }

      this.width = Math.max(8, Math.min(128, newW));
      this.height = Math.max(8, Math.min(128, newH));

      this.canvas.width = this.width;
      this.canvas.height = this.height;

      // Adjust scale to fit comfortably in viewport
      this._autoFitScale();

      this.ctx.imageSmoothingEnabled = false;

      if (tempCanvas && preserveContent) {
        // Smoothly fit or preserve into new resolution
        this.ctx.drawImage(tempCanvas, 0, 0, oldW, oldH, 0, 0, this.width, this.height);
      } else {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }

      // Update dim pills active state
      const dimPills = document.querySelectorAll("#studioDimPills .studio-dim-pill");
      dimPills.forEach((p) => {
        const d = parseInt(p.dataset.dim, 10);
        p.classList.toggle("active", d === this.width && d === this.height);
      });

      this.undoStack = [];
      this.redoStack = [];
      this._updateHistoryButtons();
      this._renderGrid();
      this.syncPreview(true);
    }

    _autoFitScale() {
      if (!this.container) return;
      const rect = this.container.getBoundingClientRect();
      const availW = Math.max(260, (rect.width || 480) - 40);
      const availH = Math.max(260, (rect.height || 420) - 40);

      const fitScale = Math.floor(Math.min(availW / this.width, availH / this.height));
      this.scale = Math.max(this.minScale, Math.min(this.maxScale, fitScale || 14));
      this._updateCanvasSize();
    }

    _updateCanvasSize() {
      const displayW = this.width * this.scale;
      const displayH = this.height * this.scale;

      this.canvas.style.width = `${displayW}px`;
      this.canvas.style.height = `${displayH}px`;

      this.gridCanvas.width = displayW;
      this.gridCanvas.height = displayH;
      this.gridCanvas.style.width = `${displayW}px`;
      this.gridCanvas.style.height = `${displayH}px`;

      const checker = document.getElementById("studioCanvasChecker");
      if (checker) {
        checker.style.width = `${displayW}px`;
        checker.style.height = `${displayH}px`;
      }

      const zoomVal = document.getElementById("drawZoomVal");
      if (zoomVal) {
        zoomVal.textContent = `${Math.round((this.scale / 12) * 100)}%`;
      }

      this._renderGrid();
    }

    zoom(factor) {
      const newScale = Math.max(this.minScale, Math.min(this.maxScale, Math.round(this.scale * factor)));
      if (newScale !== this.scale) {
        this.scale = newScale;
        this._updateCanvasSize();
      }
    }

    _renderGrid() {
      if (!this.gridCtx) return;
      const w = this.gridCanvas.width;
      const h = this.gridCanvas.height;
      this.gridCtx.clearRect(0, 0, w, h);

      if (!this.showGrid || this.scale < 6) return;

      this.gridCtx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      this.gridCtx.lineWidth = 1;
      this.gridCtx.beginPath();

      for (let x = 0; x <= this.width; x++) {
        const px = Math.round(x * this.scale);
        this.gridCtx.moveTo(px + 0.5, 0);
        this.gridCtx.lineTo(px + 0.5, h);
      }

      for (let y = 0; y <= this.height; y++) {
        const py = Math.round(y * this.scale);
        this.gridCtx.moveTo(0, py + 0.5);
        this.gridCtx.lineTo(w, py + 0.5);
      }

      this.gridCtx.stroke();
    }

    _saveHistory() {
      const imgData = this.ctx.getImageData(0, 0, this.width, this.height);
      this.undoStack.push(imgData);
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
      }
      this.redoStack = [];
      this._updateHistoryButtons();
    }

    undo() {
      if (this.undoStack.length === 0) return;
      const current = this.ctx.getImageData(0, 0, this.width, this.height);
      this.redoStack.push(current);

      const prev = this.undoStack.pop();
      this.ctx.putImageData(prev, 0, 0);
      this._updateHistoryButtons();
      this.syncPreview(true);
    }

    redo() {
      if (this.redoStack.length === 0) return;
      const current = this.ctx.getImageData(0, 0, this.width, this.height);
      this.undoStack.push(current);

      const next = this.redoStack.pop();
      this.ctx.putImageData(next, 0, 0);
      this._updateHistoryButtons();
      this.syncPreview(true);
    }

    _updateHistoryButtons() {
      const undoBtn = document.getElementById("drawUndoBtn");
      const redoBtn = document.getElementById("drawRedoBtn");
      if (undoBtn) undoBtn.disabled = this.undoStack.length === 0;
      if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
    }

    clearCanvas(fillBgColor = null) {
      this._saveHistory();
      if (fillBgColor) {
        this.ctx.fillStyle = fillBgColor;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      } else {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
      this.syncPreview(true);
    }

    loadFromCanvas(sourceCanvas, targetW, targetH) {
      if (!sourceCanvas) return;
      const w = targetW || sourceCanvas.width || 32;
      const h = targetH || sourceCanvas.height || 32;
      this.setDimensions(w, h, false);
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(sourceCanvas, 0, 0, w, h);
      this._renderGrid();
      this.syncPreview(true);
    }

    _fitPreviewZoom() {
      if (!this.previewRenderer || !this.previewWrapper) return;
      this._copyMainRendererSprites();

      const rect = this.previewWrapper.getBoundingClientRect();
      const wrapW = rect.width > 50 ? rect.width : 450;
      const wrapH = rect.height > 50 ? rect.height : 400;

      const scaleX = (wrapW * 0.85) / this.width;
      const scaleY = (wrapH * 0.85) / this.height;
      const autoScale = Math.max(8, Math.min(36, Math.floor(Math.min(scaleX, scaleY)) || 14));

      this.previewRenderer.scale = autoScale;
      this.previewRenderer.panX = 0;
      this.previewRenderer.panY = 0;
      this.previewRenderer._updateTransform();
    }

    syncPreview(immediate = false) {
      if (!this.previewEngine || !this.previewRenderer) return;

      const runSync = () => {
        this._copyMainRendererSprites();
        const blockType = this.blockType;
        this.previewEngine.setPalette("all", new Set(), blockType);

        const opts = {
          width: this.width,
          height: this.height,
          gridCols: 1,
          gridRows: 1,
          ditherAlgorithm: "none", // Crisp pixel art with zero dithering noise
          ditherStrength: 1,
          colorMetric: "cie76",
          resample: "nearest",
          brightness: 1,
          contrast: 1,
          saturation: 1,
          alphaMode: "transparent",
          alphaThreshold: 128,
          backgroundItem: "coal",
          blockType: blockType,
          fitMode: "contain"
        };

        const result = this.previewEngine.processImage(this.canvas, opts);
        this.latestResult = result;

        this._fitPreviewZoom();
        this.previewRenderer.viewMode = this.viewMode;
        this.previewRenderer.setData(result, this.canvas);

        this._updateStats(result, opts);
      };

      if (immediate) {
        cancelAnimationFrame(this.syncTimer);
        runSync();
      } else {
        cancelAnimationFrame(this.syncTimer);
        this.syncTimer = requestAnimationFrame(runSync);
      }
    }

    _updateStats(result, opts) {
      const dimEl = document.getElementById("studioStatDim");
      const blocksEl = document.getElementById("studioStatBlocks");
      const airEl = document.getElementById("studioStatAir");
      const chipsEl = document.getElementById("studioResourceChips");

      const totalTiles = this.width * this.height;
      const airCount = result.totalAir !== undefined ? result.totalAir : 0;
      const blockCount = result.totalBlocks !== undefined ? result.totalBlocks : (totalTiles - airCount);

      if (dimEl) dimEl.textContent = `${this.width} × ${this.height}`;
      if (blocksEl) blocksEl.textContent = blockCount.toLocaleString();
      if (airEl) airEl.textContent = airCount.toLocaleString();

      if (chipsEl) {
        chipsEl.innerHTML = "";
        const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";

        if (opts.blockType === "illuminator") {
          chipsEl.innerHTML = `<span class="studio-chip-text">${lang === "ru" ? `💡 TrueColor RGB подсветка (${blockCount} светильников)` : `💡 TrueColor RGB lighting (${blockCount} illuminators)`}</span>`;
        } else if (opts.blockType === "display-micro") {
          chipsEl.innerHTML = `<span class="studio-chip-text">${lang === "ru" ? `📺 Логический дисплей 80×80 + микропроцессор` : `📺 Logic Display 80×80 + Microprocessor`}</span>`;
        } else if (result.itemCounts) {
          const sorted = Object.entries(result.itemCounts).sort((a, b) => b[1] - a[1]);
          if (sorted.length === 0) {
            chipsEl.innerHTML = `<span class="studio-chip-text" style="color: var(--text-muted);">${lang === "ru" ? `Холст пуст — выберите предмет внизу и рисуйте!` : `Canvas is empty — select an item below and start drawing!`}</span>`;
          } else {
            sorted.slice(0, 10).forEach(([itemName, count]) => {
              const item = window.MindustryCore ? window.MindustryCore.ITEMS_BY_NAME[itemName] : null;
              const hex = item ? item.hex : "#777777";
              const label = item ? (lang === "ru" ? (item.ru || item.name) : (item.name || item.ru)) : itemName;
              const chip = document.createElement("div");
              chip.className = "studio-item-chip";
              chip.title = `${label} (@${itemName}): ${count}`;
              chip.innerHTML = `
                <span class="chip-color" style="background-color: ${hex};"></span>
                <span class="chip-label">${label}: <b>${count}</b></span>
              `;
              chipsEl.appendChild(chip);
            });
          }
        }
      }
    }

    async copySchematic() {
      if (!this.latestResult || !window.MindustryCore) {
        this.syncPreview(true);
      }
      const opts = {
        width: this.width,
        height: this.height,
        gridCols: 1,
        gridRows: 1,
        ditherAlgorithm: "none",
        blockType: this.blockType,
        backgroundItem: "coal",
        alphaMode: "transparent"
      };

      try {
        const schemData = await window.MindustryCore.generateClientSchematicData(
          this.latestResult,
          {
            ...opts,
            schematicName: "minart-drawing",
            schematicTags: ["art", "pixelart"]
          }
        );
        await navigator.clipboard.writeText(schemData.schematic_base64);

        const copyBtn = document.getElementById("studioCopyMschBtn");
        const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
        const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
        if (copyBtn) {
          const oldText = copyBtn.innerHTML;
          copyBtn.innerHTML = `<span>✅ ${lang === "ru" ? "Скопировано в буфер!" : "Copied to clipboard!"}</span>`;
          copyBtn.style.background = "linear-gradient(135deg, #10b981, #059669)";
          setTimeout(() => {
            copyBtn.innerHTML = oldText;
            copyBtn.style.background = "";
          }, 2000);
        }

        if (this.showToastCallback) {
          this.showToastCallback(t("toast.copiedGame", "Schematic copied! In game press 'Import from Clipboard' (T)"), "📋");
        }
      } catch (err) {
        console.error("Copy schematic error:", err);
        if (this.showToastCallback) {
          const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
          this.showToastCallback(t("toast.error", "Could not copy schematic"), "⚠️");
        }
      }
    }

    async downloadSchematic() {
      if (!this.latestResult || !window.MindustryCore) {
        this.syncPreview(true);
      }
      const opts = {
        width: this.width,
        height: this.height,
        gridCols: 1,
        gridRows: 1,
        ditherAlgorithm: "none",
        blockType: this.blockType,
        backgroundItem: "coal",
        alphaMode: "transparent"
      };

      try {
        const schemData = await window.MindustryCore.generateClientSchematicData(
          this.latestResult,
          {
            ...opts,
            schematicName: "minart-drawing",
            schematicTags: ["art", "pixelart"]
          }
        );
        window.MindustryCore.downloadMschBytes(schemData.mschBytes, "minart-drawing.msch");
        if (this.showToastCallback) {
          const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
          this.showToastCallback(lang === "ru" ? "Файл схемы .msch сохранен!" : "Schematic file .msch downloaded!", "💾");
        }
      } catch (err) {
        console.error("Download schematic error:", err);
      }
    }

    applyToMain() {
      if (this.onApplyCallback) {
        this.onApplyCallback({
          canvas: this.canvas,
          width: this.width,
          height: this.height,
          blockType: this.blockType
        });
      }
      this.close();
      if (this.showToastCallback) {
        const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
        this.showToastCallback(t("toast.applied", "Artwork applied to main editor!"), "🎨");
      }
    }

    open(sourceCanvasToEdit = null) {
      if (!this.modal) return;
      this.modal.style.display = "flex";
      document.body.style.overflow = "hidden";

      // If sourceCanvasToEdit is provided, load it
      if (sourceCanvasToEdit && sourceCanvasToEdit.width > 0) {
        const w = sourceCanvasToEdit.width;
        const h = sourceCanvasToEdit.height;
        this.loadFromCanvas(sourceCanvasToEdit, w, h);
      } else {
        this._autoFitScale();
        this.syncPreview(true);
      }

      // Next frame ensure layout reflow and crisp fit
      requestAnimationFrame(() => {
        this._autoFitScale();
        this._fitPreviewZoom();
        this.syncPreview(true);
      });
    }

    close() {
      if (!this.modal) return;
      this.modal.style.display = "none";
      document.body.style.overflow = "";
    }

    isOpen() {
      return this.modal && this.modal.style.display !== "none";
    }
  }

  return DrawingStudio;
});
