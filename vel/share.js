// vel/share.js — imagem do cenário (setup + linha do tempo + ordem das ações) para compartilhar no Telegram, WhatsApp etc.
// A parte de desenho é pura (roda no Node, ver test/share.test.js): svg(view) devolve { svg, w, h }.
// A parte de tela (open) converte o SVG em PNG num <canvas> e abre um painel com Compartilhar / Baixar / Copiar (ou segurar a imagem).
//
// view = { focus, spd, label, cycle, base, first, isAS, fw, S, sim, inp, color(u), labelOf(e), rules[], stamp? }
//   sim = resultado de HSREngine.simulate · inp = entrada do motor (units, kits, names, memoTarget…)
(function (root) {
const node = typeof module !== "undefined";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cut = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const r1 = (x) => Math.round(x * 10) / 10;
const wrap = (s, n) => { const out = []; let cur = ""; String(s).split(/\s+/).forEach((w) => { if (cur && (cur + " " + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); if (cur) out.push(cur); return out; };
const fitName = (name, w, size) => { let z = size; const per = (q) => q * 0.62; while (z > 12 && String(name).length * per(z) > w) z--; return { t: cut(name, Math.max(4, Math.floor(w / per(z)))), size: z }; };   // largura estimada de fonte em negrito
const FONT = `Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`;
const W = 1080, PAD = 36, MAXORD = 36;
const ROLE = ["Foco", "Aliado", "Inimigo", "Invocação"], DID = { "Baddies! Trouble!": "Ataque", "Lemme! Help You!": "Apoio" };   // o que o memoespírito fez (e.did), em palavra curta

// ── dados do setup ─────────────────────────────────────────────────────────────────────────────
function setupRows(v) {
  const { sim, inp } = v, kitOf = {}; (inp.kits || []).forEach((q) => { kitOf[q.slot] = q.kit; });
  const nm = (slot) => ((sim.units.find((u) => u.slot === Number(slot)) || {}).name) || (inp.names || [])[slot] || "?";
  const rows = (inp.units || []).map((u) => {
    const k = kitOf[u.slot], notes = [];
    if (k) notes.push("kit: " + k.name);
    if (u.S) notes.push(`+${u.S}% no início`);
    if (k && k.startAdv) notes.push(`+${k.startAdv}% início (traço)`);
    if (k && k.techDelay) notes.push(`Técnica: −${k.techDelay}% inimigos`);
    if (u.k === 3 && u.pc && u.own >= 0) notes.push(`${r1(u.pc)}% da SPD de ${nm(u.own)}`);
    if (u.join) notes.push(`entra após a ação ${u.join.n} de ${nm(u.join.a)}`);
    return { u, role: ROLE[u.k] || "", spd: u.spd, notes };
  });
  sim.units.filter((u) => u.k === 3 && u.inst).forEach((u) => rows.push({ u, role: "Memoespírito", spd: u.spd, notes: [`de ${nm(u.inst.slot)}`, "entra por Skill/Ult"] }));   // memoespírito declarado pela mecânica do kit
  return { rows, nm };
}
function settings(v) {
  const { sim, inp } = v, { nm } = setupRows(v), L = [];
  L.push(`${v.label} · ${v.cycle} · AV limite ${v.base}`);
  if (sim.spStart !== undefined) L.push(`SP inicial ${sim.spStart}`);
  if (v.fw && v.fw.length) L.push(`Avanços digitados: ${v.fw.slice(0, 10).map((f) => f + "%").join(", ")}${v.fw.length > 10 ? ", …" : ""}`);
  if (v.S) L.push(`Avanço no início (foco): +${v.S}%`);
  if (inp.tieBreak === "enemyFirst") L.push("Empate de AV: o inimigo age primeiro");
  Object.keys(inp.memoTarget || {}).forEach((o) => L.push(`Apoio do Mem de ${nm(o)}: avança ${nm(inp.memoTarget[o])}`));
  Object.keys(inp.memoGone || {}).forEach((o) => L.push(`Mem de ${nm(o)} some após a ação ${inp.memoGone[o]} dele`));
  Object.keys(inp.skillAdv || {}).forEach((o) => { if (inp.skillAdv[o] !== "" && inp.skillAdv[o] !== undefined) L.push(`Skill de ${nm(o)} avança ${nm(inp.skillAdv[o])}`); });
  const ul = Object.keys(inp.ultList || {}).reduce((a, k) => a + (inp.ultList[k] || []).length, 0); if (ul) L.push(`Ults marcadas fora do turno: ${ul}`);
  const rl = (v.rules || []).filter(Boolean); rl.slice(0, 6).forEach((t) => L.push("Regra: " + t)); if (rl.length > 6) L.push(`… e mais ${rl.length - 6} regra(s)`);
  return L;
}

// ── desenho ────────────────────────────────────────────────────────────────────────────────────
function svg(v) {
  const { sim } = v, ev = sim.ev, acts = ev.filter((e) => !e.mark && !e.x), shown = acts.slice(0, MAXORD), base = Math.max(1, v.base || 1);
  const col = (e) => v.color(sim.units.find((u) => u.k === e.k && u.i === e.i) || e);
  let y = PAD, g = "";
  const T = (x, yy, s, o = {}) => `<text x="${x}" y="${yy}" font-size="${o.size || 18}" fill="${o.fill || "#e5ecff"}"${o.bold ? ' font-weight="700"' : ""}${o.anchor ? ` text-anchor="${o.anchor}"` : ""}>${esc(s)}</text>`;
  const nm2 = (name, w, size, fill) => { const f = fitName(name, w, size); return [f.t, { size: f.size, bold: 1, ...(fill ? { fill } : {}) }]; };
  const panel = (y0, h) => `<rect x="${PAD / 2}" y="${y0}" width="${W - PAD}" height="${h}" rx="14" fill="#16223b" stroke="#24345a"/>`;
  // cabeçalho
  g += T(PAD, y + 30, "HSR · Ordem das ações", { size: 30, bold: 1, fill: "#fff" });
  g += T(W - PAD, y + 30, v.stamp || "", { size: 15, fill: "#7d8fb3", anchor: "end" });
  g += T(PAD, y + 60, `${v.focus} — ${v.spd} SPD`, { size: 20, fill: "#9fb0cf" });
  y += 84;
  // setup
  const { rows } = setupRows(v), st = settings(v), stLines = st.flatMap((s) => wrap(s, 100));
  const h1 = 44 + rows.length * 30 + 16 + stLines.length * 24 + 14;
  g += panel(y, h1) + T(PAD, y + 30, "Setup", { size: 20, bold: 1, fill: "#fff" });
  let yy = y + 62;
  rows.forEach((r) => {
    g += `<circle cx="${PAD + 6}" cy="${yy - 6}" r="7" fill="${v.color(r.u)}"/>` + T(PAD + 22, yy, ...nm2(r.u.name, 235, 18)) + T(PAD + 270, yy, r.role, { size: 15, fill: "#9fb0cf" }) + T(PAD + 385, yy, `${r1(r.spd)} SPD`, { fill: "#fff" }) + T(PAD + 500, yy, cut(r.notes.join(" · "), 72), { size: 14, fill: "#b8c6e6" });
    yy += 30;
  });
  yy += 8; g += `<line x1="${PAD}" x2="${W - PAD}" y1="${yy - 16}" y2="${yy - 16}" stroke="#24345a"/>`;
  stLines.forEach((s) => { g += T(PAD, yy + 6, s, { size: 16, fill: "#c9d6f2" }); yy += 24; });
  y += h1 + 16;
  // linha do tempo
  const X0 = PAD + 190, X1 = W - PAD - 10, X = (av) => X0 + ((X1 - X0) * Math.min(av, base)) / base, RH = 38, n = sim.units.length, h2 = 66 + n * RH + 12;
  g += panel(y, h2) + T(PAD, y + 30, `Linha do tempo · 0 → ${base} AV`, { size: 20, bold: 1, fill: "#fff" });
  const step = base <= 120 ? 20 : base <= 300 ? 50 : base <= 700 ? 100 : 200, top = y + 52, bot = y + 52 + n * RH;
  for (let a = 0; a <= base + 1e-9; a += step) g += `<line x1="${r1(X(a))}" x2="${r1(X(a))}" y1="${top - 4}" y2="${bot}" stroke="#24345a"/>` + T(r1(X(a)), top - 8, String(a), { size: 12, fill: "#7d8fb3", anchor: "middle" });
  if (!v.isAS && v.first) for (let a = v.first; a <= base + 1e-9; a += 100) g += `<line x1="${r1(X(a))}" x2="${r1(X(a))}" y1="${top}" y2="${bot}" stroke="#3b5bdb" stroke-dasharray="4 4" opacity=".7"/>`;
  const ord = new Map(); shown.forEach((e, j) => ord.set(e, j + 1));
  sim.units.forEach((u, i) => {
    const cy = top + i * RH + RH / 2;
    g += `<line x1="${X0}" x2="${X1}" y1="${cy}" y2="${cy}" stroke="#2b3d68"/>` + T(PAD, cy + 5, ...nm2((u.k === 2 ? "Inimigo " : "") + u.name, 178, 16, v.color(u)));
    acts.filter((e) => e.k === u.k && e.i === u.i && e.av <= base + 1e-9).forEach((e) => {
      const o = ord.get(e), x = r1(X(e.av));
      g += o ? `<circle cx="${x}" cy="${cy}" r="11" fill="${v.color(u)}" stroke="#0b1220" stroke-width="2"/>` + T(x, cy + 4, String(o), { size: o > 9 ? 11 : 12, bold: 1, fill: "#fff", anchor: "middle" }) : `<circle cx="${x}" cy="${cy}" r="4" fill="${v.color(u)}"/>`;
    });
  });
  y += h2 + 16;
  // ordem das ações
  const COLS = 3, CW = (W - 2 * PAD) / COLS, RW = 38, rowsN = Math.ceil(shown.length / COLS), h3 = 56 + rowsN * RW + 8;
  g += panel(y, h3) + T(PAD, y + 30, `Ordem das ações${acts.length > MAXORD ? ` · primeiras ${MAXORD} de ${acts.length}` : ""}`, { size: 20, bold: 1, fill: "#fff" });
  shown.forEach((e, j) => {
    const cx = PAD + (j % COLS) * CW, cy = y + 56 + Math.floor(j / COLS) * RW + 14, lab = (v.labelOf(e) || "") + (e.did ? " " + (DID[e.did] || cut(e.did, 9)) : "");
    g += `<circle cx="${cx + 13}" cy="${cy - 5}" r="13" fill="${col(e)}"/>` + T(cx + 13, cy, String(j + 1), { size: 13, bold: 1, fill: "#fff", anchor: "middle" }) + T(cx + 34, cy, ...nm2(e.who, 150, 17)) + (lab ? T(cx + 192, cy, lab, { size: 14, fill: "#ffd166" }) : "") + T(cx + CW - 20, cy, e.av.toFixed(1), { size: 14, fill: "#9fb0cf", anchor: "end" });
  });
  y += h3 + 16;
  // Energia (quem tem kit com Energia)
  if (sim.energyOn) {
    const keys = Object.keys(sim.energyInit), h4 = 50 + keys.length * 28 + 6;
    g += panel(y, h4) + T(PAD, y + 30, "Energia · início → última ação", { size: 20, bold: 1, fill: "#fff" });
    keys.forEach((q, i) => {
      const u = sim.units.find((x) => x.slot === +q); if (!u) return;
      const I = sim.energyInit[q], rs = acts.filter((e) => e.k === u.k && e.i === u.i && e.en !== undefined), last = rs.length ? rs[rs.length - 1].en : I.cur, j = rs.findIndex((e) => e.en >= e.enMax);
      const cy = y + 62 + i * 28, p = (x) => Math.min(1, x / I.max), bx = PAD + 190, bw = 330;
      g += T(PAD, cy, ...nm2(u.name, 178, 16, v.color(u))) + `<rect x="${bx}" y="${cy - 13}" width="${bw}" height="14" rx="7" fill="#0f1a31"/><rect x="${bx}" y="${cy - 13}" width="${r1(bw * p(last))}" height="14" rx="7" fill="${v.color(u)}"/>`
        + T(bx + bw + 14, cy, `${I.cur} → ${last}/${I.max}`, { size: 15, fill: "#c9d6f2" }) + T(bx + bw + 140, cy, I.cur >= I.max ? "Ult pronta desde o início" : j >= 0 ? `Ult pronta após a ${rs[j].n}ª ação (AV ${rs[j].av.toFixed(1)})` : "não enche no período", { size: 14, fill: "#ffd166" });
    });
    y += h4 + 16;
  }
  if (sim.truncated) { g += T(PAD, y + 16, "A simulação parou no limite de segurança: a ordem está incompleta.", { size: 15, fill: "#ff8787" }); y += 30; }
  g += T(PAD, y + 14, "Simulação de ordem de ações · valores calculados, não medidos no jogo", { size: 13, fill: "#5f7197" }); y += 34;
  const H = Math.ceil(y);
  return { w: W, h: H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT).replace(/&#39;/g, "'")}"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#0f1a31"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>${g}</svg>` };
}

// ── tela: SVG → PNG → painel ────────────────────────────────────────────────────────────────────
function png(o, scale) {   // Promise<Blob>; falha (rejeita) onde não há canvas (ex.: jsdom)
  return new Promise((ok, no) => {
    const img = new Image(), c = document.createElement("canvas"), s = Math.min(scale || 2, 16e6 / (o.w * o.h) > 1 ? 2 : Math.sqrt(16e6 / (o.w * o.h)));
    img.onload = () => { try { c.width = Math.round(o.w * s); c.height = Math.round(o.h * s); const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => (b ? ok(b) : no(new Error("toBlob"))), "image/png"); } catch (e) { no(e); } };
    img.onerror = () => no(new Error("svg"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(o.svg);
  });
}
function open(view) {
  const o = svg(view), old = document.getElementById("shareOv"); if (old) old.remove();
  const ov = document.createElement("div"); ov.id = "shareOv";
  ov.style.cssText = "position:fixed;inset:0;z-index:99;background:#000c;display:flex;flex-direction:column;align-items:center;overflow:auto;padding:10px";
  ov.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:8px"><button type="button" class="add" data-a="share">📤 Compartilhar</button><button type="button" class="add" data-a="save">⬇️ Baixar</button><button type="button" class="add" data-a="copy">📋 Copiar</button><button type="button" class="add" data-a="close">✕ Fechar</button></div><div id="shareMsg" style="color:#fff;font-size:13px;margin-bottom:6px;text-align:center">Gerando imagem…</div><img id="shareImg" alt="Ordem das ações" style="max-width:min(100%,720px);height:auto;border-radius:10px;background:#0b1220">`;
  document.body.appendChild(ov);
  const img = ov.querySelector("#shareImg"), msg = ov.querySelector("#shareMsg"); let blob = null;
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(o.svg);   // já mostra o SVG; troca pelo PNG quando ficar pronto
  png(o, 2).then((b) => { blob = b; img.src = URL.createObjectURL(b); msg.textContent = "Pronto. Compartilhe, baixe, copie — ou segure a imagem para salvar."; }, () => { msg.textContent = "Não consegui gerar o PNG neste navegador. Segure a imagem para salvar ou tire um print."; });
  const file = () => new File([blob], "ordem-das-acoes.png", { type: "image/png" });
  ov.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) { if (e.target === ov) ov.remove(); return; }
    const a = b.dataset.a, say = (t) => { msg.textContent = t; };
    if (a === "close") return ov.remove();
    if (!blob) return say("A imagem ainda não está pronta (ou o PNG não é suportado aqui).");
    if (a === "share") { if (navigator.canShare && navigator.canShare({ files: [file()] })) navigator.share({ files: [file()], title: "Ordem das ações" }).catch(() => {}); else say("Este navegador não compartilha arquivos: use Baixar ou Copiar e envie no Telegram."); }
    if (a === "save") { const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = "ordem-das-acoes.png"; document.body.appendChild(l); l.click(); l.remove(); say("Baixando… se nada acontecer, segure a imagem para salvar."); }
    if (a === "copy") { (navigator.clipboard && window.ClipboardItem ? navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]) : Promise.reject()).then(() => say("✅ Imagem copiada: cole no Telegram."), () => say("Não deu para copiar aqui: use Baixar ou segure a imagem.")); }
  });
}
const api = { svg, setupRows, settings, png, open };
if (node) module.exports = api; else root.HSRShare = api;
})(typeof window !== "undefined" ? window : globalThis);
