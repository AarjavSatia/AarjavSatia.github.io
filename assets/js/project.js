/* Paper-style project pages: table-of-contents highlighting and option pickers for cropped figures. */
(function () {
  // ---- Highlight the current section in the table of contents ----
  const toc = document.getElementById("toc");
  if (toc) {
    const links = [...toc.querySelectorAll("a")];
    const sections = links.map((a) => document.getElementById(a.getAttribute("href").slice(1)));
    let current = null, queued = false;
    function update() {
      queued = false;
      const line = window.innerHeight * 0.3;
      let idx = -1;
      sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) idx = i; });
      const a = idx >= 0 ? links[idx] : null;
      if (a === current) return;
      if (current) current.classList.remove("active");
      current = a;
      if (!a) { toc.scrollTo({ left: 0 }); return; }
      a.classList.add("active");
      // keep the active label visible when the list is a horizontal bar
      if (toc.scrollWidth > toc.clientWidth) toc.scrollTo({ left: a.offsetLeft - toc.clientWidth / 2 + a.offsetWidth / 2 });
    }
    window.addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  // ---- Cropped panels of a larger figure ----
  // window.FIGS = { name: { src, fw, xs: [...], ys: [...], w, h } }; elements: <div class="crop" data-fig data-col data-row>.
  function place(el) {
    const f = (window.FIGS || {})[el.dataset.fig];
    if (!f) return;
    const img = el.querySelector("img");
    if (!img.getAttribute("src")) img.src = f.src;
    el.style.setProperty("--fw", f.fw);
    el.style.setProperty("--w", f.w);
    el.style.setProperty("--h", f.h);
    el.style.setProperty("--x", f.xs[+el.dataset.col]);
    el.style.setProperty("--y", f.ys[+el.dataset.row]);
  }
  document.querySelectorAll(".crop[data-fig]").forEach(place);

  // ---- Pickers: buttons with data-row / data-col (crops) or data-src (plain images) inside a [data-group] ----
  document.querySelectorAll("[data-group]").forEach((group) => {
    group.addEventListener("click", (e) => {
      const b = e.target.closest(".picker button");
      if (!b || !group.contains(b)) return;
      b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      if (b.dataset.row !== undefined) group.querySelectorAll(".crop[data-fig]").forEach((c) => { c.dataset.row = b.dataset.row; place(c); });
      if (b.dataset.col !== undefined) group.querySelectorAll(".crop[data-colbind]").forEach((c) => { c.dataset.col = b.dataset.col; place(c); });
      if (b.dataset.src !== undefined) group.querySelectorAll("img[data-bind='" + (b.dataset.bind || "src") + "']").forEach((i) => { i.src = b.dataset.src; });
      if (b.dataset.label) group.querySelectorAll("[data-labelbind]").forEach((t) => { t.textContent = b.dataset.label; });
    });
  });
})();
