// avatars.js — fotos pequenas nos campos de nome, na ordem das ações, na tabela e na linha do tempo (só apresentação).
(function () {
  const map = window.HSR_ICONS || {}, $ = (id) => document.getElementById(id), sim = $("simCard");
  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const src = (name) => { const id = map[norm(name)]; return id ? `icons/${id}.webp` : ""; };
  const SUMMONS = ["songbirds", "netherwing", "littleica", "mem"];
  const initial = (t) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#6b7280"/><text x="32" y="43" font-family="sans-serif" font-size="32" fill="#fff" text-anchor="middle">${t.replace(/[<&>]/g, "")}</text></svg>`);
  const css = document.createElement("style");
  css.textContent = ".av{width:22px;height:22px;border-radius:50%;vertical-align:middle;margin-right:4px}.av.avs{outline:2px dashed var(--btn)}#simCard td:nth-child(2) .av{display:block;margin:0 0 3px}#simCard th:nth-child(2),#simCard td:nth-child(2){width:88px!important;font-size:12px!important}.ordblk .av{margin:0 4px}input.avin{padding-left:36px!important;background-repeat:no-repeat;background-position:6px center;background-size:24px 24px}";
  document.head.append(css);
  function fields() {
    [$("nome"), ...document.querySelectorAll("#al .u input:first-child, #sm .u input:first-child")].forEach((i) => {
      if (!i) return;
      const v = i.value.trim(), url = v ? src(v) || initial(v[0].toUpperCase()) : "";
      i.classList.toggle("avin", !!url); i.style.backgroundImage = url ? `url("${url}")` : "";
    });
  }
  function turns() {
    if (!sim) return;
    sim.querySelectorAll(".ordblk [data-ei], .tlr > span:first-child, td:nth-child(2)").forEach((el) => {
      if (el.querySelector("img.av")) return;
      let name = el.title.split(" · ")[0];
      if (!name) name = el.textContent.replace(/^[^\p{L}]+/u, "").trim();
      const url = src(name); if (!url) return;
      const img = new Image(); img.src = url; img.alt = ""; img.className = SUMMONS.includes(norm(name)) ? "av avs" : "av";
      img.onerror = () => img.remove();
      const num = el.querySelector(":scope > b");
      if (num) num.after(img); else el.prepend(img);
    });
  }
  if (sim) new MutationObserver(turns).observe(sim, { childList: true, subtree: true });
  const later = () => setTimeout(fields);   // presets, importar e carregar preenchem sem evento de digitação
  ["input", "change", "click"].forEach((e) => document.addEventListener(e, later));
  if (window.HSRApp) HSRApp.on("render", fields);
  fields(); turns();
})();
