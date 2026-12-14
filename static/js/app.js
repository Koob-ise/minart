/**
 * Main Frontend Application Logic.
 * Handles user interactions, image uploads, clipboard pasting, real-time conversions, and downloads.
 * Supports Sorters, Illuminators, and Erekir Canvases.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Elements
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const canvas = document.getElementById("previewCanvas");
  const canvasWrapper = document.getElementById("canvasWrapper");
  const pixelTooltip = document.getElementById("pixelTooltip");

  // Dimension controls
  const widthInput = document.getElementById("widthInput");
  const heightInput = document.getElementById("heightInput");
  const singleDimensionRow = document.getElementById("singleDimensionRow");
  const aspectRatioRow = document.getElementById("aspectRatioRow");
  const aspectRatioCheckbox = document.getElementById("aspectRatioCheckbox");
  const singlePresetsBar = document.getElementById("singlePresetsBar");
  const presetPills = document.querySelectorAll("#singlePresetsBar .preset-pill");

  // Multi-block Grid controls
  const multiBlockGridGroup = document.getElementById("multiBlockGridGroup");
  const gridSelectorTitle = document.getElementById("gridSelectorTitle");
  const gridInfoVal = document.getElementById("gridInfoVal");
  const gridPresetsBar = document.getElementById("gridPresetsBar");
  const gridColsInput = document.getElementById("gridColsInput");
  const gridRowsInput = document.getElementById("gridRowsInput");
  const displayBezelsRow = document.getElementById("displayBezelsRow");
  const displayBezelsCheckbox = document.getElementById("displayBezelsCheckbox");
  const bezelsToggleBtn = document.getElementById("bezelsToggleBtn");
  const mapNightToggleBtn = document.getElementById("mapNightToggleBtn");

  // Dithering & color controls
  const ditherSelect = document.getElementById("ditherSelect");
  const ditherStrengthInput = document.getElementById("ditherStrength");
  const ditherStrengthVal = document.getElementById("ditherStrengthVal");
  const colorMetricSelect = document.getElementById("colorMetricSelect");
  const resampleSelect = document.getElementById("resampleSelect");

  // Adjustments
  const brightnessInput = document.getElementById("brightness");
  const brightnessVal = document.getElementById("brightnessVal");
  const contrastInput = document.getElementById("contrast");
  const contrastVal = document.getElementById("contrastVal");
  const saturationInput = document.getElementById("saturation");
  const saturationVal = document.getElementById("saturationVal");

  // Transparency & blocks
  const alphaModeSelect = document.getElementById("alphaModeSelect");
  const alphaThresholdInput = document.getElementById("alphaThreshold");
  const alphaThresholdVal = document.getElementById("alphaThresholdVal");
  const blockTypeSelect = document.getElementById("blockTypeSelect");

  function getDisplayFitMode() {
    if (aspectRatioCheckbox) {
      return aspectRatioCheckbox.checked ? "contain" : "stretch";
    }
    return "contain";
  }

  // Palette tabs & grid
  const paletteTabs = document.querySelectorAll(".tab-btn");
  const paletteGrid = document.getElementById("paletteGrid");
  const paletteHeader = document.querySelector(".tab-row");

  // Toolbar buttons
  const viewBtns = document.querySelectorAll(".view-btn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const resetViewBtn = document.getElementById("resetViewBtn");
  const gridToggleBtn = document.getElementById("gridToggleBtn");

  // Stats elements
  const statDimensions = document.getElementById("statDimensions");
  const statBlocksLabel = document.getElementById("statBlocksLabel");
  const statBlocks = document.getElementById("statBlocks");
  const statAir = document.getElementById("statAir");
  const itemBreakdown = document.getElementById("itemBreakdown");

  // Output elements
  const b64CodeArea = document.getElementById("b64CodeArea");
  const schemacodeArea = document.getElementById("schemacodeArea");
  const mlogOutputBox = document.getElementById("mlogOutputBox");
  const mlogArea = document.getElementById("mlogArea");
  const mlogStats = document.getElementById("mlogStats");
  const copyB64Btn = document.getElementById("copyB64Btn");
  const copySchemacodeBtn = document.getElementById("copySchemacodeBtn");
  const copyMlogBtn = document.getElementById("copyMlogBtn");
  const downloadMschBtn = document.getElementById("downloadMschBtn");
  const downloadSdfBtn = document.getElementById("downloadSdfBtn");
  const downloadPngBtn = document.getElementById("downloadPngBtn");
  const toast = document.getElementById("toast");

  // Schematic Metadata Elements
  const schematicNameInput = document.getElementById("schematicNameInput");
  const schematicTagInput = document.getElementById("schematicTagInput");
  const tagQuickPicks = document.getElementById("tagQuickPicks");

  function setSchematicNameFromFilename(filename) {
    if (!filename || !schematicNameInput) return;
    let clean = filename.split("/").pop().split("\\").pop().replace(/\.[^/.]+$/, "");
    clean = clean.trim();
    if (clean) {
      schematicNameInput.value = clean;
    }
  }

  function getSchematicTags() {
    if (!schematicTagInput || !schematicTagInput.value) return ["art"];
    const tags = schematicTagInput.value
      .split(/[,;\s]+/)
      .map(t => t.trim().toLowerCase())
      .filter(Boolean);
    return tags.length > 0 ? tags : ["art"];
  }

  function syncTagQuickPicks() {
    if (!tagQuickPicks || !schematicTagInput) return;
    const currentTags = new Set(getSchematicTags());
    tagQuickPicks.querySelectorAll(".tag-chip").forEach(chip => {
      const tag = chip.dataset.tag.toLowerCase();
      chip.classList.toggle("active", currentTags.has(tag));
    });
  }

  // State
  let sourceImage = null;
  let sourceCanvas = document.createElement("canvas");
  let lockAspectRatio = true;
  let originalAspectRatio = 1.0;
  let currentPaletteCategory = "all";
  let disabledItems = new Set();
  let serverDebounceTimer = null;
  let latestServerResult = null;
  let activeAbortController = null;
  let serverSyncSeq = 0;

  const defaultCopyB64HTML = copyB64Btn ? copyB64Btn.innerHTML : "";
  const defaultCopySchemacodeHTML = copySchemacodeBtn ? copySchemacodeBtn.innerHTML : "";
  const defaultCopyMlogHTML = copyMlogBtn ? copyMlogBtn.innerHTML : "";

  function setSchematicOutputLoading(isLoading) {
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
    if (isLoading) {
      // Hide old code completely so user cannot copy obsolete schematic
      b64CodeArea.value = "";
      b64CodeArea.placeholder = lang === "ru" ? "⏳ Генерация новой схемы..." : "⏳ Generating schematic...";
      b64CodeArea.classList.add("loading-code");

      schemacodeArea.value = "";
      schemacodeArea.placeholder = lang === "ru" ? "⏳ Генерация Schemacode..." : "⏳ Generating Schemacode...";
      schemacodeArea.classList.add("loading-code");

      if (mlogArea) {
        mlogArea.value = "";
        mlogArea.placeholder = lang === "ru" ? "⏳ Генерация MLOG..." : "⏳ Generating MLOG...";
        mlogArea.classList.add("loading-code");
      }

      const genLabel = lang === "ru" ? "⏳ Генерация..." : "⏳ Generating...";
      if (copyB64Btn) {
        copyB64Btn.disabled = true;
        copyB64Btn.classList.add("btn-disabled");
        copyB64Btn.innerHTML = `<span>${genLabel}</span>`;
      }
      if (downloadMschBtn) {
        downloadMschBtn.disabled = true;
        downloadMschBtn.classList.add("btn-disabled");
      }
      if (copySchemacodeBtn) {
        copySchemacodeBtn.disabled = true;
        copySchemacodeBtn.classList.add("btn-disabled");
        copySchemacodeBtn.innerHTML = `<span>${genLabel}</span>`;
      }
      if (downloadSdfBtn) {
        downloadSdfBtn.disabled = true;
        downloadSdfBtn.classList.add("btn-disabled");
      }
      if (copyMlogBtn) {
        copyMlogBtn.disabled = true;
        copyMlogBtn.classList.add("btn-disabled");
        copyMlogBtn.innerHTML = `<span>${genLabel}</span>`;
      }
    } else {
      b64CodeArea.classList.remove("loading-code");
      schemacodeArea.classList.remove("loading-code");
      if (mlogArea) mlogArea.classList.remove("loading-code");

      if (copyB64Btn) {
        copyB64Btn.disabled = false;
        copyB64Btn.classList.remove("btn-disabled");
        copyB64Btn.innerHTML = `<span>${t("output.b64.copy", "Copy for Game")}</span>`;
      }
      if (downloadMschBtn) {
        downloadMschBtn.disabled = false;
        downloadMschBtn.classList.remove("btn-disabled");
      }
      if (copySchemacodeBtn) {
        copySchemacodeBtn.disabled = false;
        copySchemacodeBtn.classList.remove("btn-disabled");
        copySchemacodeBtn.innerHTML = `<span>${t("output.sdf.copy", "Copy Schemacode")}</span>`;
      }
      if (downloadSdfBtn) {
        downloadSdfBtn.disabled = false;
        downloadSdfBtn.classList.remove("btn-disabled");
      }
      if (copyMlogBtn) {
        copyMlogBtn.disabled = false;
        copyMlogBtn.classList.remove("btn-disabled");
        copyMlogBtn.innerHTML = `<span>${t("output.mlog.copy", "Copy MLOG")}</span>`;
      }
    }
  }

  const clientEngine = new ClientEngine();
  const renderer = new SchematicRenderer(canvas, canvasWrapper);
  window.renderer = renderer;

  // Setup hover inspector
  renderer.onHoverCallback = (info) => {
    if (!info) {
      pixelTooltip.style.display = "none";
      return;
    }
    pixelTooltip.style.display = "flex";
    const colorChip = pixelTooltip.querySelector(".tooltip-color-chip");
    const textSpan = pixelTooltip.querySelector(".tooltip-text");

    colorChip.style.backgroundColor = info.hexColor || "transparent";

    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
    const getItemName = (val) => {
      const item = CLIENT_ITEMS_BY_NAME[val];
      if (!item) return val;
      return lang === "ru" ? (item.ru || item.name) : (item.name || item.ru);
    };

    if (!info.cellVal) {
      if (info.mapInfo) {
        textSpan.innerHTML = `🌍 <b>${info.mapInfo.terrain}</b> | ${t("pixel.coords", "Coords:")} [X: <b>${info.mapInfo.x}</b>, Y: <b>${info.mapInfo.y}</b>]`;
      } else {
        textSpan.innerHTML = `X: <b>${info.mindX}</b>, Y: <b>${info.mindY}</b> | <b>${t("pixel.air", "Empty (Air)")}</b>`;
      }
    } else if (info.mapInfo) {
      if (info.blockType === "illuminator") {
        textSpan.innerHTML = `🗺️ <b>${info.mapInfo.terrain}</b> [${info.mapInfo.x}, ${info.mapInfo.y}] | 💡 <b>${t("pixel.light", "Light:")}</b> ${info.cellVal} (<b>${info.hexColor}</b>)`;
      } else {
        const itemLbl = getItemName(info.cellVal);
        textSpan.innerHTML = `🗺️ <b>${info.mapInfo.terrain}</b> [${info.mapInfo.x}, ${info.mapInfo.y}] | <b>${itemLbl}</b> (@${info.cellVal})`;
      }
    } else if (info.processorInfo) {
      textSpan.innerHTML = `⚙️ <b>${info.processorInfo.type}</b> (${info.processorInfo.x}, ${info.processorInfo.y})${info.processorInfo.target}`;
    } else if (info.displayInfo) {
      const c = CLIENT_ITEMS_BY_NAME[info.cellVal] || { name: info.hexColor, ru: "" };
      const colorLbl = lang === "ru" ? (c.ru || c.name) : (c.name || c.ru);
      textSpan.innerHTML = `📺 <b>${info.displayInfo.type}</b>: [${info.displayInfo.dispX}, ${info.displayInfo.dispY}] | ${t("pixel.color", "Color:")} <b>${colorLbl}</b> (<b>${info.hexColor}</b>)`;
    } else if (info.canvasInfo) {
      const c = CLIENT_ITEMS_BY_NAME[info.cellVal] || { name: info.hexColor, ru: "" };
      const colorLbl = lang === "ru" ? (c.ru || c.name) : (c.name || c.ru);
      textSpan.innerHTML = `${t("pixel.canvas", "Canvas:")} <b>(${info.canvasInfo.schemX}, ${info.canvasInfo.schemY})</b> [${info.canvasInfo.px}, ${info.canvasInfo.py}] | ${t("pixel.color", "Color:")} <b>${colorLbl}</b> (<b>${info.hexColor}</b>)`;
    } else if (info.blockType === "illuminator") {
      textSpan.innerHTML = `X: <b>${info.mindX}</b>, Y: <b>${info.mindY}</b> | 💡 <b>${t("pixel.light", "Light:")}</b> ${info.cellVal} (<b>${info.hexColor}</b>)`;
    } else {
      const itemLbl = getItemName(info.cellVal);
      textSpan.innerHTML = `X: <b>${info.mindX}</b>, Y: <b>${info.mindY}</b> | <b>${itemLbl}</b> (@${info.cellVal})`;
    }
  };

  // Build Palette Swatches UI
  function populatePaletteUI() {
    const blockType = blockTypeSelect.value;
    paletteGrid.innerHTML = "";

    if (blockType === "canvas") {
      if (paletteHeader) paletteHeader.style.display = "none";
      CLIENT_CANVAS_8.forEach(item => {
        const el = document.createElement("div");
        el.className = "palette-item active";
        el.style.backgroundColor = item.hex;
        el.title = `${item.ru} (${item.hex})`;
        paletteGrid.appendChild(el);
      });
      return;
    }

    if (blockType === "large-canvas") {
      if (paletteHeader) paletteHeader.style.display = "none";
      CLIENT_LARGE_CANVAS_16.forEach(item => {
        const el = document.createElement("div");
        el.className = "palette-item active";
        el.style.backgroundColor = item.hex;
        el.title = `${item.ru} (${item.hex})`;
        paletteGrid.appendChild(el);
      });
      return;
    }

    if (blockType === "illuminator") {
      if (paletteHeader) paletteHeader.style.display = "none";
      const notice = document.createElement("div");
      notice.style.fontSize = "12px";
      notice.style.color = "var(--text-muted)";
      notice.style.gridColumn = "1 / -1";
      notice.textContent = "💡 Полноцветный режим TrueColor RGBA (16.7M цветов). Любые оттенки передаются напрямую.";
      paletteGrid.appendChild(notice);
      return;
    }

    if (blockType === "display-micro" || blockType === "large-display") {
      if (paletteHeader) paletteHeader.style.display = "none";
      const notice = document.createElement("div");
      notice.style.fontSize = "12px";
      notice.style.color = "var(--text-muted)";
      notice.style.gridColumn = "1 / -1";
      notice.textContent = "🖥️ Цифровой логический дисплей (TrueColor 24-bit). Процессор рисует пиксели и прямоугольники напрямую через draw rect.";
      paletteGrid.appendChild(notice);
      return;
    }

    if (paletteHeader) paletteHeader.style.display = "flex";
    CLIENT_ITEMS.forEach(item => {
      const el = document.createElement("div");
      el.className = "palette-item active";
      el.style.backgroundColor = item.hex;
      el.title = `${item.name} (${item.ru})`;
      el.dataset.name = item.name;

      el.addEventListener("click", () => {
        if (disabledItems.has(item.name)) {
          disabledItems.delete(item.name);
          el.classList.remove("disabled");
          el.classList.add("active");
        } else {
          disabledItems.add(item.name);
          el.classList.add("disabled");
          el.classList.remove("active");
        }
        updateConversion();
      });

      paletteGrid.appendChild(el);
    });
  }

  // Toast helper
  function showToast(message, icon = "✓") {
    toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
    toast.classList.add("show");
    setTimeout(() => {
      toast.classList.remove("show");
    }, 2400);
  }

  // File loading
  function handleImageFile(file) {
    if (!file) return;

    // Check if uploaded file is a Mindustry schematic (.msch)
    if (file.name && file.name.toLowerCase().endsWith(".msch")) {
      loadSchematicFile(file);
      return;
    }

    if (file.name) {
      setSchematicNameFromFilename(file.name);
    }
    const isImage = (file.type && file.type.startsWith("image/")) || 
                    (file.name && file.name.match(/\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i)) ||
                    (!file.type && file.size > 0);

    if (!isImage && file.type) {
      showToast("Файл не является изображением", "⚠️");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      loadImageSrc(e.target.result);
    };
    reader.onerror = (err) => {
      console.error("FileReader error:", err);
      showToast("Ошибка при чтении файла изображения", "⚠️");
    };
    reader.readAsDataURL(file);
  }

  function loadImageSrc(src) {
    if (!src || typeof src !== "string") return;
    const img = new Image();
    const isLocalOrData = src.startsWith("data:") || src.startsWith("blob:");
    if (!isLocalOrData) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => {
      const w = img.naturalWidth || img.width || 64;
      const h = img.naturalHeight || img.height || 64;
      sourceImage = img;
      originalAspectRatio = w / h;

      sourceCanvas.width = w;
      sourceCanvas.height = h;
      const sctx = sourceCanvas.getContext("2d");
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(img, 0, 0, w, h);

      // Auto-fit initial dimensions
      const bType = blockTypeSelect.value;
      const isDisplay = (bType === "display-micro" || bType === "large-display");
      const isCanvas = (bType === "canvas" || bType === "large-canvas");

      if (isDisplay || isCanvas) {
        updateGridLabels();
      } else {
        const defaultDim = 32;
        const maxDim = 128;
        let targetW = defaultDim;
        let targetH = defaultDim;
        if (lockAspectRatio && originalAspectRatio > 0) {
          if (w >= h) {
            targetW = defaultDim;
            targetH = Math.max(1, Math.min(maxDim, Math.round(defaultDim / originalAspectRatio)));
          } else {
            targetH = defaultDim;
            targetW = Math.max(1, Math.min(maxDim, Math.round(defaultDim * originalAspectRatio)));
          }
        }
        widthInput.value = targetW;
        heightInput.value = targetH;
      }

      // Immediately clear and show loading in code areas so user clearly sees new image is converting
      if (mlogSim) mlogSim.stop();
      renderer.liveDisplayActive = false;
      if (logicSimBar) logicSimBar.style.display = "none";

      b64CodeArea.value = "";
      b64CodeArea.placeholder = "⏳ Генерация схемы из нового изображения...";
      b64CodeArea.classList.add("loading-code");
      schemacodeArea.value = "";
      schemacodeArea.placeholder = "⏳ Генерация Schemacode...";
      if (mlogArea) {
        mlogArea.value = "";
        mlogArea.placeholder = "⏳ Генерация MLOG...";
      }

      renderer.resetView();
      updateConversion(true, true);
    };

    img.onerror = (err) => {
      console.error("Image load error:", err);
      // Fallback if crossOrigin anonymous failed on external image
      if (img.crossOrigin) {
        const fallback = new Image();
        fallback.onload = () => {
          const w = fallback.naturalWidth || fallback.width || 64;
          const h = fallback.naturalHeight || fallback.height || 64;
          sourceImage = fallback;
          originalAspectRatio = w / h;
          sourceCanvas.width = w;
          sourceCanvas.height = h;
          const sctx = sourceCanvas.getContext("2d");
          sctx.clearRect(0, 0, w, h);
          sctx.drawImage(fallback, 0, 0, w, h);
          updateConversion(true);
        };
        fallback.onerror = () => {
          showToast("Не удалось загрузить изображение (ошибка ссылки/CORS)", "⚠️");
        };
        fallback.src = src;
        return;
      }
      showToast("Не удалось загрузить изображение", "⚠️");
    };

    img.src = src;
  }

  // Real-time conversion update
  function updateConversion(fitView = false, immediate = false) {
    if (!sourceImage) return;

    // Immediately hide and disable old schematic so user cannot copy obsolete code
    setSchematicOutputLoading(true);

    const w = parseInt(widthInput.value) || 32;
    const h = parseInt(heightInput.value) || 32;
    const blockType = blockTypeSelect.value;

    clientEngine.setPalette(currentPaletteCategory, disabledItems, blockType);

    const gridCols = gridColsInput ? (parseInt(gridColsInput.value) || 1) : 1;
    const gridRows = gridRowsInput ? (parseInt(gridRowsInput.value) || 1) : 1;

    const opts = {
      width: w,
      height: h,
      gridCols: gridCols,
      gridRows: gridRows,
      ditherAlgorithm: ditherSelect.value,
      ditherStrength: parseFloat(ditherStrengthInput.value),
      colorMetric: colorMetricSelect.value,
      resample: resampleSelect.value,
      brightness: parseFloat(brightnessInput.value),
      contrast: parseFloat(contrastInput.value),
      saturation: parseFloat(saturationInput.value),
      alphaMode: alphaModeSelect.value,
      alphaThreshold: parseInt(alphaThresholdInput.value),
      backgroundItem: "coal",
      blockType: blockType,
      fitMode: getDisplayFitMode()
    };

    // Update block label in stats
    const totalCount = gridCols * gridRows;
    const blockLabelEl = statBlocksLabel || statBlocks.previousElementSibling;
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
    if (blockLabelEl) {
      if (blockType === "illuminator") blockLabelEl.textContent = t("stat.blocks.illuminator", "Illuminators:");
      else if (blockType === "canvas") blockLabelEl.textContent = t("stat.blocks.canvas", "Canvases 12×12:");
      else if (blockType === "large-canvas") blockLabelEl.textContent = t("stat.blocks.largecanvas", "Large Canvases 24×24:");
      else if (blockType === "display-micro" || blockType === "large-display") blockLabelEl.textContent = t("stat.blocks.display", "Displays wall:");
      else blockLabelEl.textContent = t("stat.blocks.sorter", "Sorters:");
    }

    // Instant client-side render
    const clientResult = clientEngine.processImage(sourceCanvas, opts);
    renderer.setData(clientResult, sourceCanvas);

    if (fitView) {
      renderer.resetView();
    }

    // Update Stats & MLOG Box Visibility
    if (blockType === "canvas" || blockType === "large-canvas") {
      mlogOutputBox.style.display = "none";
      const gridWord = lang === "ru" ? "сетка" : "grid";
      const canvWord = lang === "ru" ? "холстов" : "canvases";
      statDimensions.textContent = `${clientResult.width} × ${clientResult.height} px (${gridWord}: ${gridCols}×${gridRows})`;
      statBlocks.innerHTML = `🎨 <b>${totalCount}</b> ${canvWord} (${gridCols}×${gridRows})`;
    } else if (blockType === "display-micro" || blockType === "large-display") {
      mlogOutputBox.style.display = "flex";
      const wallWord = lang === "ru" ? "стена" : "wall";
      const dispWord = lang === "ru" ? "диспл." : "displays";
      const procWord = lang === "ru" ? "проц." : "processors";
      statDimensions.textContent = `${clientResult.width} × ${clientResult.height} px (${wallWord}: ${gridCols}×${gridRows})`;
      statBlocks.innerHTML = `📺 <b>${totalCount}</b> ${dispWord} (${gridCols}×${gridRows}) | ⚡ <b>${totalCount}</b> ${procWord}`;
    } else {
      mlogOutputBox.style.display = "none";
      statDimensions.textContent = `${w} × ${h}`;
      statBlocks.textContent = clientResult.totalBlocks.toLocaleString();
    }
    statAir.textContent = clientResult.totalAir.toLocaleString();

    // Update Item Breakdown Chips
    renderItemBreakdown(clientResult.itemCounts, opts.blockType);

    // Generate official MSCH Base64 and Schemacode 100% client-side
    if (immediate) {
      clearTimeout(serverDebounceTimer);
      generateClientSchematic(opts, clientResult);
    } else {
      scheduleClientSync(opts, clientResult);
    }
  }

  function renderItemBreakdown(counts, blockType = "sorter", blocks = null) {
    itemBreakdown.innerHTML = "";
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";

    let buildCosts = {};
    if (window.MindustryCore && typeof window.MindustryCore.computeBuildCost === "function") {
      if (Array.isArray(blocks) && blocks.length > 0) {
        buildCosts = window.MindustryCore.computeBuildCost(blocks);
      } else {
        const bTypeMap = {
          "sorter": "sorter",
          "inverted-sorter": "inverted-sorter",
          "illuminator": "illuminator",
          "canvas": "canvas",
          "large-canvas": "large-canvas",
          "display-micro": "logic-display",
          "large-display": "large-logic-display"
        };
        const mappedType = bTypeMap[blockType] || "sorter";
        let fallbackCount = 0;
        if (blockType === "canvas" || blockType === "large-canvas" || blockType === "display-micro" || blockType === "large-display") {
          const cols = parseInt(gridColsInput && gridColsInput.value, 10) || 1;
          const rows = parseInt(gridRowsInput && gridRowsInput.value, 10) || 1;
          fallbackCount = cols * rows;
        } else if (counts) {
          fallbackCount = Object.values(counts).reduce((a, b) => a + b, 0);
        }
        buildCosts = window.MindustryCore.computeBuildCost(null, { [mappedType]: fallbackCount });
      }
    }

    const sorted = Object.entries(buildCosts).sort((a, b) => b[1] - a[1]);
    for (const [name, count] of sorted) {
      const item = CLIENT_ITEMS_BY_NAME[name];
      const label = item ? (lang === "ru" ? (item.ru || item.name) : (item.name || item.ru)) : name;
      const chip = document.createElement("div");
      chip.className = "item-chip";
      chip.innerHTML = `
        <img src="/static/assets/sprites/items/item-${name}.png" alt="${name}" width="14" height="14" style="image-rendering: pixelated; flex-shrink: 0;">
        <span>${label}</span>
        <span class="item-chip-count">${count.toLocaleString()}</span>
      `;
      itemBreakdown.appendChild(chip);
    }
  }

  function scheduleClientSync(opts, clientResult) {
    clearTimeout(serverDebounceTimer);
    b64CodeArea.classList.add("loading-code");
    serverDebounceTimer = setTimeout(() => {
      generateClientSchematic(opts, clientResult);
    }, 120);
  }

  let clientGenSeq = 0;

  async function generateClientSchematic(opts, clientResult) {
    if (!clientResult) return;
    const currentSeq = ++clientGenSeq;
    b64CodeArea.classList.add("loading-code");

    try {
      const data = await MindustryCore.generateClientSchematicData(clientResult, {
        schematicName: (schematicNameInput ? schematicNameInput.value.trim() : "") || "Mindustry Art",
        schematicTags: getSchematicTags(),
        gridCols: opts.gridCols || 1,
        gridRows: opts.gridRows || 1,
        fitMode: getDisplayFitMode()
      });

      if (currentSeq !== clientGenSeq) return; // Stale request, ignore

      latestServerResult = data;

      // Re-enable buttons and set new schematic data
      setSchematicOutputLoading(false);
      b64CodeArea.value = data.schematic_base64;
      schemacodeArea.value = data.schemacode;
      b64CodeArea.classList.add("code-updated-pulse");
      setTimeout(() => b64CodeArea.classList.remove("code-updated-pulse"), 700);

      if (data.mlog) {
        mlogArea.value = data.mlog;
        if (mlogStats) {
          const lines = data.mlog.trim().split("\n").filter(l => l.trim() && !l.startsWith("#"));
          mlogStats.textContent = `Инструкций: ${lines.length} (draw color / draw rect / drawflush)`;
        }
      }

      if (data.schematic && data.schematic.blocks && renderer.currentResult) {
        renderer.currentResult.blocks = data.schematic.blocks.map(b => ({
          blockType: b.block_type,
          x: b.x,
          y: b.y,
          direction: b.direction,
          links: b.processor_links,
          size: b.block_type === "large-logic-display" ? 6 : (b.block_type === "logic-display" ? 3 : (b.block_type === "logic-processor" ? 2 : 1))
        }));
        if (data.schematic_width) renderer.currentResult.schematicWidth = data.schematic_width;
        if (data.schematic_height) renderer.currentResult.schematicHeight = data.schematic_height;
        renderer.render();
        renderItemBreakdown(data.item_counts || renderer.currentResult.itemCounts, opts.blockType, data.blocks);
      }
    } catch (err) {
      console.warn("Client schematic calculation error, falling back to server:", err);
      fetchServerSchematic(opts);
    }
  }

  async function fetchServerSchematic(opts) {
    if (!sourceCanvas) return;
    const currentSeq = ++serverSyncSeq;

    if (activeAbortController) {
      try { activeAbortController.abort(); } catch (e) {}
    }
    activeAbortController = new AbortController();

    b64CodeArea.classList.add("loading-code");

    try {
      let postCanvas = sourceCanvas;
      const maxDim = 1024;
      if (sourceCanvas.width > maxDim || sourceCanvas.height > maxDim) {
        const scale = Math.min(maxDim / sourceCanvas.width, maxDim / sourceCanvas.height);
        postCanvas = document.createElement("canvas");
        postCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
        postCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
        const pctx = postCanvas.getContext("2d");
        pctx.drawImage(sourceCanvas, 0, 0, postCanvas.width, postCanvas.height);
      }
      const dataUrl = postCanvas.toDataURL("image/png");

      const activeCustom = currentPaletteCategory === "custom" 
        ? clientEngine.activePalette.map(i => i.name) 
        : null;

      const payload = {
        image_base64: dataUrl,
        width: opts.width,
        height: opts.height,
        grid_cols: opts.gridCols || 1,
        grid_rows: opts.gridRows || 1,
        dither_algorithm: opts.ditherAlgorithm,
        dither_strength: opts.ditherStrength,
        color_metric: opts.colorMetric,
        brightness: opts.brightness,
        contrast: opts.contrast,
        saturation: opts.saturation,
        palette_category: currentPaletteCategory,
        custom_items: activeCustom,
        alpha_mode: opts.alphaMode,
        alpha_threshold: opts.alphaThreshold,
        background_item: opts.backgroundItem,
        block_type: blockTypeSelect.value,
        fit_mode: getDisplayFitMode(),
        schematic_name: (schematicNameInput ? schematicNameInput.value.trim() : "") || "Mindustry Art",
        schematic_tags: getSchematicTags()
      };

      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: activeAbortController.signal
      });

      if (!res.ok) {
        console.error("Server conversion error", await res.text());
        setSchematicOutputLoading(false);
        b64CodeArea.placeholder = "⚠️ Ошибка генерации схемы на сервере";
        showToast("Ошибка конвертации на сервере", "⚠️");
        return;
      }

      const data = await res.json();
      if (currentSeq !== serverSyncSeq) return;

      latestServerResult = data;
      setSchematicOutputLoading(false);
      b64CodeArea.value = data.schematic_base64;
      schemacodeArea.value = data.schemacode;
      b64CodeArea.classList.add("code-updated-pulse");
      setTimeout(() => b64CodeArea.classList.remove("code-updated-pulse"), 700);

      if (data.mlog) {
        mlogArea.value = data.mlog;
        if (mlogStats) {
          mlogStats.textContent = `Инструкций: ${data.instructions_count || 0} (draw color / draw rect / drawflush)`;
        }
      }

      if (data.blocks && renderer.currentResult) {
        renderer.currentResult.blocks = data.blocks.map(b => ({
          blockType: b.block_type,
          x: b.x,
          y: b.y,
          direction: b.direction,
          links: b.links,
          size: b.block_type === "large-logic-display" ? 6 : (b.block_type === "logic-display" ? 3 : (b.block_type === "logic-processor" ? 2 : 1))
        }));
        if (data.schematic_width) renderer.currentResult.schematicWidth = data.schematic_width;
        if (data.schematic_height) renderer.currentResult.schematicHeight = data.schematic_height;
        renderer.render();
        renderItemBreakdown(data.item_counts || renderer.currentResult.itemCounts, opts.blockType, data.blocks);
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      console.warn("Server sync error:", err);
      setSchematicOutputLoading(false);
    }
  }

  // Universal clipboard & drag-and-drop processing helper (files, items, data URI, image URL, HTML <img>)
  function processClipboardData(cbd, e = null) {
    if (!cbd) return false;

    // 1. Direct files (e.g. dropped files or copied files)
    if (cbd.files && cbd.files.length > 0) {
      for (const file of cbd.files) {
        if ((file.type && file.type.startsWith("image/")) || 
            (file.name && file.name.match(/\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/i)) ||
            (!file.type && file.size > 0)) {
          if (e) e.preventDefault();
          handleImageFile(file);
          showToast("Изображение загружено!", "🖼️");
          return true;
        }
      }
    }

    // 2. Items (e.g. dragged web image, screenshot from clipboard)
    if (cbd.items && cbd.items.length > 0) {
      for (const item of cbd.items) {
        if (item.type.indexOf("image") !== -1 || item.kind === "file") {
          const file = item.getAsFile();
          if (file) {
            if (e) e.preventDefault();
            handleImageFile(file);
            showToast("Изображение загружено!", "🖼️");
            return true;
          }
        }
      }
    }

    // 3. Plain text / URI list (Schematic Base64, Schemacode, Data URL, Image URL)
    const text = (cbd.getData ? (cbd.getData("text/uri-list") || cbd.getData("text/plain")) : "") || "";
    if (text) {
      const trimmed = text.trim();
      if (trimmed.startsWith("bXNja") || trimmed.startsWith("schematic") || trimmed.includes("dimensions =")) {
        if (e) e.preventDefault();
        loadSchematicData(trimmed);
        return true;
      }
      if (trimmed.startsWith("data:image/")) {
        if (e) e.preventDefault();
        loadImageSrc(trimmed);
        showToast("Изображение вставлено из Base64!", "📋");
        return true;
      }
      if (trimmed.match(/^https?:\/\/.*\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)(\?.*)?$/i) ||
          trimmed.match(/^https?:\/\/(media\.discordapp\.net|cdn\.discordapp\.com|i\.imgur\.com|images\.unsplash\.com)\/.*/i)) {
        if (e) e.preventDefault();
        loadImageSrc(trimmed);
        showToast("Изображение загружено по ссылке!", "🌐");
        return true;
      }
    }

    // 4. HTML (copied/dragged <img> from web page)
    const html = cbd.getData ? cbd.getData("text/html") : "";
    if (html && html.includes("<img")) {
      const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (match && match[1]) {
        if (e) e.preventDefault();
        loadImageSrc(match[1]);
        showToast("Изображение загружено со страницы!", "📋");
        return true;
      }
    }

    return false;
  }

  // Drag & drop handlers on dropzone
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add("dragover");
  });

  dropzone.addEventListener("dragleave", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove("dragover");
    const droppedFile = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (droppedFile && window.MinArtVideoUI && window.MinArtVideoUI.isVideoFile(droppedFile)) {
      window.MinArtVideoUI.switchTab("video");
      window.MinArtVideoUI.handleVideoFile(droppedFile);
      return;
    }
    const handled = processClipboardData(e.dataTransfer, e);
    if (!handled && droppedFile) {
      handleImageFile(droppedFile);
    }
  });

  // Global window-level drag & drop so dropping anywhere on the page/canvas routes to Video or Image tab
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const droppedFile = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (droppedFile && window.MinArtVideoUI && window.MinArtVideoUI.isVideoFile(droppedFile)) {
      window.MinArtVideoUI.switchTab("video");
      window.MinArtVideoUI.handleVideoFile(droppedFile);
      return;
    }
    const videoWs = document.getElementById("videoTabWorkspace");
    if (videoWs && videoWs.style.display !== "none" && droppedFile) {
      window.MinArtVideoUI.switchTab("image");
    }
    const handled = processClipboardData(e.dataTransfer, e);
    if (!handled && droppedFile) {
      handleImageFile(droppedFile);
    }
  });

  // Listen for image/.msch files routed from the Video tab
  window.addEventListener("minart:openImageFile", (e) => {
    if (e.detail && e.detail.file) {
      handleImageFile(e.detail.file);
    }
  });

  // Dropzone click & file picker
  dropzone.addEventListener("click", (e) => {
    if (e.target !== fileInput) {
      fileInput.click();
    }
  });

  fileInput.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.value = ""; // Reset so selecting the same file again fires change
  });

  fileInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      handleImageFile(e.target.files[0]);
      showToast("Изображение загружено!", "🖼️");
    }
  });

  // Keyboard paste listener (Ctrl+V) anywhere on the page
  window.addEventListener("paste", (e) => {
    const target = e.target;
    if (target && (
      target.id === "modalSchematicInput" ||
      target.id === "schemacodeArea" ||
      target.id === "mlogArea" ||
      (schematicModal && schematicModal.style.display !== "none" && target.closest("#schematicModal"))
    )) {
      return;
    }

    const imageWorkspace = document.getElementById("imageTabWorkspace");
    if (imageWorkspace && imageWorkspace.style.display === "none") {
      return;
    }

    const targetTag = target ? target.tagName : "";
    const isTextEdit = (targetTag === "TEXTAREA" || (targetTag === "INPUT" && target.type === "text"));

    const cbd = e.clipboardData || window.clipboardData;
    if (!cbd) return;

    const handled = processClipboardData(cbd, e);
    if (!handled && isTextEdit) {
      // Allow normal text pasting into code areas if not an image
      return;
    }
  });

  // Logic / Player Simulator for Schematic Viewer
  const logicSimBar = document.getElementById("logicSimBar");
  const simPlayBtn = document.getElementById("simPlayBtn");
  const simResetBtn = document.getElementById("simResetBtn");
  const simOverdriveChk = document.getElementById("simOverdriveChk");
  const simStatusText = document.getElementById("simStatusText");
  const applySchemacodeBtn = document.getElementById("applySchemacodeBtn");

  const mlogSim = window.MlogSimulator ? new window.MlogSimulator() : null;
  if (mlogSim) {
    mlogSim.onStateChange = (st) => {
      if (simPlayBtn) {
        simPlayBtn.textContent = st.running ? "⏸ Pause" : "▶ Run";
        simPlayBtn.classList.toggle("btn-cyan", st.running);
        simPlayBtn.classList.toggle("btn-primary", !st.running);
      }
      if (simStatusText) {
        const speedLabel = st.overdrive ? "300+ ips (2.5×)" : "120+ ips";
        simStatusText.textContent = st.running
          ? `Playing • ${st.procCount} procs • ${speedLabel}`
          : `Ready • ${st.procCount} procs`;
      }
    };
  }
  if (simPlayBtn && mlogSim) {
    simPlayBtn.addEventListener("click", () => {
      if (mlogSim.running) mlogSim.stop();
      else mlogSim.start();
    });
  }
  if (simResetBtn && mlogSim) {
    simResetBtn.addEventListener("click", () => mlogSim.reset());
  }
  if (simOverdriveChk && mlogSim) {
    simOverdriveChk.addEventListener("change", () => mlogSim.setOverdrive(simOverdriveChk.checked));
  }
  if (applySchemacodeBtn && schemacodeArea) {
    applySchemacodeBtn.addEventListener("click", () => {
      const raw = schemacodeArea.value.trim();
      if (!raw) return;
      loadSchematicData(raw);
    });
  }

  // Dedicated Paste Button (uses Async Clipboard API)
  const pasteClipboardBtn = document.getElementById("pasteClipboardBtn");
  if (pasteClipboardBtn) {
    pasteClipboardBtn.addEventListener("click", async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.read) {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            for (const type of item.types) {
              if (type.startsWith("image/")) {
                const blob = await item.getType(type);
                handleImageFile(blob);
                showToast("Изображение вставлено из буфера обмена!", "📋");
                return;
              }
            }
          }
        }
        // Fallback: check text in clipboard for schematic or image URLs/Data URIs
        if (navigator.clipboard && navigator.clipboard.readText) {
          const text = await navigator.clipboard.readText();
          if (text) {
            const trimmed = text.trim();
            if (trimmed.startsWith("bXNja") || trimmed.startsWith("schematic") || trimmed.includes("dimensions =")) {
              loadSchematicData(trimmed);
              return;
            }
            if (trimmed.startsWith("data:image/") || trimmed.match(/^https?:\/\/.*\.(png|jpe?g|webp|gif|svg|bmp)(\?.*)?$/i)) {
              loadImageSrc(trimmed);
              showToast("Изображение загружено из ссылки в буфере!", "📋");
              return;
            }
          }
        }
        showToast("В буфере обмена нет изображения или схемы", "ℹ️");
      } catch (err) {
        console.warn("Clipboard read failed:", err);
        showToast("Нажмите Ctrl + V на клавиатуре для вставки", "📋");
      }
    });
  }

  // Sample buttons
  document.querySelectorAll(".sample-btn").forEach(btn => {
    if (btn.dataset.src) {
      btn.addEventListener("click", () => {
        loadImageSrc(btn.dataset.src);
        showToast(`Загружен пример: ${btn.textContent}`, "🖼️");
      });
    }
  });

  // Aspect ratio lock toggle
  function setAspectLock(locked) {
    lockAspectRatio = locked;
    if (aspectRatioCheckbox) {
      aspectRatioCheckbox.checked = lockAspectRatio;
    }

    const bType = blockTypeSelect.value;
    const isDisplay = (bType === "display-micro" || bType === "large-display");
    const isCanvas = (bType === "canvas" || bType === "large-canvas");

    if (isDisplay || isCanvas) {
      updateGridLabels();
      updateConversion(true);
      return;
    }

    const activePill = document.querySelector("#singlePresetsBar .preset-pill.active");

    if (locked) {
      // Re-apply aspect ratio constraints
      if (originalAspectRatio > 0) {
        if (isDisplay) {
          const dispDim = (bType === "large-display") ? 176 : 80;
          if (originalAspectRatio >= 1.0) {
            widthInput.value = dispDim;
            heightInput.value = Math.max(1, Math.min(dispDim, Math.round(dispDim / originalAspectRatio)));
          } else {
            heightInput.value = dispDim;
            widthInput.value = Math.max(1, Math.min(dispDim, Math.round(dispDim * originalAspectRatio)));
          }
        } else {
          const baseDim = activePill ? parseInt(activePill.dataset.dim) : (parseInt(widthInput.value) || 32);
          const maxDim = 128;
          if (originalAspectRatio >= 1.0) {
            widthInput.value = Math.min(maxDim, baseDim);
            heightInput.value = Math.max(1, Math.min(maxDim, Math.round(baseDim / originalAspectRatio)));
          } else {
            heightInput.value = Math.min(maxDim, baseDim);
            widthInput.value = Math.max(1, Math.min(maxDim, Math.round(baseDim * originalAspectRatio)));
          }
        }
      }
    } else {
      // Aspect ratio UNCHECKED -> Stretch image to full dimensions!
      if (isDisplay) {
        const dispDim = (bType === "large-display") ? 176 : 80;
        widthInput.value = dispDim;
        heightInput.value = dispDim;
      } else {
        const curW = parseInt(widthInput.value) || 32;
        const curH = parseInt(heightInput.value) || 32;
        const maxDim = activePill ? parseInt(activePill.dataset.dim) : Math.max(curW, curH);
        widthInput.value = Math.min(128, maxDim);
        heightInput.value = Math.min(128, maxDim);
      }
    }

    updateConversion(true);
  }

  if (aspectRatioCheckbox) {
    aspectRatioCheckbox.addEventListener("change", () => {
      setAspectLock(aspectRatioCheckbox.checked);
    });
  }

  // Dimensions inputs
  widthInput.addEventListener("input", () => {
    const maxDim = (blockTypeSelect.value === "large-display") ? 176 : 128;
    const w = parseInt(widthInput.value) || 32;
    if (lockAspectRatio && originalAspectRatio > 0) {
      const newH = Math.max(1, Math.min(maxDim, Math.round(w / originalAspectRatio)));
      heightInput.value = newH;
    }
    updateConversion();
  });

  heightInput.addEventListener("input", () => {
    const maxDim = (blockTypeSelect.value === "large-display") ? 176 : 128;
    const h = parseInt(heightInput.value) || 32;
    if (lockAspectRatio && originalAspectRatio > 0) {
      const newW = Math.max(1, Math.min(maxDim, Math.round(h * originalAspectRatio)));
      widthInput.value = newW;
    }
    updateConversion();
  });

  // Preset pills
  presetPills.forEach(pill => {
    pill.addEventListener("click", () => {
      presetPills.forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      const dim = parseInt(pill.dataset.dim);
      const maxDim = (blockTypeSelect.value === "large-display" || dim > 128) ? 176 : 128;

      if (lockAspectRatio && originalAspectRatio > 0) {
        if (originalAspectRatio >= 1.0) {
          widthInput.value = dim;
          heightInput.value = Math.max(1, Math.min(maxDim, Math.round(dim / originalAspectRatio)));
        } else {
          heightInput.value = dim;
          widthInput.value = Math.max(1, Math.min(maxDim, Math.round(dim * originalAspectRatio)));
        }
      } else {
        widthInput.value = dim;
        heightInput.value = dim;
      }
      updateConversion(true);
    });
  });

  // Slider bindings
  const bindSlider = (input, valEl, suffix = "") => {
    input.addEventListener("input", () => {
      valEl.textContent = input.value + suffix;
      updateConversion();
    });
  };

  bindSlider(ditherStrengthInput, ditherStrengthVal);
  bindSlider(brightnessInput, brightnessVal);
  bindSlider(contrastInput, contrastVal);
  bindSlider(saturationInput, saturationVal);
  bindSlider(alphaThresholdInput, alphaThresholdVal);

  ditherSelect.addEventListener("change", () => updateConversion());
  colorMetricSelect.addEventListener("change", () => updateConversion());
  alphaModeSelect.addEventListener("change", () => updateConversion());

  if (schematicNameInput) {
    schematicNameInput.addEventListener("input", () => {
      updateConversion();
    });
  }

  if (schematicTagInput) {
    schematicTagInput.addEventListener("input", () => {
      syncTagQuickPicks();
      updateConversion();
    });
  }

  if (tagQuickPicks) {
    tagQuickPicks.querySelectorAll(".tag-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const tag = chip.dataset.tag.toLowerCase();
        let tags = getSchematicTags();
        if (tags.includes(tag)) {
          tags = tags.filter(t => t !== tag);
        } else {
          tags.push(tag);
        }
        schematicTagInput.value = tags.join(", ");
        syncTagQuickPicks();
        updateConversion();
      });
    });
  }
  // Multi-block Grid Helpers & Listeners
  function updateGridLabels() {
    if (!gridColsInput || !gridRowsInput) return;
    const cols = parseInt(gridColsInput.value) || 1;
    const rows = parseInt(gridRowsInput.value) || 1;
    const bType = blockTypeSelect.value;
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    let singlePx = 32;
    let unitName = lang === "ru" ? "блоков" : "blocks";
    if (bType === "canvas") { singlePx = 12; unitName = lang === "ru" ? "холстов" : "canvases"; }
    else if (bType === "large-canvas") { singlePx = 24; unitName = lang === "ru" ? "больших холстов" : "large canvases"; }
    else if (bType === "display-micro") { singlePx = 80; unitName = lang === "ru" ? "дисплеев" : "displays"; }
    else if (bType === "large-display") { singlePx = 176; unitName = lang === "ru" ? "больших дисплеев" : "large displays"; }

    const totalCount = cols * rows;
    const totalW = cols * singlePx;
    const totalH = rows * singlePx;
    if (gridInfoVal) {
      gridInfoVal.textContent = `${totalCount} ${unitName} (${cols}×${rows}, ${totalW}×${totalH} px)`;
    }
    if (bType === "canvas" || bType === "large-canvas" || bType === "display-micro" || bType === "large-display") {
      widthInput.value = totalW;
      heightInput.value = totalH;
    }
  }

  function syncGridPresetActive() {
    if (!gridPresetsBar || !gridColsInput || !gridRowsInput) return;
    const cols = parseInt(gridColsInput.value) || 1;
    const rows = parseInt(gridRowsInput.value) || 1;
    gridPresetsBar.querySelectorAll(".preset-pill").forEach(p => {
      const pc = parseInt(p.dataset.cols) || 1;
      const pr = parseInt(p.dataset.rows) || 1;
      if (pc === cols && pr === rows) {
        p.classList.add("active");
      } else {
        p.classList.remove("active");
      }
    });
  }

  if (gridPresetsBar) {
    gridPresetsBar.querySelectorAll(".preset-pill").forEach(pill => {
      pill.addEventListener("click", () => {
        gridPresetsBar.querySelectorAll(".preset-pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        const cols = parseInt(pill.dataset.cols) || 1;
        const rows = parseInt(pill.dataset.rows) || 1;
        if (gridColsInput) gridColsInput.value = cols;
        if (gridRowsInput) gridRowsInput.value = rows;
        updateGridLabels();
        updateConversion(true);
      });
    });
  }

  if (gridColsInput) {
    gridColsInput.addEventListener("input", () => {
      syncGridPresetActive();
      updateGridLabels();
      updateConversion(true);
    });
  }

  if (gridRowsInput) {
    gridRowsInput.addEventListener("input", () => {
      syncGridPresetActive();
      updateGridLabels();
      updateConversion(true);
    });
  }

  let savedSingleState = {
    width: "32",
    height: "32",
    dither: "floyd_steinberg",
    resample: "bilinear",
    wasMultiBlock: false
  };

  function syncBlockTypeUI(preserveDims = false) {
    const val = blockTypeSelect.value;
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    const isMultiBlock = (val === "canvas" || val === "large-canvas" || val === "display-micro" || val === "large-display");
    const isDisplay = (val === "display-micro" || val === "large-display");

    if (!preserveDims && !savedSingleState.wasMultiBlock && isMultiBlock) {
      savedSingleState.width = widthInput.value;
      savedSingleState.height = heightInput.value;
      savedSingleState.dither = ditherSelect.value;
      savedSingleState.resample = resampleSelect.value;
    }
    savedSingleState.wasMultiBlock = isMultiBlock;

    if (multiBlockGridGroup) {
      multiBlockGridGroup.style.display = isMultiBlock ? "block" : "none";
    }
    if (singlePresetsBar) {
      singlePresetsBar.style.display = isMultiBlock ? "none" : "flex";
    }
    if (singleDimensionRow) {
      singleDimensionRow.style.display = isMultiBlock ? "none" : "flex";
    }

    if (isDisplay && !preserveDims) {
      ditherSelect.value = "none";
      if (sourceCanvas && Math.max(sourceCanvas.width, sourceCanvas.height) <= 64) {
        resampleSelect.value = "nearest";
      }
    }

    if (val === "display-micro") {
      if (gridSelectorTitle) gridSelectorTitle.textContent = lang === "ru" ? "Видеостена микро-дисплеев (80×80 px)" : "Logic Display Wall (80×80 px)";
      widthInput.max = "640";
      heightInput.max = "640";
    } else if (val === "large-display") {
      if (gridSelectorTitle) gridSelectorTitle.textContent = lang === "ru" ? "Видеостена больших дисплеев (176×176 px)" : "Large Display Wall (176×176 px)";
      widthInput.max = "1408";
      heightInput.max = "1408";
    } else if (val === "canvas") {
      if (gridSelectorTitle) gridSelectorTitle.textContent = lang === "ru" ? "Сетка холстов (12×12 px)" : "Canvas Grid (12×12 px)";
      widthInput.max = "192";
      heightInput.max = "192";
    } else if (val === "large-canvas") {
      if (gridSelectorTitle) gridSelectorTitle.textContent = lang === "ru" ? "Сетка больших холстов (24×24 px)" : "Large Canvas Grid (24×24 px)";
      widthInput.max = "192";
      heightInput.max = "192";
    } else {
      widthInput.max = "128";
      heightInput.max = "128";
      if (!preserveDims) {
        widthInput.value = savedSingleState.width || "32";
        heightInput.value = savedSingleState.height || "32";
        ditherSelect.value = savedSingleState.dither || "floyd_steinberg";
        resampleSelect.value = savedSingleState.resample || "bilinear";
        if (parseInt(widthInput.value) > 128) widthInput.value = 32;
        if (parseInt(heightInput.value) > 128) heightInput.value = 32;
      }
    }

    updateToolbarButtonsVisibility();
    updateGridLabels();
    populatePaletteUI();
  }

  blockTypeSelect.addEventListener("change", () => {
    syncBlockTypeUI(false);
    if (typeof renderer.resetView === "function") renderer.resetView();
    updateConversion(true);
  });

  function updateToolbarButtonsVisibility() {
    const isDisplay = (blockTypeSelect.value === "display-micro" || blockTypeSelect.value === "large-display");
    const isIlluminator = (blockTypeSelect.value === "illuminator");
    const isMapMode = (renderer.viewMode === "map");

    if (displayBezelsRow) displayBezelsRow.style.display = isDisplay ? "block" : "none";
    if (bezelsToggleBtn) bezelsToggleBtn.style.display = isDisplay ? "inline-flex" : "none";
    if (mapNightToggleBtn) mapNightToggleBtn.style.display = (isMapMode && isIlluminator) ? "inline-flex" : "none";
  }

  // Initial toolbars visibility
  updateToolbarButtonsVisibility();

  // Palette tabs
  paletteTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      paletteTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      currentPaletteCategory = tab.dataset.category;

      // Update palette swatches active states
      document.querySelectorAll(".palette-item").forEach(el => {
        const name = el.dataset.name;
        const item = CLIENT_ITEMS_BY_NAME[name];
        if (!item) return;

        let active = true;
        if (currentPaletteCategory === "serpulo" && item.category !== "serpulo") active = false;
        if (currentPaletteCategory === "erekir" && item.category !== "erekir") active = false;
        if (disabledItems.has(name)) active = false;

        el.classList.toggle("disabled", !active);
        el.classList.toggle("active", active);
      });

      updateConversion();
    });
  });

  // View modes
  viewBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      viewBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderer.viewMode = btn.dataset.mode;
      updateToolbarButtonsVisibility();
      renderer.resetView();
    });
  });

  if (mapNightToggleBtn) {
    mapNightToggleBtn.addEventListener("click", () => {
      renderer.mapNightMode = !renderer.mapNightMode;
      mapNightToggleBtn.classList.toggle("active", renderer.mapNightMode);
      renderer.render();
    });
  }

  if (displayBezelsCheckbox) {
    displayBezelsCheckbox.addEventListener("change", () => {
      const show = displayBezelsCheckbox.checked;
      renderer.showBezels = show;
      if (bezelsToggleBtn) bezelsToggleBtn.classList.toggle("active", show);
      renderer.render();
    });
  }

  if (bezelsToggleBtn) {
    bezelsToggleBtn.addEventListener("click", () => {
      renderer.showBezels = !renderer.showBezels;
      bezelsToggleBtn.classList.toggle("active", renderer.showBezels);
      if (displayBezelsCheckbox) displayBezelsCheckbox.checked = renderer.showBezels;
      renderer.render();
    });
  }

  zoomInBtn.addEventListener("click", () => renderer.zoom(1.3));
  zoomOutBtn.addEventListener("click", () => renderer.zoom(0.77));
  resetViewBtn.addEventListener("click", () => renderer.resetView());
  gridToggleBtn.addEventListener("click", () => {
    renderer.showGrid = !renderer.showGrid;
    gridToggleBtn.classList.toggle("active", renderer.showGrid);
    renderer.render();
  });

  // Copy Buttons
  copyB64Btn.addEventListener("click", () => {
    if (!b64CodeArea.value) return;
    const t = (k, f) => window.MinArtI18n ? window.MinArtI18n.t(k, f) : (f || k);
    navigator.clipboard.writeText(b64CodeArea.value).then(() => {
      showToast(t("toast.copiedGame", "Schematic copied! In game press 'Import from Clipboard' (T)"), "📋");
    }).catch(() => {
      b64CodeArea.select();
      document.execCommand("copy");
      showToast(t("toast.copied", "Copied to clipboard!"), "📋");
    });
  });

  copySchemacodeBtn.addEventListener("click", () => {
    if (!schemacodeArea.value) return;
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    navigator.clipboard.writeText(schemacodeArea.value).then(() => {
      showToast(lang === "ru" ? "Schemacode скопирован! Готов для Mindcode" : "Schemacode copied! Ready for Mindcode", "📝");
    }).catch(() => {
      schemacodeArea.select();
      document.execCommand("copy");
      showToast(lang === "ru" ? "Schemacode скопирован!" : "Schemacode copied!", "📝");
    });
  });

  if (copyMlogBtn) {
    copyMlogBtn.addEventListener("click", () => {
      if (!mlogArea.value) return;
      const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
      navigator.clipboard.writeText(mlogArea.value).then(() => {
        showToast(lang === "ru" ? "Код MLOG скопирован в буфер обмена!" : "MLOG code copied to clipboard!", "⚡");
      }).catch(() => {
        mlogArea.select();
        document.execCommand("copy");
        showToast(lang === "ru" ? "Код MLOG скопирован!" : "MLOG code copied!", "⚡");
      });
    });
  }

  // Download .msch
  downloadMschBtn.addEventListener("click", async () => {
    if (!b64CodeArea.value) return;
    const baseName = (schematicNameInput ? schematicNameInput.value.trim() : "") || "mindustry-art";
    const safeFilename = `${baseName.replace(/[\\/:*?"<>|]+/g, "_")}.msch`;
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    try {
      const bytes = MindustryCore.base64ToUint8Array(b64CodeArea.value);
      MindustryCore.downloadMschBytes(bytes, safeFilename);
      showToast(lang === "ru" ? `Файл ${safeFilename} успешно скачан!` : `File ${safeFilename} downloaded successfully!`, "💾");
    } catch (err) {
      console.warn("Client .msch download failed, trying server fallback:", err);
      try {
        const res = await fetch("/api/download/msch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            schematic_base64: b64CodeArea.value,
            filename: safeFilename
          })
        });
        const blob = await res.blob();
        MindustryCore.downloadBlob(blob, safeFilename);
        showToast(`Файл ${safeFilename} успешно скачан!`, "💾");
      } catch (e) {
        showToast("Ошибка скачивания .msch", "⚠️");
      }
    }
  });

  // Download .sdf (100% Client-Side)
  downloadSdfBtn.addEventListener("click", () => {
    if (!schemacodeArea.value) return;
    const baseName = (schematicNameInput ? schematicNameInput.value.trim() : "") || "mindustry-art";
    const safeFilename = `${baseName.replace(/[\\/:*?"<>|]+/g, "_")}.sdf`;
    try {
      MindustryCore.downloadText(schemacodeArea.value, safeFilename);
      showToast(`Файл ${safeFilename} успешно скачан!`, "💾");
    } catch (err) {
      showToast("Ошибка скачивания .sdf", "⚠️");
    }
  });

  // Download Preview PNG
  downloadPngBtn.addEventListener("click", () => {
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "mindustry-art-preview.png";
    a.click();
    showToast("Превью PNG сохранено!", "🖼️");
  });

  // --- Ready Schematic Viewer & Modal Controls ---
  const schematicModal = document.getElementById("schematicModal");
  const openSchematicModalBtn = document.getElementById("openSchematicModalBtn");
  const openSchematicBtnSample = document.getElementById("openSchematicBtnSample");
  const closeSchematicModalBtn = document.getElementById("closeSchematicModalBtn");
  const tabBtnPaste = document.getElementById("tabBtnPaste");
  const tabBtnFile = document.getElementById("tabBtnFile");
  const modalTabPaste = document.getElementById("modalTabPaste");
  const modalTabFile = document.getElementById("modalTabFile");
  const modalSchematicInput = document.getElementById("modalSchematicInput");
  const modalLoadCodeBtn = document.getElementById("modalLoadCodeBtn");
  const modalPasteClipboardBtn = document.getElementById("modalPasteClipboardBtn");
  const modalFileInput = document.getElementById("modalFileInput");
  const modalBrowseBtn = document.getElementById("modalBrowseBtn");
  const modalFileDropzone = document.getElementById("modalFileDropzone");

  function openSchematicModal() {
    if (!schematicModal) return;
    schematicModal.style.display = "flex";
    if (modalSchematicInput) {
      modalSchematicInput.focus();
    }
  }

  function closeSchematicModal() {
    if (!schematicModal) return;
    schematicModal.style.display = "none";
  }

  if (openSchematicModalBtn) openSchematicModalBtn.addEventListener("click", openSchematicModal);
  if (openSchematicBtnSample) openSchematicBtnSample.addEventListener("click", openSchematicModal);
  if (closeSchematicModalBtn) closeSchematicModalBtn.addEventListener("click", closeSchematicModal);

  if (schematicModal) {
    schematicModal.addEventListener("click", (e) => {
      if (e.target === schematicModal) closeSchematicModal();
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && schematicModal && schematicModal.style.display !== "none") {
      closeSchematicModal();
    }
  });

  // Modal Tabs switching
  if (tabBtnPaste && tabBtnFile) {
    tabBtnPaste.addEventListener("click", () => {
      tabBtnPaste.classList.add("active");
      tabBtnFile.classList.remove("active");
      modalTabPaste.style.display = "block";
      modalTabFile.style.display = "none";
    });
    tabBtnFile.addEventListener("click", () => {
      tabBtnFile.classList.add("active");
      tabBtnPaste.classList.remove("active");
      modalTabFile.style.display = "block";
      modalTabPaste.style.display = "none";
    });
  }

  // Load code from modal textarea
  if (modalLoadCodeBtn) {
    modalLoadCodeBtn.addEventListener("click", () => {
      const code = modalSchematicInput ? modalSchematicInput.value : "";
      loadSchematicData(code);
    });
  }

  // Paste from clipboard into modal textarea
  if (modalPasteClipboardBtn) {
    modalPasteClipboardBtn.addEventListener("click", async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const text = await navigator.clipboard.readText();
          if (text) {
            modalSchematicInput.value = text.trim();
            showToast("Код вставлен из буфера!", "📋");
          }
        }
      } catch (e) {
        showToast("Не удалось прочитать буфер обмена", "⚠️");
      }
    });
  }

  // Modal File Browse & Drag-and-drop
  if (modalBrowseBtn && modalFileInput) {
    modalBrowseBtn.addEventListener("click", () => modalFileInput.click());
    modalFileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        loadSchematicFile(e.target.files[0]);
      }
    });
  }

  if (modalFileDropzone) {
    modalFileDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      modalFileDropzone.classList.add("dragover");
    });
    modalFileDropzone.addEventListener("dragleave", () => {
      modalFileDropzone.classList.remove("dragover");
    });
    modalFileDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      modalFileDropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        loadSchematicFile(e.dataTransfer.files[0]);
      }
    });
    modalFileDropzone.addEventListener("click", (e) => {
      if (e.target !== modalBrowseBtn) {
        modalFileInput.click();
      }
    });
  }

  async function loadSchematicData(schematicData, filename = null) {
    if (!schematicData || !schematicData.trim()) {
      showToast("Пожалуйста, вставьте код схемы", "⚠️");
      return;
    }

    showToast("Чтение схемы...", "⏳");
    try {
      // 100% Client-Side Parsing
      const schem = await MindustryCore.MindustrySchematic.fromAny(schematicData.trim());
      if (filename && (!schem.name || schem.name === "Schematic" || schem.name === "Art Schematic")) {
        schem.name = filename.replace(/\.[^/.]+$/, "");
      }
      const res = await MindustryCore.schematicToViewResult(schem);
      displayLoadedSchematic(res);
    } catch (clientErr) {
      console.warn("Client schematic parsing failed, trying server fallback:", clientErr);
      try {
        const resp = await fetch("/api/schematic/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            schematic_data: schematicData.trim(),
            filename: filename
          })
        });

        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.detail || `Ошибка сервера: ${resp.status}`);
        }

        const res = await resp.json();
        displayLoadedSchematic(res);
      } catch (err) {
        console.error("Schematic load error:", err);
        showToast(err.message || "Не удалось загрузить схему", "❌");
      }
    }
  }

  async function loadSchematicFile(file) {
    if (!file) return;
    showToast("Чтение файла схемы...", "⏳");
    try {
      // 100% Client-Side File Reading & Parsing
      const arrayBuffer = await file.arrayBuffer();
      const schem = await MindustryCore.MindustrySchematic.fromMschBytes(new Uint8Array(arrayBuffer));
      if (file.name && (!schem.name || schem.name === "Schematic" || schem.name === "Art Schematic")) {
        schem.name = file.name.replace(/\.[^/.]+$/, "");
      }
      const res = await MindustryCore.schematicToViewResult(schem);
      displayLoadedSchematic(res);
    } catch (clientErr) {
      console.warn("Client .msch file parse failed, trying server fallback:", clientErr);
      try {
        const formData = new FormData();
        formData.append("file", file);

        const resp = await fetch("/api/schematic/upload", {
          method: "POST",
          body: formData
        });

        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.detail || `Ошибка сервера: ${resp.status}`);
        }

        const res = await resp.json();
        displayLoadedSchematic(res);
      } catch (err) {
        console.error("Schematic file upload error:", err);
        showToast(err.message || "Не удалось открыть .msch файл", "❌");
      }
    }
  }

  function displayLoadedSchematic(res) {
    if (!res || !res.success) {
      showToast("Некорректные данные схемы", "❌");
      return;
    }

    // 1. Update Name and Tags
    if (schematicNameInput) {
      schematicNameInput.value = res.schematic_name || "Mindustry Art";
    }
    if (schematicTagInput) {
      schematicTagInput.value = (res.schematic_tags || []).join(", ");
      if (typeof syncTagQuickPicks === "function") {
        syncTagQuickPicks();
      }
    }

    // 2. Update Dimensions
    if (widthInput) widthInput.value = res.width;
    if (heightInput) heightInput.value = res.height;

    // 3. Update Block Type if recognized
    if (blockTypeSelect && res.block_type) {
      blockTypeSelect.value = res.block_type;
      syncBlockTypeUI(true);
    }

    // 4. Update Stats
    const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
    if (statDimensions) statDimensions.textContent = `${res.width} × ${res.height}`;
    if (statBlocks) statBlocks.textContent = res.total_blocks.toLocaleString();
    if (statAir) statAir.textContent = res.total_air.toLocaleString();
    const blockLabelEl = statBlocksLabel || (statBlocks ? statBlocks.previousElementSibling : null);
    if (blockLabelEl) {
      if (res.block_type === "illuminator") blockLabelEl.textContent = lang === "ru" ? "Источников света:" : "Illuminators:";
      else if (res.block_type === "canvas") blockLabelEl.textContent = lang === "ru" ? "Холстов 12×12:" : "Canvases (12×12):";
      else if (res.block_type === "large-canvas") blockLabelEl.textContent = lang === "ru" ? "Больших холстов 24×24:" : "Large Canvases (24×24):";
      else if (res.block_type === "display-micro" || res.block_type === "large-display") blockLabelEl.textContent = lang === "ru" ? "Схема экранов:" : "Display Blocks:";
      else blockLabelEl.textContent = lang === "ru" ? "Сортировщиков:" : "Sorters:";
    }

    // 5. Update Item Breakdown Chips
    renderItemBreakdown(res.item_counts, res.block_type, res.blocks || null);

    // 6. Update Export Textareas and Enable Buttons
    if (b64CodeArea) b64CodeArea.value = res.schematic_base64 || "";
    if (schemacodeArea) schemacodeArea.value = res.schemacode || "";

    if (res.mlog) {
      if (mlogOutputBox) mlogOutputBox.style.display = "flex";
      if (mlogArea) mlogArea.value = res.mlog;
    } else {
      if (mlogOutputBox) mlogOutputBox.style.display = "none";
    }

    setSchematicOutputLoading(false);

    // 7. Render on Canvas & Reset View
    if (mlogSim) {
      mlogSim.stop();
      renderer.liveDisplayActive = false;
    }
    renderer.setData(res, null);
    if (mlogSim) {
      mlogSim.loadSchematic(res.blocks || [], renderer);
      if (mlogSim.hasLogic) {
        if (logicSimBar) logicSimBar.style.display = "flex";
        renderer.viewMode = "simulation";
        renderer.render();
        viewBtns.forEach(b => b.classList.toggle("active", b.dataset.mode === "simulation"));
      } else {
        if (logicSimBar) logicSimBar.style.display = "none";
      }
    }
    renderer.resetView();

    // 8. Close Modal if open
    closeSchematicModal();

    const toastMsg = lang === "ru"
      ? `Схема "${res.schematic_name}" (${res.width}×${res.height}, блоков: ${res.total_blocks}) загружена!`
      : `Schematic "${res.schematic_name}" (${res.width}×${res.height}, blocks: ${res.total_blocks}) loaded!`;
    showToast(toastMsg, "✅");
  }

  // Initialize Drawing Studio
  let drawingStudio = null;
  if (window.DrawingStudio) {
    drawingStudio = new window.DrawingStudio();
    window.drawingStudio = drawingStudio;
    drawingStudio.init({
      showToast: (msg, icon) => showToast(msg, icon),
      onApply: (data) => {
        sourceCanvas.width = data.width;
        sourceCanvas.height = data.height;
        const sctx = sourceCanvas.getContext("2d");
        sctx.imageSmoothingEnabled = false;
        sctx.clearRect(0, 0, data.width, data.height);
        sctx.drawImage(data.canvas, 0, 0);

        sourceImage = sourceCanvas;
        originalAspectRatio = data.width / data.height;

        widthInput.value = data.width;
        heightInput.value = data.height;
        if (blockTypeSelect && data.blockType) {
          blockTypeSelect.value = data.blockType;
          syncBlockTypeUI(true);
        }
        if (ditherSelect) {
          ditherSelect.value = "none";
        }
        setSchematicNameFromFilename("pixel-art");
        renderer.resetView();
        updateConversion(true, true);
      }
    });
  }

  const openDrawingStudioBtn = document.getElementById("openDrawingStudioBtn");
  const openDrawingStudioSampleBtn = document.getElementById("openDrawingStudioSampleBtn");

  function openStudio() {
    if (!drawingStudio) return;
    const canEditCurrent = sourceImage && sourceCanvas && sourceCanvas.width > 0;
    drawingStudio.open(canEditCurrent ? sourceCanvas : null);
  }

  if (openDrawingStudioBtn) {
    openDrawingStudioBtn.addEventListener("click", openStudio);
  }
  if (openDrawingStudioSampleBtn) {
    openDrawingStudioSampleBtn.addEventListener("click", openStudio);
  }

  // Language Change Listener
  window.addEventListener("minartLanguageChanged", () => {
    syncBlockTypeUI(true);
    if (sourceImage) {
      updateConversion(false);
    }
  });

  // Initialize
  populatePaletteUI();
  // Load default Router sample on startup
  loadImageSrc("/static/assets/samples/router.png");
});
