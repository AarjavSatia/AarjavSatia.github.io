/* Shared behaviour: theme toggle, before/after sliders, tabs, lightbox, copy buttons. */
(function () {
  const root = document.documentElement;

  // ---- Theme ----
  function setTheme(t) {
    root.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch (e) { /* private mode */ }
    document.dispatchEvent(new CustomEvent("themechange", { detail: t }));
  }
  document.querySelectorAll("[data-theme-toggle]").forEach((b) => {
    b.addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));
  });

  // ---- Before / after sliders ----
  document.querySelectorAll(".compare").forEach((c) => {
    const r = c.querySelector('input[type="range"]');
    if (!r) return;
    const update = () => c.style.setProperty("--pos", r.value + "%");
    r.addEventListener("input", update);
    update();
  });

  // ---- Tabs (supports nesting) ----
  document.querySelectorAll("[data-tabs]").forEach((t) => {
    const own = (sel) => [...t.querySelectorAll(sel)].filter((el) => el.closest("[data-tabs]") === t);
    const btns = own("[data-tab]");
    const panels = own("[data-panel]");
    function show(id) {
      btns.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === id)));
      panels.forEach((p) => (p.hidden = p.dataset.panel !== id));
      t.dispatchEvent(new CustomEvent("tabchange", { detail: id }));
    }
    btns.forEach((b) => {
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => show(b.dataset.tab));
    });
    const first = btns.find((b) => b.getAttribute("aria-selected") === "true") || btns[0];
    if (first) show(first.dataset.tab);
  });

  // ---- Lightbox ----
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.innerHTML = '<img alt="">';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector("img");
  document.addEventListener("click", (e) => {
    const img = e.target.closest("img.zoom");
    if (img) {
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt;
      lb.classList.add("open");
    } else if (e.target.closest(".lightbox")) {
      lb.classList.remove("open");
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") lb.classList.remove("open"); });

  // ---- Copy buttons ----
  document.querySelectorAll("[data-copy]").forEach((b) => {
    b.addEventListener("click", async () => {
      const target = document.querySelector(b.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        const old = b.textContent;
        b.textContent = "Copied";
        setTimeout(() => (b.textContent = old), 1400);
      } catch (e) { /* clipboard unavailable */ }
    });
  });

  // ---- Animate bars when they scroll into view ----
  const bars = document.querySelectorAll(".bar");
  if ("IntersectionObserver" in window && bars.length) {
    bars.forEach((b) => { b.dataset.v = b.style.getPropertyValue("--v"); b.style.setProperty("--v", "0%"); });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.style.setProperty("--v", en.target.dataset.v); io.unobserve(en.target); }
      });
    }, { threshold: 0.3 });
    bars.forEach((b) => io.observe(b));
  }
})();

/* Deterministic PRNG shared by the in-browser demos. */
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Smooth value noise in [0,1], used for the procedural satellite scene and haze. */
function makeNoise(seed) {
  const rand = mulberry32(seed);
  const N = 256;
  const g = new Float32Array(N * N);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const s = (t) => t * t * (3 - 2 * t);
  function at(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = s(x - xi), yf = s(y - yi);
    const a = g[((yi & 255) << 8) | (xi & 255)], b = g[((yi & 255) << 8) | ((xi + 1) & 255)];
    const c = g[(((yi + 1) & 255) << 8) | (xi & 255)], d = g[(((yi + 1) & 255) << 8) | ((xi + 1) & 255)];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  }
  return function fbm(x, y, oct) {
    let v = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < (oct || 4); o++) { v += amp * at(x * f, y * f); norm += amp; amp *= 0.5; f *= 2; }
    return v / norm;
  };
}

/* Procedural "satellite tile": fields, a river, roads. Returns Float32Array RGB in [0,1]. Illustration only. */
function makeSatelliteScene(size, seed) {
  const n = makeNoise(seed || 7), n2 = makeNoise((seed || 7) + 101);
  const rand = mulberry32((seed || 7) + 9);
  const sites = [];
  for (let i = 0; i < 46; i++) sites.push([rand() * size, rand() * size, rand(), rand()]);
  const out = new Float32Array(size * size * 3);
  const palette = [[0.2, 0.36, 0.16], [0.33, 0.45, 0.2], [0.52, 0.47, 0.28], [0.42, 0.33, 0.22], [0.16, 0.29, 0.14], [0.6, 0.56, 0.36]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let best = 1e9, second = 1e9, bi = 0;
      for (let i = 0; i < sites.length; i++) {
        const dx = x - sites[i][0], dy = y - sites[i][1], d = dx * dx + dy * dy;
        if (d < best) { second = best; best = d; bi = i; } else if (d < second) second = d;
      }
      const p = palette[Math.floor(sites[bi][2] * palette.length)];
      const stripe = 0.5 + 0.5 * Math.sin((x * Math.cos(sites[bi][3] * 3.14) + y * Math.sin(sites[bi][3] * 3.14)) * 0.9);
      const tex = 0.82 + 0.3 * n(x / 9, y / 9, 3) + 0.06 * stripe;
      let r = p[0] * tex, g = p[1] * tex, b = p[2] * tex;
      const edge = Math.sqrt(second) - Math.sqrt(best);
      if (edge < 1.6) { r *= 0.62; g *= 0.62; b *= 0.62; }
      // river
      const cx = size * (0.5 + 0.22 * Math.sin(y / size * 5.2) + 0.1 * (n2(y / 60, 3.1, 2) - 0.5));
      const rw = size * 0.028 * (0.8 + 0.6 * n2(y / 40, 9.7, 2));
      const rd = Math.abs(x - cx);
      if (rd < rw) { const k = 0.75 + 0.3 * n(x / 6, y / 6, 2); r = 0.09 * k; g = 0.2 * k; b = 0.3 * k; }
      else if (rd < rw + 2.5) { r = 0.55; g = 0.5; b = 0.38; }
      // roads
      const road1 = Math.abs(y - (size * 0.3 + 0.18 * x)), road2 = Math.abs(x - (size * 0.78 - 0.1 * y));
      if ((road1 < 1.3 || road2 < 1.3) && rd > rw) { r = 0.72; g = 0.7; b = 0.66; }
      const i = (y * size + x) * 3;
      out[i] = Math.min(1, r); out[i + 1] = Math.min(1, g); out[i + 2] = Math.min(1, b);
    }
  }
  return out;
}

/* Atmospheric scattering model: I = J*t + A*(1-t), t = exp(-beta * d). */
function renderHaze(canvas, scene, size, beta, opts) {
  opts = opts || {};
  const depth = opts.depth, A = opts.A || [0.93, 0.95, 0.98];
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let p = 0; p < size * size; p++) {
    const t = Math.exp(-beta * depth[p]);
    const i = p * 3, o = p * 4;
    if (opts.showT) {
      const v = Math.round(t * 255);
      img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v;
    } else {
      img.data[o] = 255 * (scene[i] * t + A[0] * (1 - t));
      img.data[o + 1] = 255 * (scene[i + 1] * t + A[1] * (1 - t));
      img.data[o + 2] = 255 * (scene[i + 2] * t + A[2] * (1 - t));
    }
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function makeHazeDepth(size, seed) {
  const n = makeNoise(seed || 31);
  const d = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = n(x / (size * 0.42), y / (size * 0.42), 5);
    d[y * size + x] = 0.35 + 1.5 * Math.pow(Math.max(0, v - 0.18) / 0.82, 1.5);
  }
  return d;
}
