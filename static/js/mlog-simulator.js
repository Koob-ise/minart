/**
 * Lightweight Mindustry Logic (mlog) & Display Schematic Simulator.
 * Executes micro/logic/hyper-processor code in real time against linked
 * memory-cell / memory-bank / logic-display / large-logic-display blocks.
 */
(function (global) {
  "use strict";

  const BASE_IPS = {
    "micro-processor": 120,
    "logic-processor": 480,
    "hyper-processor": 1500
  };

  function tokenizeMlogLine(line) {
    const tokens = [];
    let i = 0;
    const len = line.length;
    while (i < len) {
      while (i < len && (line[i] === " " || line[i] === "\t" || line[i] === "\r")) i++;
      if (i >= len || line[i] === "#") break;
      if (line[i] === '"') {
        i++;
        let str = "";
        while (i < len && line[i] !== '"') {
          if (line[i] === "\\" && i + 1 < len) {
            i++;
            if (line[i] === "n") str += "\n";
            else str += line[i];
          } else {
            str += line[i];
          }
          i++;
        }
        if (i < len && line[i] === '"') i++;
        tokens.push({ type: "str", val: str });
      } else {
        let start = i;
        while (i < len && line[i] !== " " && line[i] !== "\t" && line[i] !== "\r" && line[i] !== "#") i++;
        const raw = line.slice(start, i);
        tokens.push({ type: "tok", val: raw });
      }
    }
    return tokens;
  }

  function parseMlogProgram(code) {
    const rawLines = String(code || "").split("\n");
    const instructions = [];
    const labels = new Map();

    for (let raw of rawLines) {
      const tokens = tokenizeMlogLine(raw);
      if (tokens.length === 0) continue;
      if (tokens.length === 1 && tokens[0].type === "tok" && tokens[0].val.endsWith(":")) {
        labels.set(tokens[0].val.slice(0, -1), instructions.length);
        continue;
      }
      const op = tokens[0].val;
      const args = tokens.slice(1).map(t => {
        if (t.type === "str") return { kind: "lit", val: t.val };
        const v = t.val;
        if (v === "true") return { kind: "lit", val: 1 };
        if (v === "false") return { kind: "lit", val: 0 };
        if (v === "null") return { kind: "lit", val: null };
        if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)) {
          return { kind: "lit", val: Number(v) };
        }
        if (/^0x[0-9a-f]+$/i.test(v)) {
          return { kind: "lit", val: parseInt(v, 16) };
        }
        if (/^0b[01]+$/i.test(v)) {
          return { kind: "lit", val: parseInt(v.slice(2), 2) };
        }
        return { kind: "var", name: v };
      });
      instructions.push({ op, args });
    }

    // Resolve jump label targets
    for (const instr of instructions) {
      if (instr.op === "jump" && instr.args.length > 0) {
        const tArg = instr.args[0];
        if (tArg.kind === "var" && labels.has(tArg.name)) {
          instr.targetPc = labels.get(tArg.name);
        } else if (tArg.kind === "lit") {
          instr.targetPc = Math.floor(tArg.val);
        } else {
          instr.targetPc = 0;
        }
      }
    }
    return instructions;
  }

  class MlogSimulator {
    constructor() {
      this.renderer = null;
      this.blocks = [];
      this.displays = new Map();
      this.displayList = [];
      this.memories = new Map();
      this.processors = [];
      this.running = false;
      this.overdrive = false;
      this.simTimeMs = 0;
      this.rafId = null;
      this.lastRafTs = 0;
      this.onStateChange = null;
      this.hasLogic = false;
    }

    stop() {
      this.running = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastRafTs = 0;
      this._emitState();
    }

    _emitState() {
      if (typeof this.onStateChange === "function") {
        this.onStateChange({
          hasLogic: this.hasLogic,
          running: this.running,
          overdrive: this.overdrive,
          procCount: this.processors.length,
          dispCount: this.displayList.length
        });
      }
    }

    setOverdrive(enabled) {
      this.overdrive = !!enabled;
      this._emitState();
    }

    loadSchematic(blocks, renderer) {
      this.stop();
      this.blocks = Array.isArray(blocks) ? blocks : [];
      this.renderer = renderer || null;
      this.displays.clear();
      this.displayList = [];
      this.memories.clear();
      this.processors = [];
      this.simTimeMs = 0;

      // 1. Index displays & memories
      let minDx = Infinity, minDy = Infinity;
      const dispBlocks = [];
      for (const b of this.blocks) {
        const t = b.blockType || b.block_type;
        if (t === "large-logic-display" || t === "logic-display") {
          dispBlocks.push(b);
          if (b.x < minDx) minDx = b.x;
          if (b.y < minDy) minDy = b.y;
        } else if (t === "memory-cell" || t === "memory-bank") {
          const cap = t === "memory-bank" ? 512 : 64;
          this.memories.set(`${b.x},${b.y}`, {
            block: b,
            data: new Float64Array(cap),
            cap
          });
        }
      }

      const singleSize = dispBlocks.some(d => (d.blockType || d.block_type) === "large-logic-display") ? 176 : 80;
      const tileSpan = singleSize === 176 ? 6 : 3;
      let maxGridX = 0, maxGridY = 0;

      for (const b of dispBlocks) {
        const t = b.blockType || b.block_type;
        const sizePx = t === "large-logic-display" ? 176 : 80;
        const c = document.createElement("canvas");
        c.width = sizePx;
        c.height = sizePx;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, sizePx, sizePx);

        const gx = b.gridX !== undefined ? b.gridX : Math.round((b.x - minDx) / tileSpan);
        const gy = b.gridY !== undefined ? b.gridY : Math.round((b.y - minDy) / tileSpan);
        if (gx > maxGridX) maxGridX = gx;
        if (gy > maxGridY) maxGridY = gy;

        const entry = { block: b, canvas: c, ctx, sizePx, gx, gy };
        this.displays.set(`${b.x},${b.y}`, entry);
        this.displayList.push(entry);
      }

      this.gridCols = maxGridX + 1;
      this.gridRows = maxGridY + 1;
      this.singleDispSize = singleSize;

      // 2. Index processors
      for (const b of this.blocks) {
        const t = b.blockType || b.block_type;
        if (!BASE_IPS[t]) continue;
        const code = b.code !== undefined ? b.code : b.processor_code;
        if (code === undefined || code === null) continue;

        const linksByName = new Map();
        const linksOrdered = [];
        const rawLinks = b.links || b.processor_links || [];
        for (const l of rawLinks) {
          const name = Array.isArray(l) ? l[0] : l.name;
          const dx = Array.isArray(l) ? l[1] : l.dx;
          const dy = Array.isArray(l) ? l[2] : l.dy;
          const key = `${b.x + dx},${b.y + dy}`;
          const target = this.displays.get(key) || this.memories.get(key) || null;
          const info = { name, key, target, x: b.x + dx, y: b.y + dy };
          linksByName.set(name, info);
          linksOrdered.push(info);
        }

        this.processors.push({
          block: b,
          baseIps: BASE_IPS[t],
          instructions: parseMlogProgram(code),
          vars: Object.create(null),
          pc: 0,
          instrAccum: 0,
          waitUntilMs: 0,
          halted: false,
          drawQueue: [],
          drawColor: "rgba(255,255,255,1)",
          strokeWidth: 1,
          linksByName,
          linksOrdered
        });
      }

      this.hasLogic = this.processors.length > 0 && this.displayList.length > 0;
      if (this.renderer) {
        this.renderer.liveDisplayActive = this.hasLogic;
        if (this.hasLogic) {
          this._compositeToRenderer();
          this.renderer.render();
        }
      }
      this._emitState();
    }

    reset() {
      const wasRunning = this.running;
      this.stop();
      this.simTimeMs = 0;
      for (const mem of this.memories.values()) {
        mem.data.fill(0);
      }
      for (const disp of this.displayList) {
        disp.ctx.fillStyle = "#000000";
        disp.ctx.fillRect(0, 0, disp.sizePx, disp.sizePx);
      }
      for (const p of this.processors) {
        p.vars = Object.create(null);
        p.pc = 0;
        p.instrAccum = 0;
        p.waitUntilMs = 0;
        p.halted = false;
        p.drawQueue = [];
        p.drawColor = "rgba(255,255,255,1)";
        p.strokeWidth = 1;
      }
      if (this.renderer && this.hasLogic) {
        this._compositeToRenderer();
        this.renderer.render();
      }
      if (wasRunning) {
        this.start();
      } else {
        this._emitState();
      }
    }

    start() {
      if (!this.hasLogic || this.running) return;
      this.running = true;
      this.lastRafTs = 0;
      this._emitState();

      const tick = (ts) => {
        if (!this.running) return;
        if (!this.lastRafTs) this.lastRafTs = ts;
        const dt = Math.min(50, Math.max(1, ts - this.lastRafTs));
        this.lastRafTs = ts;
        this._stepFrame(dt);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _stepFrame(dtMs) {
      this.simTimeMs += dtMs;
      const mult = this.overdrive ? 2.5 : 1;
      let anyFlushed = false;

      for (let i = 0; i < this.processors.length; i++) {
        const p = this.processors[i];
        if (p.halted || p.instructions.length === 0) continue;
        if (p.waitUntilMs > this.simTimeMs) continue;

        p.instrAccum += (p.baseIps * mult * dtMs) / 1000;
        const budget = Math.floor(p.instrAccum);
        if (budget <= 0) continue;
        p.instrAccum -= budget;

        const flushed = this._runProcessor(p, budget);
        if (flushed) anyFlushed = true;
      }

      if (anyFlushed && this.renderer) {
        this._compositeToRenderer();
        this.renderer.render();
      }
    }

    _getVal(p, arg) {
      if (!arg) return 0;
      if (arg.kind === "lit") return arg.val;
      const name = arg.name;
      if (name.charCodeAt(0) === 64) { // '@'
        if (name === "@time") return this.simTimeMs;
        if (name === "@tick") return (this.simTimeMs * 60) / 1000;
        if (name === "@counter") return p.pc;
        if (name === "@ipt") return Math.round((p.baseIps * (this.overdrive ? 2.5 : 1)) / 60);
        if (name === "@thisx") return p.block.x;
        if (name === "@thisy") return p.block.y;
        if (name === "@pi") return Math.PI;
        if (name === "@e") return Math.E;
        if (name === "@degToRad") return Math.PI / 180;
        if (name === "@radToDeg") return 180 / Math.PI;
        if (name === "@links") return p.linksOrdered.length;
      }
      if (p.linksByName.has(name)) {
        const link = p.linksByName.get(name);
        return link && link.target ? link.target : null;
      }
      if (/^(?:display|cell|bank|switch|message|sorter|conveyor|turret|reactor|container|vault)\d+$/.test(name)) {
        return null;
      }
      const v = p.vars[name];
      return v === undefined ? 0 : v;
    }

    _setVal(p, arg, val) {
      if (!arg || arg.kind !== "var") return;
      if (arg.name === "@counter") {
        p.pc = Math.max(0, Math.floor(Number(val) || 0));
        return;
      }
      p.vars[arg.name] = val;
    }

    _runProcessor(p, budget) {
      const instrs = p.instructions;
      const len = instrs.length;
      let flushed = false;

      for (let step = 0; step < budget; step++) {
        if (p.waitUntilMs > this.simTimeMs || p.halted) break;
        if (p.pc < 0 || p.pc >= len) p.pc = 0;

        const instr = instrs[p.pc];
        const prevPc = p.pc;
        p.pc++;
        if (p.pc >= len) p.pc = 0;

        const op = instr.op;
        const a = instr.args;

        if (op === "draw") {
          const mode = a[0] ? a[0].name : "";
          if (p.drawQueue.length < 256) {
            if (mode === "color") {
              const alphaRaw = a[4] ? Number(this._getVal(p, a[4])) : 255;
              p.drawQueue.push([
                "color",
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 0,
                Number.isFinite(alphaRaw) ? alphaRaw : 255
              ]);
            } else if (mode === "rect" || mode === "lineRect") {
              p.drawQueue.push([
                mode,
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 0,
                Number(this._getVal(p, a[4])) || 0
              ]);
            } else if (mode === "clear") {
              p.drawQueue.push([
                "clear",
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 0
              ]);
            } else if (mode === "line") {
              p.drawQueue.push([
                "line",
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 0,
                Number(this._getVal(p, a[4])) || 0
              ]);
            } else if (mode === "poly" || mode === "linePoly") {
              p.drawQueue.push([
                mode,
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 3,
                Number(this._getVal(p, a[4])) || 1,
                Number(this._getVal(p, a[5])) || 0
              ]);
            } else if (mode === "triangle") {
              p.drawQueue.push([
                "triangle",
                Number(this._getVal(p, a[1])) || 0,
                Number(this._getVal(p, a[2])) || 0,
                Number(this._getVal(p, a[3])) || 0,
                Number(this._getVal(p, a[4])) || 0,
                Number(this._getVal(p, a[5])) || 0,
                Number(this._getVal(p, a[6])) || 0
              ]);
            } else if (mode === "stroke") {
              p.drawQueue.push(["stroke", Number(this._getVal(p, a[1])) || 1]);
            } else if (mode === "col") {
              const packed = Number(this._getVal(p, a[1])) || 0;
              p.drawQueue.push([
                "color",
                (packed >>> 24) & 255,
                (packed >>> 16) & 255,
                (packed >>> 8) & 255,
                packed & 255
              ]);
            }
          }
        } else if (op === "jump") {
          const cond = a[1] ? a[1].name : "always";
          let jump = false;
          if (cond === "always") {
            jump = true;
          } else {
            const x = this._getVal(p, a[2]);
            const y = this._getVal(p, a[3]);
            if (cond === "lessThan") jump = x < y;
            else if (cond === "lessThanEq") jump = x <= y;
            else if (cond === "greaterThan") jump = x > y;
            else if (cond === "greaterThanEq") jump = x >= y;
            else if (cond === "equal") jump = x == y;
            else if (cond === "notEqual") jump = x != y;
            else if (cond === "strictEqual") jump = x === y;
          }
          if (jump) {
            p.pc = (instr.targetPc >= 0 && instr.targetPc < len) ? instr.targetPc : 0;
          }
        } else if (op === "set") {
          this._setVal(p, a[0], this._getVal(p, a[1]));
        } else if (op === "op") {
          const fn = a[0] ? a[0].name : "";
          const x = Number(this._getVal(p, a[2])) || 0;
          const y = Number(this._getVal(p, a[3])) || 0;
          let res = 0;
          switch (fn) {
            case "add": res = x + y; break;
            case "sub": res = x - y; break;
            case "mul": res = x * y; break;
            case "div": res = y === 0 ? 0 : x / y; break;
            case "idiv": res = y === 0 ? 0 : Math.floor(x / y); break;
            case "mod": res = y === 0 ? 0 : x % y; break;
            case "pow": res = Math.pow(x, y); break;
            case "equal": res = x == y ? 1 : 0; break;
            case "notEqual": res = x != y ? 1 : 0; break;
            case "land": res = (x && y) ? 1 : 0; break;
            case "lessThan": res = x < y ? 1 : 0; break;
            case "lessThanEq": res = x <= y ? 1 : 0; break;
            case "greaterThan": res = x > y ? 1 : 0; break;
            case "greaterThanEq": res = x >= y ? 1 : 0; break;
            case "strictEqual": res = x === y ? 1 : 0; break;
            case "shl": res = x << y; break;
            case "shr": res = x >> y; break;
            case "or": res = x | y; break;
            case "and": res = x & y; break;
            case "xor": res = x ^ y; break;
            case "not": res = ~x; break;
            case "max": res = Math.max(x, y); break;
            case "min": res = Math.min(x, y); break;
            case "abs": res = Math.abs(x); break;
            case "floor": res = Math.floor(x); break;
            case "ceil": res = Math.ceil(x); break;
            case "sqrt": res = Math.sqrt(Math.max(0, x)); break;
            case "log": res = x > 0 ? Math.log(x) : 0; break;
            case "log10": res = x > 0 ? Math.log10(x) : 0; break;
            case "sin": res = Math.sin((x * Math.PI) / 180); break;
            case "cos": res = Math.cos((x * Math.PI) / 180); break;
            case "tan": res = Math.tan((x * Math.PI) / 180); break;
            case "asin": res = (Math.asin(Math.max(-1, Math.min(1, x))) * 180) / Math.PI; break;
            case "acos": res = (Math.acos(Math.max(-1, Math.min(1, x))) * 180) / Math.PI; break;
            case "atan": res = (Math.atan(x) * 180) / Math.PI; break;
            case "angle": res = (Math.atan2(y, x) * 180) / Math.PI; break;
            case "len": res = Math.hypot(x, y); break;
            case "rand": res = Math.random() * x; break;
            default: res = 0;
          }
          this._setVal(p, a[1], res);
        } else if (op === "read") {
          const memName = a[1] ? a[1].name : "";
          const addr = Math.floor(Number(this._getVal(p, a[2])) || 0);
          const link = p.linksByName.get(memName);
          const mem = link && link.target && link.target.data ? link.target : null;
          const val = (mem && addr >= 0 && addr < mem.cap) ? mem.data[addr] : 0;
          this._setVal(p, a[0], val);
        } else if (op === "write") {
          const val = Number(this._getVal(p, a[0])) || 0;
          const memName = a[1] ? a[1].name : "";
          const addr = Math.floor(Number(this._getVal(p, a[2])) || 0);
          const link = p.linksByName.get(memName);
          const mem = link && link.target && link.target.data ? link.target : null;
          if (mem && addr >= 0 && addr < mem.cap) {
            mem.data[addr] = val;
          }
        } else if (op === "drawflush") {
          const dispName = a[0] ? a[0].name : "display1";
          const link = p.linksByName.get(dispName);
          const disp = link && link.target && link.target.ctx ? link.target : this.displayList[0];
          if (disp && p.drawQueue.length > 0) {
            this._flushToDisplay(p, disp);
            flushed = true;
          } else {
            p.drawQueue.length = 0;
          }
        } else if (op === "wait") {
          const sec = Number(this._getVal(p, a[0])) || 0;
          if (sec > 0) {
            p.waitUntilMs = this.simTimeMs + sec * 1000;
          }
        } else if (op === "end") {
          p.pc = 0;
        } else if (op === "stop") {
          p.halted = true;
          p.pc = prevPc;
        } else if (op === "getlink") {
          const idx = Math.floor(Number(this._getVal(p, a[1])) || 0);
          const link = p.linksOrdered[idx];
          this._setVal(p, a[0], link ? link.name : 0);
        } else if (op === "sensor") {
          const targetName = a[1] ? a[1].name : "";
          const prop = a[2] ? a[2].name : "";
          const link = p.linksByName.get(targetName);
          if (link && prop === "@x") this._setVal(p, a[0], link.x);
          else if (link && prop === "@y") this._setVal(p, a[0], link.y);
          else this._setVal(p, a[0], 0);
        }
      }
      return flushed;
    }

    _flushToDisplay(p, disp) {
      const ctx = disp.ctx;
      const H = disp.sizePx;
      const q = p.drawQueue;

      for (let i = 0; i < q.length; i++) {
        const cmd = q[i];
        const kind = cmd[0];
        if (kind === "color") {
          const a = Math.max(0, Math.min(255, cmd[4])) / 255;
          p.drawColor = `rgba(${cmd[1] & 255},${cmd[2] & 255},${cmd[3] & 255},${a})`;
        } else if (kind === "clear") {
          ctx.fillStyle = `rgb(${cmd[1] & 255},${cmd[2] & 255},${cmd[3] & 255})`;
          ctx.fillRect(0, 0, H, H);
        } else if (kind === "rect") {
          ctx.fillStyle = p.drawColor;
          ctx.fillRect(cmd[1], H - (cmd[2] + cmd[4]), cmd[3], cmd[4]);
        } else if (kind === "lineRect") {
          ctx.strokeStyle = p.drawColor;
          ctx.lineWidth = p.strokeWidth;
          ctx.strokeRect(cmd[1], H - (cmd[2] + cmd[4]), cmd[3], cmd[4]);
        } else if (kind === "stroke") {
          p.strokeWidth = Math.max(1, cmd[1]);
        } else if (kind === "line") {
          ctx.strokeStyle = p.drawColor;
          ctx.lineWidth = p.strokeWidth;
          ctx.beginPath();
          ctx.moveTo(cmd[1], H - cmd[2]);
          ctx.lineTo(cmd[3], H - cmd[4]);
          ctx.stroke();
        } else if (kind === "triangle") {
          ctx.fillStyle = p.drawColor;
          ctx.beginPath();
          ctx.moveTo(cmd[1], H - cmd[2]);
          ctx.lineTo(cmd[3], H - cmd[4]);
          ctx.lineTo(cmd[5], H - cmd[6]);
          ctx.closePath();
          ctx.fill();
        } else if (kind === "poly" || kind === "linePoly") {
          const cx = cmd[1], cy = H - cmd[2], sides = Math.max(3, Math.floor(cmd[3])), rad = cmd[4], rot = (cmd[5] * Math.PI) / 180;
          ctx.beginPath();
          for (let s = 0; s < sides; s++) {
            const ang = rot + (s * Math.PI * 2) / sides;
            const px = cx + Math.cos(ang) * rad;
            const py = cy - Math.sin(ang) * rad;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          if (kind === "poly") {
            ctx.fillStyle = p.drawColor;
            ctx.fill();
          } else {
            ctx.strokeStyle = p.drawColor;
            ctx.lineWidth = p.strokeWidth;
            ctx.stroke();
          }
        }
      }
      q.length = 0;
    }

    _compositeToRenderer() {
      if (!this.renderer || this.displayList.length === 0) return;
      if (!this.renderer._offscreenDisplayCanvas) {
        this.renderer._offscreenDisplayCanvas = document.createElement("canvas");
      }
      const target = this.renderer._offscreenDisplayCanvas;
      const totalW = this.gridCols * this.singleDispSize;
      const totalH = this.gridRows * this.singleDispSize;
      if (target.width !== totalW || target.height !== totalH) {
        target.width = totalW;
        target.height = totalH;
      }
      const tCtx = target.getContext("2d");
      tCtx.imageSmoothingEnabled = false;
      for (const disp of this.displayList) {
        const dx = disp.gx * this.singleDispSize;
        const dy = (this.gridRows - 1 - disp.gy) * this.singleDispSize;
        tCtx.drawImage(disp.canvas, dx, dy, this.singleDispSize, this.singleDispSize);
      }
    }
  }

  global.MlogSimulator = MlogSimulator;
})(typeof window !== "undefined" ? window : self);
