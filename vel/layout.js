// layout.js — organização visual da tela (só apresentação; nenhum id do resto do app muda).
// Abas na coluna de entradas: Time (presets, foco, aliados/inimigos) · Kits (kits, cones, buffs) · Análise (modo, SPD necessária, gráficos).
// O resultado (#res), os avisos e a simulação (#simCard) ficam sempre visíveis. A aba escolhida fica no localStorage.
(function () {
  const $ = (id) => document.getElementById(id), body = document.body;
  const byH2 = (re) => [...body.children].find((e) => e.classList && e.classList.contains("card") && e.querySelector("h2") && re.test(e.querySelector("h2").textContent));
  const G = {
    time: [$("presetCard"), byH2(/Personagem foco/), $("simh2"), $("unitsCard")],
    kits: [byH2(/Kits/)],
    analise: [byH2(/Modo \/ ferramenta/), byH2(/Parâmetros/), $("rulesCard"), byH2(/SPD necessária/), $("viz"), $("birdsCard")],
  };
  const NAMES = { time: "👥 Time", kits: "🧩 Kits", analise: "📊 Análise" };
  const h1 = body.querySelector("h1"); if (!h1) return;
  const nav = document.createElement("nav"); nav.className = "vtabs"; nav.setAttribute("role", "tablist"); nav.setAttribute("aria-label", "Seções");
  nav.innerHTML = Object.keys(G).map((k) => `<button type="button" role="tab" id="vtab_${k}" data-t="${k}" aria-controls="vtab_${k}" aria-selected="false">${NAMES[k]}</button>`).join("");
  h1.after(nav);
  let cur = "time"; try { const v = localStorage.getItem("vel_tab"); if (v && G[v]) cur = v; } catch (e) {}
  function show(k) {
    if (!G[k]) return; cur = k;
    Object.keys(G).forEach((t) => G[t].forEach((el) => { if (el) el.classList.toggle("tab-hide", t !== k); }));
    nav.querySelectorAll("button").forEach((b) => { const on = b.dataset.t === k; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; });
    try { localStorage.setItem("vel_tab", k); } catch (e) {}
  }
  nav.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) show(b.dataset.t); });
  nav.addEventListener("keydown", (e) => { const ks = Object.keys(G), i = ks.indexOf(cur); if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const n = ks[(i + (e.key === "ArrowRight" ? 1 : ks.length - 1)) % ks.length]; show(n); $("vtab_" + n).focus(); } });
  show(cur);
  window.HSRLayout = { show, current: () => cur };
})();
