// layout.js — organização visual da tela (só apresentação; nenhum id do resto do app muda).
// Página única: modo no topo e seções Time · Kits · Regras e análise. O modo “Songbirds” mostra só a calculadora.
// O resultado (#res), os avisos e a simulação (#simCard) ficam sempre visíveis. As seções abertas ficam no localStorage.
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

  // ── Celular: barra fixa Editar | Turnos; e o “← Voltar” rola junto com a página (não cobre as abas) ──
  (function bottomBar() {
    const sim = $("simCard"); if (!sim) return;
    const css = document.createElement("style");
    css.textContent = "body .gx-back{position:absolute}.vbar{display:none}@media(max-width:979px){.vbar{display:flex;gap:6px;position:fixed;z-index:15;left:0;right:0;bottom:0;padding:6px 8px calc(6px + env(safe-area-inset-bottom,0px));background:var(--bg);border-top:1px solid var(--line)}.vbar[hidden]{display:none}.vbar button{flex:1;border:1px solid var(--line);border-radius:9px;padding:10px;font-size:14px;font-weight:600;background:transparent;color:var(--hint)}.vbar button.on{background:var(--btn);border-color:var(--btn);color:var(--btnfg)}body{padding-bottom:calc(64px + env(safe-area-inset-bottom,0px))}#simCard{scroll-margin-top:52px}}";
    document.head.append(css);
    const bar = document.createElement("div"); bar.className = "vbar";
    bar.innerHTML = '<button type="button" data-go="edit">✏️ Editar</button><button type="button" data-go="sim">▶ Turnos</button>';
    document.body.append(bar);
    const [bEdit, bSim] = bar.children; let back = 0;   // back = onde a pessoa estava editando
    const inSim = () => sim.getBoundingClientRect().top < window.innerHeight * 0.5;
    const mark = () => { bar.hidden = sim.offsetParent === null; const on = inSim(); bSim.classList.toggle("on", on); bEdit.classList.toggle("on", !on); };
    bSim.onclick = () => { if (!inSim()) back = window.scrollY; sim.scrollIntoView({ block: "start" }); mark(); };
    bEdit.onclick = () => { if (inSim()) window.scrollTo(0, back); mark(); };
    window.addEventListener("scroll", mark, { passive: true });
    document.addEventListener("change", () => setTimeout(mark));
    if (window.HSRApp) HSRApp.on("render", mark);
    mark();
  })();

  const byH2 = (re) => [...body.children].find((e) => e.classList && e.classList.contains("card") && e.querySelector("h2") && re.test(e.querySelector("h2").textContent));
  // ── Página única com seções que abrem e fecham (o modo fica no topo) ──
  const h1 = body.querySelector("h1"), modo = $("modo"), res = $("res"), birds = $("birdsCard");
  const mcard = modo && modo.closest(".card"); if (!h1 || !mcard || !res) return;
  const G = {
    time: ["👥 Time", [$("presetCard"), byH2(/Personagem foco/), $("simh2"), $("unitsCard")]],
    kits: ["🧩 Kits", [byH2(/Kits/)]],
    analise: ["📊 Regras e análise", [$("rulesCard"), byH2(/SPD necessária/), $("viz")]],
  };
  const css = document.createElement("style");
  css.textContent = ".vsec{margin:0 0 8px}.vsec>summary{cursor:pointer;font-weight:700;font-size:15px;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--card);margin-bottom:8px}.vsec[open]>summary{border-color:var(--btn)}body.m-birds>.card:not(#vmodo):not(#birdsCard),body.m-birds>.vsec,body.m-rin>.vsec,body.m-birds #simCard,body.m-birds #simh2,body:not(.m-birds) #birdsCard{display:none!important}body.m-birds{padding-right:8px}body.m-birds #vmodo .row>div:nth-child(2),body.m-birds #vmodo>label,body.m-birds #tie{display:none}@media(min-width:980px){:root{--pw:max(420px,calc(100vw - 480px))}.tlr>span{width:140px}body.m-rin{padding-right:8px}}";
  document.head.append(css);
  let open = ["time"]; try { const v = JSON.parse(localStorage.getItem("vel_sec")); if (Array.isArray(v)) open = v; } catch (e) {}
  const secs = {};
  Object.keys(G).forEach((k) => {
    const d = document.createElement("details"); d.className = "vsec"; d.id = "vsec_" + k;
    const sm = document.createElement("summary"); sm.textContent = G[k][0];
    d.append(sm, ...G[k][1].filter(Boolean)); d.open = open.includes(k);
    d.addEventListener("toggle", () => { try { localStorage.setItem("vel_sec", JSON.stringify(Object.keys(secs).filter((x) => secs[x].open))); } catch (e) {} });
    secs[k] = d;
  });
  mcard.id = "vmodo"; h1.after(mcard); mcard.after(res, ...Object.values(secs), ...(birds ? [birds] : []));
  const byMode = () => {
    const m = modo.value; body.classList.toggle("m-birds", m === "birds"); body.classList.toggle("m-rin", m === "rin");
    const d = birds && birds.querySelector("details"); if (d && m === "birds") d.open = true;
  };
  modo.addEventListener("change", byMode);
  document.addEventListener("click", () => setTimeout(byMode));   // importar/carregar troca o modo sem evento
  if (window.HSRApp) HSRApp.on("render", byMode);
  byMode();
  const show = (k) => { if (secs[k]) secs[k].open = true; };

  // ── Menos texto fixo (“?”) e salvar/compartilhar num menu só no topo ──
  (function declutter() {
    const css = document.createElement("style");
    css.textContent = ".vq{margin-left:8px;width:26px;height:26px;border-radius:50%;border:1px solid var(--line);background:transparent;color:var(--hint);font-weight:700;cursor:pointer;vertical-align:middle}.vq[aria-expanded=true]{background:var(--btn);border-color:var(--btn);color:var(--btnfg)}.vhide{display:none!important}#vmenu{padding:8px 12px;margin:0 0 8px}#vmenu summary{cursor:pointer;font-weight:600;font-size:13px}#vmenu[open] summary{margin-bottom:8px}";
    document.head.append(css);
    const help = (title, text) => {
      if (!title || !text) return;
      const q = document.createElement("button"); q.type = "button"; q.className = "vq"; q.textContent = "?"; q.setAttribute("aria-label", "Ajuda");
      const set = (open) => { text.classList.toggle("vhide", !open); q.setAttribute("aria-expanded", String(open)); };
      q.onclick = () => set(text.classList.contains("vhide"));
      title.append(q); set(false);
      new MutationObserver(() => set(true)).observe(text, { childList: true, characterData: true, subtree: true });   // aviso novo (ex.: time aplicado) aparece sozinho
    };
    const pc = $("presetCard"), units = $("unitsCard");
    help(pc && pc.querySelector("h2"), $("pr_hint"));
    help($("simh2"), units && units.querySelector(":scope > .hint"));
    const first = $("share"), imp = $("imp"), sv = $("sv");
    if (!first || !imp || !sv) return;
    const menu = document.createElement("details"); menu.id = "vmenu"; menu.className = "card";
    menu.innerHTML = "<summary>💾 Salvar e compartilhar</summary>";
    menu.append(first.parentElement, imp.parentElement, sv.parentElement);
    mcard.after(menu);
    const sync = () => menu.classList.toggle("vhide", !!modo && modo.value === "rin");   // o modo Rin tem os próprios botões
    if (modo) modo.addEventListener("change", sync);
    if (window.HSRApp) HSRApp.on("render", sync);
    sync();
  })();
  window.HSRLayout = { show };
})();
