/**
 * MinArt Video-to-Schematic Web Worker
 *
 * Performs heavy delta-encoding, greedy rectangle meshing, parallel MLOG worker
 * packing, 4-cell symmetric layout around @large-logic-display, and .msch
 * binary/Base64 compilation off the main thread.
 */
/* global importScripts, MindustryCore, MinArtVideoEngine */
"use strict";

importScripts("schematic-core.js?v=20261214l");
importScripts("video-engine.js");

const { MindustrySchematic, buildProcessorConfig, uint8ArrayToBase64 } = MindustryCore;
const { greedyRectMeshFlat, VideoBudgetEstimator } = MinArtVideoEngine;

function getSlotsForSide(side) {
  const dOff = Math.floor((side - 6) / 2);
  const dx = dOff + 2;
  const dy = dOff + 2;
  const cells = [
    [dOff - 3, dOff + 2], // left
    [dOff + 8, dOff + 2], // right
    [dOff + 2, dOff + 8], // top
    [dOff + 2, dOff - 3]  // bottom
  ];
  const ckx = dOff + 2;
  const cky = dOff + 6; // right above display

  const occ = new Set();
  for (let y = dOff; y < dOff + 6; y++) {
    for (let x = dOff; x < dOff + 6; x++) {
      occ.add(`${x},${y}`);
    }
  }
  for (const [cx, cy] of cells) {
    occ.add(`${cx},${cy}`);
  }
  occ.add(`${ckx},${cky}`);

  const centerX = (side - 1) / 2.0;
  const centerY = (side - 1) / 2.0;
  const slots = [];

  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (occ.has(`${x},${y}`)) continue;
      if (Math.hypot(dx + 0.5 - x, dy + 0.5 - y) > 12.99) continue;
      let minCellDist = Infinity;
      for (const [cx, cy] of cells) {
        const d = Math.hypot(cx - x, cy - y);
        if (d < minCellDist) minCellDist = d;
      }
      if (minCellDist > 10.45) continue;

      slots.push({
        cheb: Math.max(Math.abs(x - centerX), Math.abs(y - centerY)),
        euclid: Math.hypot(x - centerX, y - centerY),
        y,
        x
      });
    }
  }

  slots.sort((a, b) => {
    if (a.cheb !== b.cheb) return a.cheb - b.cheb;
    if (a.euclid !== b.euclid) return a.euclid - b.euclid;
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  return { slots, dOff, dx, dy, cells, ckx, cky };
}

self.onmessage = async function (e) {
  const msg = e.data;
  if (!msg || msg.type !== "generate") return;

  try {
    const {
      flatFramesBuffer,
      totalFrames,
      gridW,
      gridH,
      fps,
      palette,
      bgColorIdx = 0,
      overdriveDome = false,
      schematicName = "MinArt Video",
      schematicTags = ["video", "display"]
    } = msg;

    const flatFrames = new Uint8Array(flatFramesBuffer);
    const numColors = palette.length;
    const framePixels = gridW * gridH;

    const budget = VideoBudgetEstimator.computeBudget(fps, overdriveDome);
    if (!budget.isValidFps) {
      self.postMessage({
        type: "error",
        code: "INVALID_FPS",
        message: `FPS ${fps} exceeds instruction budget (${budget.ips} ips).`
      });
      return;
    }

    const { scale, offsetX, offsetY } = VideoBudgetEstimator.getDisplayScaling(gridW, gridH);

    // 1. Delta encoding + greedy rectangular meshing
    self.postMessage({ type: "progress", stage: "mesh", current: 0, total: totalFrames });

    const prev = new Uint8Array(framePixels);
    prev.fill(bgColorIdx);
    const diff = new Int16Array(framePixels);

    const allFrames = new Array(totalFrames);
    const maxPerColor = new Int32Array(numColors);
    let totalRects = 0;

    for (let f = 0; f < totalFrames; f++) {
      const fOff = f * framePixels;
      for (let p = 0; p < framePixels; p++) {
        const curVal = flatFrames[fOff + p];
        if (curVal !== prev[p]) {
          diff[p] = curVal;
          prev[p] = curVal;
        } else {
          diff[p] = -1;
        }
      }

      const rects = greedyRectMeshFlat(diff, gridW, gridH);
      const byColor = Array.from({ length: numColors }, () => []);
      for (let r = 0; r < rects.length; r++) {
        const [rx, ry, rw, rh, cIdx] = rects[r];
        const dx = offsetX + rx * scale;
        const dy = offsetY + (gridH - (ry + rh)) * scale;
        const dw = rw * scale;
        const dh = rh * scale;
        byColor[cIdx].push([dx, dy, dw, dh]);
      }

      for (let c = 0; c < numColors; c++) {
        if (byColor[c].length > maxPerColor[c]) {
          maxPerColor[c] = byColor[c].length;
        }
      }
      totalRects += rects.length;
      allFrames[f] = byColor;

      if (f % 25 === 0 || f === totalFrames - 1) {
        self.postMessage({ type: "progress", stage: "mesh", current: f + 1, total: totalFrames });
      }
    }

    // 2. Pack into Clock + Workers MLOG
    self.postMessage({ type: "progress", stage: "mlog", current: 0, total: numColors });

    const syncMode = budget.syncMode || "clock-frame";
    const timeStride = budget.timeStride || 1;
    const frameMs = Math.max(1, Math.round(1000 / fps));
    const totalClockFrames = totalFrames + 1;
    const totalDurationMs = Math.round((totalFrames * 1000) / fps) + 60;
    const bgRgb = palette[bgColorIdx] || [0, 0, 0];

    const WATERMARK_LINE = 'print "https://minart.koob.me"';
    let clockLines;
    if (syncMode === "clock-time") {
      clockLines = [
        WATERMARK_LINE,
        "jump 1 equal display1 null",
        `draw clear ${bgRgb[0]} ${bgRgb[1]} ${bgRgb[2]} 0 0 0`,
        `draw color ${bgRgb[0]} ${bgRgb[1]} ${bgRgb[2]} 255 0 0`,
        "draw rect 0 0 176 176 0 0",
        "drawflush display1",
        "set t0 @time",
        "op add t0 t0 500",
        "write t0 cell1 0",
        "write t0 cell2 0",
        "write t0 cell3 0",
        "write t0 cell4 0",
        `op add endT t0 ${totalDurationMs}`,
        "jump 13 lessThan @time endT",
        "set zero 0",
        "write zero cell1 0",
        "write zero cell2 0",
        "write zero cell3 0",
        "write zero cell4 0",
        "jump 2 always"
      ];
    } else {
      clockLines = [
        WATERMARK_LINE,
        "jump 1 equal display1 null",
        "set f 0",
        "write f cell1 0",
        "write f cell2 0",
        "write f cell3 0",
        "write f cell4 0",
        `draw clear ${bgRgb[0]} ${bgRgb[1]} ${bgRgb[2]} 0 0 0`,
        `draw color ${bgRgb[0]} ${bgRgb[1]} ${bgRgb[2]} 255 0 0`,
        "draw rect 0 0 176 176 0 0",
        "drawflush display1",
        "set t @time",
        "op add t t 500",
        "jump 13 lessThan @time t",
        "set f 1",
        "write f cell1 0",
        "write f cell2 0",
        "write f cell3 0",
        "write f cell4 0",
        `op add t t ${frameMs}`,
        "jump 20 lessThan @time t",
        "op add f f 1",
        `jump 15 lessThan f ${totalClockFrames}`,
        "jump 2 always"
      ];
    }
    const clockCode = clockLines.join("\n") + "\n";

    const maxRW = budget.maxRectsPerWorker;
    const kPerColor = new Array(numColors);
    for (let c = 0; c < numColors; c++) {
      kPerColor[c] = Math.max(1, Math.ceil(maxPerColor[c] / maxRW));
    }

    const workerCodes = [];
    const maxInstPerProc = VideoBudgetEstimator.MAX_LINES_PER_PROC;

    for (let cIdx = 0; cIdx < numColors; cIdx++) {
      const rgb = palette[cIdx];
      const colorCmd = `draw color ${rgb[0]} ${rgb[1]} ${rgb[2]} 255 0 0`;
      const kSpatial = kPerColor[cIdx];
      const totalSlotsForColor = kSpatial * timeStride;
      const slotLines = Array.from({ length: totalSlotsForColor }, () => []);
      const slotStartF = new Array(totalSlotsForColor).fill(null);

      const finalizeSlot = (slotIdx) => {
        const lines = slotLines[slotIdx];
        if (!lines || lines.length === 0) return;
        const startF = slotStartF[slotIdx];
        const endWait = lines.length;
        if (syncMode === "clock-time") {
          lines.push("read curT0 cell1 0");
          lines.push(`jump ${endWait} equal curT0 t0`);
          lines.push("jump 1 always");
        } else {
          lines.push("read f cell1 0");
          lines.push(`jump ${endWait} greaterThanEq f ${startF}`);
          lines.push("jump 1 always");
        }
        workerCodes.push(lines.join("\n") + "\n");
        slotLines[slotIdx] = [];
        slotStartF[slotIdx] = null;
      };

      for (let i = 0; i < totalFrames; i++) {
        const rlist = allFrames[i][cIdx];
        if (!rlist || rlist.length === 0) continue;
        const frameNum = i + 1;
        const s = i % timeStride;
        const nNeeded = Math.ceil(rlist.length / maxRW);
        const slices = Array.from({ length: nNeeded }, () => []);
        for (let idx = 0; idx < rlist.length; idx++) {
          slices[idx % nNeeded].push(rlist[idx]);
        }

        // Pick nNeeded spatial slots with the fewest accumulated lines to avoid half-empty tail processors
        const candidateW = Array.from({ length: kSpatial }, (_, idx) => idx);
        candidateW.sort((a, b) => slotLines[s * kSpatial + a].length - slotLines[s * kSpatial + b].length);

        for (let j = 0; j < nNeeded; j++) {
          const w = candidateW[j];
          const slotIdx = s * kSpatial + w;
          const slice = slices[j];
          const stepLen = 4 + slice.length;
          const headerLen = slotLines[slotIdx].length === 0
            ? (syncMode === "clock-time" ? 3 : 1)
            : 0;

          if (slotLines[slotIdx].length + headerLen + stepLen > maxInstPerProc) {
            finalizeSlot(slotIdx);
          }

          if (slotLines[slotIdx].length === 0) {
            slotLines[slotIdx].push(WATERMARK_LINE);
            if (syncMode === "clock-time") {
              slotLines[slotIdx].push("read t0 cell1 0");
              slotLines[slotIdx].push("jump 1 lessThanEq t0 0");
            }
          }

          if (slotStartF[slotIdx] === null) {
            slotStartF[slotIdx] = frameNum;
          }

          if (syncMode === "clock-time") {
            const offsetMs = Math.round((i * 1000) / fps);
            slotLines[slotIdx].push(`op add targetT t0 ${offsetMs}`);
            const waitLine = slotLines[slotIdx].length;
            slotLines[slotIdx].push(`jump ${waitLine} lessThan @time targetT`);
          } else {
            const waitLine = slotLines[slotIdx].length;
            slotLines[slotIdx].push("read f cell1 0");
            slotLines[slotIdx].push(`jump ${waitLine} lessThan f ${frameNum}`);
          }

          slotLines[slotIdx].push(colorCmd);
          for (let r = 0; r < slice.length; r++) {
            const [dx, dy, dw, dh] = slice[r];
            slotLines[slotIdx].push(`draw rect ${dx} ${dy} ${dw} ${dh} 0 0`);
          }
          slotLines[slotIdx].push("drawflush display1");
        }
      }

      for (let slotIdx = 0; slotIdx < totalSlotsForColor; slotIdx++) {
        finalizeSlot(slotIdx);
      }

      self.postMessage({ type: "progress", stage: "mlog", current: cIdx + 1, total: numColors });
    }

    // 3. Layout around 6x6 display with 4 memory cells
    const numWorkers = workerCodes.length;
    let side = 16;
    let layout = getSlotsForSide(side);
    while (layout.slots.length < numWorkers) {
      side++;
      if (side > 27) {
        const maxSlots = getSlotsForSide(27).slots.length;
        self.postMessage({
          type: "error",
          code: "OVER_PROC_LIMIT",
          totalProcs: 1 + numWorkers,
          maxProcs: 1 + maxSlots,
          message: `Need ${1 + numWorkers} processors, max supported around 6x6 display is ${1 + maxSlots}.`
        });
        return;
      }
      layout = getSlotsForSide(side);
    }

    self.postMessage({ type: "progress", stage: "build", current: 0, total: numWorkers + 1 });

    const { slots, dx, dy, cells, ckx, cky } = layout;
    const blocks = [
      {
        x: dx,
        y: dy,
        block_type: "large-logic-display",
        direction: 0
      }
    ];

    for (const [cx, cy] of cells) {
      blocks.push({
        x: cx,
        y: cy,
        block_type: "memory-cell",
        direction: 0
      });
    }

    const clockLinks = [["display1", dx - ckx, dy - cky]];
    for (let i = 0; i < cells.length; i++) {
      clockLinks.push([`cell${i + 1}`, cells[i][0] - ckx, cells[i][1] - cky]);
    }

    blocks.push({
      x: ckx,
      y: cky,
      block_type: "micro-processor",
      processor_code: clockCode,
      processor_links: clockLinks,
      canvas_data: await buildProcessorConfig(clockCode, clockLinks),
      direction: 0
    });

    let totalMlogLines = clockLines.length;
    for (let idx = 0; idx < numWorkers; idx++) {
      const code = workerCodes[idx];
      totalMlogLines += code.split("\n").length - 1;
      const { x: px, y: py } = slots[idx];

      let nearestCell = cells[0];
      let bestDist = Infinity;
      for (const c of cells) {
        const d = Math.hypot(c[0] - px, c[1] - py);
        if (d < bestDist) {
          bestDist = d;
          nearestCell = c;
        }
      }

      const links = [
        ["display1", dx - px, dy - py],
        ["cell1", nearestCell[0] - px, nearestCell[1] - py]
      ];

      blocks.push({
        x: px,
        y: py,
        block_type: "micro-processor",
        processor_code: code,
        processor_links: links,
        canvas_data: await buildProcessorConfig(code, links),
        direction: 0
      });

      if (idx % 30 === 0 || idx === numWorkers - 1) {
        self.postMessage({ type: "progress", stage: "build", current: idx + 1, total: numWorkers });
      }
    }

    const ipsLabel = overdriveDome ? "300 ips Overdrive" : "120 ips";
    const schem = new MindustrySchematic({
      width: side,
      height: side,
      name: schematicName || `Video (${gridW}x${gridH} @ ${fps}fps)`,
      description: `MinArt Video (${gridW}x${gridH}, ${totalFrames} frames @ ${fps} FPS, ${ipsLabel}). ${1 + numWorkers} micro-processors.`,
      blocks,
      labels: schematicTags && schematicTags.length ? schematicTags : ["video"]
    });

    const mschBytes = await schem.toMschBytes();
    const b64 = uint8ArrayToBase64(mschBytes);
    const schemacode = schem.toSchemacode();

    self.postMessage({
      type: "done",
      mschBytes: mschBytes.buffer,
      base64: b64,
      schemacode,
      stats: {
        totalProcs: 1 + numWorkers,
        workers: numWorkers,
        maxProcs: 1 + getSlotsForSide(27).slots.length,
        gridSide: side,
        totalMlogLines,
        avgLinesPerWorker: numWorkers > 0 ? Math.round((totalMlogLines - clockLines.length) / numWorkers) : 0,
        totalRects,
        totalFrames,
        fps,
        overdriveDome,
        byteSize: mschBytes.byteLength
      }
    }, [mschBytes.buffer]);
  } catch (err) {
    self.postMessage({
      type: "error",
      code: "INTERNAL",
      message: err && err.message ? err.message : String(err)
    });
  }
};
