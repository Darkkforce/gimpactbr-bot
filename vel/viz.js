// vel/viz.js — gráficos e comparação de cenários.
//   • curva de SP ao longo do AV         • degraus de SPD: quantas ações a unidade faz em cada faixa de SPD
//   • comparação A × B: fixa um cenário e mostra o que muda no atual
// A parte de dados/SVG é pura (roda no Node, ver test/viz.test.js); a parte de tela só se pluga na HSRApp (index.html).
(function (root) {
const node = typeof module !== "undefined";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const r2 = (x) => Math.round(x * 100) / 100, r1 = (x) => Math.round(x * 10) / 10;
const niceStep = (span, want) => { const raw = span / want, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
const acts = (sim, slot) => sim.ev.filter((e) => !e.mark && !e.x && (slot === undefined || e.slot === slot));

// ── curva de SP ────────────────────────────────────────────────────────────────────────────────
// Um ponto por ação de aliado (o SP mostrado é o de depois da ação, já com regras e recuperações). `short` = faltou SP para a Skill.
function spSeries(sim) {
  const pts = [{ av: 0, sp: sim.spStart, who: "início", n: 0 }];
  acts(sim).filter((e) => e.k < 2 && e.sp !== undefined).forEach((e) => pts.push({ av: e.av, sp: e.sp, who: e.who, n: e.n, short: !!e.short }));
  return pts;
}
function svgSP(pts, spMax, base) {
  const W = 340, H = 150, L = 24, R = 8, T = 8, B = 20, xmax = Math.max(1, base || 0, ...pts.map((p) => p.av)), ymax = Math.max(1, spMax);
  const X = (v) => L + ((W - L - R) * v) / xmax, Y = (v) => T + (H - T - B) * (1 - v / ymax);
  let g = "";
  for (let v = 0; v <= ymax; v += ymax > 10 ? 2 : 1) g += `<line x1="${L}" x2="${W - R}" y1="${r1(Y(v))}" y2="${r1(Y(v))}" style="stroke:var(--line,#8884)"/><text x="${L - 4}" y="${r1(Y(v) + 3)}" text-anchor="end" font-size="9" style="fill:var(--hint,#888)">${v}</text>`;
  const st = niceStep(xmax, 6); for (let v = 0; v <= xmax + 1e-9; v += st) g += `<text x="${r1(X(v))}" y="${H - 6}" text-anchor="middle" font-size="9" style="fill:var(--hint,#888)">${r1(v)}</text>`;
  let d = `M${r1(X(pts[0].av))},${r1(Y(pts[0].sp))}`; for (let i = 1; i < pts.length; i++) d += ` H${r1(X(pts[i].av))} V${r1(Y(pts[i].sp))}`;   // degrau: o SP vale até a próxima ação
  d += ` H${r1(X(xmax))}`;
  const dots = pts.slice(1).map((p) => `<circle cx="${r1(X(p.av))}" cy="${r1(Y(p.sp))}" r="${p.short ? 4 : 2.5}" style="fill:${p.short ? "#ef4444" : "var(--btn,#2563eb)"}"><title>${esc(p.who)} · ${p.n}ª ação · AV ${r1(p.av)} · SP ${p.sp}${p.short ? " ⚠ faltou SP" : ""}</title></circle>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Curva de SP ao longo do AV" style="display:block;max-width:560px">${g}<path d="${d}" fill="none" stroke-width="1.8" style="stroke:var(--btn,#2563eb)"/>${dots}</svg>`;
}

// ── degraus de SPD ─────────────────────────────────────────────────────────────────────────────
// Quantas ações a unidade `slot` faz até o AV-base para cada SPD, usando o motor (com todas as regras e kits do cenário).
// Devolve { samples: [{ spd, n }], breaks: [{ spd, from, to }] } — `spd` é a menor SPD (precisão 0,01) com `to` ações.
function stairs(engine, inp, slot, o) {
  o = o || {}; const u = inp.units.find((x) => x.slot === slot); if (!u) return null;
  const cur = u.spd, lo = o.lo != null ? o.lo : Math.max(1, Math.floor(cur * 0.8)), hi = o.hi != null ? o.hi : Math.max(lo + 1, Math.ceil(cur * 1.2)), step = o.step || Math.max(0.25, (hi - lo) / 160);
  const count = (v) => acts(engine.simulate(inp, { spd: { slot, value: v } }), slot).filter((e) => e.av <= inp.base + 1e-9).length;
  const samples = []; for (let v = lo; v < hi - 1e-9; v += step) samples.push({ spd: r2(v), n: count(r2(v)) }); samples.push({ spd: hi, n: count(hi) });
  const breaks = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i]; if (a.n === b.n) continue;
    let l = Math.round(a.spd * 100), h = Math.round(b.spd * 100);
    while (h - l > 1) { const m = (l + h) >> 1; if (count(m / 100) === a.n) l = m; else h = m; }
    breaks.push({ spd: h / 100, from: a.n, to: b.n });
  }
  return { samples, breaks, cur, lo, hi, base: inp.base };
}
function svgStairs(S) {
  const W = 340, H = 150, L = 24, R = 8, T = 10, B = 20, ns = S.samples.map((s) => s.n), ymin = Math.min(...ns), ymax = Math.max(...ns) + 0.5, span = Math.max(1, ymax - ymin + 0.5);
  const X = (v) => L + ((W - L - R) * (v - S.lo)) / (S.hi - S.lo), Y = (v) => T + (H - T - B) * (1 - (v - ymin + 0.5) / span);
  let g = ""; for (let v = Math.ceil(ymin); v <= Math.floor(ymax); v++) g += `<line x1="${L}" x2="${W - R}" y1="${r1(Y(v))}" y2="${r1(Y(v))}" style="stroke:var(--line,#8884)"/><text x="${L - 4}" y="${r1(Y(v) + 3)}" text-anchor="end" font-size="9" style="fill:var(--hint,#888)">${v}</text>`;
  const st = niceStep(S.hi - S.lo, 6); for (let v = Math.ceil(S.lo / st) * st; v <= S.hi + 1e-9; v += st) g += `<text x="${r1(X(v))}" y="${H - 6}" text-anchor="middle" font-size="9" style="fill:var(--hint,#888)">${r1(v)}</text>`;
  let d = `M${r1(X(S.lo))},${r1(Y(S.samples[0].n))}`; S.breaks.forEach((b) => { d += ` H${r1(X(b.spd))} V${r1(Y(b.to))}`; }); d += ` H${r1(X(S.hi))}`;
  const labels = S.breaks.slice(0, 12).map((b, i) => `<text x="${r1(X(b.spd) + 2)}" y="${r1(Y(b.to) - 3 - (i % 2) * 9)}" font-size="8.5" style="fill:var(--fg,#222)">${b.spd.toFixed(2)}</text>`).join("");
  const now = S.cur >= S.lo && S.cur <= S.hi ? `<line x1="${r1(X(S.cur))}" x2="${r1(X(S.cur))}" y1="${T - 4}" y2="${H - B}" stroke-dasharray="3 3" style="stroke:#ef4444"/><text x="${r1(X(S.cur))}" y="${T - 1}" text-anchor="middle" font-size="8.5" style="fill:#ef4444">atual ${r2(S.cur)}</text>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Ações por faixa de SPD" style="display:block;max-width:560px">${g}<path d="${d}" fill="none" stroke-width="1.8" style="stroke:var(--btn,#2563eb)"/>${labels}${now}</svg>`;
}

// ── comparação A × B ───────────────────────────────────────────────────────────────────────────
// summary: resumo compacto de uma simulação (guardável); diffRuns: o que mudou entre dois resumos.
function summary(sim) {
  const rows = acts(sim).map((e) => [e.who, e.n, e.x || 0, r2(e.av), e.sp === undefined ? null : e.sp]), per = {};
  acts(sim).filter((e) => !e.x).forEach((e) => { per[e.who] = (per[e.who] || 0) + 1; });
  return { rows, per, sp: sim.sp, spStart: sim.spStart };
}
function diffRuns(A, B) {
  const names = [...new Set([...Object.keys(A.per), ...Object.keys(B.per)])], perUnit = names.map((who) => ({ who, a: A.per[who] || 0, b: B.per[who] || 0 })).filter((x) => x.a !== x.b);
  let first = null; const n = Math.max(A.rows.length, B.rows.length);
  for (let i = 0; i < n; i++) { const a = A.rows[i], b = B.rows[i]; if (!a || !b || JSON.stringify(a) !== JSON.stringify(b)) { first = { index: i + 1, a: a || null, b: b || null }; break; } }
  const spChanged = A.sp !== B.sp || A.spStart !== B.spStart;
  return { same: !perUnit.length && !first && !spChanged, perUnit, first, sp: { a: A.sp, b: B.sp }, total: { a: A.rows.length, b: B.rows.length } };
}
const rowTxt = (r) => (r ? `${r[0]} ${r[1]}ª${r[2] ? " extra " + r[2] : ""} @ ${r[3]} AV` : "—");
function diffHtml(d) {
  if (d.same) return `<div class="hint">✅ Sem diferenças: mesmas ações, mesmos AV e mesmo SP final.</div>`;
  const li = [];
  d.perUnit.forEach((x) => li.push(`<li><b>${esc(x.who)}</b>: ${x.a} → ${x.b} ações (${x.b > x.a ? "+" : ""}${x.b - x.a})</li>`));
  if (d.sp.a !== d.sp.b) li.push(`<li>SP no fim: ${d.sp.a} → ${d.sp.b}</li>`);
  if (d.first) li.push(`<li>1ª diferença (evento nº ${d.first.index}): <b>A</b> ${esc(rowTxt(d.first.a))} · <b>B</b> ${esc(rowTxt(d.first.b))}</li>`);
  return `<ul style="margin:4px 0 0 18px;padding:0">${li.join("")}</ul>`;
}

const api = { spSeries, svgSP, stairs, svgStairs, summary, diffRuns, diffHtml, niceStep };
if (node) { module.exports = api; return; }
root.HSRViz = api;

// ── tela ───────────────────────────────────────────────────────────────────────────────────────
const App = root.HSRApp, $ = (id) => document.getElementById(id);
if (!App || !root.HSREngine) return;
const card = document.createElement("div"); card.className = "card"; card.id = "viz";
card.innerHTML = `<h2 style="margin-top:0">📈 Gráficos e comparação</h2>
<details id="vz_sp" open><summary class="hint" style="cursor:pointer">Curva de SP</summary><div id="vz_spc"></div></details>
<details id="vz_st" style="margin-top:6px"><summary class="hint" style="cursor:pointer">Degraus de SPD — quantas ações cada SPD dá</summary>
  <div class="hint" style="margin:4px 0">Refaz a simulação variando só a SPD da unidade escolhida (±20%), com as regras e kits do cenário. Os números no gráfico são a menor SPD que alcança cada nova ação. É um cálculo mais pesado: roda só quando você toca no botão.</div>
  <select id="vz_u"></select><div class="row"><button class="add" id="vz_stb" type="button">📊 Calcular degraus</button></div><div class="hint" id="vz_stn" style="display:none"></div><div id="vz_stc"></div></details>
<details id="vz_ab" style="margin-top:6px"><summary class="hint" style="cursor:pointer">Comparar cenários A × B</summary>
  <div class="hint" style="margin:4px 0">Fixe o cenário atual como <b>A</b>, mude o que quiser (SPD, regras, kits…) e veja abaixo o que muda no novo cenário (B).</div>
  <div class="row"><button class="add" id="vz_pin" type="button">📌 Fixar cenário atual como A</button><button class="add" id="vz_back" type="button" style="display:none">↩ Voltar ao A</button></div>
  <div id="vz_abc"></div></details>`;
App.card.after(card);
let last = null, pinned = null, stCache = null;   // stCache: último degrau calculado { sig (cenário + unidade), html }
// Assinatura do cenário: se mudar depois do cálculo, o gráfico fica marcado como desatualizado (nada é recalculado sozinho).
const sigOf = (inp, slot) => JSON.stringify([slot, inp.units, (inp.rules || []).map(({ el, ...x }) => x), inp.base, inp.tieBreak, inp.names, inp.labels, inp.kits, inp.ults, inp.energy, inp.ultList, inp.spdBuffs, inp.ultAdv, inp.skillAdv, inp.memoTarget, inp.memoGone, inp.debuff, inp.defDown, inp.defTurns, inp.nbCfg, inp.stats, inp.enemyLv, inp.debuffAll, inp.zoneCfg, inp.eAtk, inp.sp], (k, v) => (v instanceof Set ? [...v] : v));
const calcStairs = () => {
  if (!last) return; const { inp } = last, slot = Number($("vz_u").value), sig = sigOf(inp, slot), b = $("vz_stb");
  b.disabled = true; b.textContent = "⏳ Calculando…";
  setTimeout(() => {   // deixa a tela pintar o "calculando" antes de ocupar a thread
    const S = stairs(root.HSREngine, inp, slot);
    stCache = { sig, html: S ? svgStairs(S) + `<div class="hint">Base: ${inp.base} AV · ${S.breaks.length ? S.breaks.length + " degrau(s) entre " + S.lo + " e " + S.hi + " SPD" : "nenhuma ação a mais/menos nessa faixa de SPD"}.</div>` : "" };
    b.disabled = false; redraw();
  }, 20);
};
const redraw = () => {
  if (!last) { card.style.display = "none"; return; } card.style.display = "";
  const { inp, sim } = last, spOk = sim.usesSP;
  $("vz_spc").innerHTML = spOk ? svgSP(spSeries(sim), sim.spMax, inp.base) + `<div class="hint">Cada ponto é uma ação de aliado (SP depois dela). Ponto vermelho = faltou SP para a Skill.</div>` : `<div class="hint">Use os rótulos B/S/U nas ações para ver a curva de SP.</div>`;
  const sel = $("vz_u"), cur = sel.value; sel.innerHTML = inp.units.map((u) => `<option value="${u.slot}">${u.k === 2 ? "👾 " : u.k === 3 ? "🔹 " : ""}${esc(u.name)} — ${r2(u.spd)} SPD</option>`).join(""); if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
  if ($("vz_st").open) {
    const fresh = !!stCache && stCache.sig === sigOf(inp, Number(sel.value)), b = $("vz_stb"), n = $("vz_stn"), c = $("vz_stc");
    c.innerHTML = stCache ? stCache.html : ""; c.style.opacity = stCache && !fresh ? "0.45" : "";
    if (!b.disabled) { b.style.display = fresh ? "none" : ""; b.textContent = stCache ? "🔄 Recalcular degraus" : "📊 Calcular degraus"; }
    n.style.display = stCache && !fresh ? "" : "none"; n.textContent = "⚠️ O cenário mudou desde o último cálculo: o gráfico abaixo está desatualizado. Toque em Recalcular.";
  }
  $("vz_back").style.display = pinned ? "" : "none"; $("vz_pin").textContent = pinned ? "📌 Fixar o atual como novo A" : "📌 Fixar cenário atual como A";
  $("vz_abc").innerHTML = pinned ? `<div class="hint" style="margin-top:4px">A fixado às ${pinned.at}. Diferenças do atual (B) em relação ao A:</div>` + diffHtml(diffRuns(pinned.sum, summary(sim))) : "";
};
App.on("render", (ctx) => { last = ctx; redraw(); });
$("vz_st").addEventListener("toggle", redraw); $("vz_u").addEventListener("change", redraw); $("vz_stb").onclick = calcStairs;
$("vz_pin").onclick = () => { if (!last) return; pinned = { snap: JSON.parse(JSON.stringify(App.snap())), sum: summary(last.sim), at: new Date().toLocaleTimeString().slice(0, 5) }; redraw(); };
$("vz_back").onclick = () => { if (pinned) { App.restore(JSON.parse(JSON.stringify(pinned.snap))); App.rerender(); } };
})(typeof window !== "undefined" ? window : globalThis);
