// layout.js — organização visual da tela (só apresentação; nenhum id do resto do app muda).
// Abas na coluna de entradas: Time (presets, foco, aliados/inimigos) · Kits (kits, cones, buffs) · Análise (modo, SPD necessária, gráficos).
// O resultado (#res), os avisos e a simulação (#simCard) ficam sempre visíveis. A aba escolhida fica no localStorage.
(function () {
  const $ = (id) => document.getElementById(id), body = document.body;
  // ── Time num bloco só + inimigos/invocações recolhidos (só move os elementos; ids e eventos continuam os mesmos) ──
  (function compactTeam() {
    const units = $("unitsCard"), al = $("al"), me = $("meRow"), nome = $("nome"), spd = $("spd"), ini = $("ini"), sm = $("sm"), en = $("in");
    if (!units || !al || !me || !nome || !spd || !ini || !sm || !en) return;
    const el = (tag, cls, html) => { const d = document.createElement(tag); if (cls) d.className = cls; if (html) d.innerHTML = html; return d; };
    document.head.append(el("style", "", "#unitsCard .cols{display:block}.u.foco input:first-child{border-left:3px solid var(--btn)}#unitsCard .chips{margin:0 0 8px}#unitsCard details{border-top:1px solid var(--line);padding:8px 0}#unitsCard summary{cursor:pointer;font-weight:600;font-size:13px}#unitsCard details>div{margin-top:6px}"));
    const col = al.parentElement, enCol = en.parentElement, smLabel = sm.previousElementSibling, focus = nome.closest(".card");
    col.querySelector("label").textContent = "O primeiro é o personagem foco (nome, SPD e avanço de início)";
    nome.setAttribute("aria-label", "Nome do personagem foco"); nome.placeholder = "Foco (você)";
    spd.setAttribute("aria-label", "SPD do personagem foco"); spd.placeholder = "SPD";
    ini.setAttribute("aria-label", "Avanço de início do personagem foco"); ini.placeholder = "avanço de início (vonwacq, gmoj, 40)"; ini.classList.add("x");
    const row = el("div", "u ext foco"); row.append(nome, spd, ini);
    me.parentElement.style.display = "none";
    al.before(row, $("chipsIni"));
    if (focus) focus.remove();
    const box = (title, content, inputs) => {
      const d = el("details"), s = el("summary"), body = el("div"); body.append(content); d.append(s, body);
      const count = () => { const n = inputs().filter((i) => i.value !== "").length; s.textContent = n ? `${title} (${n})` : title; return n; };
      d.addEventListener("input", count); if (count()) d.open = true;
      if (window.HSRApp) HSRApp.on("render", count);
      return d;
    };
    const spds = (root) => () => [...root.querySelectorAll(".u")].map((u) => u.querySelectorAll("input")[1]);
    const enBox = box("👾 Inimigos", enCol, spds(en)), smBox = box("🔹 Invocações", sm, spds(sm));
    enCol.querySelector("label").textContent = "Nome e SPD";
    if (smLabel) { smLabel.textContent = "Nome, SPD (ou % da SPD do dono), dono e após qual ação dele entra"; sm.before(smLabel); }
    units.querySelector(".cols").after(enBox, smBox);
  })();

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
