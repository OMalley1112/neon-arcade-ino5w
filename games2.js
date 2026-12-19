/* ============================================================
   NEON ARCADE — six more self-contained games (games2.js).
   Host page integrates with:
     Games2.mount(name, ui)  -> unmount old, set ui, mount this[name]
     Games2.unmount()        -> unmount current + drop listeners/RAF
   Every game exposes: mount(), unmount(), start(), reset(), input(dir)
   dir is one of: "up" "down" "left" "right" "tap" (extras tolerated)
   ============================================================ */
(function () {
  "use strict";

  const W = 420, H = 560;
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas && canvas.getContext("2d");
  const dom = document.getElementById("gameDom");

  let ui = null;       // provided by host page
  let current = null;  // currently mounted game object
  let cleanups = [];   // listeners registered for this mount

  // ---- shared helpers -------------------------------------------------
  function on(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  function S(n) { if (ui && ui.score) ui.score(n); }
  function HT(s) { if (ui && ui.howto) ui.howto(s); }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function clear() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#070a18";
    ctx.fillRect(0, 0, W, H);
  }

  // dark veil + centered text (line0 big cyan, rest soft blue)
  function overlay(lines) {
    if (!ctx) return;
    ctx.fillStyle = "rgba(5,6,15,0.78)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 0 ? "#00f0ff" : "#9fb4ff";
      ctx.font = (i === 0 ? "bold 34px" : "15px") + " Consolas, monospace";
      ctx.fillText(l, W / 2, H / 2 - 18 + i * 34);
    });
    ctx.textAlign = "left";
  }

  // only grab arrow keys / WASD / space while the games tab is visible
  function gamesActive() {
    const p = document.getElementById("panel-games");
    return !!p && p.classList.contains("active");
  }

  // map[key] -> dir string; also maps Space -> map.space
  function bindKeys(map) {
    on(window, "keydown", e => {
      if (!gamesActive()) return;
      let dir = map[String(e.key || "").toLowerCase()];
      if (!dir && e.code === "Space") dir = map.space;
      if (dir) {
        e.preventDefault();
        if (current && current.input) current.input(dir);
      }
    });
  }

  // swipe detection for touch screens (canvas games)
  function bindSwipe(el, onDir) {
    let x0 = 0, y0 = 0, active = false;
    on(el, "touchstart", e => {
      const t = e.changedTouches[0];
      if (!t) return;
      x0 = t.clientX; y0 = t.clientY; active = true;
    }, { passive: true });
    on(el, "touchend", e => {
      if (!active) return;
      active = false;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) < 22 && Math.abs(dy) < 22) { onDir("tap"); return; }
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    }, { passive: true });
  }

  // one shared stylesheet for the three DOM games (injected once)
  function injectStyles() {
    if (document.getElementById("games2-style")) return;
    const head = document.head || document.getElementsByTagName("head")[0];
    if (!head) return;
    const s = document.createElement("style");
    s.id = "games2-style";
    s.textContent =
      ".g2-wrap{font-family:Consolas,monospace;text-align:center;}" +
      ".g2-status{text-align:center;margin-top:12px;font-weight:700;letter-spacing:1px;color:#00f0ff;min-height:22px;font-size:14px;}" +
      ".g2-over{margin:14px auto 0;max-width:340px;padding:12px;border:2px solid #ff2fd0;border-radius:10px;color:#ff2fd0;font-weight:700;letter-spacing:1px;box-shadow:0 0 14px rgba(255,47,208,.4);}" +
      ".g2-grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:340px;margin:6px auto 0;}" +
      ".g2-card{height:74px;display:flex;align-items:center;justify-content:center;font-size:30px;color:#3a4a8f;background:#10163a;border:2px solid rgba(123,92,255,.45);border-radius:10px;cursor:pointer;user-select:none;transition:transform .15s,border-color .15s;}" +
      ".g2-card:hover{transform:scale(1.04);border-color:#00f0ff;}" +
      ".g2-card.up{background:#04121a;color:#fff;border-color:#00f0ff;box-shadow:0 0 12px rgba(0,240,255,.5);}" +
      ".g2-card.match{background:#0a1a10;border-color:#7dff6a;box-shadow:0 0 10px rgba(125,255,106,.4);cursor:default;}" +
      ".g2-sgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:300px;margin:6px auto 0;}" +
      ".g2-pad{height:116px;border-radius:12px;cursor:pointer;opacity:.28;transition:opacity .12s,transform .1s,box-shadow .12s;}" +
      ".g2-pad.on{opacity:1;transform:scale(1.04);}" +
      ".g2-p0{background:#00f0ff;}.g2-p0.on{box-shadow:0 0 26px rgba(0,240,255,.9);}" +
      ".g2-p1{background:#ff2fd0;}.g2-p1.on{box-shadow:0 0 26px rgba(255,47,208,.9);}" +
      ".g2-p2{background:#7b5cff;}.g2-p2.on{box-shadow:0 0 26px rgba(123,92,255,.9);}" +
      ".g2-p3{background:#7dff6a;}.g2-p3.on{box-shadow:0 0 26px rgba(125,255,106,.9);}" +
      ".g2-bar{display:flex;gap:10px;align-items:center;justify-content:center;margin-top:4px;font-size:13px;color:#9fb4ff;}" +
      ".g2-btn{font-family:Consolas,monospace;font-size:13px;font-weight:700;letter-spacing:1px;color:#ffd93b;background:#10163a;border:2px solid #ffd93b;border-radius:8px;padding:6px 10px;cursor:pointer;}" +
      ".g2-btn:hover{box-shadow:0 0 12px rgba(255,217,59,.5);}" +
      ".g2-mgrid{display:grid;grid-template-columns:repeat(9,1fr);gap:4px;max-width:352px;margin:8px auto 0;}" +
      ".g2-cell{height:34px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;background:#10163a;border:1px solid rgba(0,240,255,.25);border-radius:6px;cursor:pointer;user-select:none;}" +
      ".g2-cell:hover{border-color:#00f0ff;}" +
      ".g2-cell.open{background:#04121a;border-color:rgba(0,240,255,.08);cursor:default;}" +
      ".g2-cell.flag{color:#ff2fd0;}" +
      ".g2-cell.mine{background:#2a0a1e;border-color:#ff2fd0;box-shadow:0 0 8px rgba(255,47,208,.5);}";
    head.appendChild(s);
  }

  // ============================================================ TETRIS
  const tetris = (() => {
    const COLS = 10, ROWS = 20, CELL = 24, OX = 90, OY = 40;
    const BASE = {
      I: { n: 4, c: [[0,1],[1,1],[2,1],[3,1]] },
      J: { n: 3, c: [[0,0],[0,1],[1,1],[2,1]] },
      L: { n: 3, c: [[2,0],[0,1],[1,1],[2,1]] },
      O: { n: 2, c: [[0,0],[1,0],[0,1],[1,1]] },
      S: { n: 3, c: [[1,0],[2,0],[0,1],[1,1]] },
      T: { n: 3, c: [[1,0],[0,1],[1,1],[2,1]] },
      Z: { n: 3, c: [[0,0],[1,0],[1,1],[2,1]] }
    };
    const COL = { I:"#00f0ff", J:"#a44dff", L:"#ff5f8f", O:"#ffd93b", S:"#7dff6a", T:"#7b5cff", Z:"#ff2fd0" };
    const TYPES = ["I","J","L","O","S","T","Z"];
    const KICKS = [[0,0],[1,0],[-1,0],[2,0],[-2,0],[0,-1]];
    let grid, bag, piece, nxt, score, lines, level, dead, started, acc = 0;
    let rafId = null, alive = false, last = 0;

    function controls() { return "← → move · ↑ rotate · ↓ soft · Space hard drop"; }

    function cells(type, rot) {
      const b = BASE[type];
      let cs = b.c.map(p => [p[0], p[1]]);
      for (let r = 0; r < (rot % 4); r++) cs = cs.map(p => [b.n - 1 - p[1], p[0]]);
      return cs;
    }

    function hits(type, rot, px, py) {
      const cs = cells(type, rot);
      for (let i = 0; i < cs.length; i++) {
        const gx = px + cs[i][0], gy = py + cs[i][1];
        if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
        if (gy >= 0 && grid[gy][gx]) return true;
      }
      return false;
    }

    function fromBag() {
      if (!bag.length) bag = shuffle(TYPES.slice());
      return bag.pop();
    }

    function spawn() {
      const type = nxt || fromBag();
      nxt = fromBag();
      const b = BASE[type];
      piece = { type: type, rot: 0, x: ((COLS - b.n) / 2) | 0, y: 0 };
      if (hits(type, 0, piece.x, 0)) {
        dead = true; started = false;
        HT("Game over! Score " + score + " — press START or RESET.");
      }
    }

    function move(dx) {
      if (dead || !piece) return;
      if (!hits(piece.type, piece.rot, piece.x + dx, piece.y)) piece.x += dx;
    }

    function rotate() {
      if (dead || !piece) return;
      const r = (piece.rot + 1) % 4;
      for (let i = 0; i < KICKS.length; i++) {
        const kx = KICKS[i][0], ky = KICKS[i][1];
        if (!hits(piece.type, r, piece.x + kx, piece.y + ky)) {
          piece.rot = r; piece.x += kx; piece.y += ky; return;
        }
      }
    }

    function lock() {
      const cs = cells(piece.type, piece.rot);
      for (let i = 0; i < cs.length; i++) {
        const gy = piece.y + cs[i][1], gx = piece.x + cs[i][0];
        if (gy >= 0) grid[gy][gx] = piece.type;
      }
      clearLines();
      spawn();
      acc = 0;
    }

    function soft() {
      if (dead || !piece) return;
      if (!hits(piece.type, piece.rot, piece.x, piece.y + 1)) { piece.y++; score++; S(score); }
      else lock();
    }

    function hardDrop() {
      if (dead || !piece) return;
      let d = 0;
      while (!hits(piece.type, piece.rot, piece.x, piece.y + 1)) { piece.y++; d++; }
      if (d) { score += d * 2; S(score); }
      lock();
    }

    function gravity() {
      if (dead || !piece) return;
      if (!hits(piece.type, piece.rot, piece.x, piece.y + 1)) piece.y++;
      else lock();
    }

    function clearLines() {
      let n = 0;
      for (let y = ROWS - 1; y >= 0; y--) {
        let full = true;
        for (let x = 0; x < COLS; x++) if (!grid[y][x]) { full = false; break; }
        if (full) {
          grid.splice(y, 1);
          grid.unshift(new Array(COLS).fill(null));
          n++; y++;
        }
      }
      if (!n) return;
      score += [0, 100, 300, 500, 800][n] * level;
      lines += n;
      level = 1 + Math.floor(lines / 5);
      S(score);
      HT(controls() + "  ·  Level " + level + " · " + lines + " lines");
    }

    function ghostY() {
      let gy = piece.y;
      while (!hits(piece.type, piece.rot, piece.x, gy + 1)) gy++;
      return gy;
    }

    function reset() {
      grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
      bag = []; piece = null; nxt = null;
      score = 0; lines = 0; level = 1; dead = false; started = false; acc = 0;
      spawn();
      S(0);
      HT(controls());
    }

    function start() {
      if (dead) reset();
      started = true;
    }

    function input(d) {
      if (dead) { if (d === "tap" || d === "hard") start(); return; }
      if (!started) started = true;
      if (d === "left") move(-1);
      else if (d === "right") move(1);
      else if (d === "up") rotate();
      else if (d === "down") soft();
      else if (d === "hard" || d === "tap") hardDrop();
    }

    function draw(t) {
      if (!ctx) return;
      clear();
      // well
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(OX, OY, COLS * CELL, ROWS * CELL);
      ctx.strokeStyle = "rgba(120,140,255,0.10)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) {
        ctx.beginPath(); ctx.moveTo(OX + x * CELL + 0.5, OY);
        ctx.lineTo(OX + x * CELL + 0.5, OY + ROWS * CELL); ctx.stroke();
      }
      for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath(); ctx.moveTo(OX, OY + y * CELL + 0.5);
        ctx.lineTo(OX + COLS * CELL, OY + y * CELL + 0.5); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(0,240,255,0.35)";
      ctx.strokeRect(OX - 1.5, OY - 1.5, COLS * CELL + 3, ROWS * CELL + 3);
      // locked cells
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const t2 = grid[y][x];
          if (!t2) continue;
          ctx.fillStyle = COL[t2];
          ctx.fillRect(OX + x * CELL + 1, OY + y * CELL + 1, CELL - 2, CELL - 2);
        }
      }
      // ghost + active piece
      if (piece && !dead) {
        const cs = cells(piece.type, piece.rot);
        const gy = ghostY();
        ctx.strokeStyle = "rgba(0,240,255,0.45)";
        ctx.setLineDash([4, 4]);
        for (let i = 0; i < cs.length; i++) {
          const yy = gy + cs[i][1];
          if (yy >= 0) ctx.strokeRect(OX + (piece.x + cs[i][0]) * CELL + 3, OY + yy * CELL + 3, CELL - 6, CELL - 6);
        }
        ctx.setLineDash([]);
        ctx.fillStyle = COL[piece.type];
        ctx.shadowColor = COL[piece.type];
        ctx.shadowBlur = 12;
        for (let i = 0; i < cs.length; i++) {
          const yy = piece.y + cs[i][1];
          if (yy >= 0) ctx.fillRect(OX + (piece.x + cs[i][0]) * CELL + 1, OY + yy * CELL + 1, CELL - 2, CELL - 2);
        }
        ctx.shadowBlur = 0;
      }
      // HUD (left column)
      ctx.fillStyle = "#9fb4ff";
      ctx.font = "13px Consolas, monospace";
      ctx.fillText("SCORE", 8, 24);
      ctx.fillStyle = "#00f0ff";
      ctx.font = "bold 18px Consolas, monospace";
      ctx.fillText(String(score), 8, 44);
      ctx.fillStyle = "#9fb4ff";
      ctx.font = "13px Consolas, monospace";
      ctx.fillText("LEVEL", 8, 78);
      ctx.fillStyle = "#7dff6a";
      ctx.font = "bold 18px Consolas, monospace";
      ctx.fillText(String(level), 8, 98);
      ctx.fillStyle = "#9fb4ff";
      ctx.font = "13px Consolas, monospace";
      ctx.fillText("LINES", 8, 132);
      ctx.fillStyle = "#ff2fd0";
      ctx.font = "bold 18px Consolas, monospace";
      ctx.fillText(String(lines), 8, 152);
      // next preview (top-right)
      ctx.fillStyle = "#9fb4ff";
      ctx.font = "12px Consolas, monospace";
      ctx.fillText("NEXT", 348, 30);
      if (nxt && BASE[nxt]) {
        const b = BASE[nxt], cs = cells(nxt, 0), PC = 15;
        const bx = 330 + (90 - b.n * PC) / 2, by = 48;
        ctx.fillStyle = COL[nxt];
        ctx.shadowColor = COL[nxt];
        ctx.shadowBlur = 8;
        for (let i = 0; i < cs.length; i++)
          ctx.fillRect(bx + cs[i][0] * PC, by + cs[i][1] * PC, PC - 2, PC - 2);
        ctx.shadowBlur = 0;
      }
      if (dead) overlay(["GAME OVER", "score " + score + " · level " + level, "press START"]);
      else if (!started) overlay(["TETRIS", "press START", controls()]);
    }

    function loop(t) {
      if (!alive) return;
      if (!last) last = t;
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      if (started && !dead && piece) {
        acc += dt;
        const interval = Math.max(0.1, 0.85 * Math.pow(0.8, level - 1));
        while (acc >= interval && !dead) { acc -= interval; gravity(); }
      }
      draw(t);
      rafId = requestAnimationFrame(loop);
    }

    return {
      reset: reset,
      start: start,
      input: input,
      mount() {
        reset();
        bindKeys({ arrowleft:"left", a:"left", arrowright:"right", d:"right",
                   arrowup:"up", w:"up", arrowdown:"down", s:"down", space:"hard" });
        bindSwipe(canvas, input);
        alive = true; last = 0; acc = 0;
        if (ctx) rafId = requestAnimationFrame(loop);
      },
      unmount() {
        alive = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  })();

  // ============================================================ INVADER
  const invader = (() => {
    const COLS = 10, ROWS = 3, DX = 34, DY = 30, AX0 = 38, AY0 = 84, AW = 26, AH = 18;
    const ROW_COL = ["#ff2fd0", "#7b5cff", "#00f0ff"];
    const ROW_PTS = [30, 20, 10];
    const PY = H - 46, PW = 34, PH = 16;
    let grid, count, dir, fx, fy, px, lives, score, wave;
    let shots, eShots, ufo, ufoT, shootT, invT, dead, started;
    let keys, rafId = null, alive = false, last = 0;

    function controls() { return "← → move · SPACE fire · 3 lives"; }

    function reset() {
      grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(true));
      count = ROWS * COLS;
      dir = 1; fx = 0; fy = 0;
      px = W / 2 - PW / 2;
      lives = 3; score = 0; wave = 1;
      shots = []; eShots = [];
      ufo = { on: false, x: 0, d: 1 }; ufoT = 14;
      shootT = 1.3; invT = 0;
      dead = false; started = false;
      keys = { l: false, r: false };
      S(0);
      HT(controls());
    }

    function start() {
      if (dead) reset();
      started = true;
    }

    function input(d) {
      if (!grid) return;
      if (dead) { if (d === "tap") start(); return; }
      if (!started) started = true;
      if (d === "left") px = clamp(px - 18, 6, W - PW - 6);
      else if (d === "right") px = clamp(px + 18, 6, W - PW - 6);
      else if (d === "tap" || d === "up") fire();
    }

    function fire() {
      if (dead || !started || shots.length) return;
      shots.push({ x: px + PW / 2, y: PY - 6, vy: -430 });
    }

    function lose(msg) {
      dead = true; started = false;
      HT(msg + "! Score " + score + " — press START or RESET.");
    }

    function hitPlayer() {
      if (invT > 0) return;
      lives--;
      invT = 1.6;
      eShots = [];
      if (lives <= 0) lose("ALL LIVES LOST");
    }

    function nextWave() {
      wave++;
      grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(true));
      count = ROWS * COLS;
      dir = 1; fx = 0; fy = 0;
      shots = []; eShots = [];
      shootT = 1.2;
      HT(controls() + "  ·  Wave " + wave);
    }

    function step(dt) {
      // player
      let mv = 0;
      if (keys.l) mv -= 1;
      if (keys.r) mv += 1;
      if (mv) px = clamp(px + mv * 250 * dt, 6, W - PW - 6);
      if (invT > 0) invT -= dt;

      // formation march
      let minX = 1e9, maxX = -1e9, lowest = -1e9;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (!grid[r][c]) continue;
          const x = AX0 + c * DX + fx, y = AY0 + r * DY + fy;
          if (x < minX) minX = x;
          if (x + AW > maxX) maxX = x + AW;
          if (y + AH > lowest) lowest = y + AH;
        }
      }
      if (!count) { nextWave(); return; }
      const speed = (24 + (ROWS * COLS - count) * 2.2) * (1 + (wave - 1) * 0.25);
      const adv = dir * speed * dt;
      if (minX + adv < 8 || maxX + adv > W - 8) { dir = -dir; fy += 15; }
      else fx += adv;
      lowest += (minX + adv < 8 || maxX + adv > W - 8) ? 15 : 0;
      if (lowest >= PY - 8) { lose("INVASION"); return; }

      // enemy fire
      shootT -= dt;
      if (shootT <= 0) {
        shootT = Math.max(0.35, 1.5 - wave * 0.12 - (ROWS * COLS - count) * 0.02);
        const cols = [];
        for (let c = 0; c < COLS; c++)
          for (let r = ROWS - 1; r >= 0; r--)
            if (grid[r][c]) { cols.push([r, c]); break; }
        if (cols.length) {
          const a = cols[(Math.random() * cols.length) | 0];
          eShots.push({ x: AX0 + a[1] * DX + AW / 2 + fx, y: AY0 + a[0] * DY + fy + AH, vy: 150 + wave * 12 });
        }
      }

      // player shots
      for (let i = shots.length - 1; i >= 0; i--) {
        const b = shots[i];
        b.y += b.vy * dt;
        if (b.y < 34) { shots.splice(i, 1); continue; }
        let hit = false;
        if (ufo.on && b.x > ufo.x - 16 && b.x < ufo.x + 16 && b.y > 44 && b.y < 60) {
          ufo.on = false; score += 50; S(score); hit = true;
        }
        if (!hit) {
          outer:
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if (!grid[r][c]) continue;
              const x = AX0 + c * DX + fx, y = AY0 + r * DY + fy;
              if (b.x > x && b.x < x + AW && b.y > y && b.y < y + AH) {
                grid[r][c] = false; count--;
                score += ROW_PTS[r]; S(score);
                hit = true;
                break outer;
              }
            }
          }
        }
        if (hit) shots.splice(i, 1);
      }

      // enemy shots
      for (let i = eShots.length - 1; i >= 0; i--) {
        const b = eShots[i];
        b.y += b.vy * dt;
        if (b.y > H) { eShots.splice(i, 1); continue; }
        if (b.y >= PY && b.y <= PY + PH && b.x >= px && b.x <= px + PW) {
          eShots.splice(i, 1);
          hitPlayer();
        }
      }

      // UFO
      if (!ufo.on) {
        ufoT -= dt;
        if (ufoT <= 0) {
          ufo.on = true;
          ufo.d = Math.random() < 0.5 ? 1 : -1;
          ufo.x = ufo.d > 0 ? -40 : W + 40;
          ufoT = 12 + Math.random() * 10;
        }
      } else {
        ufo.x += ufo.d * 95 * dt;
        if (ufo.x < -50 || ufo.x > W + 50) ufo.on = false;
      }
    }

    function draw(t) {
      if (!ctx) return;
      clear();
      // HUD
      ctx.fillStyle = "#00f0ff";
      ctx.font = "bold 15px Consolas, monospace";
      ctx.fillText("SCORE " + score, 10, 20);
      ctx.fillStyle = "#9fb4ff";
      ctx.textAlign = "right";
      ctx.fillText("WAVE " + wave, W - 10, 20);
      ctx.textAlign = "left";
      ctx.fillStyle = "#7dff6a";
      ctx.fillText("LIVES " + "●".repeat(Math.max(0, lives)), 10, 40);

      const bob = (Math.floor(t / 260) % 2) ? 1 : -1;

      // aliens
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (!grid[r][c]) continue;
          const x = AX0 + c * DX + fx, y = AY0 + r * DY + fy;
          ctx.fillStyle = ROW_COL[r];
          ctx.fillRect(x + 4, y, AW - 8, 5);
          ctx.fillRect(x, y + 5, AW, 8);
          ctx.fillStyle = "#070a18";
          ctx.fillRect(x + 7, y + 6, 4, 4);
          ctx.fillRect(x + AW - 11, y + 6, 4, 4);
          ctx.fillStyle = ROW_COL[r];
          ctx.fillRect(x + 3, y + 13 + bob, 5, 4);
          ctx.fillRect(x + AW - 8, y + 13 - bob, 5, 4);
        }
      }

      // UFO
      if (ufo.on) {
        ctx.fillStyle = "#ff2fd0";
        ctx.shadowColor = "#ff2fd0";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.ellipse(ufo.x, 50, 16, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(ufo.x - 7, 44, 14, 5);
        ctx.shadowBlur = 0;
      }

      // player cannon
      if (!(invT > 0 && Math.floor(t / 120) % 2)) {
        ctx.fillStyle = "#7dff6a";
        ctx.shadowColor = "#7dff6a";
        ctx.shadowBlur = 14;
        ctx.fillRect(px, PY + 7, PW, 9);
        ctx.fillRect(px + PW / 2 - 4, PY, 8, 8);
        ctx.shadowBlur = 0;
      }

      // bullets
      ctx.fillStyle = "#00f0ff";
      for (const b of shots) ctx.fillRect(b.x - 1, b.y - 6, 3, 10);
      ctx.fillStyle = "#ffd93b";
      for (const b of eShots) ctx.fillRect(b.x - 1.5, b.y, 3, 9);

      if (dead) overlay(["GAME OVER", "score " + score + " · wave " + wave, "press START"]);
      else if (!started) overlay(["INVADERS", controls(), "press START"]);
    }

    function loop(t) {
      if (!alive) return;
      if (!last) last = t;
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      if (started && !dead) step(dt);
      draw(t);
      rafId = requestAnimationFrame(loop);
    }

    return {
      reset: reset,
      start: start,
      input: input,
      mount() {
        reset();
        on(window, "keydown", e => {
          if (!gamesActive()) return;
          const k = e.key;
          if (k === "ArrowLeft" || k === "a" || k === "A") { keys.l = true; e.preventDefault(); }
          else if (k === "ArrowRight" || k === "d" || k === "D") { keys.r = true; e.preventDefault(); }
          else if (e.code === "Space") { e.preventDefault(); input("tap"); }
        });
        on(window, "keyup", e => {
          const k = e.key;
          if (k === "ArrowLeft" || k === "a" || k === "A") keys.l = false;
          else if (k === "ArrowRight" || k === "d" || k === "D") keys.r = false;
        });
        on(canvas, "mousedown", () => { if (!started && !dead) started = true; else input("tap"); });
        on(canvas, "touchstart", e => { e.preventDefault(); if (!started && !dead) started = true; else input("tap"); }, { passive: false });
        alive = true; last = 0;
        if (ctx) rafId = requestAnimationFrame(loop);
      },
      unmount() {
        alive = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  })();

  // ============================================================ PONG
  const pong = (() => {
    const PW = 14, PH = 76, PX = 26, AX = W - 40, WIN = 5;
    let py, ay, ball, sp, ps, as, serveT, serveDir, over, winner, started;
    let keys, rafId = null, alive = false, last = 0;

    function controls() { return "Mouse / drag / ↑ ↓ to steer. First to 5 wins."; }

    function reset() {
      py = H / 2 - PH / 2;
      ay = H / 2 - PH / 2;
      ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
      sp = 270; ps = 0; as = 0;
      serveT = 1; serveDir = Math.random() < 0.5 ? -1 : 1;
      over = false; winner = ""; started = false;
      keys = { u: false, d: false };
      S(0);
      HT(controls());
    }

    function start() {
      if (over) reset();
      started = true;
    }

    function launch() {
      const a = (Math.random() * 0.9 - 0.45);
      ball.vx = Math.cos(a) * sp * serveDir;
      ball.vy = Math.sin(a) * sp;
    }

    function bounce(top, dirSign) {
      let hit = (ball.y - (top + PH / 2)) / (PH / 2);
      hit = clamp(hit, -1, 1);
      const a = hit * 1.05;
      sp = Math.min(560, sp + 16);
      ball.vx = Math.cos(a) * sp * dirSign;
      ball.vy = Math.sin(a) * sp;
      ball.x = dirSign > 0 ? PX + PW + 9 : AX - 9;
    }

    function point(who) {
      if (who === 0) ps++; else as++;
      S(ps);
      if (ps >= WIN) {
        over = true; winner = "YOU WIN!";
        HT("You win " + ps + "–" + as + "! Press START or RESET.");
      } else if (as >= WIN) {
        over = true; winner = "AI WINS";
        HT("AI wins " + as + "–" + ps + ". Press START or RESET.");
      } else {
        serveT = 1;
        serveDir = who === 0 ? 1 : -1;
        ball.x = W / 2; ball.y = H / 2;
        ball.vx = 0; ball.vy = 0;
      }
    }

    function step(dt) {
      // player paddle (held keys)
      let mv = 0;
      if (keys.u) mv -= 1;
      if (keys.d) mv += 1;
      if (mv) py = clamp(py + mv * 320 * dt, 6, H - PH - 6);
      // AI paddle
      const target = (started && !over && ball.vx > 0) ? ball.y - PH / 2 : H / 2 - PH / 2;
      const diff = target - ay;
      if (Math.abs(diff) > 6) ay = clamp(ay + clamp(diff, -245 * dt, 245 * dt), 6, H - PH - 6);
      else ay = clamp(ay, 6, H - PH - 6);

      if (!started || over) return;

      if (serveT > 0) {
        serveT -= dt;
        ball.x = W / 2; ball.y = H / 2;
        if (serveT <= 0) launch();
        return;
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.y < 10) { ball.y = 10; ball.vy = Math.abs(ball.vy); }
      if (ball.y > H - 10) { ball.y = H - 10; ball.vy = -Math.abs(ball.vy); }

      if (ball.vx < 0 && ball.x - 8 < PX + PW && ball.x > PX - 14 &&
          ball.y > py - 6 && ball.y < py + PH + 6) bounce(py, 1);
      if (ball.vx > 0 && ball.x + 8 > AX && ball.x < AX + PW + 14 &&
          ball.y > ay - 6 && ball.y < ay + PH + 6) bounce(ay, -1);

      if (ball.x < -14) point(1);
      else if (ball.x > W + 14) point(0);
    }

    function aim(clientY) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.height) return;
      const y = (clientY - rect.top) * (H / rect.height);
      py = clamp(y - PH / 2, 6, H - PH - 6);
    }

    function input(d) {
      if (!ball) return;
      if (over) { if (d === "tap") start(); return; }
      if (!started) started = true;
      if (d === "up") py = clamp(py - 30, 6, H - PH - 6);
      else if (d === "down") py = clamp(py + 30, 6, H - PH - 6);
      else if (d === "tap" && serveT > 0) serveT = 0.2;
    }

    function draw() {
      if (!ctx) return;
      clear();
      // centre line
      ctx.fillStyle = "rgba(159,180,255,0.30)";
      for (let y = 8; y < H; y += 26) ctx.fillRect(W / 2 - 2, y, 4, 14);
      // scores
      ctx.textAlign = "center";
      ctx.font = "bold 46px Consolas, monospace";
      ctx.fillStyle = "#00f0ff";
      ctx.fillText(String(ps), W / 2 - 70, 70);
      ctx.fillStyle = "#ff2fd0";
      ctx.fillText(String(as), W / 2 + 70, 70);
      ctx.textAlign = "left";
      // paddles
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 14;
      ctx.fillRect(PX, py, PW, PH);
      ctx.shadowColor = "#ff2fd0";
      ctx.fillRect(AX, ay, PW, PH);
      // ball
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "#fff";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // serve hint
      if (started && !over && serveT > 0) {
        ctx.fillStyle = "#9fb4ff";
        ctx.font = "14px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText("serving…", W / 2, H / 2 + 44);
        ctx.textAlign = "left";
      }
      if (over) overlay([winner, "score " + ps + " – " + as, "press START"]);
      else if (!started) overlay(["PONG", "mouse / ↑ ↓ to move", "press START"]);
    }

    function loop(t) {
      if (!alive) return;
      if (!last) last = t;
      const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
      last = t;
      step(dt);
      draw();
      rafId = requestAnimationFrame(loop);
    }

    return {
      reset: reset,
      start: start,
      input: input,
      mount() {
        reset();
        on(window, "keydown", e => {
          if (!gamesActive()) return;
          const k = e.key;
          if (k === "ArrowUp" || k === "w" || k === "W") { keys.u = true; e.preventDefault(); }
          else if (k === "ArrowDown" || k === "s" || k === "S") { keys.d = true; e.preventDefault(); }
          else if (e.code === "Space") { e.preventDefault(); input("tap"); }
        });
        on(window, "keyup", e => {
          const k = e.key;
          if (k === "ArrowUp" || k === "w" || k === "W") keys.u = false;
          else if (k === "ArrowDown" || k === "s" || k === "S") keys.d = false;
        });
        on(canvas, "mousemove", e => aim(e.clientY));
        on(canvas, "mousedown", () => { if (over) start(); else if (!started) started = true; });
        on(canvas, "touchmove", e => {
          e.preventDefault();
          if (e.touches && e.touches[0]) aim(e.touches[0].clientY);
        }, { passive: false });
        on(canvas, "touchstart", e => {
          if (e.touches && e.touches[0]) aim(e.touches[0].clientY);
          if (over) start(); else if (!started) started = true;
        }, { passive: true });
        alive = true; last = 0;
        if (ctx) rafId = requestAnimationFrame(loop);
      },
      unmount() {
        alive = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  })();

  // ============================================================ MEMORY
  const memory = (() => {
    const EMOJI = ["🎮","🦊","🚀","🌙","🍕","🎸","⚡","🐙"];
    let deck, state, pairs, moves, lock, over, timers = [];

    function clearTimers() { timers.forEach(clearTimeout); timers = []; }

    function reset() {
      clearTimers();
      deck = shuffle(EMOJI.concat(EMOJI));
      state = new Array(16).fill(0);   // 0 hidden, 1 up, 2 matched
      pairs = 0; moves = 0; lock = false; over = false;
      S(0);
      HT("Flip two cards — find all 8 pairs.");
      render();
    }

    function render() {
      if (!dom) return;
      let h = '<div class="g2-wrap"><div class="g2-grid4">';
      for (let i = 0; i < 16; i++) {
        const st = state[i];
        const cls = "g2-card" + (st ? " up" : "") + (st === 2 ? " match" : "");
        h += '<div class="' + cls + '" data-i="' + i + '">' + (st ? deck[i] : "?") + "</div>";
      }
      h += '</div><div class="g2-status">pairs ' + pairs + "/8 · moves " + moves + (lock ? " · …" : "") + "</div>";
      if (over) h += '<div class="g2-over">CLEARED IN ' + moves + " MOVES — press RESET to replay</div>";
      h += "</div>";
      dom.innerHTML = h;
    }

    function pick(i) {
      if (over || lock || state[i] !== 0) return;
      state[i] = 1;
      render();
      const open = [];
      for (let k = 0; k < 16; k++) if (state[k] === 1) open.push(k);
      if (open.length < 2) return;
      moves++;
      const a = open[0], b = open[1];
      if (deck[a] === deck[b]) {
        state[a] = 2; state[b] = 2;
        pairs++;
        S(pairs);
        if (pairs >= 8) {
          over = true;
          HT("Cleared in " + moves + " moves! Press RESET to play again.");
        }
        render();
      } else {
        lock = true;
        render();
        timers.push(setTimeout(() => {
          state[a] = 0; state[b] = 0;
          lock = false;
          render();
        }, 600));
      }
    }

    return {
      reset: reset,
      start() { if (over) reset(); },
      input(d) { if (d === "tap" && over) reset(); },
      mount() {
        injectStyles();
        reset();
        on(dom, "click", e => {
          const t = e.target;
          if (!t || !t.closest) return;
          const el = t.closest("[data-i]");
          if (!el || !dom.contains(el)) return;
          pick(+el.dataset.i);
        });
      },
      unmount() { clearTimers(); }
    };
  })();

  // ============================================================ SIMON
  const simon = (() => {
    let seq, playing, inputIdx, over, started, timers = [];
    let status = "", pads = [], statusEl = null;

    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function rnd() { return (Math.random() * 4) | 0; }
    function setStatus(s) { status = s; if (statusEl) statusEl.textContent = s; }

    function render() {
      if (!dom) return;
      let h = '<div class="g2-wrap"><div class="g2-sgrid">';
      for (let i = 0; i < 4; i++) h += '<div class="g2-pad g2-p' + i + '" data-i="' + i + '"></div>';
      h += '</div><div class="g2-status">' + status + "</div>";
      if (over) h += '<div class="g2-over">GAME OVER — ' + Math.max(0, seq.length - 1) + " ROUNDS — press RESET</div>";
      h += "</div>";
      dom.innerHTML = h;
      pads = [];
      const els = dom.querySelectorAll(".g2-pad");
      for (let i = 0; i < els.length; i++) pads.push(els[i]);
      statusEl = dom.querySelector(".g2-status");
    }

    function playSeq() {
      playing = true;
      inputIdx = 0;
      setStatus("Watch…");
      let i = 0;
      const next = () => {
        if (i >= seq.length) {
          playing = false;
          setStatus("Your turn");
          return;
        }
        const c = seq[i];
        if (pads[c]) pads[c].classList.add("on");
        timers.push(setTimeout(() => {
          if (pads[c]) pads[c].classList.remove("on");
          timers.push(setTimeout(() => { i++; next(); }, 150));
        }, 400));
      };
      next();
    }

    function startRound() {
      seq.push(rnd());
      HT("Round " + seq.length + " — watch the growing sequence.");
      playSeq();
    }

    function gameOver() {
      over = true;
      playing = false;
      const survived = Math.max(0, seq.length - 1);
      S(survived);
      HT("Wrong pad! Survived " + survived + " rounds — press RESET.");
      status = "";
      render();
    }

    function pick(i) {
      if (!started || over || playing) return;
      const pad = pads[i];
      if (pad) {
        pad.classList.add("on");
        timers.push(setTimeout(() => pad.classList.remove("on"), 180));
      }
      if (seq[inputIdx] !== i) { gameOver(); return; }
      inputIdx++;
      if (inputIdx >= seq.length) {
        S(seq.length);
        playing = true;
        setStatus("Nice!");
        timers.push(setTimeout(() => {
          playing = false;
          startRound();
        }, 900));
      }
    }

    function reset() {
      clearTimers();
      seq = [];
      playing = false;
      inputIdx = 0;
      over = false;
      started = false;
      status = "Press START to play";
      S(0);
      HT("Press START — repeat the growing neon sequence.");
      render();
    }

    function start() {
      if (!seq) return;
      if (over) reset();
      if (playing) return;
      started = true;
      if (!seq.length) { seq.push(rnd()); S(0); }
      playSeq();
    }

    return {
      reset: reset,
      start: start,
      input(d) { if (!seq) return; if (d === "tap" && (over || !started)) start(); },
      mount() {
        injectStyles();
        reset();
        on(dom, "click", e => {
          const t = e.target;
          if (!t || !t.closest) return;
          const el = t.closest("[data-i]");
          if (!el || !dom.contains(el)) return;
          pick(+el.dataset.i);
        });
      },
      unmount() { clearTimers(); }
    };
  })();

  // ============================================================ MINES
  const mines = (() => {
    const N = 9, TOTAL = N * N, MINES = 10;
    const NUMC = ["", "#00f0ff", "#7dff6a", "#ff2fd0", "#7b5cff", "#ffd93b", "#00f0ff", "#ffffff", "#9fb4ff"];
    let cells, placed, over, won, flagMode, flags, opened;

    function controls() {
      return "9×9 grid, 10 mines. Reveal every safe cell — use the flag toggle to mark suspects.";
    }

    function neighbours(i) {
      const r = (i / N) | 0, c = i % N, out = [];
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < N && cc >= 0 && cc < N) out.push(rr * N + cc);
        }
      return out;
    }

    function place(first) {
      const banned = new Set([first]);
      const ns = neighbours(first);
      for (let i = 0; i < ns.length; i++) banned.add(ns[i]);
      const free = [];
      for (let i = 0; i < TOTAL; i++) if (!banned.has(i)) free.push(i);
      shuffle(free);
      for (let k = 0; k < MINES && k < free.length; k++) cells[free[k]].m = true;
      for (let i = 0; i < TOTAL; i++) {
        if (cells[i].m) continue;
        const ns2 = neighbours(i);
        let n = 0;
        for (let j = 0; j < ns2.length; j++) if (cells[ns2[j]].m) n++;
        cells[i].n = n;
      }
      placed = true;
    }

    function open(i) {
      const c = cells[i];
      if (c.r || c.f) return;
      if (c.m) { lose(i); return; }
      const stack = [i];
      while (stack.length) {
        const k = stack.pop();
        const cell = cells[k];
        if (cell.r || cell.f || cell.m) continue;
        cell.r = true;
        opened++;
        if (cell.n === 0) {
          const ns = neighbours(k);
          for (let j = 0; j < ns.length; j++) if (!cells[ns[j]].r && !cells[ns[j]].m) stack.push(ns[j]);
        }
      }
      if (opened >= TOTAL - MINES) win();
    }

    function lose(hit) {
      over = true;
      for (let i = 0; i < TOTAL; i++) if (cells[i].m) cells[i].r = true;
      cells[hit].hit = true;
      HT("Boom! Hit a mine — press RESET for a new board.");
    }

    function win() {
      over = true;
      won = true;
      S(100);
      HT("Field cleared! 100 points — press RESET to replay.");
    }

    function cellClick(i) {
      if (over || i < 0 || i >= TOTAL) return;
      const c = cells[i];
      if (flagMode) {
        if (c.r) return;
        if (!c.f && flags >= MINES) return;   // never more flags than mines
        c.f = !c.f;
        flags += c.f ? 1 : -1;
        render();
        return;
      }
      if (c.r || c.f) return;
      if (!placed) place(i);
      open(i);
      render();
    }

    function render() {
      if (!dom) return;
      let h = '<div class="g2-wrap"><div class="g2-bar">' +
        '<button type="button" class="g2-btn g2-flagbtn">🚩 Flag mode: ' + (flagMode ? "ON" : "OFF") + "</button>" +
        "<span>mines " + (MINES - flags) + "</span>" +
        "<span>" + opened + "/" + (TOTAL - MINES) + "</span></div>";
      h += '<div class="g2-mgrid">';
      for (let i = 0; i < TOTAL; i++) {
        const c = cells[i];
        let cls = "g2-cell", style = "", txt = "";
        if (c.r) {
          cls += " open";
          if (c.m) { cls += " mine"; txt = c.hit ? "💥" : "💣"; }
          else if (c.n) { txt = String(c.n); style = ' style="color:' + NUMC[c.n] + '"'; }
        } else if (c.f) {
          cls += " flag";
          txt = "🚩";
        }
        h += '<div class="' + cls + '" data-i="' + i + '"' + style + ">" + txt + "</div>";
      }
      h += "</div>";
      if (over) {
        h += '<div class="g2-over">' + (won ? "CLEARED! +100" : "BOOM! GAME OVER") + " — press RESET</div>";
      }
      h += "</div>";
      dom.innerHTML = h;
    }

    function reset() {
      cells = Array.from({ length: TOTAL }, () => ({ m: false, r: false, f: false, n: 0, hit: false }));
      placed = false;
      over = false;
      won = false;
      flagMode = false;
      flags = 0;
      opened = 0;
      S(0);
      HT(controls());
      render();
    }

    return {
      reset: reset,
      start() { if (over) reset(); },
      input(d) { if (d === "tap" && over) reset(); },
      mount() {
        injectStyles();
        reset();
        on(dom, "click", e => {
          const t = e.target;
          if (!t || !t.closest) return;
          const fb = t.closest(".g2-flagbtn");
          if (fb && dom.contains(fb)) {
            flagMode = !flagMode;
            render();
            return;
          }
          const el = t.closest(".g2-cell");
          if (el && dom.contains(el)) cellClick(+el.dataset.i);
        });
      },
      unmount() {}
    };
  })();

  // ============================================================ registry
  const DOM_GAMES = { memory: true, simon: true, mines: true };

  function teardown() {
    if (current && current.unmount) {
      try { current.unmount(); } catch (e) {}
    }
    cleanups.forEach(fn => { try { fn(); } catch (e) {} });
    cleanups = [];
    current = null;
    if (dom) dom.innerHTML = "";
  }

  window.Games2 = {
    tetris: tetris,
    invader: invader,
    pong: pong,
    memory: memory,
    simon: simon,
    mines: mines,
    mount(name, uiApi) {
      teardown();
      ui = uiApi || null;
      current = this[name] || null;
      if (!current) return null;
      const isDom = !!DOM_GAMES[name];
      if (canvas) canvas.classList.toggle("hidden", isDom);
      if (dom) {
        dom.classList.toggle("hidden", !isDom);
        if (isDom) dom.classList.remove("hidden");
      }
      try { current.mount(); } catch (e) {}
      return current;
    },
    unmount() {
      teardown();
      ui = null;
    }
  };
})();
