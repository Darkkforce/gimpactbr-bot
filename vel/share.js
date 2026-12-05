// vel/share.js — imagem do cenário (setup + linha do tempo + ordem das ações) para compartilhar no Telegram, WhatsApp etc.
// A parte de desenho é pura (roda no Node, ver test/share.test.js): svg(view) devolve { svg, w, h }.
// A parte de tela (open) converte o SVG em PNG num <canvas> e abre um painel com Compartilhar / Baixar / Copiar (ou segurar a imagem).
//
// view = { focus, spd, label, cycle, base, first, isAS, fw, S, sim, inp, color(u), labelOf(e), rules[], res?, stamp? }
//   sim = resultado de HSREngine.simulate · inp = entrada do motor (units, kits, names, memoTarget…)
//   res = { big, ideal?, rows: [{ label, value, cur? }] }  resultado “ações garantidas / SPD necessária” (a tela monta; sem ele a seção some)
// svg(view, opts): opts = seções ligadas { res, sum, sp, det, ev, en } (todas ligadas se omitido). Setup, linha do tempo e ordem das ações sempre aparecem.
(function (root) {
const node = typeof module !== "undefined";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cut = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const r1 = (x) => Math.round(x * 10) / 10;
const wrap = (s, n) => { const out = []; let cur = ""; String(s).split(/\s+/).forEach((w) => { if (cur && (cur + " " + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); if (cur) out.push(cur); return out; };
const fitName = (name, w, size) => { let z = size; const per = (q) => q * 0.62; while (z > 12 && String(name).length * per(z) > w) z--; return { t: cut(name, Math.max(4, Math.floor(w / per(z)))), size: z }; };   // largura estimada de fonte em negrito
const FONT = `Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`;
const W = 1080, PAD = 36, MAXORD = 36;
const SECS = [["res", "Resultado"], ["sum", "Resumo"], ["sp", "Curva de SP"], ["det", "Detalhes das ações"], ["ev", "Avisos"], ["en", "Energia"]], DEFSECS = { res: 1, sum: 1, sp: 1, det: 1, ev: 1, en: 1 };
const MAXDET = 30, MAXEV = 24;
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

function actLabel(e, lab) {   // nome da ação por extenso (a tela usa B / S / S★ / S×2 / Ult, com “+Ult” quando há Ult marcada)
  const ul = /\+Ult$/.test(lab || ""), b = (lab || "").replace(/\+Ult$/, "");
  const n = e.did ? e.did : e.enh ? e.enhName || "Skill aprimorada" : b === "B" ? "Básico" : b === "S" ? "Skill" : /^S×\d$/.test(b) ? `Skill ×${b[2]}` : b === "Ult" ? "Ult" : "—";
  return n === "—" && ul ? "Ult marcada" : n + (ul ? " + Ult marcada" : "");
}
function extras(e) {
  const a = [];
  if (e.chg !== undefined) a.push(`Charge ${e.chg}%`); if (e.epic) a.push(`Epic ${e.epic}`); if (e.gem !== undefined) a.push(`Gem ${e.gem}`);
  if (e.buffs && e.buffs.length) a.push("buffs: " + e.buffs.slice(0, 2).map((b) => `${b.n}${b.l ? ` (${b.l})` : ""}`).join(", ") + (e.buffs.length > 2 ? ` +${e.buffs.length - 2}` : ""));
  if (e.tie) a.push("empate de AV"); if (e.short) a.push("sem SP para a Skill"); if (e.ushort) a.push("Ult sem Energia");
  return a.join(" · ");
}
function stats(v) {   // números do resumo: ações por unidade e SP
  const { sim } = v, acts = sim.ev.filter((e) => !e.mark && !e.x), per = sim.units.map((u) => { const a = acts.filter((e) => e.k === u.k && e.i === u.i); return { u, n: a.length, first: a[0] && a[0].av, last: a.length ? a[a.length - 1].av : undefined }; });
  const pts = [sim.spStart, ...acts.filter((e) => e.k < 2 && e.sp !== undefined).map((e) => e.sp)].filter((x) => x !== undefined);
  return { per, sp: pts.length ? { start: sim.spStart, min: Math.min(...pts), max: Math.max(...pts), end: pts[pts.length - 1], lim: sim.spMax } : null, short: acts.filter((e) => e.short).length, ties: acts.filter((e) => e.tie).length, groups: [acts.filter((e) => e.k < 2).length, acts.filter((e) => e.k === 2).length, acts.filter((e) => e.k === 3).length] };
}

// ── desenho ────────────────────────────────────────────────────────────────────────────────────
function svg(v, o0) {
  const O = { ...DEFSECS, ...(o0 || {}) }, { sim } = v, ev = sim.ev, acts = ev.filter((e) => !e.mark && !e.x), shown = acts.slice(0, MAXORD), base = Math.max(1, v.base || 1);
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
  // resultado: ações garantidas / SPD necessária (a tela monta v.res)
  if (O.res && v.res && v.res.rows && v.res.rows.length) {
    const R = v.res, C2 = 5, CW2 = (W - 2 * PAD) / C2, rn = Math.ceil(R.rows.length / C2), q0 = y + 66 + (R.ideal ? 34 : 10) + 14, hh = q0 - y + rn * 32 + 8;
    g += panel(y, hh) + T(PAD, y + 30, "Resultado", { size: 20, bold: 1, fill: "#fff" }) + T(PAD, y + 68, R.big, { size: 24, bold: 1, fill: "#ffd166" }) + (R.ideal ? T(PAD, y + 98, R.ideal, { size: 15, fill: "#9fb0cf" }) : "");
    R.rows.forEach((r, j) => { const cx = PAD + (j % C2) * CW2, cy = q0 + Math.floor(j / C2) * 32 + 14; if (r.cur) g += `<rect x="${r1(cx - 8)}" y="${cy - 19}" width="${r1(CW2 - 10)}" height="28" rx="8" fill="#2b4fa8"/>`; g += T(cx, cy, r.label, { size: 14, fill: r.cur ? "#fff" : "#9fb0cf" }) + T(cx + CW2 - 24, cy, r.value, { size: 14, bold: 1, fill: "#fff", anchor: "end" }); });
    y += hh + 16;
  }
  // resumo: ações por unidade e SP
  if (O.sum) {
    const S = stats(v), L = [], X1s = [PAD, PAD + 330, PAD + 450, PAD + 570, PAD + 720], iSpd = (u) => { const q = (v.inp.units || []).find((x) => x.slot === u.slot); return q ? q.spd : u.spd; };
    if (S.sp) L.push(`SP: início ${S.sp.start} · mínimo ${S.sp.min} · máximo ${S.sp.max} (limite ${S.sp.lim}) · final ${S.sp.end}`);
    L.push(`Ações até o AV limite — aliados: ${S.groups[0]} · inimigos: ${S.groups[1]}${S.groups[2] ? ` · invocações/memoespíritos: ${S.groups[2]}` : ""}`);
    if (S.short) L.push(`Skills sem SP: ${S.short}`); if (S.ties) L.push(`Empates de AV resolvidos pela regra de empate: ${S.ties}`);
    const hh = 50 + 26 + S.per.length * 26 + 14 + L.length * 24 + 8;
    g += panel(y, hh) + T(PAD, y + 30, "Resumo", { size: 20, bold: 1, fill: "#fff" });
    ["Unidade", "SPD", "Ações", "1ª ação (AV)", "Última ação (AV)"].forEach((t, i) => { g += T(X1s[i] + (i ? 0 : 22), y + 58, t, { size: 13, fill: "#7d8fb3" }); });
    S.per.forEach((r, i) => { const cy = y + 84 + i * 26; g += `<circle cx="${PAD + 6}" cy="${cy - 5}" r="6" fill="${v.color(r.u)}"/>` + T(PAD + 22, cy, ...nm2((r.u.k === 2 ? "Inimigo " : "") + r.u.name, 290, 16)) + T(X1s[1], cy, String(r1(iSpd(r.u))), { size: 16 }) + T(X1s[2], cy, String(r.n), { size: 16, bold: 1 }) + T(X1s[3], cy, r.first === undefined ? "—" : r.first.toFixed(1), { size: 16 }) + T(X1s[4], cy, r.last === undefined ? "—" : r.last.toFixed(1), { size: 16 }); });
    let ly = y + 84 + S.per.length * 26; g += `<line x1="${PAD}" x2="${W - PAD}" y1="${ly - 12}" y2="${ly - 12}" stroke="#24345a"/>`;
    L.forEach((t) => { g += T(PAD, ly + 8, t, { size: 15, fill: "#c9d6f2" }); ly += 24; });
    y += hh + 16;
  }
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
  // curva de SP
  const pts = [{ av: 0, sp: sim.spStart }, ...acts.filter((e) => e.k < 2 && e.sp !== undefined).map((e) => ({ av: e.av, sp: e.sp, u: sim.units.find((u) => u.k === e.k && u.i === e.i), short: !!e.short }))].filter((q) => q.sp !== undefined);
  if (O.sp && pts.length > 1) {
    const CH = 150, h5 = 56 + CH + 52, x0 = PAD + 40, x1 = W - PAD - 10, ymax = Math.max(1, sim.spMax || 5), top5 = y + 52, bot5 = top5 + CH, XX = (a) => x0 + ((x1 - x0) * Math.min(a, base)) / base, YY = (q) => bot5 - (CH * q) / ymax;
    g += panel(y, h5) + T(PAD, y + 30, "Curva de SP", { size: 20, bold: 1, fill: "#fff" });
    for (let q = 0; q <= ymax; q += ymax > 10 ? 2 : 1) g += `<line x1="${x0}" x2="${x1}" y1="${r1(YY(q))}" y2="${r1(YY(q))}" stroke="#24345a"/>` + T(x0 - 8, r1(YY(q)) + 4, String(q), { size: 12, fill: "#7d8fb3", anchor: "end" });
    for (let a = 0; a <= base + 1e-9; a += step) g += T(r1(XX(a)), bot5 + 18, String(a), { size: 12, fill: "#7d8fb3", anchor: "middle" });
    let d = `M${r1(XX(0))} ${r1(YY(pts[0].sp))}`; pts.slice(1).forEach((q) => { d += ` H${r1(XX(q.av))} V${r1(YY(q.sp))}`; }); d += ` H${r1(XX(base))}`;
    g += `<path d="${d}" fill="none" stroke="#6ea8ff" stroke-width="2.5"/>`;
    pts.slice(1).forEach((q) => { g += `<circle cx="${r1(XX(q.av))}" cy="${r1(YY(q.sp))}" r="${q.short ? 6 : 5}" fill="${q.short ? "#ff4d4d" : q.u ? v.color(q.u) : "#6ea8ff"}" stroke="#0b1220" stroke-width="1.5"/>`; });
    g += T(PAD, bot5 + 42, "Cada ponto é uma ação de aliado (SP depois dela). Vermelho = faltou SP para a Skill.", { size: 13, fill: "#7d8fb3" });
    y += h5 + 16;
  }
  // detalhes das ações
  if (O.det && acts.length) {
    const rd = acts.slice(0, MAXDET), xs = [PAD, PAD + 40, PAD + 112, PAD + 310, PAD + 520, PAD + 592, PAD + 690], h6 = 50 + 30 + rd.length * 28 + 10;
    g += panel(y, h6) + T(PAD, y + 30, `Detalhes das ações${acts.length > MAXDET ? ` · primeiras ${MAXDET} de ${acts.length}` : ""}`, { size: 20, bold: 1, fill: "#fff" });
    ["#", "AV", "Unidade", "Ação", "SP", "Energia", "Extras"].forEach((t, i) => { g += T(xs[i] + (i === 0 ? 0 : 0), y + 58, t, { size: 13, fill: "#7d8fb3" }); });
    rd.forEach((e, j) => {
      const cy = y + 88 + j * 28, lab = actLabel(e, v.labelOf(e) || ""), ex = extras(e);
      if (j % 2 === 0) g += `<rect x="${PAD / 2 + 6}" y="${cy - 19}" width="${W - PAD - 12}" height="28" rx="6" fill="#1b2a4a" opacity=".7"/>`;
      g += `<circle cx="${PAD + 10}" cy="${cy - 5}" r="10" fill="${col(e)}"/>` + T(PAD + 10, cy - 1, String(j + 1), { size: 11, bold: 1, fill: "#fff", anchor: "middle" }) + T(xs[1], cy, e.av.toFixed(1), { size: 15, fill: "#c9d6f2" }) + T(xs[2], cy, ...nm2(e.who, 185, 15)) + T(xs[3], cy, cut(lab, 26), { size: 15, fill: lab === "—" ? "#5f7197" : "#ffd166" }) + (e.sp !== undefined ? T(xs[4], cy, "SP " + e.sp, { size: 15, fill: e.short ? "#ff8787" : "#c9d6f2" }) : "") + (e.en !== undefined ? T(xs[5], cy, `${e.en}/${e.enMax}`, { size: 15, fill: e.en >= e.enMax ? "#ffd166" : "#c9d6f2" }) : "") + (ex ? T(xs[6], cy, cut(ex, 54), { size: 13, fill: "#b8c6e6" }) : "");
    });
    y += h6 + 16;
  }
  // avisos da simulação (marcas: invocações, buffs, Ult disponível, avanços…)
  if (O.ev) {
    const ms = sim.ev.filter((e) => e.mark && e.text);
    if (ms.length) {
      const sm = ms.slice(0, MAXEV), h7 = 50 + sm.length * 24 + (ms.length > MAXEV ? 24 : 0) + 8;
      g += panel(y, h7) + T(PAD, y + 30, `Avisos da simulação${ms.length > MAXEV ? ` · primeiros ${MAXEV} de ${ms.length}` : ""}`, { size: 20, bold: 1, fill: "#fff" });
      sm.forEach((m, j) => { const cy = y + 60 + j * 24; g += T(PAD, cy, `AV ${m.av.toFixed(1)}`, { size: 14, fill: "#7d8fb3" }) + T(PAD + 90, cy, cut(m.text.replace(/^↳\s*/, ""), 118), { size: 14, fill: "#c9d6f2" }); });
      y += h7 + 16;
    }
  }
  // Energia (quem tem kit com Energia)
  if (O.en && sim.energyOn) {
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
const KEY = "hsrShareSecs";
const loadSecs = () => { try { return { ...DEFSECS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { return { ...DEFSECS }; } };
function open(view) {
  const old = document.getElementById("shareOv"); if (old) old.remove();
  let O = loadSecs(), blob = null, seq = 0;
  const ov = document.createElement("div"); ov.id = "shareOv";
  ov.style.cssText = "position:fixed;inset:0;z-index:99;background:#000c;display:flex;flex-direction:column;align-items:center;overflow:auto;padding:10px";
  ov.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-bottom:8px"><button type="button" class="add" data-a="share">📤 Compartilhar</button><button type="button" class="add" data-a="save">⬇️ Baixar</button><button type="button" class="add" data-a="copy">📋 Copiar</button><button type="button" class="add" data-a="close">✕ Fechar</button></div>`
    + `<div id="shareSecs" style="display:flex;gap:4px 12px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;color:#fff;font-size:13px">${SECS.map(([k, t]) => `<label style="white-space:nowrap;cursor:pointer"><input type="checkbox" data-s="${k}"${O[k] ? " checked" : ""}> ${t}</label>`).join("")}</div>`
    + `<div id="shareMsg" style="color:#fff;font-size:13px;margin-bottom:6px;text-align:center">Gerando imagem…</div><img id="shareImg" alt="Ordem das ações" style="max-width:min(100%,720px);height:auto;border-radius:10px;background:#0b1220">`;
  document.body.appendChild(ov);
  const img = ov.querySelector("#shareImg"), msg = ov.querySelector("#shareMsg");
  const draw = () => {   // refaz a imagem com as seções marcadas
    const o = svg(view, O), me = ++seq; blob = null; msg.textContent = "Gerando imagem…";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(o.svg);   // já mostra o SVG; troca pelo PNG quando ficar pronto
    png(o, 2).then((b) => { if (me !== seq) return; blob = b; img.src = URL.createObjectURL(b); msg.textContent = "Pronto. Compartilhe, baixe, copie — ou segure a imagem para salvar."; }, () => { if (me === seq) msg.textContent = "Não consegui gerar o PNG neste navegador. Segure a imagem para salvar ou tire um print."; });
  };
  draw();
  const file = () => new File([blob], "ordem-das-acoes.png", { type: "image/png" });
  ov.addEventListener("change", (e) => { const c = e.target.closest("input[data-s]"); if (!c) return; O = { ...O, [c.dataset.s]: c.checked ? 1 : 0 }; try { localStorage.setItem(KEY, JSON.stringify(O)); } catch (x) {} draw(); });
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
const api = { svg, setupRows, settings, stats, actLabel, extras, png, open, SECS };
if (node) module.exports = api; else root.HSRShare = api;
})(typeof window !== "undefined" ? window : globalThis);
