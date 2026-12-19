/* ============================================================
   NEON ARCADE — five self-contained games.
   app.js picks one with Games.mount(name, ui); ui = { score, howto }.
   Every game binds its own input while mounted and cleans up on
   unmount(), so switching games never leaves ghost listeners.
   ============================================================ */
(function () {
  "use strict";

  const W = 420, H = 560;
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const dom = document.getElementById("gameDom");

  let ui = null;          // provided by app.js
  let current = null;     // mounted game object
  let cleanups = [];

  // ---- shared helpers -------------------------------------------------
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  function raf(loop) {
    let id = requestAnimationFrame(loop);
    const cancel = () => cancelAnimationFrame(id);
    // wrap so a game can re-issue raf() each frame and still be cancelled
    cleanups.push(cancel);
    return cancel;
  }

  function centerText(lines) {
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

  function clear() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#070a18";
    ctx.fillRect(0, 0, W, H);
  }

  // swipe detection for touch screens
  function bindSwipe(el, onDir) {
    let x0 = 0, y0 = 0, active = false;
    on(el, "touchstart", e => {
      const t = e.changedTouches[0];
      x0 = t.clientX; y0 = t.clientY; active = true;
    }, { passive: true });
    on(el, "touchend", e => {
      if (!active) return;
      active = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) < 22 && Math.abs(dy) < 22) { onDir("tap"); return; }
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    }, { passive: true });
  }

  // only grab arrow keys / WASD while the games tab is on screen,
  // so scrolling and buttons keep working everywhere else
  function gamesActive() {
    const p = document.getElementById("panel-games");
    return !!p && p.classList.contains("active");
  }

  function bindKeys(map) {
    on(window, "keydown", e => {
      if (!gamesActive()) return;
      const dir = map[e.key.toLowerCase()];
      if (dir) {
        e.preventDefault();
        if (current && current.input) current.input(dir);
      }
    });
  }

  // ============================================================ SNAKE
  const snake = (() => {
    const CELL = 20, COLS = 21, ROWS = 21, OY = 70;
    let body, dir, queued, food, score, dead, started, acc = 0, last = 0, speed;

    function reset() {
      body = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
      dir = { x: 1, y: 0 };
      queued = null;
      score = 0;
      dead = false;
      started = false;
      speed = 0.14;
      placeFood();
      ui.score(0);
      ui.howto("Arrow keys / WASD or swipe. Eat the glowing dots, never bite your own tail.");
    }

    function placeFood() {
      do {
        food = { x: (Math.random() * COLS) | 0, y: (Math.random() * ROWS) | 0 };
      } while (body.some(s => s.x === food.x && s.y === food.y));
    }

    function input(d) {
      if (d === "tap") { start(); return; }
      const map = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
      const nd = map[d];
      if (!nd) return;
      // no 180° flips
      if (dir && nd.x === -dir.x && nd.y === -dir.y) return;
      queued = nd;
      start();
    }

    function start() {
      if (dead) { reset(); started = true; return; }  // START after game over = play again
      if (!started) started = true;
    }

    function step() {
      if (queued) { dir = queued; queued = null; }
      const head = { x: body[0].x + dir.x, y: body[0].y + dir.y };
      if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS ||
          body.some(s => s.x === head.x && s.y === head.y)) {
        dead = true; started = false;
        ui.howto("Game over! Press RESET or START to play again.");
        return;
      }
      body.unshift(head);
      if (head.x === food.x && head.y === food.y) {
        score += 10;
        ui.score(score);
        speed = Math.max(0.06, speed - 0.004);
        placeFood();
      } else {
        body.pop();
      }
    }

    function draw(t) {
      clear();
      // board
      ctx.strokeStyle = "rgba(120,140,255,0.10)";
      for (let i = 0; i <= COLS; i++) {
        ctx.beginPath(); ctx.moveTo(i * CELL, OY); ctx.lineTo(i * CELL, OY + ROWS * CELL); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, OY + i * CELL); ctx.lineTo(COLS * CELL, OY + i * CELL); ctx.stroke();
      }
      // food
      const fx = food.x * CELL + CELL / 2, fy = OY + food.y * CELL + CELL / 2;
      const pulse = 6 + Math.sin(t / 150) * 2.5;
      ctx.fillStyle = "#ff2fd0";
      ctx.shadowColor = "#ff2fd0"; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(fx, fy, pulse, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      // snake
      body.forEach((s, i) => {
        ctx.fillStyle = i === 0 ? "#00f0ff" : `rgba(0,240,255,${Math.max(0.25, 1 - i * 0.035)})`;
        ctx.shadowColor = "#00f0ff"; ctx.shadowBlur = i === 0 ? 14 : 0;
        ctx.fillRect(s.x * CELL + 2, OY + s.y * CELL + 2, CELL - 4, CELL - 4);
      });
      ctx.shadowBlur = 0;

      if (dead) centerText(["GAME OVER", "score " + score, "press RESET"]);
      else if (!started) centerText(["SNAKE", "press START or swipe", "to begin"]);
    }

    function loop(t) {
      if (!last) last = t;
      const dt = (t - last) / 1000; last = t;
      if (started && !dead) {
        acc += dt;
        while (acc >= speed) { acc -= speed; if (!dead) step(); }
      } else acc = 0;
      draw(t);
      rafId = raf(loop);
    }
    let rafId = null;

    return {
      reset,
      start,
      input,
      mount() {
        reset();
        bindKeys({ arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" });
        bindSwipe(canvas, input);
        last = 0; acc = 0;
        rafId = raf(loop);
      },
      unmount() { if (rafId) cancelAnimationFrame(rafId); }
    };
  })();

  // ============================================================ FLAPPY
  const flappy = (() => {
    let bird, pipes, score, dead, started, last = 0, spawnT = 0, rafId = null;
    const GRAV = 1500, JUMP = -430, GAP = 165, PIPE_W = 62, SPEED = 155;

    function reset() {
      bird = { x: 110, y: H / 2, vy: 0 };
      pipes = [];
      score = 0; dead = false; started = false; spawnT = 0;
      ui.score(0);
      ui.howto("Tap, click or press SPACE to flap. Squeeze between the neon pipes.");
    }

    function flap() {
      if (dead) { reset(); }
      if (!started) started = true;
      bird.vy = JUMP;
    }

    function input(d) { if (d === "tap") flap(); }

    function step(dt) {
      bird.vy += GRAV * dt;
      bird.y += bird.vy * dt;
      if (bird.y < 12) { bird.y = 12; bird.vy = 0; }

      spawnT -= dt;
      if (spawnT <= 0) {
        const top = 60 + Math.random() * (H - GAP - 190);
        pipes.push({ x: W + PIPE_W, top: top, gap: GAP, passed: false });
        spawnT = 1.55;
      }

      for (const p of pipes) p.x -= SPEED * dt;
      pipes = pipes.filter(p => p.x > -PIPE_W - 10);

      for (const p of pipes) {
        const inX = bird.x + 14 > p.x && bird.x - 14 < p.x + PIPE_W;
        const inGap = bird.y - 12 > p.top && bird.y + 12 < p.top + p.gap;
        if (inX && !inGap) { dead = true; started = false; ui.howto("Crashed! Press RESET or tap to restart."); }
        if (!p.passed && p.x + PIPE_W < bird.x - 14) {
          p.passed = true; score++; ui.score(score);
        }
      }
      if (bird.y > H - 8) { dead = true; started = false; ui.howto("Hit the ground! Press RESET or tap to restart."); }
    }

    function draw() {
      clear();
      // pipes
      for (const p of pipes) {
        const g = ctx.createLinearGradient(p.x, 0, p.x + PIPE_W, 0);
        g.addColorStop(0, "#7b5cff"); g.addColorStop(1, "#ff2fd0");
        ctx.fillStyle = g;
        ctx.shadowColor = "#7b5cff"; ctx.shadowBlur = 14;
        ctx.fillRect(p.x, 0, PIPE_W, p.top);
        ctx.fillRect(p.x, p.top + p.gap, PIPE_W, H - p.top - p.gap);
        ctx.shadowBlur = 0;
      }
      // bird
      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.rotate(Math.max(-0.5, Math.min(0.9, bird.vy / 700)));
      ctx.fillStyle = "#ffd93b";
      ctx.shadowColor = "#ffd93b"; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#070a18";
      ctx.beginPath(); ctx.arc(6, -3, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff5f8f";
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(23, 3); ctx.lineTo(13, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.shadowBlur = 0;

      if (dead) centerText(["GAME OVER", "score " + score, "tap to restart"]);
      else if (!started) centerText(["FLAPPY", "tap / SPACE to flap"]);
    }

    function loop(t) {
      if (!last) last = t;
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (started && !dead) step(dt);
      draw();
      rafId = raf(loop);
    }

    return {
      reset, start: flap, input,
      mount() {
        reset();
        on(window, "keydown", e => {
          if (e.code === "Space" && gamesActive()) { e.preventDefault(); flap(); }
        });
        on(canvas, "mousedown", () => flap());
        bindSwipe(canvas, d => { if (d === "tap") flap(); });
        last = 0;
        rafId = raf(loop);
      },
      unmount() { if (rafId) cancelAnimationFrame(rafId); }
    };
  })();

  // ============================================================ BREAKOUT
  const breakout = (() => {
    let paddle, ball, bricks, score, lives, dead, won, started, rafId = null, last = 0;
    const COLS = 7, ROWS = 5, BW = 52, BH = 20, PAD_W = 86;

    function reset() {
      paddle = { x: W / 2 - PAD_W / 2, y: H - 34 };
      ball = { x: W / 2, y: H - 60, vx: 190, vy: -260, r: 8 };
      bricks = [];
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          bricks.push({ x: 8 + c * (BW + 6), y: 50 + r * (BH + 8), alive: true, row: r });
      score = 0; lives = 3; dead = false; won = false; started = false;
      ui.score(0);
      ui.howto("Move the mouse / drag to steer the paddle. Clear all the bricks — 3 lives.");
    }

    function aim(x) {
      const rect = canvas.getBoundingClientRect();
      const px = (x - rect.left) * (W / rect.width);
      paddle.x = Math.max(0, Math.min(W - PAD_W, px - PAD_W / 2));
      if (!started && !dead) started = true;
    }

    function step(dt) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
      if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
      if (ball.y < ball.r + 34) { ball.y = ball.r + 34; ball.vy = Math.abs(ball.vy); }

      // paddle
      if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y + ball.r <= paddle.y + 16 &&
          ball.x >= paddle.x - ball.r && ball.x <= paddle.x + PAD_W + ball.r) {
        const hit = (ball.x - (paddle.x + PAD_W / 2)) / (PAD_W / 2);
        const speed = Math.hypot(ball.vx, ball.vy);
        const angle = hit * 1.05;
        ball.vx = Math.sin(angle) * speed;
        ball.vy = -Math.abs(Math.cos(angle) * speed);
        ball.y = paddle.y - ball.r - 1;
      }

      // bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + BW &&
            ball.y + ball.r > b.y && ball.y - ball.r < b.y + BH) {
          b.alive = false;
          score += (ROWS - b.row) * 10;
          ui.score(score);
          const overlapX = Math.min(ball.x + ball.r - b.x, b.x + BW - (ball.x - ball.r));
          const overlapY = Math.min(ball.y + ball.r - b.y, b.y + BH - (ball.y - ball.r));
          if (overlapX < overlapY) ball.vx = -ball.vx; else ball.vy = -ball.vy;
          break;
        }
      }

      if (!bricks.some(b => b.alive)) { won = true; dead = true; started = false; ui.howto("You cleared it! RESET to play again."); }

      if (ball.y > H + 20) {
        lives--;
        if (lives <= 0) { dead = true; started = false; ui.howto("Out of lives! Press RESET."); }
        else { ball.x = W / 2; ball.y = H - 60; ball.vx = 190 * (Math.random() < 0.5 ? -1 : 1); ball.vy = -260; }
      }
    }

    const COLORS = ["#ff2fd0", "#a44dff", "#7b5cff", "#00f0ff", "#7dff6a"];

    function draw() {
      clear();
      // bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = COLORS[b.row];
        ctx.shadowColor = COLORS[b.row]; ctx.shadowBlur = 8;
        ctx.fillRect(b.x, b.y, BW, BH);
      }
      ctx.shadowBlur = 0;
      // paddle
      ctx.fillStyle = "#00f0ff";
      ctx.shadowColor = "#00f0ff"; ctx.shadowBlur = 16;
      ctx.fillRect(paddle.x, paddle.y, PAD_W, 14);
      // ball
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "#fff"; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      // lives
      ctx.fillStyle = "#9fb4ff";
      ctx.font = "14px Consolas, monospace";
      ctx.fillText("lives " + "●".repeat(Math.max(0, lives)), 12, 24);

      if (won) centerText(["YOU WIN!", "score " + score, "RESET to replay"]);
      else if (dead) centerText(["GAME OVER", "score " + score, "press RESET"]);
      else if (!started) centerText(["BREAKOUT", "move mouse / drag", "to launch"]);
    }

    function loop(t) {
      if (!last) last = t;
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (started && !dead) step(dt);
      draw();
      rafId = raf(loop);
    }

    return {
      reset,
      start() { if (dead) reset(); started = true; },
      input() {},
      mount() {
        reset();
        on(canvas, "mousemove", e => aim(e.clientX));
        on(canvas, "touchmove", e => { e.preventDefault(); aim(e.touches[0].clientX); }, { passive: false });
        on(canvas, "mousedown", () => { if (dead) reset(); else started = true; });
        on(canvas, "touchstart", e => { if (dead) reset(); else started = true; }, { passive: true });
        last = 0;
        rafId = raf(loop);
      },
      unmount() { if (rafId) cancelAnimationFrame(rafId); }
    };
  })();

  // ============================================================ 2048
  const g2048 = (() => {
    let grid, score, over, rafId = null;

    function reset() {
      grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
      score = 0; over = false;
      spawn(); spawn();
      ui.score(0);
      ui.howto("Arrow keys or swipe to slide tiles. Merge equal numbers to reach 2048.");
      render();
    }

    function spawn() {
      const free = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!grid[r][c]) free.push([r, c]);
      if (!free.length) return;
      const [r, c] = free[(Math.random() * free.length) | 0];
      grid[r][c] = Math.random() < 0.9 ? 2 : 4;
    }

    function slide(row) {
      const a = row.filter(v => v);
      const out = [];
      for (let i = 0; i < a.length; i++) {
        if (a[i] === a[i + 1]) { out.push(a[i] * 2); score += a[i] * 2; i++; }
        else out.push(a[i]);
      }
      while (out.length < 4) out.push(0);
      return out;
    }

    function move(dir) {
      if (over) return;
      const before = JSON.stringify(grid);
      const rows = grid.slice();
      if (dir === "left") grid = rows.map(r => slide(r));
      if (dir === "right") grid = rows.map(r => slide(r.slice().reverse()).reverse());
      if (dir === "up") grid = rows[0].map((_, c) => slide(rows.map(r => r[c])));
      if (dir === "down") grid = rows[0].map((_, c) => slide(rows.map(r => r[c]).reverse()).reverse());
      if (JSON.stringify(grid) === before) return;
      ui.score(score);
      spawn();
      if (!movesLeft()) { over = true; ui.howto("No moves left! Score " + score + " — press RESET."); }
      render();
    }

    function movesLeft() {
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        if (!grid[r][c]) return true;
        if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
        if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      }
      return false;
    }

    function tileClass(v) {
      if (v <= 0) return "tile";
      if (v >= 512) return "tile big";
      return "tile n" + v;
    }

    function render() {
      let html = '<div class="grid2048">';
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++) {
          const v = grid[r][c];
          html += `<div class="${tileClass(v)}">${v || ""}</div>`;
        }
      html += "</div>";
      if (over) html += `<div class="ttt-status" style="margin-top:14px">GAME OVER — score ${score} — press RESET</div>`;
      dom.innerHTML = html;
    }

    function input(d) {
      const map = { left: "left", right: "right", up: "up", down: "down" };
      if (map[d]) move(map[d]);
      else if (d === "tap" && over) reset();
    }

    return {
      reset,
      start() { /* always live */ },
      input,
      mount() {
        reset();
        bindKeys({ arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "up", w: "up", arrowdown: "down", s: "down" });
        bindSwipe(dom, input);
      },
      unmount() { if (rafId) cancelAnimationFrame(rafId); }
    };
  })();

  // ============================================================ TIC-TAC-TOE
  const ttt = (() => {
    let cells, turn, done, rafId = null;
    const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

    function reset() {
      cells = Array(9).fill("");
      turn = "X"; done = false;
      ui.score(0);
      ui.howto("You are X (cyan). Tap a square — the AI plays O (pink). First to get 3 in a row wins.");
      render();
    }

    function winner() {
      for (const [a, b, c] of LINES)
        if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return { p: cells[a], line: [a, b, c] };
      return cells.every(v => v) ? { p: "draw", line: [] } : null;
    }

    function bestMove(sym) {
      // win if possible, block if needed, else centre > corner > side
      const free = cells.map((v, i) => v ? -1 : i).filter(i => i >= 0);
      const tryLine = s => {
        for (const [a, b, c] of LINES) {
          const line = [a, b, c];
          const mine = line.filter(i => cells[i] === s).length;
          const empty = line.filter(i => !cells[i]).length;
          if (mine === 2 && empty === 1) return line.find(i => !cells[i]);
        }
        return -1;
      };
      let m = tryLine(sym); if (m >= 0) return m;
      m = tryLine(sym === "X" ? "O" : "X"); if (m >= 0) return m;
      if (!cells[4]) return 4;
      const corners = [0, 2, 6, 8].filter(i => !cells[i]);
      if (corners.length) return corners[(Math.random() * corners.length) | 0];
      return free.length ? free[(Math.random() * free.length) | 0] : -1;
    }

    function play(i) {
      if (done || cells[i]) return;
      cells[i] = "X";
      let w = winner();
      if (w) return finish(w);
      const m = bestMove("O");
      if (m >= 0) cells[m] = "O";
      w = winner();
      if (w) finish(w);
      else render();
    }

    function finish(w) {
      done = true;
      if (w.p === "X") { ui.score(3); ui.howto("You win! 🎉 Press RESET for a rematch."); }
      else if (w.p === "O") { ui.score(0); ui.howto("AI wins! Press RESET for a rematch."); }
      else { ui.score(1); ui.howto("Draw! Press RESET for a rematch."); }
      render(w.line);
    }

    function render(winLine) {
      let html = '<div class="ttt-grid">';
      for (let i = 0; i < 9; i++) {
        const v = cells[i];
        const cls = "ttt-cell" + (v === "X" ? " x" : v === "O" ? " o" : "") + (winLine && winLine.includes(i) ? " win" : "");
        html += `<div class="${cls}" data-i="${i}">${v}</div>`;
      }
      html += "</div>";
      html += `<div class="ttt-status">${done ? "" : "your move — you are X"}</div>`;
      dom.innerHTML = html;
      dom.querySelectorAll(".ttt-cell").forEach(el =>
        el.addEventListener("click", () => play(+el.dataset.i)));
    }

    return {
      reset,
      start() {},
      input(d) { if (d === "tap" && done) reset(); },
      mount() { reset(); },
      unmount() { if (rafId) cancelAnimationFrame(rafId); }
    };
  })();

  // ============================================================ registry
  window.Games = {
    snake, flappy, breakout, g2048, ttt,
    // tear down whatever this registry has running (app.js calls this
    // before handing the canvas to the other registry)
    unmount() {
      if (current && current.unmount) current.unmount();
      cleanups.forEach(fn => { try { fn(); } catch (e) {} });
      cleanups = [];
      current = null;
    },
    mount(name, uiApi) {
      this.unmount();
      ui = uiApi;
      current = this[name];
      const isDom = name === "g2048" || name === "ttt";
      canvas.classList.toggle("hidden", isDom);
      dom.classList.toggle("hidden", !isDom);
      if (isDom) dom.classList.remove("hidden");
      current.mount();
      return current;
    }
  };
})();
