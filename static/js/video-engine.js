/**
 * MinArt Client-Side Video Engine
 *
 * Handles:
 * - HTML5 <video> frame extraction with trim & fitMode (contain / cover / stretch)
 * - Real-time color correction (brightness, contrast, saturation, gamma)
 * - Fast Median-Cut / K-Means palette extraction & frame quantization
 * - Greedy rectangle meshing (flat Uint8Array / Int16Array) for fast budget estimation
 * - Processor count estimation under 120 IPS (normal) vs 300 IPS (Overdrive Dome)
 */
(function (root) {
  "use strict";

  const MAX_TOTAL_PROCESSORS = 500; // 1 Clock + up to 499 Workers around 6x6 display
  const MAX_WORKERS = 499;
  const MAX_LINES_PER_PROC = 997; // + 3 lines loop-lock = 1000 max
  const DISPLAY_SIZE = 176;

  // --- Fast Flat Greedy Rectangle Meshing ---

  function greedyRectMeshFlat(grid, w, h) {
    const visited = new Uint8Array(w * h);
    const rects = [];
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const idx = rowOffset + x;
        const colorIdx = grid[idx];
        if (visited[idx] || colorIdx < 0) continue;

        let wSpan = 1;
        while (x + wSpan < w && !visited[rowOffset + x + wSpan] && grid[rowOffset + x + wSpan] === colorIdx) {
          wSpan++;
        }

        let hSpan = 1;
        let canExpand = true;
        while (y + hSpan < h && canExpand) {
          const nextRow = (y + hSpan) * w;
          for (let xi = x; xi < x + wSpan; xi++) {
            if (visited[nextRow + xi] || grid[nextRow + xi] !== colorIdx) {
              canExpand = false;
              break;
            }
          }
          if (canExpand) hSpan++;
        }

        for (let yi = y; yi < y + hSpan; yi++) {
          const rOff = yi * w;
          for (let xi = x; xi < x + wSpan; xi++) {
            visited[rOff + xi] = 1;
          }
        }
        rects.push([x, y, wSpan, hSpan, colorIdx]);
      }
    }
    return rects;
  }

  // --- Color Correction & Quantization ---

  const VideoColorEngine = {
    /**
     * Build a 256-entry lookup table for gamma, brightness, and contrast.
     */
    buildLut(brightness = 1.0, contrast = 1.0, gamma = 1.0) {
      const lut = new Uint8ClampedArray(256);
      const invGamma = gamma > 0.01 ? 1.0 / gamma : 1.0;
      for (let i = 0; i < 256; i++) {
        let v = i / 255.0;
        if (invGamma !== 1.0) {
          v = Math.pow(v, invGamma);
        }
        v *= brightness;
        v = (v - 0.5) * contrast + 0.5;
        lut[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
      }
      return lut;
    },

    /**
     * Apply brightness, contrast, saturation, and gamma to RGBA buffer in-place.
     */
    applyColorCorrection(rgba, settings) {
      const {
        brightness = 1.0,
        contrast = 1.0,
        saturation = 1.0,
        gamma = 1.0
      } = settings || {};

      const needLut = brightness !== 1.0 || contrast !== 1.0 || gamma !== 1.0;
      const needSat = saturation !== 1.0;
      if (!needLut && !needSat) return rgba;

      const lut = needLut ? this.buildLut(brightness, contrast, gamma) : null;
      const len = rgba.length;

      for (let i = 0; i < len; i += 4) {
        let r = rgba[i];
        let g = rgba[i + 1];
        let b = rgba[i + 2];

        if (lut) {
          r = lut[r];
          g = lut[g];
          b = lut[b];
        }

        if (needSat) {
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          r = luma + (r - luma) * saturation;
          g = luma + (g - luma) * saturation;
          b = luma + (b - luma) * saturation;
          r = r < 0 ? 0 : (r > 255 ? 255 : r);
          g = g < 0 ? 0 : (g > 255 ? 255 : g);
          b = b < 0 ? 0 : (b > 255 ? 255 : b);
        }

        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
      }
      return rgba;
    },

    /**
     * Extract a representative K-color palette from sampled RGBA frames using K-Means++.
     */
    extractPalette(rgbaFrames, k = 4) {
      if (!rgbaFrames || rgbaFrames.length === 0) {
        return [[255, 255, 255], [0, 0, 0]];
      }
      k = Math.max(2, Math.min(16, Math.round(k)));

      // Collect up to ~6000 sample pixels across all frames
      const samples = [];
      const totalPixelsPerFrame = rgbaFrames[0].length / 4;
      const targetSamples = 6000;
      const totalAll = totalPixelsPerFrame * rgbaFrames.length;
      const step = Math.max(1, Math.floor(totalAll / targetSamples));

      let globalIdx = 0;
      for (const frame of rgbaFrames) {
        for (let i = 0; i < frame.length; i += 4) {
          if (globalIdx % step === 0) {
            samples.push([frame[i], frame[i + 1], frame[i + 2]]);
          }
          globalIdx++;
        }
      }

      if (samples.length === 0) {
        return [[255, 255, 255], [0, 0, 0]];
      }

      // Deterministic K-Means++ initialization
      const centroids = [];
      // Pick first centroid deterministically (first sample or median brightness)
      centroids.push([...samples[Math.floor(samples.length / 2)]]);

      const minDistSq = new Float64Array(samples.length).fill(Infinity);
      for (let c = 1; c < k; c++) {
        let bestIdx = 0;
        let bestDist = -1;
        const lastC = centroids[c - 1];
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          const dr = s[0] - lastC[0];
          const dg = s[1] - lastC[1];
          const db = s[2] - lastC[2];
          const d = dr * dr + dg * dg + db * db;
          if (d < minDistSq[i]) minDistSq[i] = d;
          if (minDistSq[i] > bestDist) {
            bestDist = minDistSq[i];
            bestIdx = i;
          }
        }
        centroids.push([...samples[bestIdx]]);
      }

      // Run 8 K-Means iterations
      const counts = new Int32Array(k);
      const sums = new Float64Array(k * 3);
      for (let iter = 0; iter < 8; iter++) {
        counts.fill(0);
        sums.fill(0);

        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          let bestC = 0;
          let bestD = Infinity;
          for (let c = 0; c < k; c++) {
            const cent = centroids[c];
            const dr = s[0] - cent[0];
            const dg = s[1] - cent[1];
            const db = s[2] - cent[2];
            const d = 0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db;
            if (d < bestD) {
              bestD = d;
              bestC = c;
            }
          }
          counts[bestC]++;
          sums[bestC * 3] += s[0];
          sums[bestC * 3 + 1] += s[1];
          sums[bestC * 3 + 2] += s[2];
        }

        for (let c = 0; c < k; c++) {
          if (counts[c] > 0) {
            centroids[c][0] = Math.round(sums[c * 3] / counts[c]);
            centroids[c][1] = Math.round(sums[c * 3 + 1] / counts[c]);
            centroids[c][2] = Math.round(sums[c * 3 + 2] / counts[c]);
          }
        }
      }

      // Deduplicate & sort by frequency descending (index 0 = most dominant color -> ideal background)
      const indexed = centroids.map((rgb, idx) => ({ rgb, count: counts[idx] }));
      indexed.sort((a, b) => b.count - a.count);
      return indexed.map(item => item.rgb);
    },

    /**
     * Quantize RGBA buffer into a Uint8Array of palette indices [0..palette.length-1].
     */
    quantizeFrame(rgba, width, height, palette) {
      const n = width * height;
      const out = new Uint8Array(n);
      const k = palette.length;

      for (let i = 0; i < n; i++) {
        const off = i * 4;
        const r = rgba[off];
        const g = rgba[off + 1];
        const b = rgba[off + 2];

        let bestC = 0;
        let bestD = Infinity;
        for (let c = 0; c < k; c++) {
          const p = palette[c];
          const dr = r - p[0];
          const dg = g - p[1];
          const db = b - p[2];
          // Weighted RGB perceptual distance
          const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
          if (d < bestD) {
            bestD = d;
            bestC = c;
          }
        }
        out[i] = bestC;
      }
      return out;
    },

    /**
     * Render quantized indices back to RGBA Uint8ClampedArray for preview.
     */
    renderQuantizedToRgba(indices, width, height, palette, outRgba) {
      const n = width * height;
      const buf = outRgba || new Uint8ClampedArray(n * 4);
      for (let i = 0; i < n; i++) {
        const p = palette[indices[i]] || palette[0];
        const off = i * 4;
        buf[off] = p[0];
        buf[off + 1] = p[1];
        buf[off + 2] = p[2];
        buf[off + 3] = 255;
      }
      return buf;
    }
  };

  // --- Budget & Processor Estimator ---

  const VideoBudgetEstimator = {
    MAX_TOTAL_PROCESSORS,
    MAX_WORKERS,
    MAX_LINES_PER_PROC,
    DISPLAY_SIZE,

    computeBudget(fps, overdriveDome = false) {
      const safeFps = Math.max(1, Math.min(60, fps));
      const ips = overdriveDome ? 300 : 120;
      const safetyMargin = overdriveDome ? 7 : 3;

      // In clock-frame mode, Clock writes frame counter f to 4 cells (8 insts/frame).
      // That caps Clock at ~14 FPS (120 ips) or ~30 FPS (300 ips).
      const maxClockFrameFps = overdriveDome ? 30 : 14;
      const rawInstS1 = Math.floor(ips / safeFps);
      const rectsS1 = Math.min(254, rawInstS1 - safetyMargin - 4);

      if (safeFps <= maxClockFrameFps && rectsS1 >= 2) {
        return {
          ips,
          syncMode: "clock-frame",
          timeStride: 1,
          rawInstPerFrame: rawInstS1,
          safetyMargin,
          maxInstPerFrame: rawInstS1 - safetyMargin,
          maxRectsPerWorker: rectsS1,
          isValidFps: true
        };
      }

      // High-FPS mode ("clock-time"): Clock broadcasts start timestamp t0 once per loop.
      // Workers stride across S frames (f % S === s) so each worker has S/FPS seconds per frame.
      let timeStride = 1;
      while (timeStride < 30) {
        const rawInst = Math.floor((ips * timeStride) / safeFps);
        const rects = Math.min(254, rawInst - safetyMargin - 4);
        // Aim for at least 2 rects/worker (or 1 if stride already large)
        const minTarget = timeStride >= 6 ? 1 : 2;
        if (rects >= minTarget) {
          return {
            ips,
            syncMode: "clock-time",
            timeStride,
            rawInstPerFrame: rawInst,
            safetyMargin,
            maxInstPerFrame: rawInst - safetyMargin,
            maxRectsPerWorker: rects,
            isValidFps: true
          };
        }
        timeStride++;
      }

      return {
        ips,
        syncMode: "clock-time",
        timeStride,
        rawInstPerFrame: 0,
        safetyMargin,
        maxInstPerFrame: 0,
        maxRectsPerWorker: 0,
        isValidFps: false
      };
    },

    getMaxFps() {
      return 60;
    },

    /**
     * Compute display scaling parameters for gridW x gridH inside 176x176.
     */
    getDisplayScaling(gridW, gridH) {
      const scale = Math.max(1, Math.floor(DISPLAY_SIZE / Math.max(gridW, gridH)));
      const drawW = gridW * scale;
      const drawH = gridH * scale;
      const offsetX = Math.floor((DISPLAY_SIZE - drawW) / 2);
      const offsetY = Math.floor((DISPLAY_SIZE - drawH) / 2);
      return { scale, drawW, drawH, offsetX, offsetY };
    },

    /**
     * Compute grid dimensions (gridW, gridH) given a target resolution side and video aspect ratio.
     */
    computeGridDimensions(targetSide, videoW, videoH, fitMode) {
      const side = Math.max(16, Math.min(176, Math.round(targetSide)));
      if (fitMode === "cover" || fitMode === "stretch" || !videoW || !videoH) {
        return { gridW: side, gridH: side };
      }
      // contain: preserve aspect ratio within side x side
      const aspect = videoW / videoH;
      if (aspect >= 1) {
        return {
          gridW: side,
          gridH: Math.max(8, Math.round(side / aspect))
        };
      }
      return {
        gridW: Math.max(8, Math.round(side * aspect)),
        gridH: side
      };
    },

    /**
     * Estimate processor count using sampled pairs of adjacent quantized frames.
     */
    estimateProcessors(sampledPairs, gridW, gridH, numColors, totalFrames, fps, overdriveDome, bgColorIdx = 0) {
      const budget = this.computeBudget(fps, overdriveDome);
      if (!budget.isValidFps) {
        return {
          ...budget,
          estimatedWorkers: 999,
          estimatedTotalProcs: 999,
          maxAvailable: MAX_TOTAL_PROCESSORS,
          fits: false,
          estimatedGridSide: 27
        };
      }

      const maxRW = budget.maxRectsPerWorker;
      const stride = budget.timeStride;
      if (!sampledPairs || sampledPairs.length === 0) {
        const initWorkers = numColors * stride;
        return {
          ...budget,
          estimatedWorkers: initWorkers,
          estimatedTotalProcs: 1 + initWorkers,
          maxAvailable: MAX_TOTAL_PROCESSORS,
          fits: 1 + initWorkers <= MAX_TOTAL_PROCESSORS,
          estimatedGridSide: 16
        };
      }

      const nPix = gridW * gridH;
      const diff = new Int16Array(nPix);
      const perColorCounts = Array.from({ length: numColors }, () => []);

      for (const pair of sampledPairs) {
        const prev = pair.prev;
        const cur = pair.cur;
        for (let i = 0; i < nPix; i++) {
          diff[i] = cur[i] !== prev[i] ? cur[i] : -1;
        }
        const rects = greedyRectMeshFlat(diff, gridW, gridH);
        const counts = new Int32Array(numColors);
        for (let r = 0; r < rects.length; r++) {
          const c = rects[r][4];
          if (c >= 0 && c < numColors) counts[c]++;
        }
        for (let c = 0; c < numColors; c++) {
          perColorCounts[c].push(counts[c]);
        }
      }

      const SAFETY_EXTRAP = 1.18;
      let totalWorkers = 0;

      for (let c = 0; c < numColors; c++) {
        const arr = perColorCounts[c].slice().sort((a, b) => a - b);
        if (arr.length === 0) continue;
        const peakRects = arr[arr.length - 1];
        if (peakRects === 0) continue;

        // Account for unseen peaks between sampled frames
        const estPeakRects = Math.ceil(peakRects * 1.15);
        const kSpatial = Math.max(1, Math.ceil(estPeakRects / maxRW));

        let activeSum = 0;
        let activeSamples = 0;
        for (const cnt of arr) {
          if (cnt > 0) {
            activeSum += cnt;
            activeSamples++;
          }
        }
        const avgRectsPerActiveFrame = activeSamples > 0 ? activeSum / activeSamples : 0;
        const activeRatio = activeSamples / arr.length;
        const estActiveFrames = Math.max(1, totalFrames * activeRatio);

        const estTotalRects = estActiveFrames * avgRectsPerActiveFrame * SAFETY_EXTRAP;
        const estFrameHeaders = estActiveFrames * 4;
        const estTotalLines = estTotalRects + estFrameHeaders;

        const minByParallel = kSpatial * Math.min(stride, Math.max(1, Math.round(estActiveFrames)));
        const minByLines = Math.ceil(estTotalLines / (MAX_LINES_PER_PROC * 0.90));
        totalWorkers += Math.max(minByParallel, minByLines);
      }

      const estimatedTotalProcs = 1 + totalWorkers;
      const estimatedGridSide = estimatedTotalProcs <= 120 ? 16 : (estimatedTotalProcs <= 280 ? 20 : (estimatedTotalProcs <= 400 ? 24 : 27));

      return {
        ...budget,
        estimatedWorkers: totalWorkers,
        estimatedTotalProcs,
        maxAvailable: MAX_TOTAL_PROCESSORS,
        fits: estimatedTotalProcs <= MAX_TOTAL_PROCESSORS,
        estimatedGridSide
      };
    }
  };

  // --- HTML5 Video Frame Extractor ---

  class VideoFrameExtractor {
    constructor() {
      this.video = document.createElement("video");
      this.video.muted = true;
      this.video.playsInline = true;
      this.video.preload = "auto";
      this.objectUrl = null;

      this.canvas = document.createElement("canvas");
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      this.meta = null;
    }

    dispose() {
      if (this.objectUrl) {
        URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
      }
      this.video.removeAttribute("src");
      this.video.load();
      this.meta = null;
    }

    loadFile(file) {
      this.dispose();
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        this.objectUrl = url;

        const onLoaded = () => {
          cleanup();
          this.meta = {
            name: file.name,
            size: file.size,
            width: this.video.videoWidth || 176,
            height: this.video.videoHeight || 176,
            duration: isFinite(this.video.duration) ? this.video.duration : 0
          };
          resolve(this.meta);
        };

        const onError = () => {
          cleanup();
          reject(new Error("Unsupported or corrupted video format. Try MP4 (H.264) or WebM."));
        };

        const cleanup = () => {
          this.video.removeEventListener("loadeddata", onLoaded);
          this.video.removeEventListener("error", onError);
        };

        this.video.addEventListener("loadeddata", onLoaded);
        this.video.addEventListener("error", onError);
        this.video.src = url;
        this.video.load();
      });
    }

    seekTo(timeSec) {
      return new Promise((resolve, reject) => {
        const clamped = Math.max(0, Math.min(this.meta ? Math.max(0, this.meta.duration - 0.01) : timeSec, timeSec));
        if (Math.abs(this.video.currentTime - clamped) < 0.004 && this.video.readyState >= 2) {
          resolve();
          return;
        }

        let timer = null;
        const onSeeked = () => {
          clearTimeout(timer);
          this.video.removeEventListener("seeked", onSeeked);
          this.video.removeEventListener("error", onErr);
          resolve();
        };
        const onErr = () => {
          clearTimeout(timer);
          this.video.removeEventListener("seeked", onSeeked);
          this.video.removeEventListener("error", onErr);
          reject(new Error("Video seek error"));
        };

        timer = setTimeout(() => {
          this.video.removeEventListener("seeked", onSeeked);
          this.video.removeEventListener("error", onErr);
          resolve(); // fallback resolve on timeout to avoid hanging
        }, 1500);

        this.video.addEventListener("seeked", onSeeked);
        this.video.addEventListener("error", onErr);
        this.video.currentTime = clamped;
      });
    }

    /**
     * Draw current video frame onto canvas with fitMode and return ImageData.
     */
    captureCurrentFrame(gridW, gridH, fitMode = "contain", bgRgb = [0, 0, 0]) {
      if (this.canvas.width !== gridW || this.canvas.height !== gridH) {
        this.canvas.width = gridW;
        this.canvas.height = gridH;
      }
      const ctx = this.ctx;
      const vw = this.video.videoWidth || gridW;
      const vh = this.video.videoHeight || gridH;

      ctx.fillStyle = `rgb(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]})`;
      ctx.fillRect(0, 0, gridW, gridH);

      if (fitMode === "stretch") {
        ctx.drawImage(this.video, 0, 0, vw, vh, 0, 0, gridW, gridH);
      } else if (fitMode === "cover") {
        const vAspect = vw / vh;
        const gAspect = gridW / gridH;
        let sx = 0, sy = 0, sw = vw, sh = vh;
        if (vAspect > gAspect) {
          sw = vh * gAspect;
          sx = (vw - sw) / 2;
        } else {
          sh = vw / gAspect;
          sy = (vh - sh) / 2;
        }
        ctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, gridW, gridH);
      } else {
        // contain
        const scale = Math.min(gridW / vw, gridH / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        const dx = (gridW - dw) / 2;
        const dy = (gridH - dh) / 2;
        ctx.drawImage(this.video, 0, 0, vw, vh, dx, dy, dw, dh);
      }

      return ctx.getImageData(0, 0, gridW, gridH);
    }

    async seekAndCapture(timeSec, gridW, gridH, fitMode = "contain", bgRgb = [0, 0, 0]) {
      await this.seekTo(timeSec);
      return this.captureCurrentFrame(gridW, gridH, fitMode, bgRgb);
    }

    /**
     * Sample raw RGBA frames across [trimStart, trimEnd] for palette extraction and quick estimation.
     */
    async samplePairs(trimStart, trimEnd, fps, gridW, gridH, fitMode, bgRgb, colorSettings, numPairs = 12) {
      const duration = Math.max(0.1, trimEnd - trimStart);
      const dt = 1.0 / Math.max(1, fps);
      const count = Math.min(numPairs, Math.max(2, Math.floor(duration * fps)));
      const pairs = [];
      const rawRgbaList = [];

      for (let i = 0; i < count; i++) {
        const frac = count > 1 ? i / (count - 1) : 0;
        const t1 = trimStart + frac * Math.max(0, duration - dt);
        const t2 = Math.min(trimEnd, t1 + dt);

        const img1 = await this.seekAndCapture(t1, gridW, gridH, fitMode, bgRgb);
        VideoColorEngine.applyColorCorrection(img1.data, colorSettings);
        rawRgbaList.push(new Uint8ClampedArray(img1.data));

        const img2 = await this.seekAndCapture(t2, gridW, gridH, fitMode, bgRgb);
        VideoColorEngine.applyColorCorrection(img2.data, colorSettings);

        pairs.push({ rgba1: img1.data, rgba2: img2.data });
      }
      return { pairs, rawRgbaList };
    }

    /**
     * Extract and quantize all frames in [trimStart, trimEnd] into a single flat Uint8Array.
     */
    async extractAllQuantized(trimStart, trimEnd, fps, gridW, gridH, fitMode, bgRgb, colorSettings, palette, onProgress, abortState) {
      const duration = Math.max(0.05, trimEnd - trimStart);
      const totalFrames = Math.max(1, Math.floor(duration * fps));
      const framePixels = gridW * gridH;
      const flatFrames = new Uint8Array(totalFrames * framePixels);
      const dt = 1.0 / fps;

      for (let i = 0; i < totalFrames; i++) {
        if (abortState && abortState.aborted) {
          throw new Error("ABORTED");
        }
        const t = trimStart + i * dt;
        const img = await this.seekAndCapture(t, gridW, gridH, fitMode, bgRgb);
        VideoColorEngine.applyColorCorrection(img.data, colorSettings);
        const q = VideoColorEngine.quantizeFrame(img.data, gridW, gridH, palette);
        flatFrames.set(q, i * framePixels);

        if (onProgress && (i % 5 === 0 || i === totalFrames - 1)) {
          onProgress(i + 1, totalFrames);
        }
      }

      return { flatFrames, totalFrames };
    }
  }

  root.MinArtVideoEngine = {
    VideoColorEngine,
    VideoBudgetEstimator,
    VideoFrameExtractor,
    greedyRectMeshFlat
  };
})(typeof self !== "undefined" ? self : window);
