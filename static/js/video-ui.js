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

    const outputBox = document.getElementById("videoOutputBox");
    const resultStats = document.getElementById("videoResultStats");
    const b64Area = document.getElementById("videoB64Area");
    const copyB64Btn = document.getElementById("videoCopyB64Btn");
    const downloadMschBtn = document.getElementById("videoDownloadMschBtn");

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
      demoRenderedFrame: -1
    };

    let rafId = null;
    let lastDrawTimestamp = 0;
    let resampleTimer = null;
    const offscreenCanvas = document.createElement("canvas");
    const offscreenCtx = offscreenCanvas.getContext("2d");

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
      const vw = extractor.meta ? extractor.meta.width : 176;
      const vh = extractor.meta ? extractor.meta.height : 176;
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
        loadCompiledDemoMsch("/static/assets/samples/bad_apple.msch");
      }
    }

    tabImageBtn.addEventListener("click", () => switchTab("image"));
    tabVideoBtn.addEventListener("click", () => switchTab("video"));

    const creditsLink = document.querySelector('a[href="#creditsSection"]');
    if (creditsLink) {
      creditsLink.addEventListener("click", (e) => {
        if (state.activeTab === "video") {
          e.preventDefault();
          const sec = document.getElementById("videoCreditsSection");
          if (sec) sec.scrollIntoView({ behavior: "smooth" });
        }
      });
    }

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

      previewCtx.imageSmoothingEnabled = false;
      previewCtx.fillStyle = state.showOriginal
        ? "#000000"
        : `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`;
      previewCtx.fillRect(0, 0, 176, 176);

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

      previewCtx.drawImage(offscreenCanvas, 0, 0, gridW, gridH, offsetX, offsetY, drawW, drawH);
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

        const tickDemo = (ts) => {
          if (!state.playing || !state.demoMode) return;
          const interval = 1000 / state.demoFps;
          if (ts - lastDrawTimestamp >= interval) {
            lastDrawTimestamp = ts;
            let nextF = state.demoCurrentFrame + 1;
            if (nextF > state.demoTotalFrames) nextF = 1;
            renderDemoFrame(nextF);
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
          if (!state.playing) renderCurrentLiveNoSeek();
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

      if (!state.loaded || state.cachedPairsRaw.length === 0) {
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
              showToast(`FPS clamped to ${testFps} to fit 499 processors.`);
              return runEstimateWithCurrentSamples(null);
            }
            testFps--;
          }
        } else if (changedControl === "res" && state.resSide > 16) {
          state.resSide = Math.max(16, state.lastGoodRes);
          resSlider.value = String(state.resSide);
          showToast(`Resolution clamped to ${state.resSide} to fit 499 processors.`);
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

      generateBtn.disabled = !state.loaded || state.isGenerating || (autoClampCheckbox.checked && !est.fits);
      autoFitBtn.style.display = (!est.fits && state.loaded) ? "inline-flex" : "none";
    }

    async function resampleAndEstimate(extractPal = false, changedControl = null) {
      if (!state.loaded) return;
      const { gridW, gridH } = getGridDims();
      const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];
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
            previewCtx.fillStyle = `rgb(${r},${g},${b})`;
            previewCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
          }
        }
      } else {
        previewCtx.fillStyle = `rgb(${br},${bg},${bb})`;
        previewCtx.fillRect(0, 0, 176, 176);
        for (let k = 1; k <= f; k++) {
          const cmds = state.demoFrames[k];
          if (!cmds) continue;
          for (let i = 0; i < cmds.length; i++) {
            const [r, g, b, dx, dy, dw, dh] = cmds[i];
            previewCtx.fillStyle = `rgb(${r},${g},${b})`;
            previewCtx.fillRect(dx, 176 - (dy + dh), dw, dh);
          }
        }
      }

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
        compareBtn.disabled = true;
        emptyOverlay.style.display = "none";

        schemNameInput.value = schem.name || "Bad Apple!!";
        metaInfo.style.display = "block";
        metaInfo.textContent = `Demo (.msch): ${schem.name || "Bad Apple!!"} • ${procs.length} procs • ${totalFrames} frames @ ${fps} FPS`;

        // Sync left sidebar controls to match compiled demo parameters
        const demoDur = totalFrames / fps;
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
        outputBox.style.display = "flex";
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
        loadCompiledDemoMsch("/static/assets/samples/bad_apple.msch");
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
        compareBtn.disabled = false;
        emptyOverlay.style.display = "none";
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
      if (!extractor.meta) return;
      let s = Math.max(0, parseFloat(trimStartInput.value) || 0);
      let e = Math.min(extractor.meta.duration, parseFloat(trimEndInput.value) || extractor.meta.duration);
      if (e <= s + 0.1) e = Math.min(extractor.meta.duration, s + 0.5);
      state.trimStart = s;
      state.trimEnd = e;
      scheduleResampleAndEstimate(false);
    }
    trimStartInput.addEventListener("change", onTrimChanged);
    trimEndInput.addEventListener("change", onTrimChanged);
    setStartBtn.addEventListener("click", () => {
      trimStartInput.value = state.currentTime.toFixed(1);
      onTrimChanged();
    });
    setEndBtn.addEventListener("click", () => {
      trimEndInput.value = state.currentTime.toFixed(1);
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
    function setGeneratingUI(active) {
      state.isGenerating = active;
      generateBtn.disabled = active;
      cancelBtn.style.display = active ? "inline-flex" : "none";
      progressWrap.style.display = active ? "block" : "none";
      if (!active) {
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

    generateBtn.addEventListener("click", async () => {
      if (!state.loaded || state.isGenerating) return;
      stopPlayback();
      state.abortState = { aborted: false };
      setGeneratingUI(true);
      outputBox.style.display = "none";
      autoFitBtn.style.display = "none";

      try {
        const { gridW, gridH } = getGridDims();
        const bgRgb = state.palette[state.bgColorIdx] || [0, 0, 0];

        progressBar.style.width = "0%";
        progressText.textContent = "Extracting & quantizing frames...";

        const { flatFrames, totalFrames } = await extractor.extractAllQuantized(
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
        );

        if (state.abortState.aborted) return;

        const tags = schemTagInput.value
          .split(",")
          .map(s => s.trim())
          .filter(Boolean);

        const worker = new Worker("/static/js/video-worker.js");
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
            statProcs.textContent = `${st.totalProcs} / ${st.maxProcs}`;
            statProcs.style.color = "var(--accent-green)";
            resultStats.textContent =
              `✅ ${st.totalProcs} micro-processors (${st.gridSide}×${st.gridSide} tiles) • ` +
              `${st.totalMlogLines.toLocaleString()} MLOG lines (avg ${st.avgLinesPerWorker}/worker) • ` +
              `${(st.byteSize / 1024).toFixed(1)} KB .msch`;

            b64Area.value = st.byteSize > 300000
              ? msg.base64
              : msg.base64;
            outputBox.style.display = "flex";
            renderVideoBuildCost(st.totalProcs);
            progressBar.style.width = "100%";
            progressText.textContent = "Done!";
            worker.terminate();
            state.worker = null;
            setGeneratingUI(false);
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
      const safeName = (schemNameInput.value.trim() || "minart-video").replace(/[^a-zA-Z0-9_-]/g, "_");
      window.MindustryCore.downloadMschBytes(state.lastMschBytes, `${safeName}.msch`);
    });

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
