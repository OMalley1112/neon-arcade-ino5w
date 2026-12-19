/* ============================================================
   NEON ARCADE — tabs, settings, search, feed, games, links.
   CURRENT_LINK / MIRRORS are rotated automatically by publish.ps1
   whenever a fresh mirror link is created.
   ============================================================ */
(function () {
  "use strict";

  // ---------- mirror links (publish.ps1 rotates these) ----------
  const CURRENT_LINK = "https://OMalley1112.github.io/neon-arcade-yczbv/";
  const MIRRORS = ["https://OMalley1112.github.io/neon-arcade-uzh9k/", "https://OMalley1112.github.io/neon-arcade-ino5w/"];

  const $ = id => document.getElementById(id);

  // ============================================================
  // 1. SETTINGS — sound / light / wallpaper (saved locally)
  // ============================================================
  const DEFAULTS = { vol: 70, bri: 100, wall: "neon", custom: "" };
  let settings = Object.assign({}, DEFAULTS);

  try {
    const saved = JSON.parse(localStorage.getItem("na_settings") || "null");
    if (saved && typeof saved === "object") settings = Object.assign(settings, saved);
  } catch (e) {}

  function saveSettings() {
    try { localStorage.setItem("na_settings", JSON.stringify(settings)); } catch (e) {}
  }

  function applySettings() {
    $("volOut").textContent = settings.vol;
    $("briOut").textContent = settings.bri;
    $("setVolume").value = settings.vol;
    $("setBrightness").value = settings.bri;
    $("dimmer").style.opacity = ((100 - settings.bri) / 100 * 0.7).toFixed(3);

    document.body.classList.remove("wall-neon", "wall-black", "wall-purple", "wall-ocean", "wall-matrix", "wall-sunset", "wall-custom");
    if (settings.wall === "custom" && settings.custom) {
      document.body.classList.add("wall-custom");
      document.body.style.backgroundImage = `url(${settings.custom})`;
    } else {
      document.body.style.backgroundImage = "";
      if (settings.wall !== "neon") document.body.classList.add("wall-" + settings.wall);
    }

    document.querySelectorAll(".wall-swatch").forEach(b =>
      b.classList.toggle("active", b.dataset.wall === settings.wall));
  }

  // --- tiny WebAudio blips for clicks ---
  let actx = null;
  function beep(freq, dur) {
    if (!settings.vol) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = "square";
      o.frequency.value = freq || 700;
      const peak = Math.max(0.0002, (settings.vol / 100) * 0.05);
      g.gain.value = peak;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime;
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.05));
      o.start(t); o.stop(t + (dur || 0.05) + 0.02);
    } catch (e) {}
  }

  document.addEventListener("click", e => {
    if (e.target.closest(".btn, .tab-btn, .game-chip, .rail-btn, .wall-swatch, .yt-card"))
      beep(660 + Math.random() * 180, 0.045);
  });

  $("setVolume").addEventListener("input", e => {
    settings.vol = +e.target.value;
    $("volOut").textContent = settings.vol;
    saveSettings();
  });
  $("setBeep").addEventListener("click", () => beep(880, 0.14));

  $("setBrightness").addEventListener("input", e => {
    settings.bri = +e.target.value;
    $("briOut").textContent = settings.bri;
    $("dimmer").style.opacity = ((100 - settings.bri) / 100 * 0.7).toFixed(3);
    saveSettings();
  });

  $("wallGrid").addEventListener("click", e => {
    const b = e.target.closest(".wall-swatch");
    if (!b) return;
    settings.wall = b.dataset.wall;
    if (settings.wall !== "custom") settings.custom = settings.custom; // keep upload for later
    saveSettings();
    applySettings();
  });

  $("setWallFile").addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          // downscale so it fits browser storage
          const maxW = 1280;
          const scale = Math.min(1, maxW / img.width);
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          settings.custom = c.toDataURL("image/jpeg", 0.72);
          settings.wall = "custom";
          saveSettings();
          applySettings();
        } catch (err) {
          alert("That image is too big to save — try a smaller one.");
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });

  // ============================================================
  // 2. BACKGROUND PARTICLES
  // ============================================================
  const bg = $("bgCanvas");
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

  // ============================================================
  // 3. TICKER + TABS
  // ============================================================
  const track = $("tickerTrack");
  track.innerHTML += track.innerHTML;

  const tabBtns = [...document.querySelectorAll(".tab-btn")];

  function showTab(name) {
    const prev = document.querySelector(".tab-btn.active");
    const prevName = prev ? prev.dataset.tab : null;

    tabBtns.forEach(b => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".panel").forEach(p =>
      p.classList.toggle("active", p.id === "panel-" + name));

    onLeaveTab(prevName);
    onEnterTab(name);

    if (name === "links") renderLinks();
  }

  tabBtns.forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  document.querySelectorAll("[data-goto]").forEach(b =>
    b.addEventListener("click", () => showTab(b.dataset.goto)));

  // stop audio when leaving media tabs (like closing the app)
  let ytPlaying = "aqz-KE-bpKQ";   // the default video counts too
  let spSrc = null;

  function onLeaveTab(name) {
    if (name === "youtube" && ytPlaying) {
      $("ytFrame").src = "about:blank";
    }
    if (name === "spotify") {
      const s = $("spFrame").src;
      if (s && s.indexOf("about:") !== 0) {
        spSrc = s;
        $("spFrame").src = "about:blank";
      }
    }
    if (name === "tiktok") pauseFeed();
  }

  function onEnterTab(name) {
    if (name === "youtube" && ytPlaying) {
      $("ytFrame").src = ytEmbed(ytPlaying, false);
    }
    if (name === "spotify" && spSrc) {
      $("spFrame").src = spSrc;
    }
    if (name === "tiktok") resumeFeed();
  }

  // ============================================================
  // 4. GAMES — dual registry (games.js + games2.js)
  // ============================================================
  const scoreEl = $("gameScore");
  const howtoEl = $("gameHowto");
  const startBtn = $("gameStart");
  const resetBtn = $("gameReset");
  const chips = [...document.querySelectorAll(".game-chip")];

  const ui = {
    score: n => { scoreEl.textContent = n; },
    howto: s => { howtoEl.textContent = s; }
  };

  let currentGame = "snake";

  function getGame(name) {
    if (window.Games && window.Games[name] && window.Games[name].mount) return { reg: window.Games, key: name };
    if (window.Games2 && window.Games2[name] && window.Games2[name].mount) return { reg: window.Games2, key: name };
    return null;
  }

  function mountGame(name) {
    // always tear down BOTH registries first — never two loops on one canvas
    try { if (window.Games && Games.unmount) Games.unmount(); } catch (e) {}
    try { if (window.Games2 && Games2.unmount) Games2.unmount(); } catch (e) {}

    const found = getGame(name);
    if (!found) { ui.howto("That game is still loading — try again in a second."); return; }
    found.reg.mount(found.key, ui);
  }

  function pickGame(name) {
    currentGame = name;
    chips.forEach(c => c.classList.toggle("active", c.dataset.game === name));
    mountGame(name);
  }

  chips.forEach(c => c.addEventListener("click", () => pickGame(c.dataset.game)));
  startBtn.addEventListener("click", () => {
    const g = getGame(currentGame);
    if (g) g.reg[g.key].start();
  });
  resetBtn.addEventListener("click", () => {
    const g = getGame(currentGame);
    if (g) g.reg[g.key].reset();
  });

  pickGame("snake");

  // ============================================================
  // 5. YOUTUBE — in-site search + big player
  // ============================================================
  const ytInput = $("ytInput");
  const ytFrame = $("ytFrame");
  const ytTitle = $("ytTitle");
  const ytOpen = $("ytOpen");
  const ytResults = $("ytResults");
  const ytFallback = $("ytFallback");

  function ytEmbed(id, autoplay) {
    return "https://www.youtube-nocookie.com/embed/" + id + "?rel=0" + (autoplay ? "&autoplay=1" : "");
  }

  function ytPlay(id, title, scroll) {
    ytPlaying = id;
    ytFrame.src = ytEmbed(id, true);
    ytTitle.textContent = title || "Now playing";
    ytOpen.href = "https://www.youtube.com/watch?v=" + id;
    if (scroll) document.querySelector(".player-shell").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function ytId(raw) {
    raw = (raw || "").trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    const m = raw.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  // Both backends below are CORS-open (verified: Access-Control-Allow-Origin: *)
  const YT_BACKENDS = [
    {
      url: q => "https://invidious.f5.si/api/v1/search?q=" + encodeURIComponent(q),
      map: d => (Array.isArray(d) ? d : [])
        .filter(v => v.type === "video" && v.videoId)
        .map(v => ({ id: v.videoId, title: v.title, author: v.author || "" }))
    },
    {
      url: q => "https://pipedapi.ducks.party/search?q=" + encodeURIComponent(q) + "&filter=videos",
      map: d => (d && d.items ? d.items : [])
        .filter(v => v.url && v.url.indexOf("v=") > -1)
        .map(v => ({ id: v.url.split("v=")[1].split("&")[0], title: v.title, author: v.uploaderName || "" }))
    }
  ];

  async function ytSearch(q) {
    for (const b of YT_BACKENDS) {
      try {
        const r = await fetch(b.url(q), { headers: { Accept: "application/json" } });
        if (!r.ok) continue;
        const out = b.map(await r.json());
        if (out.length) return out;
      } catch (e) { /* try next backend */ }
    }
    return null;
  }

  function ytRender(results) {
    ytResults.innerHTML = results.map(v =>
      `<div class="yt-card" data-id="${v.id}" data-title="${v.title.replace(/"/g, "&quot;")}">
         <img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy">
         <div class="yt-meta">
           <div class="yt-t">${v.title.replace(/</g, "&lt;")}</div>
           <div class="yt-a">${(v.author || "").replace(/</g, "&lt;")}</div>
         </div>
       </div>`).join("");
    ytResults.querySelectorAll(".yt-card").forEach(c =>
      c.addEventListener("click", () => ytPlay(c.dataset.id, c.dataset.title, true)));
  }

  async function ytGo() {
    const raw = ytInput.value.trim();
    if (!raw) return;
    const direct = ytId(raw);
    if (direct) {
      ytResults.innerHTML = "";
      ytFallback.innerHTML = "";
      ytPlay(direct, "Now playing", true);
      return;
    }
    ytResults.innerHTML = "";
    ytFallback.textContent = "Searching…";
    const results = await ytSearch(raw);
    if (results) {
      ytFallback.textContent = results.length + " results — click one to watch:";
      ytRender(results);
    } else {
      ytFallback.innerHTML =
        "Search is unreachable from this network right now. " +
        '<a href="https://www.youtube.com/results?search_query=' + encodeURIComponent(raw) +
        '" target="_blank" rel="noopener">Open the search on YouTube &#8599;</a> ' +
        "— then paste the video link here to watch it in the site.";
    }
  }

  $("ytGo").addEventListener("click", ytGo);
  ytInput.addEventListener("keydown", e => { if (e.key === "Enter") ytGo(); });

  // ============================================================
  // 6. SPOTIFY — search opens a tab (their policy blocks embeds), player is in-site
  // ============================================================
  const spInput = $("spInput");
  const spPaste = $("spPaste");
  const spFrame = $("spFrame");

  function spPlay() {
    const raw = spPaste.value.trim();
    let m = raw.match(/spotify:(track|playlist|album|artist):([A-Za-z0-9]+)/) ||
            raw.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album|artist)\/([A-Za-z0-9]+)/);
    if (!m) {
      spPaste.value = "";
      spPaste.placeholder = "Paste an open.spotify.com track/playlist link…";
      return;
    }
    const url = "https://open.spotify.com/embed/" + m[1] + "/" + m[2];
    spFrame.src = url;
    spSrc = url;
  }

  $("spSearch").addEventListener("click", () => {
    const q = spInput.value.trim();
    if (!q) { spInput.focus(); return; }
    window.open("https://open.spotify.com/search/" + encodeURIComponent(q), "_blank", "noopener");
    spPaste.placeholder = "Paste the link from the Spotify tab you just opened…";
    spPaste.focus();
  });
  spInput.addEventListener("keydown", e => { if (e.key === "Enter") $("spSearch").click(); });
  $("spGo").addEventListener("click", spPlay);
  spPaste.addEventListener("keydown", e => { if (e.key === "Enter") spPlay(); });

  // ============================================================
  // 7. TIKTOK — For-You feed with snap scrolling + lazy embeds
  // ============================================================
  const ttFeed = $("ttFeed");
  const SEED = [
    "https://www.tiktok.com/@tsw_unblocker1/video/7718853955261959438",
    "https://www.tiktok.com/@shadow.proxy/video/7718985782324694285",
    "https://www.tiktok.com/@stellitesite/video/7717442348619205919"
  ];

  let feedItems = [];

  function ttParse(raw) {
    raw = (raw || "").trim();
    let m = raw.match(/tiktok\.com\/@([^/]+)\/video\/(\d{10,})/) ||
            raw.match(/tiktok\.com\/embed\/(?:v2\/)?(\d{10,})/);
    if (m) {
      if (m.length === 3) return { user: m[1], id: m[2], url: "https://www.tiktok.com/@" + m[1] + "/video/" + m[2] };
      return { user: "tiktok", id: m[1], url: "https://www.tiktok.com/embed/v2/" + m[1] };
    }
    if (/^\d{15,}$/.test(raw)) return { user: "tiktok", id: raw, url: "https://www.tiktok.com/embed/v2/" + raw };
    return null;
  }

  function loadFeed() {
    try {
      const saved = JSON.parse(localStorage.getItem("na_feed") || "null");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (e) {}
    return SEED.map(ttParse).filter(Boolean);
  }

  function saveFeed() {
    try { localStorage.setItem("na_feed", JSON.stringify(feedItems)); } catch (e) {}
  }

  const feedObserver = ("IntersectionObserver" in window)
    ? new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          const frame = en.target.querySelector("iframe[data-src]");
          if (frame && !frame.src) frame.src = frame.dataset.src;
        });
      }, { root: ttFeed, rootMargin: "500px" })
    : null;

  function feedCard(item) {
    const el = document.createElement("div");
    el.className = "feed-card";
    el.innerHTML =
      `<div class="feed-embed"><iframe data-src="https://www.tiktok.com/embed/v2/${item.id}" ` +
      `title="TikTok video" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe></div>` +
      `<div class="feed-rail">
         <button class="rail-btn" data-act="open" title="Open in new tab">&#8599;<span>OPEN</span></button>
         <button class="rail-btn" data-act="copy" title="Copy link">&#128279;<span>COPY</span></button>
         <button class="rail-btn" data-act="remove" title="Remove from feed">&#128465;<span>REMOVE</span></button>
       </div>` +
      `<div class="feed-caption">@${item.user}</div>`;

    el.querySelector('[data-act="open"]').addEventListener("click", () => window.open(item.url, "_blank", "noopener"));
    el.querySelector('[data-act="copy"]').addEventListener("click", e => copyText(item.url, e.currentTarget));
    el.querySelector('[data-act="remove"]').addEventListener("click", () => {
      feedItems = feedItems.filter(x => x.id !== item.id);
      saveFeed();
      el.remove();
    });

    if (feedObserver) feedObserver.observe(el);
    else { const f = el.querySelector("iframe"); f.src = f.dataset.src; }
    return el;
  }

  function renderFeed() {
    ttFeed.innerHTML = "";
    feedItems.forEach(it => ttFeed.appendChild(feedCard(it)));
  }

  function pauseFeed() {
    ttFeed.querySelectorAll("iframe[src]").forEach(f => {
      f.dataset.wasLoaded = "1";
      f.src = "about:blank";
    });
  }

  function resumeFeed() {
    ttFeed.querySelectorAll('iframe[data-was-loaded]').forEach(f => {
      delete f.dataset.wasLoaded;
      f.src = f.dataset.src;
    });
  }

  $("ttAddBtn").addEventListener("click", () => {
    const raw = $("ttAdd").value.trim();
    if (!raw) return;
    const parsed = ttParse(raw);
    if (!parsed) {
      if (/vm\.tiktok\.com|vt\.tiktok\.com/.test(raw)) {
        window.open(raw, "_blank", "noopener");
        alert("Short link opened in a new tab — copy the full link from the address bar, paste it here, and Add again.");
      } else {
        alert("That doesn't look like a TikTok video link.");
      }
      return;
    }
    if (feedItems.some(x => x.id === parsed.id)) { alert("Already in your feed!"); return; }
    feedItems.push(parsed);
    saveFeed();
    ttFeed.appendChild(feedCard(parsed));
    $("ttAdd").value = "";
    ttFeed.scrollTo({ top: ttFeed.scrollHeight, behavior: "smooth" });
  });
  $("ttAdd").addEventListener("keydown", e => { if (e.key === "Enter") $("ttAddBtn").click(); });

  $("ttSearchBtn").addEventListener("click", () => {
    const q = $("ttSearchQ").value.trim();
    if (!q) { $("ttSearchQ").focus(); return; }
    window.open("https://www.tiktok.com/search?q=" + encodeURIComponent(q), "_blank", "noopener");
  });
  $("ttSearchQ").addEventListener("keydown", e => { if (e.key === "Enter") $("ttSearchBtn").click(); });

  feedItems = loadFeed();
  renderFeed();

  // ============================================================
  // 8. LINKS
  // ============================================================
  function copyText(text, btn) {
    const done = () => {
      if (!btn) return;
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

  function renderLinks() {
    const here = location.href;
    const shown = CURRENT_LINK || (/^https?:$/.test(location.protocol) ? here : "");
    $("currentLink").textContent = shown || "local file — publish to get a shareable link";

    const list = $("mirrorList");
    const all = MIRRORS.filter(Boolean);
    if (!all.length) {
      list.innerHTML = '<li class="mirror-empty">No mirrors yet — run publish.ps1 to create the first one.</li>';
      return;
    }
    list.innerHTML = all.map(u =>
      `<li><a href="${u}" target="_blank" rel="noopener">${u}</a><button class="btn small" data-copy="${u}">Copy</button></li>`
    ).join("");
    list.querySelectorAll("[data-copy]").forEach(b =>
      b.addEventListener("click", () => copyText(b.dataset.copy, b)));
  }

  $("copyCurrent").addEventListener("click", e => {
    const url = $("currentLink").textContent;
    if (url && url.indexOf("local file") !== 0) copyText(url, e.currentTarget);
  });

  // ============================================================
  applySettings();
})();
