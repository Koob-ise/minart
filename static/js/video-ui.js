/**
 * MinArt Video-to-Display UI Controller
 *
 * Manages the "Video to Display" tab:
 * - Tab switching between Image and Video modes
 * - Video upload, trim controls, fitMode, and live 176x176 preview player
 * - Real-time color correction (brightness, contrast, saturation, gamma) & palette swatches
 * - Overdrive Dome toggle (120 vs 300 ips), FPS & Resolution sliders with 499-processor clamping
 * - Web Worker orchestration, progress reporting, and .msch / Base64 export
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    if (!window.MinArtVideoEngine || !window.MindustryCore) return;

    const {
      VideoColorEngine,
      VideoBudgetEstimator,
      VideoFrameExtractor,
      greedyRectMeshFlat
    } = window.MinArtVideoEngine;

    // --- DOM References ---
    const tabImageBtn = document.getElementById("tabImageModeBtn");
    const tabVideoBtn = document.getElementById("tabVideoModeBtn");
    const imageWorkspace = document.getElementById("imageTabWorkspace");
    const videoWorkspace = document.getElementById("videoTabWorkspace");

    const dropzone = document.getElementById("videoDropzone");
    const fileInput = document.getElementById("videoFileInput");
    const loadBadAppleBtn = document.getElementById("videoLoadBadAppleBtn");
    const metaInfo = document.getElementById("videoMetaInfo");

    const trimStartInput = document.getElementById("videoTrimStart");
    const trimEndInput = document.getElementById("videoTrimEnd");
    const setStartBtn = document.getElementById("videoSetStartBtn");
    const setEndBtn = document.getElementById("videoSetEndBtn");
    const trimSummary = document.getElementById("videoTrimSummary");
    const fitModeSelect = document.getElementById("videoFitMode");

    const overdriveCheckbox = document.getElementById("videoOverdriveCheckbox");
    const fpsSlider = document.getElementById("videoFpsSlider");
    const fpsValEl = document.getElementById("videoFpsVal");
    const fpsMaxHint = document.getElementById("videoFpsMaxHint");
    const resSlider = document.getElementById("videoResSlider");
    const resValEl = document.getElementById("videoResVal");
    const resScaleHint = document.getElementById("videoResScaleHint");
    const resPresets = document.querySelectorAll(".video-res-preset");
    const autoClampCheckbox = document.getElementById("videoAutoClampCheckbox");

    const procCountText = document.getElementById("videoProcCountText");
    const procBarFill = document.getElementById("videoProcBarFill");
    const procSubText = document.getElementById("videoProcSubText");

    const brightnessSlider = document.getElementById("videoBrightness");
    const brightnessVal = document.getElementById("videoBrightnessVal");
    const contrastSlider = document.getElementById("videoContrast");
    const contrastVal = document.getElementById("videoContrastVal");
    const saturationSlider = document.getElementById("videoSaturation");
    const saturationVal = document.getElementById("videoSaturationVal");
    const gammaSlider = document.getElementById("videoGamma");
    const gammaVal = document.getElementById("videoGammaVal");
    const resetColorBtn = document.getElementById("videoResetColorBtn");

    const paletteSizeSlider = document.getElementById("videoPaletteSize");
    const paletteCountVal = document.getElementById("videoPaletteCountVal");
    const paletteSwatches = document.getElementById("videoPaletteSwatches");
    const recalcPaletteBtn = document.getElementById("videoRecalcPaletteBtn");

    const playBtn = document.getElementById("videoPlayBtn");
    const prevFrameBtn = document.getElementById("videoPrevFrameBtn");
    const nextFrameBtn = document.getElementById("videoNextFrameBtn");
    const compareBtn = document.getElementById("videoCompareBtn");
    const schematicViewBtn = document.getElementById("videoSchematicViewBtn");
    const displayHousing = document.getElementById("videoDisplayHousing");
    const frameCounter = document.getElementById("videoFrameCounter");
    const previewCanvas = document.getElementById("videoPreviewCanvas");
    const previewCtx = previewCanvas.getContext("2d");
    const emptyOverlay = document.getElementById("videoEmptyOverlay");
    const scrubber = document.getElementById("videoScrubber");

    const statProcs = document.getElementById("videoStatProcs");
    const statDisplay = document.getElementById("videoStatDisplay");
    const statFrames = document.getElementById("videoStatFrames");
    const statIps = document.getElementById("videoStatIps");
    const videoItemBreakdown = document.getElementById("videoItemBreakdown");

    const schemNameInput = document.getElementById("videoSchemNameInput");
    const schemTagInput = document.getElementById("videoSchemTagInput");
    const generateBtn = document.getElementById("videoGenerateBtn");
    const cancelBtn = document.getElementById("videoCancelBtn");
    const autoFitBtn = document.getElementById("videoAutoFitBtn");
    const progressWrap = document.getElementById("videoProgressWrap");
    const progressBar = document.getElementById("videoProgressBar");
    const progressText = document.getElementById("videoProgressText");

    const outputGrid = document.getElementById("videoOutputGrid");
    const outputBox = document.getElementById("videoOutputBox");
    const resultStats = document.getElementById("videoResultStats");
    const b64Area = document.getElementById("videoB64Area");
    const copyB64Btn = document.getElementById("videoCopyB64Btn");
    const downloadMschBtn = document.getElementById("videoDownloadMschBtn");
    const schemacodeArea = document.getElementById("videoSchemacodeArea");
    const copySchemacodeBtn = document.getElementById("videoCopySchemacodeBtn");
    const downloadSdfBtn = document.getElementById("videoDownloadSdfBtn");

    // --- State ---
    const extractor = new VideoFrameExtractor();
    const state = {
      activeTab: "image",
      loaded: false,
      playing: false,
      showOriginal: false,
      currentTime: 0,
      trimStart: 0,
      trimEnd: 0,
      fps: 7,
      resSide: 58,
      overdriveDome: false,
      fitMode: "contain",
      color: { brightness: 1.0, contrast: 1.0, saturation: 1.0, gamma: 1.0 },
      paletteSize: 4,
      palette: [[255, 255, 255], [0, 205, 200], [20, 22, 28], [250, 195, 170]],
      bgColorIdx: 0,
      cachedRawSamples: [],
      cachedPairsRaw: [],
      lastEstimate: null,
      lastGoodFps: 7,
      lastGoodRes: 58,
      isGenerating: false,
      abortState: { aborted: false },
      worker: null,
      lastMschBytes: null,
      lastBase64: "",
      demoMode: false,
      demoLoading: false,
      demoFrames: null,
      demoBgRgb: [0, 0, 0],
      demoFps: 10,
      demoTotalFrames: 0,
      demoCurrentFrame: 0,
      demoRenderedFrame: -1,
      schematicView: true,
      dispScreenRect: { x: 0, y: 0, w: 440, h: 440 }
    };

    let rafId = null;
    let lastDrawTimestamp = 0;
    let resampleTimer = null;
    const offscreenCanvas = document.createElement("canvas");
    const offscreenCtx = offscreenCanvas.getContext("2d");

    // 176x176 internal display buffer + cached schematic background
    const screenBufferCanvas = document.createElement("canvas");
    screenBufferCanvas.width = 176;
    screenBufferCanvas.height = 176;
    const screenBufferCtx = screenBufferCanvas.getContext("2d");

    const schematicBgCanvas = document.createElement("canvas");
    schematicBgCanvas.width = 440;
    schematicBgCanvas.height = 440;
    const schematicBgCtx = schematicBgCanvas.getContext("2d");

    const sprites = {
      display: null,
      proc: null,
      cell: null,
      ready: false
    };

    (function loadVideoSprites() {
      const load = (src) => new Promise((res) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => res(null);
        img.src = src;
      });
      Promise.all([
        load("/static/assets/sprites/large-logic-display.png"),
        load("/static/assets/sprites/micro-processor.png"),
        load("/static/assets/sprites/memory-cell.png")
      ]).then(([d, p, c]) => {
        sprites.display = d;
        sprites.proc = p;
        sprites.cell = c;
        sprites.ready = true;
        if (state.demoMode || state.loaded) {
          rebuildSchematicBg(state.lastSchematicBlocks || null, state.lastEstimate ? state.lastEstimate.estimatedTotalProcs : 10);
          flushScreenBufferToPreviewCanvas();
        }
      });
    })();

    function computeEstimatedPreviewBlocks(totalProcs) {
      const target = Math.max(1, Math.min(500, totalProcs || 1));
      const getSlots = (side) => {
        const dOff = Math.floor((side - 6) / 2);
        const dx = dOff + 2, dy = dOff + 2;
        const cells = [[dOff - 3, dOff + 2], [dOff + 8, dOff + 2], [dOff + 2, dOff + 8], [dOff + 2, dOff - 3]];
        const ckx = dOff + 2, cky = dOff + 6;
        const occ = new Set();
        for (let y = dOff; y < dOff + 6; y++) for (let x = dOff; x < dOff + 6; x++) occ.add(`${x},${y}`);
        for (const [cx, cy] of cells) occ.add(`${cx},${cy}`);
        occ.add(`${ckx},${cky}`);
        const cx0 = (side - 1) / 2, cy0 = (side - 1) / 2;
        const sl = [];
        for (let y = 0; y < side; y++) {
          for (let x = 0; x < side; x++) {
            if (occ.has(`${x},${y}`)) continue;
            if (Math.hypot(dx + 0.5 - x, dy + 0.5 - y) > 12.99) continue;
            if (Math.min(...cells.map(c => Math.hypot(c[0] - x, c[1] - y))) > 10.45) continue;
            sl.push({ cheb: Math.max(Math.abs(x - cx0), Math.abs(y - cy0)), euclid: Math.hypot(x - cx0, y - cy0), x, y });
          }
        }
        sl.sort((a, b) => a.cheb - b.cheb || a.euclid - b.euclid || a.y - b.y || a.x - b.x);
        return { sl, dx, dy, cells, ckx, cky };
      };
      let side = 16;
      let lay = getSlots(side);
      while (lay.sl.length < target - 1 && side < 27) {
        side++;
        lay = getSlots(side);
      }
      const blocks = [{ block_type: "large-logic-display", x: lay.dx, y: lay.dy }];
      for (const [cx, cy] of lay.cells) blocks.push({ block_type: "memory-cell", x: cx, y: cy });
      blocks.push({ block_type: "micro-processor", x: lay.ckx, y: lay.cky });
      const nW = Math.min(lay.sl.length, Math.max(0, target - 1));
      for (let i = 0; i < nW; i++) blocks.push({ block_type: "micro-processor", x: lay.sl[i].x, y: lay.sl[i].y });
      return { side, blocks };
    }

    function rebuildSchematicBg(explicitBlocks = null, estProcs = 10) {
      let side = 16;
      let blocks = explicitBlocks;
      if (blocks && blocks.length > 0) {
        let maxX = 0, maxY = 0;
        for (const b of blocks) {
          const s = b.block_type === "large-logic-display" ? 6 : 1;
          const x0 = b.x - Math.floor((s - 1) / 2) + s;
          const y0 = b.y - Math.floor((s - 1) / 2) + s;
          if (x0 > maxX) maxX = x0;
          if (y0 > maxY) maxY = y0;
        }
        side = Math.max(16, maxX, maxY);
      } else {
        const res = computeEstimatedPreviewBlocks(estProcs);
        side = res.side;
        blocks = res.blocks;
      }

      const canvasSize = 440;
      const tileSize = Math.floor(canvasSize / side);
      const gridPx = tileSize * side;
      const pad = Math.floor((canvasSize - gridPx) / 2);

      const ctx = schematicBgCtx;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#10131c";
      ctx.fillRect(0, 0, canvasSize, canvasSize);

      // Subtle tile grid
      ctx.strokeStyle = "rgba(42, 53, 76, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= side; i++) {
        ctx.moveTo(pad + i * tileSize, pad);
        ctx.lineTo(pad + i * tileSize, pad + gridPx);
        ctx.moveTo(pad, pad + i * tileSize);
        ctx.lineTo(pad + gridPx, pad + i * tileSize);
      }
      ctx.stroke();

      for (const b of blocks) {
        const bType = b.block_type;
        const bSize = bType === "large-logic-display" ? 6 : 1;
        const tx0 = b.x - Math.floor((bSize - 1) / 2);
        const ty0 = b.y - Math.floor((bSize - 1) / 2);
        const px = pad + tx0 * tileSize;
        const py = pad + (side - (ty0 + bSize)) * tileSize;
        const pw = bSize * tileSize;

        if (bType === "large-logic-display") {
          if (sprites.display) {
            ctx.drawImage(sprites.display, px, py, pw, pw);
          } else {
            ctx.fillStyle = "#1e222d";
            ctx.fillRect(px, py, pw, pw);
          }
          const bezel = Math.max(2, Math.round(pw * (8 / 192)));
          state.dispScreenRect = {
            x: px + bezel,
            y: py + bezel,
            w: pw - bezel * 2,
            h: pw - bezel * 2
          };
        } else if (bType === "memory-cell") {
          if (sprites.cell) ctx.drawImage(sprites.cell, px, py, pw, pw);
          else {
            ctx.fillStyle = "#4b5563";
            ctx.fillRect(px, py, pw, pw);
          }
        } else if (bType === "micro-processor") {
          if (sprites.proc) ctx.drawImage(sprites.proc, px, py, pw, pw);
          else {
            ctx.fillStyle = "#6366f1";
            ctx.fillRect(px, py, pw, pw);
          }
        }
      }
    }

    function flushScreenBufferToPreviewCanvas() {
      previewCtx.imageSmoothingEnabled = false;
      if (state.schematicView) {
        if (previewCanvas.width !== 440 || previewCanvas.height !== 440) {
          previewCanvas.width = 440;
          previewCanvas.height = 440;
        }
        previewCtx.drawImage(schematicBgCanvas, 0, 0);
        const r = state.dispScreenRect;
        previewCtx.drawImage(screenBufferCanvas, 0, 0, 176, 176, r.x, r.y, r.w, r.h);
      } else {
        if (previewCanvas.width !== 176 || previewCanvas.height !== 176) {
          previewCanvas.width = 176;
          previewCanvas.height = 176;
        }
        previewCtx.drawImage(screenBufferCanvas, 0, 0);
      }
    }

    // --- Helpers ---
    function showToast(msg, isError = false) {
      const toast = document.getElementById("toast");
      if (!toast) return;
      toast.textContent = msg;
      toast.style.borderColor = isError ? "var(--accent-red)" : "var(--border-accent)";
      toast.classList.add("show");
      clearTimeout(toast._t);
      toast._t = setTimeout(() => toast.classList.remove("show"), 3200);
    }

    function formatTime(sec) {
      const s = Math.max(0, sec || 0);
      const mins = Math.floor(s / 60);
      const rem = (s % 60).toFixed(1).padStart(4, "0");
      return `${String(mins).padStart(2, "0")}:${rem}`;
    }

    function renderVideoBuildCost(totalProcs, blocks = null) {
      if (!videoItemBreakdown || !window.MindustryCore || typeof window.MindustryCore.computeBuildCost !== "function") return;
      videoItemBreakdown.innerHTML = "";
      const lang = window.MinArtI18n ? window.MinArtI18n.getLanguage() : "en";
      const costs = blocks
        ? window.MindustryCore.computeBuildCost(blocks)
        : window.MindustryCore.computeBuildCost(null, {
            "large-logic-display": 1,
            "memory-cell": 4,
            "micro-processor": Math.max(1, totalProcs || 1)
          });
      const sorted = Object.entries(costs).sort((a, b) => b[1] - a[1]);
      for (const [name, count] of sorted) {
        const item = window.MindustryCore.ITEMS_BY_NAME && window.MindustryCore.ITEMS_BY_NAME[name];
        const label = item ? (lang === "ru" ? (item.ru || item.name) : (item.name || item.ru)) : name;
        const chip = document.createElement("div");
        chip.className = "item-chip";
        chip.innerHTML = `
          <img src="/static/assets/sprites/items/item-${name}.png" alt="${name}" width="14" height="14" style="image-rendering: pixelated; flex-shrink: 0;">
          <span>${label}</span>
          <span class="item-chip-count">${count.toLocaleString()}</span>
        `;
        videoItemBreakdown.appendChild(chip);
      }
    }

    function getGridDims() {
      const vw = extractor.meta ? extractor.meta.width : (state.demoMode ? 174 : 176);
      const vh = extractor.meta ? extractor.meta.height : (state.demoMode ? 132 : 176);
      return VideoBudgetEstimator.computeGridDimensions(state.resSide, vw, vh, state.fitMode);
    }

    function getTotalFrames() {
      const dur = Math.max(0.05, state.trimEnd - state.trimStart);
      return Math.max(1, Math.floor(dur * state.fps));
    }

    // --- Tab Switching ---
    function switchTab(tab) {
      state.activeTab = tab;
      const isVideo = tab === "video";
      tabImageBtn.classList.toggle("active", !isVideo);
      tabVideoBtn.classList.toggle("active", isVideo);
      tabImageBtn.setAttribute("aria-selected", String(!isVideo));
      tabVideoBtn.setAttribute("aria-selected", String(isVideo));
      imageWorkspace.style.display = isVideo ? "none" : "";
      videoWorkspace.style.display = isVideo ? "" : "none";
      if (!isVideo) {
        stopPlayback();
      } else if (!state.loaded && !state.demoMode && !state.demoLoading) {
        loadCompiledDemoMsch("/static/assets/samples/bad_apple.msch?v=20261214m");
      }
    }

    tabImageBtn.addEventListener("click", () => switchTab("image"));
    tabVideoBtn.addEventListener("click", () => switchTab("video"));

    const creditsLink = document.querySelector('a[href="#creditsSection"]');
    if (creditsLink) {
      creditsLink.addEventListener("click", (e) => {
        if (state.activeTab === "video" || (videoWorkspace && videoWorkspace.style.display !== "none")) {
          e.preventDefault();
          const sec = document.getElementById("videoCreditsSection");
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    window.addEventListener("minartLanguageChanged", () => {
      updateDisplayStatsUI();
      if (state.playing) {
        const span = playBtn.querySelector("span");
        if (span) span.textContent = window.MinArtI18n ? window.MinArtI18n.t("video.player.pause", "Pause") : "Pause";
      }
      renderVideoBuildCost(
        state.lastExactProcs || (state.lastEstimate ? state.lastEstimate.estimatedTotalProcs : 10),
        state.lastExactBlocks || null
      );
    });

    const videoTagChips = document.querySelectorAll("#videoTagQuickPicks .tag-chip");
    function getVideoTags() {
      return schemTagInput.value
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
    }
    function syncVideoTagChips() {
      const tags = getVideoTags();
      videoTagChips.forEach(chip => {
        chip.classList.toggle("active", tags.includes((chip.dataset.tag || "").toLowerCase()));
      });
    }
    if (schemTagInput) {
      schemTagInput.addEventListener("input", syncVideoTagChips);
    }
    videoTagChips.forEach(chip => {
      chip.addEventListener("click", () => {
        const tag = (chip.dataset.tag || "").toLowerCase();
        if (!tag) return;
        let tags = getVideoTags();
        if (tags.includes(tag)) {
          tags = tags.filter(t => t !== tag);
        } else {
          tags.push(tag);
        }
        schemTagInput.value = tags.join(", ");
        syncVideoTagChips();
      });
    });
    syncVideoTagChips();

    // --- Rendering Preview ---
    function renderFrameBufferToPreview(rawImageData, gridW, gridH) {
      const { scale, drawW, drawH, offsetX, offsetY } = VideoBudgetEstimator.getDisplayScaling(gridW, gridH);
      const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];

      screenBufferCtx.imageSmoothingEnabled = false;
      screenBufferCtx.fillStyle = state.showOriginal
        ? "#000000"
        : `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`;
      screenBufferCtx.fillRect(0, 0, 176, 176);

      if (offscreenCanvas.width !== gridW || offscreenCanvas.height !== gridH) {
        offscreenCanvas.width = gridW;
        offscreenCanvas.height = gridH;
      }

      if (state.showOriginal) {
        offscreenCtx.putImageData(rawImageData, 0, 0);
      } else {
        const copy = new Uint8ClampedArray(rawImageData.data);
        VideoColorEngine.applyColorCorrection(copy, state.color);
        const q = VideoColorEngine.quantizeFrame(copy, gridW, gridH, state.palette);
        const outRgba = VideoColorEngine.renderQuantizedToRgba(q, gridW, gridH, state.palette);
        const outImg = new ImageData(outRgba, gridW, gridH);
        offscreenCtx.putImageData(outImg, 0, 0);
      }

      screenBufferCtx.drawImage(offscreenCanvas, 0, 0, gridW, gridH, offsetX, offsetY, drawW, drawH);
      flushScreenBufferToPreviewCanvas();
    }

    function updateFrameCounter() {
      const dur = extractor.meta ? extractor.meta.duration : 0;
      const relFrame = Math.max(0, Math.floor((state.currentTime - state.trimStart) * state.fps)) + 1;
      frameCounter.textContent = `${formatTime(state.currentTime)} / ${formatTime(dur)} (Frame ${relFrame})`;
      scrubber.value = String(state.currentTime);
    }

    async function seekAndRenderPreview(timeSec) {
      if (!state.loaded) return;
      state.currentTime = Math.max(0, Math.min(extractor.meta.duration, timeSec));
      const { gridW, gridH } = getGridDims();
      const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];
      try {
        const rawImg = await extractor.seekAndCapture(state.currentTime, gridW, gridH, state.fitMode, bgRgb);
        renderFrameBufferToPreview(rawImg, gridW, gridH);
        updateFrameCounter();
      } catch (e) {
        // ignore transient seek errors
      }
    }

    function renderCurrentLiveNoSeek() {
      if (!state.loaded) return;
      const { gridW, gridH } = getGridDims();
      const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];
      const rawImg = extractor.captureCurrentFrame(gridW, gridH, state.fitMode, bgRgb);
      renderFrameBufferToPreview(rawImg, gridW, gridH);
    }

    // --- Playback Loop ---
    function stopPlayback() {
      state.playing = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (!extractor.video.paused) {
        extractor.video.pause();
      }
      const span = playBtn.querySelector("span");
      if (span) span.textContent = window.MinArtI18n ? window.MinArtI18n.t("video.player.play", "Play") : "Play";
      playBtn.firstChild.textContent = "▶ ";
    }

    function startPlayback() {
      if (state.demoMode) {
        state.playing = true;
        lastDrawTimestamp = 0;
        const span = playBtn.querySelector("span");
        if (span) span.textContent = window.MinArtI18n ? window.MinArtI18n.t("video.player.pause", "Pause") : "Pause";
        playBtn.firstChild.textContent = "⏸ ";

        let demoPlaySec = Math.max(0, (state.demoCurrentFrame - 1) / Math.max(1, state.demoFps));
        const demoDurSec = state.demoTotalFrames / Math.max(1, state.demoFps);
        let lastStepTs = 0;

        const tickDemo = (ts) => {
          if (!state.playing || !state.demoMode) return;
          if (!lastStepTs) lastStepTs = ts;
          const interval = 1000 / Math.max(1, state.fps);
          if (ts - lastDrawTimestamp >= interval) {
            const elapsedSec = Math.min(0.25, (ts - lastStepTs) / 1000);
            lastStepTs = ts;
            lastDrawTimestamp = ts;
            demoPlaySec = (demoPlaySec + elapsedSec) % demoDurSec;
            const nextF = Math.max(1, Math.min(state.demoTotalFrames, Math.floor(demoPlaySec * state.demoFps) + 1));
            if (nextF !== state.demoCurrentFrame) {
              renderDemoFrame(nextF);
            }
          }
          rafId = requestAnimationFrame(tickDemo);
        };
        rafId = requestAnimationFrame(tickDemo);
        return;
      }

      if (!state.loaded) return;
      if (extractor.video.currentTime < state.trimStart || extractor.video.currentTime >= state.trimEnd) {
        extractor.video.currentTime = state.trimStart;
      }
      state.playing = true;
      lastDrawTimestamp = 0;
      const span = playBtn.querySelector("span");
      if (span) span.textContent = window.MinArtI18n ? window.MinArtI18n.t("video.player.pause", "Pause") : "Pause";
      playBtn.firstChild.textContent = "⏸ ";

      extractor.video.play().catch(() => {});

      const tick = (ts) => {
        if (!state.playing) return;
        const interval = 1000 / state.fps;
        if (ts - lastDrawTimestamp >= interval) {
          lastDrawTimestamp = ts;
          if (extractor.video.currentTime >= state.trimEnd) {
            extractor.video.currentTime = state.trimStart;
          }
          state.currentTime = extractor.video.currentTime;
          renderCurrentLiveNoSeek();
          updateFrameCounter();
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    playBtn.addEventListener("click", () => {
      if (state.playing) stopPlayback();
      else startPlayback();
    });

    prevFrameBtn.addEventListener("click", () => {
      stopPlayback();
      if (state.demoMode) {
        renderDemoFrame(Math.max(1, state.demoCurrentFrame - 1));
        return;
      }
      seekAndRenderPreview(state.currentTime - 1 / state.fps);
    });

    nextFrameBtn.addEventListener("click", () => {
      stopPlayback();
      if (state.demoMode) {
        renderDemoFrame(Math.min(state.demoTotalFrames, state.demoCurrentFrame + 1));
        return;
      }
      seekAndRenderPreview(state.currentTime + 1 / state.fps);
    });

    compareBtn.addEventListener("click", () => {
      state.showOriginal = !state.showOriginal;
      compareBtn.classList.toggle("btn-cyan", state.showOriginal);
      if (!state.playing && !state.demoMode) renderCurrentLiveNoSeek();
    });

    if (schematicViewBtn) {
      schematicViewBtn.addEventListener("click", () => {
        state.schematicView = !state.schematicView;
        schematicViewBtn.classList.toggle("btn-cyan", state.schematicView);
        if (displayHousing) {
          displayHousing.classList.toggle("schematic-mode", state.schematicView);
        }
        flushScreenBufferToPreviewCanvas();
      });
    }

    scrubber.addEventListener("input", () => {
      stopPlayback();
      if (state.demoMode) {
        renderDemoFrame(Math.max(1, Math.min(state.demoTotalFrames, Math.round(parseFloat(scrubber.value) || 1))));
        return;
      }
      seekAndRenderPreview(parseFloat(scrubber.value) || 0);
    });

    // --- Palette & Swatches ---
    function renderSwatches() {
      paletteSwatches.innerHTML = "";
      state.palette.forEach((rgb, idx) => {
        const div = document.createElement("button");
        div.type = "button";
        div.className = "video-swatch" + (idx === state.bgColorIdx ? " bg-selected" : "");
        div.style.backgroundColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
        div.title = `Color #${idx + 1}: rgb(${rgb.join(", ")})`;
        div.addEventListener("click", () => {
          state.bgColorIdx = idx;
          renderSwatches();
          if (!state.playing) {
            if (state.demoMode) renderDemoFrame(state.demoCurrentFrame);
            else renderCurrentLiveNoSeek();
          }
          runEstimateWithCurrentSamples(null);
        });
        paletteSwatches.appendChild(div);
      });
    }

    function recomputePaletteFromCache() {
      if (state.cachedRawSamples.length === 0) return;
      const correctedFrames = state.cachedRawSamples.map(buf => {
        const copy = new Uint8ClampedArray(buf);
        VideoColorEngine.applyColorCorrection(copy, state.color);
        return copy;
      });
      state.palette = VideoColorEngine.extractPalette(correctedFrames, state.paletteSize);
      if (state.bgColorIdx >= state.palette.length) state.bgColorIdx = 0;
      renderSwatches();
    }

    // --- Estimation & Slider Clamping ---
    function updateDisplayStatsUI() {
      const { gridW, gridH } = getGridDims();
      const { scale } = VideoBudgetEstimator.getDisplayScaling(gridW, gridH);
      const totalFrames = getTotalFrames();
      const dur = Math.max(0, state.trimEnd - state.trimStart);

      resValEl.textContent = `${gridW}×${gridH}`;
      resScaleHint.textContent = `(×${scale})`;
      fpsValEl.textContent = String(state.fps);
      const maxFps = VideoBudgetEstimator.getMaxFps(state.overdriveDome);
      fpsMaxHint.textContent = `(max ${maxFps})`;
      trimSummary.textContent = `${dur.toFixed(1)}s (${totalFrames} frames)`;

      statDisplay.textContent = `176×176 (${gridW}×${gridH}, ×${scale})`;
      statFrames.textContent = `${totalFrames} @ ${state.fps} FPS`;
      statIps.textContent = state.overdriveDome ? "300 ips (Overdrive)" : "120 ips";

      resPresets.forEach(btn => {
        btn.classList.toggle("active", parseInt(btn.dataset.res, 10) === state.resSide);
      });
    }

    function runEstimateWithCurrentSamples(changedControl = null) {
      updateDisplayStatsUI();
      const { gridW, gridH } = getGridDims();
      const totalFrames = getTotalFrames();

      if ((!state.loaded && !state.demoMode) || state.cachedPairsRaw.length === 0) {
        const budget = VideoBudgetEstimator.computeBudget(state.fps, state.overdriveDome);
        procCountText.textContent = `~0 / ${VideoBudgetEstimator.MAX_TOTAL_PROCESSORS}`;
        procBarFill.style.width = "0%";
        procSubText.textContent = `~16×16 tiles • max ${Math.max(0, budget.maxRectsPerWorker)} rects/worker`;
        return;
      }

      const qPairs = state.cachedPairsRaw.map(pair => {
        const c1 = new Uint8ClampedArray(pair.rgba1);
        const c2 = new Uint8ClampedArray(pair.rgba2);
        VideoColorEngine.applyColorCorrection(c1, state.color);
        VideoColorEngine.applyColorCorrection(c2, state.color);
        return {
          prev: VideoColorEngine.quantizeFrame(c1, gridW, gridH, state.palette),
          cur: VideoColorEngine.quantizeFrame(c2, gridW, gridH, state.palette)
        };
      });

      const est = VideoBudgetEstimator.estimateProcessors(
        qPairs,
        gridW,
        gridH,
        state.palette.length,
        totalFrames,
        state.fps,
        state.overdriveDome,
        state.bgColorIdx
      );

      // Auto-clamp FPS or Resolution if requested
      if (autoClampCheckbox.checked && !est.fits && changedControl) {
        if (changedControl === "fps" && state.fps > 1) {
          let testFps = state.fps - 1;
          while (testFps >= 1) {
            const testEst = VideoBudgetEstimator.estimateProcessors(
              qPairs, gridW, gridH, state.palette.length,
              Math.max(1, Math.floor((state.trimEnd - state.trimStart) * testFps)),
              testFps, state.overdriveDome, state.bgColorIdx
            );
            if (testEst.fits) {
              state.fps = testFps;
              fpsSlider.value = String(testFps);
              showToast(`FPS clamped to ${testFps} to fit 500 processors.`);
              return runEstimateWithCurrentSamples(null);
            }
            testFps--;
          }
        } else if (changedControl === "res" && state.resSide > 16) {
          state.resSide = Math.max(16, state.lastGoodRes);
          resSlider.value = String(state.resSide);
          showToast(`Resolution clamped to ${state.resSide} to fit 500 processors.`);
          scheduleResampleAndEstimate();
          return;
        }
      }

      if (est.fits) {
        state.lastGoodFps = state.fps;
        state.lastGoodRes = state.resSide;
      }

      state.lastEstimate = est;
      const pct = Math.min(100, Math.round((est.estimatedTotalProcs / est.maxAvailable) * 100));
      procCountText.textContent = `~${est.estimatedTotalProcs} / ${est.maxAvailable} (${pct}%)`;
      procBarFill.style.width = `${pct}%`;
      procBarFill.classList.remove("warn", "overflow");
      if (!est.fits) procBarFill.classList.add("overflow");
      else if (pct >= 80) procBarFill.classList.add("warn");

      procSubText.textContent = `~${est.estimatedGridSide}×${est.estimatedGridSide} tiles` +
        (est.timeStride > 1 ? ` • stride ×${est.timeStride}` : "") +
        ` • max ${Math.max(0, est.maxRectsPerWorker)} rects/worker`;
      statProcs.textContent = `~${est.estimatedTotalProcs} / ${est.maxAvailable}`;
      statProcs.style.color = est.fits ? "var(--accent-green)" : "var(--accent-red)";
      renderVideoBuildCost(est.estimatedTotalProcs);
      state.lastSchematicBlocks = null;
      rebuildSchematicBg(null, est.estimatedTotalProcs);
      flushScreenBufferToPreviewCanvas();

      generateBtn.disabled = (!state.loaded && !state.demoMode) || state.isGenerating || (autoClampCheckbox.checked && !est.fits);
      autoFitBtn.style.display = (!est.fits && (state.loaded || state.demoMode)) ? "inline-flex" : "none";
    }

    async function resampleAndEstimate(extractPal = false, changedControl = null) {
      if (!state.loaded && !state.demoMode) return;
      const { gridW, gridH } = getGridDims();
      const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];

      if (state.demoMode && state.demoSamplePairs176) {
        const tmpC = document.createElement("canvas");
        tmpC.width = gridW;
        tmpC.height = gridH;
        const tmpCtx = tmpC.getContext("2d", { willReadFrequently: true });
        tmpCtx.imageSmoothingEnabled = false;
        const pairs = [];
        for (const pair of state.demoSamplePairs176) {
          tmpCtx.drawImage(pair.c1, 0, 22, 174, 132, 0, 0, gridW, gridH);
          const d1 = new Uint8ClampedArray(tmpCtx.getImageData(0, 0, gridW, gridH).data);
          tmpCtx.drawImage(pair.c2, 0, 22, 174, 132, 0, 0, gridW, gridH);
          const d2 = new Uint8ClampedArray(tmpCtx.getImageData(0, 0, gridW, gridH).data);
          pairs.push({ rgba1: d1, rgba2: d2 });
        }
        state.cachedPairsRaw = pairs;
        runEstimateWithCurrentSamples(changedControl);
        return;
      }

      const wasPlaying = state.playing;
      if (wasPlaying) stopPlayback();

      const savedTime = state.currentTime;
      const { pairs, rawRgbaList } = await extractor.samplePairs(
        state.trimStart,
        state.trimEnd,
        state.fps,
        gridW,
        gridH,
        state.fitMode,
        bgRgb,
        { brightness: 1, contrast: 1, saturation: 1, gamma: 1 }, // store raw, apply color dynamically
        20
      );
      state.cachedPairsRaw = pairs;
      state.cachedRawSamples = rawRgbaList;

      if (extractPal) {
        recomputePaletteFromCache();
      }
      runEstimateWithCurrentSamples(changedControl);
      await seekAndRenderPreview(savedTime);
    }

    function scheduleResampleAndEstimate(extractPal = false, changedControl = null) {
      clearTimeout(resampleTimer);
      resampleTimer = setTimeout(() => {
        resampleAndEstimate(extractPal, changedControl);
      }, 220);
    }

    // --- Compiled .msch Demo Player ---
    function renderDemoFrame(targetFrame) {
      if (!state.demoMode || !state.demoFrames) return;
      const f = Math.max(1, Math.min(state.demoTotalFrames, targetFrame));
      const [br, bg, bb] = state.demoBgRgb;

      // Fast incremental draw if advancing sequentially
      if (state.demoRenderedFrame >= 0 && f === state.demoRenderedFrame + 1) {
        const cmds = state.demoFrames[f];
        if (cmds) {
          for (let i = 0; i < cmds.length; i++) {
            const [r, g, b, dx, dy, dw, dh] = cmds[i];
            screenBufferCtx.fillStyle = `rgb(${r},${g},${b})`;
            screenBufferCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
          }
        }
      } else {
        screenBufferCtx.fillStyle = `rgb(${br},${bg},${bb})`;
        screenBufferCtx.fillRect(0, 0, 176, 176);
        for (let k = 1; k <= f; k++) {
          const cmds = state.demoFrames[k];
          if (!cmds) continue;
          for (let i = 0; i < cmds.length; i++) {
            const [r, g, b, dx, dy, dw, dh] = cmds[i];
            screenBufferCtx.fillStyle = `rgb(${r},${g},${b})`;
            screenBufferCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
          }
        }
      }
      flushScreenBufferToPreviewCanvas();

      state.demoCurrentFrame = f;
      state.demoRenderedFrame = f;
      const curSec = f / state.demoFps;
      const totSec = state.demoTotalFrames / state.demoFps;
      frameCounter.textContent = `${formatTime(curSec)} / ${formatTime(totSec)} (Frame ${f}/${state.demoTotalFrames})`;
      scrubber.value = String(f);
    }

    async function loadCompiledDemoMsch(url) {
      if (state.demoLoading) return;
      state.demoLoading = true;
      stopPlayback();
      try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const schem = await window.MindustryCore.MindustrySchematic.fromMschBytes(bytes);
        const procs = schem.blocks.filter(b => b.block_type === "micro-processor" && b.processor_code);
        if (procs.length === 0) throw new Error("No processors found in demo .msch");

        // Parse Clock (first processor)
        const clockCode = procs[0].processor_code;
        let bgRgb = [0, 0, 0];
        const mClear = clockCode.match(/draw clear\s+(\d+)\s+(\d+)\s+(\d+)/);
        if (mClear) bgRgb = [parseInt(mClear[1], 10), parseInt(mClear[2], 10), parseInt(mClear[3], 10)];
        let frameMs = 100;
        const mFps = clockCode.match(/op add t t\s+(\d+)/g);
        if (mFps && mFps.length > 0) {
          const lastMatch = mFps[mFps.length - 1].match(/(\d+)/);
          if (lastMatch) frameMs = Math.max(16, parseInt(lastMatch[1], 10));
        }
        const fps = Math.max(1, Math.round(1000 / frameMs));
        let totalFrames = 1;
        const mTotal = clockCode.match(/jump \d+ lessThan f (\d+)/);
        if (mTotal) totalFrames = Math.max(1, parseInt(mTotal[1], 10) - 1);

        // Parse worker draw commands indexed by frame number
        const frames = new Array(totalFrames + 1);
        for (let pIdx = 1; pIdx < procs.length; pIdx++) {
          const lines = procs[pIdx].processor_code.split("\n");
          let curFrame = 1;
          let curColor = [255, 255, 255];
          for (let li = 0; li < lines.length; li++) {
            const line = lines[li].trim();
            if (!line) continue;
            if (line.startsWith("jump ") && line.includes(" lessThan f ")) {
              const parts = line.split(/\s+/);
              curFrame = parseInt(parts[4], 10) || 1;
            } else if (line.startsWith("draw color ")) {
              const parts = line.split(/\s+/);
              curColor = [parseInt(parts[2], 10) || 0, parseInt(parts[3], 10) || 0, parseInt(parts[4], 10) || 0];
            } else if (line.startsWith("draw rect ")) {
              const parts = line.split(/\s+/);
              const dx = parseInt(parts[2], 10) || 0;
              const dy = parseInt(parts[3], 10) || 0;
              const dw = parseInt(parts[4], 10) || 0;
              const dh = parseInt(parts[5], 10) || 0;
              if (curFrame >= 1 && curFrame <= totalFrames) {
                if (!frames[curFrame]) frames[curFrame] = [];
                frames[curFrame].push([curColor[0], curColor[1], curColor[2], dx, dy, dw, dh]);
              }
            }
          }
        }

        state.demoMode = true;
        state.loaded = false;
        state.demoFrames = frames;
        state.demoBgRgb = bgRgb;
        state.demoFps = fps;
        state.demoTotalFrames = totalFrames;
        state.demoCurrentFrame = 1;
        state.demoRenderedFrame = -1;

        state.lastMschBytes = bytes;
        state.lastBase64 = window.MindustryCore.uint8ArrayToBase64(bytes);

        scrubber.min = "1";
        scrubber.max = String(totalFrames);
        scrubber.step = "1";
        scrubber.value = "1";
        scrubber.disabled = false;

        playBtn.disabled = false;
        prevFrameBtn.disabled = false;
        nextFrameBtn.disabled = false;
        state.showOriginal = false;
        compareBtn.classList.remove("btn-cyan");
        compareBtn.disabled = true;
        compareBtn.style.display = "none";
        emptyOverlay.style.display = "none";

        schemNameInput.value = schem.name || "Bad Apple!!";
        metaInfo.style.display = "block";
        metaInfo.textContent = `Demo (.msch): ${schem.name || "Bad Apple!!"} • ${procs.length} procs • ${totalFrames} frames @ ${fps} FPS`;

        // Sync left sidebar controls to match compiled demo parameters
        const demoDur = totalFrames / fps;
        state.trimStart = 0;
        state.trimEnd = demoDur;
        trimStartInput.max = demoDur.toFixed(1);
        trimEndInput.max = demoDur.toFixed(1);

        // Build 50 sampled 176x176 canvas pairs from demo frames so sliders estimate accurately
        const sampleSet = new Set();
        const numSamples = 50;
        for (let s = 0; s < numSamples; s++) {
          const fIdx = Math.max(1, Math.min(totalFrames - 1, Math.round(1 + (s / (numSamples - 1)) * (totalFrames - 2))));
          sampleSet.add(fIdx);
        }
        const simC = document.createElement("canvas");
        simC.width = 176;
        simC.height = 176;
        const simCtx = simC.getContext("2d");
        simCtx.fillStyle = `rgb(${bgRgb[0]},${bgRgb[1]},${bgRgb[2]})`;
        simCtx.fillRect(0, 0, 176, 176);
        const demoPairs = [];
        for (let k = 1; k <= totalFrames; k++) {
          const cmds = frames[k];
          if (cmds) {
            for (let i = 0; i < cmds.length; i++) {
              const [r, g, b, dx, dy, dw, dh] = cmds[i];
              simCtx.fillStyle = `rgb(${r},${g},${b})`;
              simCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
            }
          }
          if (sampleSet.has(k)) {
            const c1 = document.createElement("canvas");
            c1.width = 176; c1.height = 176;
            c1.getContext("2d").drawImage(simC, 0, 0);
            const nextCmds = frames[k + 1];
            if (nextCmds) {
              for (let i = 0; i < nextCmds.length; i++) {
                const [r, g, b, dx, dy, dw, dh] = nextCmds[i];
                simCtx.fillStyle = `rgb(${r},${g},${b})`;
                simCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
              }
            }
            const c2 = document.createElement("canvas");
            c2.width = 176; c2.height = 176;
            c2.getContext("2d").drawImage(simC, 0, 0);
            demoPairs.push({ c1, c2 });
            k++;
          }
        }
        state.demoSamplePairs176 = demoPairs;
        state.cachedRawSamples = demoPairs.map(p => {
          const d = p.c1.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, 176, 176);
          return new Uint8ClampedArray(d.data);
        });
        state.lastExactProcs = procs.length;
        state.lastExactBlocks = schem.blocks;

        state.fps = fps;
        state.resSide = 58;
        state.overdriveDome = false;
        overdriveCheckbox.checked = false;
        fpsSlider.value = String(fps);
        fpsValEl.textContent = String(fps);
        fpsMaxHint.textContent = "(max 60)";
        resSlider.value = "58";
        resValEl.textContent = "58×44";
        resScaleHint.textContent = "(×3)";
        resPresets.forEach(btn => {
          btn.classList.toggle("active", parseInt(btn.dataset.res, 10) === 58);
        });

        trimStartInput.value = "0";
        trimEndInput.value = demoDur.toFixed(1);
        trimSummary.textContent = `${demoDur.toFixed(1)}s (${totalFrames} frames)`;

        state.palette = [[0, 0, 0], [255, 255, 255]];
        state.paletteSize = 2;
        state.bgColorIdx = 0;
        paletteSizeSlider.value = "2";
        paletteCountVal.textContent = "2";
        renderSwatches();

        await resampleAndEstimate(false, null);
        // Restore exact demo stats on initial load
        const budget = VideoBudgetEstimator.computeBudget(fps, false);
        const pct = Math.min(100, Math.round((procs.length / 500) * 100));
        procCountText.textContent = `${procs.length} / 500 (${pct}%)`;
        procBarFill.style.width = `${pct}%`;
        procBarFill.classList.remove("warn", "overflow");
        if (pct >= 80) procBarFill.classList.add("warn");
        procSubText.textContent = `${schem.width}×${schem.height} tiles • max ${Math.max(0, budget.maxRectsPerWorker)} rects/worker`;

        statProcs.textContent = `${procs.length} / 500`;
        statProcs.style.color = "var(--accent-green)";
        statDisplay.textContent = "176×176 (58×44, ×3)";
        statFrames.textContent = `${totalFrames} @ ${fps} FPS`;
        statIps.textContent = "120 ips";

        resultStats.textContent =
          `✅ Pre-compiled Demo: ${procs.length} micro-processors (${schem.width}×${schem.height} tiles) • ` +
          `${(bytes.byteLength / 1024).toFixed(1)} KB .msch`;
        b64Area.value = state.lastBase64;
        if (schemacodeArea) schemacodeArea.value = schem.toSchemacode();
        if (outputGrid) outputGrid.style.display = "grid";
        outputBox.style.display = "flex";
        state.lastSchematicBlocks = schem.blocks;
        rebuildSchematicBg(schem.blocks, procs.length);
        renderVideoBuildCost(procs.length, schem.blocks);

        renderDemoFrame(1);
        startPlayback();
      } catch (err) {
        console.warn("Demo load failed:", err);
      } finally {
        state.demoLoading = false;
      }
    }

    if (loadBadAppleBtn) {
      loadBadAppleBtn.addEventListener("click", () => {
        loadCompiledDemoMsch("/static/assets/samples/bad_apple.msch?v=20261214m");
      });
    }

    // --- File Loading ---
    function isVideoFile(file) {
      if (!file) return false;
      if (file.type && file.type.startsWith("video/")) return true;
      return /\.(mp4|webm|mov|ogg|m4v|mkv|avi)$/i.test(file.name || "");
    }

    async function handleDroppedOrPickedFile(file) {
      if (!file) return;
      if (!isVideoFile(file)) {
        switchTab("image");
        window.dispatchEvent(new CustomEvent("minart:openImageFile", { detail: { file } }));
        return;
      }
      await handleVideoFile(file);
    }

    async function handleVideoFile(file) {
      if (!file) return;
      stopPlayback();
      state.demoMode = false;
      state.demoFrames = null;
      state.demoRenderedFrame = -1;
      scrubber.step = "0.01";
      try {
        const meta = await extractor.loadFile(file);
        state.loaded = true;
        state.trimStart = 0;
        state.trimEnd = Math.max(0.5, meta.duration);
        state.currentTime = 0;

        trimStartInput.max = meta.duration.toFixed(1);
        trimEndInput.max = meta.duration.toFixed(1);
        trimStartInput.value = "0";
        trimEndInput.value = state.trimEnd.toFixed(1);

        scrubber.min = "0";
        scrubber.max = String(meta.duration);
        scrubber.value = "0";
        scrubber.disabled = false;

        playBtn.disabled = false;
        prevFrameBtn.disabled = false;
        nextFrameBtn.disabled = false;
        state.showOriginal = false;
        compareBtn.classList.remove("btn-cyan");
        compareBtn.disabled = false;
        compareBtn.style.display = "";
        emptyOverlay.style.display = "none";
        if (outputGrid) outputGrid.style.display = "none";
        outputBox.style.display = "none";

        const baseName = file.name.replace(/\.[^.]+$/, "") || "MinArt Video";
        schemNameInput.value = baseName;

        metaInfo.style.display = "block";
        metaInfo.textContent = `${file.name} • ${meta.width}×${meta.height} • ${meta.duration.toFixed(1)}s`;

        await resampleAndEstimate(true);
      } catch (err) {
        showToast(err.message || "Failed to load video", true);
      }
    }

    dropzone.addEventListener("click", (e) => {
      if (e.target !== fileInput) fileInput.click();
    });
    fileInput.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.value = "";
    });
    fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) handleDroppedOrPickedFile(e.target.files[0]);
    });
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleDroppedOrPickedFile(e.dataTransfer.files[0]);
      }
    });

    // Also allow dropping video anywhere in the Video tab workspace
    videoWorkspace.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    videoWorkspace.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleDroppedOrPickedFile(e.dataTransfer.files[0]);
      }
    });

    // --- Controls Listeners ---
    overdriveCheckbox.addEventListener("change", () => {
      state.overdriveDome = overdriveCheckbox.checked;
      runEstimateWithCurrentSamples(null);
    });

    fpsSlider.addEventListener("input", () => {
      state.fps = parseInt(fpsSlider.value, 10) || 7;
      runEstimateWithCurrentSamples("fps");
    });

    resSlider.addEventListener("input", () => {
      state.resSide = parseInt(resSlider.value, 10) || 58;
      updateDisplayStatsUI();
      if (!state.playing) renderCurrentLiveNoSeek();
    });
    resSlider.addEventListener("change", () => {
      state.resSide = parseInt(resSlider.value, 10) || 58;
      scheduleResampleAndEstimate(false, "res");
    });

    resPresets.forEach(btn => {
      btn.addEventListener("click", () => {
        state.resSide = parseInt(btn.dataset.res, 10);
        resSlider.value = String(state.resSide);
        scheduleResampleAndEstimate(false, "res");
      });
    });

    autoClampCheckbox.addEventListener("change", () => {
      runEstimateWithCurrentSamples(null);
    });

    fitModeSelect.addEventListener("change", () => {
      state.fitMode = fitModeSelect.value;
      scheduleResampleAndEstimate(false);
    });

    function onTrimChanged() {
      const maxDur = extractor.meta
        ? extractor.meta.duration
        : (state.demoMode ? state.demoTotalFrames / Math.max(1, state.demoFps) : 0);
      if (!maxDur) return;
      let s = Math.max(0, parseFloat(trimStartInput.value) || 0);
      let e = Math.min(maxDur, parseFloat(trimEndInput.value) || maxDur);
      if (e <= s + 0.1) e = Math.min(maxDur, s + 0.5);
      state.trimStart = s;
      state.trimEnd = e;
      scheduleResampleAndEstimate(false);
    }
    trimStartInput.addEventListener("change", onTrimChanged);
    trimEndInput.addEventListener("change", onTrimChanged);
    setStartBtn.addEventListener("click", () => {
      const t = state.demoMode ? (state.demoCurrentFrame - 1) / Math.max(1, state.demoFps) : state.currentTime;
      trimStartInput.value = t.toFixed(1);
      onTrimChanged();
    });
    setEndBtn.addEventListener("click", () => {
      const t = state.demoMode ? (state.demoCurrentFrame - 1) / Math.max(1, state.demoFps) : state.currentTime;
      trimEndInput.value = t.toFixed(1);
      onTrimChanged();
    });

    // Color correction live sliders
    function onColorInput() {
      state.color.brightness = parseFloat(brightnessSlider.value);
      state.color.contrast = parseFloat(contrastSlider.value);
      state.color.saturation = parseFloat(saturationSlider.value);
      state.color.gamma = parseFloat(gammaSlider.value);

      brightnessVal.textContent = state.color.brightness.toFixed(2);
      contrastVal.textContent = state.color.contrast.toFixed(2);
      saturationVal.textContent = state.color.saturation.toFixed(2);
      gammaVal.textContent = state.color.gamma.toFixed(2);

      if (!state.playing) renderCurrentLiveNoSeek();
    }

    function onColorCommit() {
      recomputePaletteFromCache();
      runEstimateWithCurrentSamples(null);
      if (!state.playing) renderCurrentLiveNoSeek();
    }

    [brightnessSlider, contrastSlider, saturationSlider, gammaSlider].forEach(sl => {
      sl.addEventListener("input", onColorInput);
      sl.addEventListener("change", onColorCommit);
    });

    resetColorBtn.addEventListener("click", () => {
      brightnessSlider.value = "1.0";
      contrastSlider.value = "1.0";
      saturationSlider.value = "1.0";
      gammaSlider.value = "1.0";
      onColorInput();
      onColorCommit();
    });

    paletteSizeSlider.addEventListener("input", () => {
      state.paletteSize = parseInt(paletteSizeSlider.value, 10) || 4;
      paletteCountVal.textContent = String(state.paletteSize);
    });
    paletteSizeSlider.addEventListener("change", () => {
      recomputePaletteFromCache();
      runEstimateWithCurrentSamples(null);
      if (!state.playing) renderCurrentLiveNoSeek();
    });

    recalcPaletteBtn.addEventListener("click", () => {
      recomputePaletteFromCache();
      runEstimateWithCurrentSamples(null);
      if (!state.playing) renderCurrentLiveNoSeek();
    });

    // Auto-fit button
    autoFitBtn.addEventListener("click", () => {
      if (state.fps > 4) {
        state.fps = Math.max(2, state.fps - 2);
        fpsSlider.value = String(state.fps);
      } else if (state.resSide > 22) {
        state.resSide = Math.max(16, state.resSide - 10);
        resSlider.value = String(state.resSide);
      }
      scheduleResampleAndEstimate(false);
    });

    // --- Generation in Web Worker ---
    function setGeneratingUI(active, preserveExact = false) {
      state.isGenerating = active;
      generateBtn.disabled = active;
      cancelBtn.style.display = active ? "inline-flex" : "none";
      progressWrap.style.display = active ? "block" : "none";
      if (!active && !preserveExact) {
        runEstimateWithCurrentSamples(null);
      }
    }

    cancelBtn.addEventListener("click", () => {
      state.abortState.aborted = true;
      if (state.worker) {
        state.worker.terminate();
        state.worker = null;
      }
      setGeneratingUI(false);
      showToast("Generation cancelled");
    });

    function extractDemoQuantizedFrames(trimStart, trimEnd, fps, gridW, gridH, fitMode, bgRgb) {
      const totalOut = Math.max(1, Math.floor(Math.max(0.05, trimEnd - trimStart) * fps));
      const { drawW, drawH, offsetX, offsetY } = VideoBudgetEstimator.getDisplayScaling(gridW, gridH);
      const simC = document.createElement("canvas");
      simC.width = 176;
      simC.height = 176;
      const simCtx = simC.getContext("2d");
      const [br, bg, bb] = state.demoBgRgb || [0, 0, 0];
      simCtx.fillStyle = `rgb(${br},${bg},${bb})`;
      simCtx.fillRect(0, 0, 176, 176);

      const resC = document.createElement("canvas");
      resC.width = gridW;
      resC.height = gridH;
      const resCtx = resC.getContext("2d", { willReadFrequently: true });
      resCtx.imageSmoothingEnabled = false;

      const frameSize = gridW * gridH;
      const flatFrames = new Uint8Array(totalOut * frameSize);
      let renderedDemoIdx = 0;

      for (let outIdx = 0; outIdx < totalOut; outIdx++) {
        const t = trimStart + outIdx / fps;
        const targetDemoIdx = Math.max(1, Math.min(state.demoTotalFrames, Math.round(t * state.demoFps) + 1));
        while (renderedDemoIdx < targetDemoIdx) {
          renderedDemoIdx++;
          const cmds = state.demoFrames[renderedDemoIdx];
          if (!cmds) continue;
          for (let i = 0; i < cmds.length; i++) {
            const [r, g, b, dx, dy, dw, dh] = cmds[i];
            simCtx.fillStyle = `rgb(${r},${g},${b})`;
            simCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
          }
        }
        resCtx.fillStyle = `rgb(${bgRgb[0]},${bgRgb[1]},${bgRgb[2]})`;
        resCtx.fillRect(0, 0, gridW, gridH);
        if (fitMode === "stretch") {
          resCtx.drawImage(simC, 0, 0, 176, 176, 0, 0, gridW, gridH);
        } else {
          const sx = Math.floor(offsetX), sy = Math.floor(offsetY);
          const sw = Math.max(1, Math.ceil(drawW)), sh = Math.max(1, Math.ceil(drawH));
          resCtx.drawImage(simC, sx, sy, sw, sh, 0, 0, gridW, gridH);
        }
        const imgData = resCtx.getImageData(0, 0, gridW, gridH);
        VideoColorEngine.applyColorCorrection(imgData.data, state.color);
        const q = VideoColorEngine.quantizeFrame(imgData.data, gridW, gridH, state.palette);
        flatFrames.set(q, outIdx * frameSize);
      }
      return { flatFrames, totalFrames: totalOut };
    }

    generateBtn.addEventListener("click", async () => {
      if ((!state.loaded && !state.demoMode) || state.isGenerating) return;
      stopPlayback();
      state.abortState = { aborted: false };
      setGeneratingUI(true);
      if (outputGrid) outputGrid.style.display = "none";
      outputBox.style.display = "none";
      autoFitBtn.style.display = "none";

      try {
        const { gridW, gridH } = getGridDims();
        const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];

        progressBar.style.width = "0%";
        progressText.textContent = "Extracting & quantizing frames...";

        const { flatFrames, totalFrames } = state.loaded
          ? await extractor.extractAllQuantized(
              state.trimStart,
              state.trimEnd,
              state.fps,
              gridW,
              gridH,
              state.fitMode,
              bgRgb,
              state.color,
              state.palette,
              (cur, tot) => {
                const pct = Math.round((cur / tot) * 50);
                progressBar.style.width = `${pct}%`;
                progressText.textContent = `Extracting frames: ${cur} / ${tot}`;
              },
              state.abortState
            )
          : extractDemoQuantizedFrames(state.trimStart, state.trimEnd, state.fps, gridW, gridH, state.fitMode, bgRgb);

        if (state.abortState.aborted) return;

        const tags = schemTagInput.value
          .split(/[,;\s]+/)
          .map(s => s.trim())
          .filter(Boolean);

        const worker = new Worker("/static/js/video-worker.js?v=20261214l");
        state.worker = worker;

        worker.onmessage = (e) => {
          const msg = e.data;
          if (!msg) return;
          if (msg.type === "progress") {
            let pct = 50;
            let label = "Processing...";
            if (msg.stage === "mesh") {
              pct = 50 + Math.round((msg.current / msg.total) * 20);
              label = `Delta & Greedy Mesh: ${msg.current} / ${msg.total}`;
            } else if (msg.stage === "mlog") {
              pct = 70 + Math.round((msg.current / msg.total) * 15);
              label = `Packing MLOG workers: ${msg.current} / ${msg.total}`;
            } else if (msg.stage === "build") {
              pct = 85 + Math.round((msg.current / msg.total) * 15);
              label = `Compiling .msch blocks: ${msg.current} / ${msg.total}`;
            }
            progressBar.style.width = `${pct}%`;
            progressText.textContent = label;
          } else if (msg.type === "done") {
            state.lastMschBytes = new Uint8Array(msg.mschBytes);
            state.lastBase64 = msg.base64;

            const st = msg.stats;
            state.lastExactProcs = st.totalProcs;
            state.lastExactBlocks = null;
            statProcs.textContent = `${st.totalProcs} / ${st.maxProcs}`;
            statProcs.style.color = "var(--accent-green)";
            procCountText.textContent = `${st.totalProcs} / ${st.maxProcs} (${Math.round((st.totalProcs / st.maxProcs) * 100)}%)`;
            procBarFill.style.width = `${Math.min(100, Math.round((st.totalProcs / st.maxProcs) * 100))}%`;
            resultStats.textContent =
              `✅ ${st.totalProcs} micro-processors (${st.gridSide}×${st.gridSide} tiles) • ` +
              `${st.totalMlogLines.toLocaleString()} MLOG lines (avg ${st.avgLinesPerWorker}/worker) • ` +
              `${(st.byteSize / 1024).toFixed(1)} KB .msch`;

            b64Area.value = msg.base64;
            if (schemacodeArea) schemacodeArea.value = msg.schemacode || "";
            if (outputGrid) outputGrid.style.display = "grid";
            outputBox.style.display = "flex";
            renderVideoBuildCost(st.totalProcs);
            progressBar.style.width = "100%";
            progressText.textContent = "Done!";
            worker.terminate();
            state.worker = null;
            setGeneratingUI(false, true);
            showToast("Video schematic generated!");
          } else if (msg.type === "error") {
            worker.terminate();
            state.worker = null;
            setGeneratingUI(false);
            if (msg.code === "OVER_PROC_LIMIT") {
              autoFitBtn.style.display = "inline-flex";
              statProcs.textContent = `${msg.totalProcs} / ${msg.maxProcs}`;
              statProcs.style.color = "var(--accent-red)";
            }
            showToast(msg.message || "Worker error", true);
          }
        };

        worker.onerror = (err) => {
          worker.terminate();
          state.worker = null;
          setGeneratingUI(false);
          showToast("Worker failed: " + (err.message || "unknown error"), true);
        };

        worker.postMessage({
          type: "generate",
          flatFramesBuffer: flatFrames.buffer,
          totalFrames,
          gridW,
          gridH,
          fps: state.fps,
          palette: state.palette,
          bgColorIdx: state.bgColorIdx,
          overdriveDome: state.overdriveDome,
          schematicName: schemNameInput.value.trim() || "MinArt Video",
          schematicTags: tags
        }, [flatFrames.buffer]);
      } catch (err) {
        if (err && err.message !== "ABORTED") {
          showToast(err.message || "Failed to generate video schematic", true);
        }
        setGeneratingUI(false);
      }
    });

    // --- Export Buttons ---
    copyB64Btn.addEventListener("click", async () => {
      if (!state.lastBase64) return;
      try {
        await navigator.clipboard.writeText(state.lastBase64);
        showToast(window.MinArtI18n ? window.MinArtI18n.t("toast.copiedGame") : "Copied!");
      } catch (e) {
        b64Area.select();
        document.execCommand("copy");
        showToast(window.MinArtI18n ? window.MinArtI18n.t("toast.copiedGame") : "Copied!");
      }
    });

    downloadMschBtn.addEventListener("click", () => {
      if (!state.lastMschBytes) return;
      const safeName = (schemNameInput.value.trim() || "minart-video").replace(/[\\/:*?"<>|]+/g, "_");
      window.MindustryCore.downloadMschBytes(state.lastMschBytes, `${safeName}.msch`);
    });

    if (copySchemacodeBtn) {
      copySchemacodeBtn.addEventListener("click", async () => {
        if (!schemacodeArea || !schemacodeArea.value) return;
        try {
          await navigator.clipboard.writeText(schemacodeArea.value);
          showToast(window.MinArtI18n ? window.MinArtI18n.t("toast.copied") : "Copied!");
        } catch (e) {
          schemacodeArea.select();
          document.execCommand("copy");
          showToast(window.MinArtI18n ? window.MinArtI18n.t("toast.copied") : "Copied!");
        }
      });
    }

    if (downloadSdfBtn) {
      downloadSdfBtn.addEventListener("click", () => {
        if (!schemacodeArea || !schemacodeArea.value) return;
        const safeName = (schemNameInput.value.trim() || "minart-video").replace(/[\\/:*?"<>|]+/g, "_");
        window.MindustryCore.downloadText(schemacodeArea.value, `${safeName}.sdf`);
      });
    }

    // Expose public API for cross-tab auto-routing
    window.MinArtVideoUI = {
      isVideoFile,
      switchTab,
      handleVideoFile
    };

    // Initial UI sync
    renderSwatches();
    updateDisplayStatsUI();
  });
})();
