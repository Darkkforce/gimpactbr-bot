// vel/engine.js — motor do simulador de turnos (puro: sem DOM). Extraído do index.html sem mudar o comportamento.
// simulate(inp[, opt]):  inp = { units, rules, base, names, labels, sp? }  ->  { ev, units, ign, usesSP, sp }
//   units: [{ name, spd, k (0 foco, 1 aliado, 2 inimigo, 3 invocação), i, slot, S (avanço de início %), own?, pc? }]
//   rules: [{ a, o, t, ns, pct, extra, spd, sp, w, avs, ri }]   labels: { "slot:n": "B"|"S"|"U" }
//   opt:   { spd: { slot, value }, base }  — sobrescreve a SPD de uma unidade / o limite de AV (usado pelo solve)
(function (root) {
const SP0 = { start: 3, max: 5 };
function simulate(inp, opt) {
  opt = opt || {};
  const rules = inp.rules, base = opt.base != null ? opt.base : inp.base, labels = inp.labels || {};
  const U = inp.units.map((u) => ({ ...u }));
  if (opt.spd) { const t = U.find((u) => u.slot === opt.spd.slot); if (t) { t.spd = opt.spd.value; U.forEach((m) => { if (m.own === t.slot) m.spd = (t.spd * m.pc) / 100; }); } }
  const sp = { cur: (inp.sp || SP0).start, max: (inp.sp || SP0).max };
  const usesSP = Object.keys(labels).some((k) => labels[k]) || rules.some((r) => r.sp);
  const spStep = (a, e) => {   // SP: básico +1, skill −1 (⚠ se não houver), ult 0; regras podem dar/gastar com spN / sp-N
    if (a.k >= 2) return;
    const L = labels[(a.k === 0 ? 0 : a.i + 1) + ":" + a.n];
    if (L === "B") sp.cur = Math.min(sp.max, sp.cur + 1);
    else if (L === "S") { if (sp.cur > 0) sp.cur--; else e.short = true; }
    if (usesSP) e.sp = sp.cur;
  };
  U.forEach((u) => { u.base = u.spd; u.mods = []; });
  U.forEach((u) => { u.next = Math.max(0, 10000 - 100 * u.S) / u.spd; u.n = 0; });
  const ign = rules.filter((ru) => (ru.a !== -2 && !U.some((u) => u.slot === ru.a)) || (ru.t !== -3 && !U.some((u) => u.slot === ru.t))).length;
  const ev = [], avEv = [];
  rules.forEach((ru) => { if (ru.avs) ru.avs.forEach((x) => avEv.push({ av: x, ru, done: false })); });
  avEv.sort((p, q) => p.av - q.av);
  const nm = inp.names, xtra = new Map();
  const chg = (t, T) => { const s = Math.max(1, t.base * (1 + t.mods.reduce((a, m) => a + m.p, 0) / 100)), rem = (t.next - T) * t.spd; t.spd = s; t.next = T + rem / s; U.forEach((m) => { if (m.own === t.slot) { m.base = (t.spd * m.pc) / 100; chg(m, T); } }); };
  const fire = (ru, T, src) => {
    const ts = ru.t === -3 ? U.filter((u) => u.slot >= 0 && u.slot <= 3) : U.filter((u) => u.slot === ru.t); if (!ts.length) return;
    if (ru.pct) ts.forEach((t) => { t.next = Math.max(T, t.next - (100 * ru.pct) / t.spd); });
    if (ru.spd && ru.spd.length) ts.forEach((t) => { ru.spd.forEach((m) => t.mods.push({ p: m.p, left: m.n || 1e9 })); chg(t, T); });
    if (ru.extra) ts.forEach((t) => xtra.set(t, (xtra.get(t) || 0) + ru.extra));
    if (ru.sp) sp.cur = Math.max(0, Math.min(sp.max, sp.cur + ru.sp));
    const what = [ru.pct ? (ru.pct > 0 ? `+${ru.pct}%` : `atraso ${-ru.pct}%`) : "", ...(ru.spd || []).map((m) => `SPD ${m.p > 0 ? "+" : ""}${m.p}%${m.n ? " x" + m.n : ""}`), ru.extra ? `+${ru.extra} extra` : "", ru.sp ? `${ru.sp > 0 ? "+" : ""}${ru.sp} SP` : ""].filter(Boolean).join(" ");
    ev.push({ mark: true, av: T, ri: ru.ri, text: `↳ ${ru.o >= 0 ? nm[ru.o] : src}: ${what} > ${ru.t === -3 ? "time todo" : ts[0].name}${ru.t !== -3 && ru.pct ? ` (age em ${ts[0].next.toFixed(1)} AV)` : ""}` });
  };
  const flush = (T) => { xtra.forEach((k, u) => { for (let j = 1; j <= Math.min(k, 8); j++) ev.push({ av: T, who: u.name, n: u.n, k: u.k, i: u.i, slot: u.slot, x: j }); }); xtra.clear(); };
  let nAct = 0, guard = 0;
  while (nAct < 250 && guard++ < 3000) {
    let a = U[0]; for (const u of U) if (u.next < a.next - 1e-9) a = u;
    const pend = avEv.find((x) => !x.done && x.av < a.next - 1e-9 && x.av <= base + 1e-9);
    if (pend) { pend.done = true; fire(pend.ru, pend.av, `no AV ${pend.av}`); flush(pend.av); continue; }
    if (a.next > base + 1e-9) break;
    const T = a.next; a.n++; nAct++; const e0 = { av: T, who: a.name, n: a.n, k: a.k, i: a.i, slot: a.slot }; ev.push(e0); spStep(a, e0);
    a.next = T + 10000 / a.spd;
    if (a.mods.length) { a.mods.forEach((m) => m.left--); if (a.mods.some((m) => m.left <= 0)) { a.mods = a.mods.filter((m) => m.left > 0); chg(a, T); } }
    const mine = (ru) => ru.a === a.slot && (!ru.ns || ru.ns.has(a.n)), src = `${a.name} (${a.n}ª ação)`;
    rules.forEach((ru) => { if (mine(ru) && ru.w === "d") fire(ru, T, src); });
    flush(T);
    rules.forEach((ru) => { if (mine(ru) && ru.w !== "d") fire(ru, T, src); });
    avEv.forEach((x) => { if (!x.done && x.av <= T + 1e-9) { x.done = true; fire(x.ru, T, `no AV ${x.av}`); } });
    flush(T);
    if (usesSP && a.k < 2) e0.sp = sp.cur;   // SP exibido na ação: depois do rótulo e das regras dessa ação
  }
  return { ev, units: U, ign, usesSP, sp: sp.cur };
}

// menor SPD (passo 0,01) de uma unidade que cumpre a condição; null se nem com `hi`.
//   cond: { type: "acts", n, av }  ou  { type: "before", k, m, vs }
function solve(inp, slot, cond, hi) {
  hi = hi || 500;
  const ok = (v) => {
    const s = simulate(inp, { spd: { slot, value: v }, base: cond.type === "acts" ? cond.av : undefined });
    const mine = s.ev.filter((e) => !e.mark && !e.x && e.slot === slot);
    if (cond.type === "acts") return mine.filter((e) => e.av <= cond.av + 1e-9).length >= cond.n;
    const a = mine.find((e) => e.n === cond.k); if (!a) return false;
    const b = s.ev.find((e) => !e.mark && !e.x && e.slot === cond.vs && e.n === cond.m);
    return !b || s.ev.indexOf(a) < s.ev.indexOf(b);
  };
  let v1 = null; for (let v = 1; v <= hi; v++) if (ok(v)) { v1 = v; break; }
  if (v1 === null) return null;
  let f = v1; if (v1 > 1) for (let c = Math.round((v1 - 1) * 100) + 1; c <= v1 * 100; c++) if (ok(c / 100)) { f = c / 100; break; }
  return { spd: f, stable: ok(Math.min(hi, f + 3)) && ok(Math.min(hi, f + 10)) };
}

const api = { simulate, solve };
if (typeof module !== "undefined") module.exports = api; else root.HSREngine = api;
})(typeof window !== "undefined" ? window : globalThis);
