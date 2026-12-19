/* ============================================================
   NEON ARCADE — tabs, embeds, link handling, background.
   CURRENT_LINK / MIRRORS are rotated automatically by publish.ps1
   whenever a fresh mirror link is created.
   ============================================================ */
(function () {
  "use strict";

  // ---------- mirror links (publish.ps1 rotates these) ----------
  const CURRENT_LINK = "https://OMalley1112.github.io/neon-arcade-ino5w/";
  const MIRRORS = ["https://OMalley1112.github.io/neon-arcade-uzh9k/", ];

  // ------------------------------------------------ background
  const bg = document.getElementById("bgCanvas");
  const bctx = bg.getContext("2d");
  let dots = [];

  function sizeBg() {
    bg.width = innerWidth;
    bg.height = innerHeight;
    const n = Math.min(90, Math.floor(innerWidth / 16));
    dots = Array.from({ length: n }, () => ({
      x: Math.random() * bg.width,
      y: Math.random() * bg.height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1 + Math.random() * 2.2,
      hue: [185, 300, 265][Math.random() * 3 | 0],
      ph: Math.random() * Math.PI * 2
    }));
  }

  function drawBg(t) {
    bctx.clearRect(0, 0, bg.width, bg.height);
    for (const d of dots) {
      d.x += d.vx; d.y += d.vy;
      if (d.x < 0) d.x = bg.width; if (d.x > bg.width) d.x = 0;
      if (d.y < 0) d.y = bg.height; if (d.y > bg.height) d.y = 0;
      const tw = 0.35 + 0.35 * Math.sin(t / 700 + d.ph);
      bctx.fillStyle = `hsla(${d.hue}, 100%, 70%, ${tw})`;
      bctx.shadowColor = `hsla(${d.hue}, 100%, 70%, .9)`;
      bctx.shadowBlur = 8;
      bctx.beginPath();
      bctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      bctx.fill();
    }
    bctx.shadowBlur = 0;
    requestAnimationFrame(drawBg);
  }

  addEventListener("resize", sizeBg);
  sizeBg();
  requestAnimationFrame(drawBg);

  // ------------------------------------------------ ticker loop
  const track = document.getElementById("tickerTrack");
  track.innerHTML += track.innerHTML; // duplicate for seamless -50% scroll

  // ------------------------------------------------ tabs
  const tabBtns = [...document.querySelectorAll(".tab-btn")];

  function showTab(name) {
    tabBtns.forEach(b => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".panel").forEach(p =>
      p.classList.toggle("active", p.id === "panel-" + name));
    if (name === "links") renderLinks();
  }

  tabBtns.forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  document.querySelectorAll("[data-goto]").forEach(b =>
    b.addEventListener("click", () => showTab(b.dataset.goto)));

  // ------------------------------------------------ games
  const scoreEl = document.getElementById("gameScore");
  const howtoEl = document.getElementById("gameHowto");
  const startBtn = document.getElementById("gameStart");
  const resetBtn = document.getElementById("gameReset");
  const chips = [...document.querySelectorAll(".game-chip")];

  const ui = {
    score: n => { scoreEl.textContent = n; },
    howto: s => { howtoEl.textContent = s; }
  };

  let currentGame = "snake";

  function pickGame(name) {
    currentGame = name;
    chips.forEach(c => c.classList.toggle("active", c.dataset.game === name));
    Games.mount(name, ui);
  }

  chips.forEach(c => c.addEventListener("click", () => pickGame(c.dataset.game)));
  startBtn.addEventListener("click", () => Games[currentGame].start());
  resetBtn.addEventListener("click", () => Games[currentGame].reset());

  pickGame("snake");

  // ------------------------------------------------ YouTube
  const ytInput = document.getElementById("ytInput");
  const ytFrame = document.getElementById("ytFrame");
  const ytOpen = document.getElementById("ytOpen");

  function ytId(raw) {
    raw = raw.trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    const m = raw.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function ytPlay() {
    const id = ytId(ytInput.value);
    if (!id) { ytInput.value = ""; ytInput.placeholder = "Hmm — that doesn't look like a YouTube link, try again"; return; }
    ytFrame.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1";
    ytOpen.href = "https://www.youtube.com/watch?v=" + id;
  }

  document.getElementById("ytGo").addEventListener("click", ytPlay);
  ytInput.addEventListener("keydown", e => { if (e.key === "Enter") ytPlay(); });

  // ------------------------------------------------ Spotify
  const spInput = document.getElementById("spInput");
  const spFrame = document.getElementById("spFrame");

  function spEmbed(raw) {
    raw = raw.trim();
    let m = raw.match(/spotify:(track|playlist|album|artist):([A-Za-z0-9]+)/);
    if (m) return "https://open.spotify.com/embed/" + m[1] + "/" + m[2];
    m = raw.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album|artist)\/([A-Za-z0-9]+)/);
    if (m) return "https://open.spotify.com/embed/" + m[1] + "/" + m[2];
    return null;
  }

  function spPlay() {
    const url = spEmbed(spInput.value);
    if (!url) { spInput.value = ""; spInput.placeholder = "Paste an open.spotify.com track/playlist link…"; return; }
    spFrame.src = url;
  }

  document.getElementById("spGo").addEventListener("click", spPlay);
  spInput.addEventListener("keydown", e => { if (e.key === "Enter") spPlay(); });

  // ------------------------------------------------ TikTok
  const ttInput = document.getElementById("ttInput");
  const ttFrame = document.getElementById("ttFrame");
  const ttOpen = document.getElementById("ttOpen");

  function ttEmbed(raw) {
    raw = raw.trim();
    let m = raw.match(/tiktok\.com\/@[^/]+\/video\/(\d{10,})/) ||
            raw.match(/tiktok\.com\/embed\/(?:v2\/)?(\d{10,})/) ||
            raw.match(/^(\d{15,})$/);
    return m ? "https://www.tiktok.com/embed/v2/" + m[1] : null;
  }

  function ttPlay() {
    const raw = ttInput.value.trim();
    if (!raw) return;
    const url = ttEmbed(raw);
    // always keep the open-button pointed at whatever was pasted,
    // so vm.tiktok.com short links still work as a fallback
    ttOpen.href = /^https?:\/\//.test(raw) ? raw : "https://www.tiktok.com";
    if (url) ttFrame.src = url;
    else { ttInput.value = ""; ttInput.placeholder = "Short link — press “Open in new tab” then copy the full URL"; }
  }

  document.getElementById("ttGo").addEventListener("click", ttPlay);
  ttInput.addEventListener("keydown", e => { if (e.key === "Enter") ttPlay(); });

  // ------------------------------------------------ links
  function renderLinks() {
    const here = location.href;
    const shown = CURRENT_LINK || (location.protocol === "http:" || location.protocol === "https:" ? here : "");
    document.getElementById("currentLink").textContent = shown || "local file — publish to get a shareable link";

    const list = document.getElementById("mirrorList");
    const all = MIRRORS.filter(Boolean);
    if (!all.length) {
      list.innerHTML = '<li class="mirror-empty">No mirrors yet — run publish.ps1 to create the first one.</li>';
      return;
    }
    list.innerHTML = all.map(u =>
      `<li><a href="${u}" target="_blank" rel="noopener">${u}</a><button class="btn small" data-copy="${u}">Copy</button></li>`
    ).join("");
    list.querySelectorAll("[data-copy]").forEach(b =>
      b.addEventListener("click", () => copy(b.dataset.copy, b)));
  }

  function copy(text, btn) {
    const done = () => {
      const old = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => { btn.textContent = old; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else fallback();

    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }
  }

  document.getElementById("copyCurrent").addEventListener("click", e => {
    const url = document.getElementById("currentLink").textContent;
    if (url && url !== "local file — publish to get a shareable link") copy(url, e.currentTarget);
  });
})();
