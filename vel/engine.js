// vel/engine.js — motor do simulador de turnos (puro: sem DOM). Extraído do index.html sem mudar o comportamento.
// simulate(inp[, opt]):  inp = { units, rules, base, names, labels, sp? }  ->  { ev, units, ign, usesSP, sp }
//   units: [{ name, spd, k (0 foco, 1 aliado, 2 inimigo, 3 invocação), i, slot, S (avanço de início %), own?, pc? }]
//   rules: [{ a, o, t, ns, pct, extra, spd, sp, w, avs, ri }]   labels: { "slot:n": "B"|"S"|"S2".."S5"|"U" }   kits: [{ slot, kit }]   spdBuffs: [{ slot, f|p, turns, on: "start"|"after", n }]   ults: { "slot:n": 0..5 }
//   opt:   { spd: { slot, value }, base }  — sobrescreve a SPD de uma unidade / o limite de AV (usado pelo solve)
(function (root) {
const SP0 = { start: 3, max: 5 };
function simulate(inp, opt) {
  opt = opt || {};
  const rules = inp.rules, base = opt.base != null ? opt.base : inp.base, labels = inp.labels || {};
  const U = inp.units.map((u) => ({ ...u }));
  if (opt.spd) { const t = U.find((u) => u.slot === opt.spd.slot); if (t) { t.spd = opt.spd.value; U.forEach((m) => { if (m.own === t.slot) m.spd = (t.spd * m.pc) / 100; }); } }
  // SP: sem kit → B +1 · S −1 (⚠ se não houver) · U 0. Com kit (inp.kits = [{ slot, kit }], ver kits.js) valem as regras do personagem.
  const KS = {}; (inp.kits || []).forEach((k) => { KS[k.slot] = k.kit; });
  const kl = Object.values(KS), spb = inp.sp || SP0;
  const sp = { max: spb.max + kl.reduce((t, k) => t + (k.cap || 0), 0) };
  let spv = Math.min(sp.max, spb.start + kl.reduce((t, k) => t + (k.start || 0), 0)), gem = 0, muteGem = false;
  const GK = kl.find((k) => k.gem), GKslot = GK ? Object.keys(KS).find((q) => KS[q] === GK) : undefined;   // Gem Energy (Rin)
  if (GK) gem = GK.gem.start;
  Object.defineProperty(sp, "cur", { get: () => spv, set: (v) => { if (GK && !muteGem) gem += Math.abs(v - spv); spv = v; } });   // +1 Gem por SP gasto/recuperado
  const spStart = spv, usesSP = Object.keys(labels).some((k) => labels[k]) || rules.some((r) => r.sp);
  const bk = kl.find((k) => k.bank); let bank = 0;   // SP excedente da Ult guardado (Sparkle)
  const ults = inp.ults || {}, ultK = kl.find((k) => k.bank && k.U && k.U.sp > 0);   // ults[ação] = nº de usos da Skill antes da Ult da Sparkle (0 = antes de gastar)
  const gain = (x) => { sp.cur = Math.max(0, Math.min(sp.max, sp.cur + x)); };
  const FU = Object.keys(KS).filter((q) => KS[q].fu).map((q) => ({ slot: +q, kit: KS[q], ch: KS[q].fu.c0 }));   // ataque extra (Cargas)
  const rinS = Object.keys(KS).find((q) => KS[q].joint), J = rinS !== undefined ? KS[rinS].joint : null;       // ataque conjunto
  const arcS = J ? Object.keys(KS).find((q) => KS[q].id === J.by) : undefined; let jt = false;
  const note = (e, text) => ev.push({ mark: true, av: e.av, ri: -1, text });
  let enhNow = false;   // a ação atual usou a Skill aprimorada (gatilho de buffs de SPD)
  const spStep = (a, e) => {
    enhNow = false; if (a.k >= 2) return;
    const key = (a.k === 0 ? 0 : a.i + 1) + ":" + a.n, raw = labels[key] || "", L = raw[0] || "", n = Number(raw.slice(1)) || 1, kit = KS[a.slot], d = (kit && kit[L]) || null;
    const ua = ultK && ults[key] !== undefined && ults[key] !== "" ? Number(ults[key]) : null; let ultDone = ua === null;
    const ultNow = (when) => {   // Ult da Sparkle durante o turno desta unidade: recupera até o limite e guarda o excesso
      if (ultDone) return; ultDone = true;
      const inc = ultK.U.sp, got = Math.min(inc, Math.max(0, sp.max - sp.cur)); sp.cur += got; bank = Math.min(ultK.bank, bank + inc - got);
      note(e, `↳ ${ultK.name}: Ult +${inc} SP ${when}`);
      if (inc > got) note(e, `↳ ${ultK.name}: excesso de ${inc - got} SP guardado (total ${bank})`);
    };
    if (kit && kit.turnStart) { gain(kit.turnStart); note(e, `↳ ${kit.name}: +${kit.turnStart} SP no início do turno`); }   // E6 do Archer
    if (ua === 0) ultNow("(antes dos gastos do turno)");
    if (!kit) { if (L === "B") gain(1); else if (L === "S") { if (sp.cur > 0) sp.cur--; else e.short = true; } }
    else if (L === "B") gain(d.sp != null ? d.sp : 1);
    else if (L === "U") {
      const inc = d.sp || 0;
      if (kit.bank && inc > 0) {   // recupera até o limite; o excesso é guardado (máx. kit.bank)
        const got = Math.min(inc, Math.max(0, sp.max - sp.cur)); sp.cur += got; bank = Math.min(kit.bank, bank + inc - got);
        if (inc > got) note(e, `↳ ${kit.name}: excesso de ${inc - got} SP guardado (total ${bank})`);
      } else gain(inc);
      if (kit.gem && kit.gem.ult) gem += kit.gem.ult;   // Ult da Rin: +12 Gem
      const f = FU.find((x) => x.slot === a.slot); if (f && d.ch) f.ch = Math.min(f.kit.fu.max, f.ch + d.ch); }
    else if (L === "S") {
      if (d.enh && (sp.cur >= d.enh.min || (GK && gem >= d.enh.gem))) {   // Skill aprimorada: SP ≥ 7 ou Gem ≥ 15
        enhNow = true; const take = Math.max(0, sp.cur - d.enh.to);
        if (GK) { muteGem = true; sp.cur -= take; muteGem = false; gem += take * d.enh.per; for (let c = 0; gem >= 3 && c < 33; c++) gem -= 3; }   // +2 Gem por SP gasto; depois 3 Gem por repetição (sobra Gem mod 3)
        else if (take) sp.cur = d.enh.to;
      }
      else {
        const cost = -(d.sp != null ? d.sp : -1), uses = d.multi ? Math.min(n, d.multi) : 1;
        for (let j = 1; j <= uses; j++) {
          if (sp.cur < cost) { e.short = true; break; }
          sp.cur -= cost;
          if (d.e1 && j === d.e1.at) gain(d.e1.sp);
          if (J && String(a.slot) === arcS && !jt && (sp.cur <= J.atMost || j === J.uses)) { jt = true; gain(J.sp); note(e, `↳ ataque conjunto (${KS[rinS].name} + ${kit.name}): +${J.sp} SP`); }
          if (ua === j) ultNow(`(depois da ${j}ª flecha)`);
        }
      }
    }
    ultNow("(no fim das ações do turno)");   // Ult marcada para depois de mais usos do que o turno teve
    if (L && (!d || d.atk !== false)) FU.forEach((f) => { if (f.slot !== a.slot && f.ch > 0) { f.ch--; gain(f.kit.fu.sp); note(e, `↳ ${f.kit.name}: ataque extra +${f.kit.fu.sp} SP (Cargas: ${f.ch})`); } });
    if (bk && bank > 0 && sp.cur < sp.max) {   // fim do turno de um aliado: o SP guardado volta até o limite
      const x = Math.min(bank, sp.max - sp.cur); gain(x); bank -= x; note(e, `↳ ${bk.name}: SP guardado devolve +${x} (restam ${bank})`);
    }
    if (J && String(a.slot) === rinS) jt = false;   // o ataque conjunto renova quando o turno da Rin termina
    if (usesSP) e.sp = sp.cur;
  };
  U.forEach((u) => { u.base = u.spd; u.mods = []; });
  U.forEach((u) => { u.next = Math.max(0, 10000 - 100 * u.S) / u.spd; u.n = 0; });
  const ign = rules.filter((ru) => (ru.a !== -2 && !U.some((u) => u.slot === ru.a)) || (ru.t !== -3 && !U.some((u) => u.slot === ru.t))).length;
  const ev = [], avEv = [];
  rules.forEach((ru) => { if (ru.avs) ru.avs.forEach((x) => avEv.push({ av: x, ru, done: false })); });
  avEv.sort((p, q) => p.av - q.av);
  const nm = inp.names, xtra = new Map();
  const chg = (t, T) => { const s = Math.max(1, t.base * (1 + t.mods.reduce((a, m) => a + m.p, 0) / 100) + t.mods.reduce((a, m) => a + (m.f || 0), 0)), rem = (t.next - T) * t.spd; t.spd = s; t.next = T + rem / s; U.forEach((m) => { if (m.own === t.slot) { m.base = (t.spd * m.pc) / 100; chg(m, T); } }); };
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
  // Buffs de SPD — do kit (kit.spdBuff) e manuais (inp.spdBuffs). SPD em batalha = base × (1 + p%) + f (SPD fixo).
  // Duração em ações do próprio alvo: um buff dado na ação do alvo vale para as PRÓXIMAS `turns` ações; renova (não acumula) com a mesma origem.
  const fmt2 = (x) => Math.round(x * 100) / 100, spdInfo = [], BF = [];
  Object.keys(KS).forEach((q) => {
    const b = KS[q].spdBuff; if (!b) return; const f = ((b.base || 0) * (b.pct || 0)) / 100, src = b.label || KS[q].name;
    BF.push({ slot: +q, f, turns: b.mode === "always" ? 0 : b.turns, on: "start", src });
    if (b.mode === "kit") BF.push({ slot: +q, f, turns: b.turns, on: "enh", src });   // renova depois da Skill aprimorada
  });
  (inp.spdBuffs || []).forEach((b) => BF.push({ ...b, src: b.src || "manual" }));
  const addMod = (t, b, T, own) => { t.mods = t.mods.filter((m) => m.src !== b.src); t.mods.push({ p: b.p || 0, f: b.f || 0, left: b.turns ? b.turns + (own ? 1 : 0) : 1e9, src: b.src }); chg(t, T); };
  const bTxt = (b) => `SPD +${b.f ? fmt2(b.f) : fmt2(b.p) + "%"}${b.turns ? ` por ${b.turns} ações` : " (sempre)"} · ${b.src}`;
  BF.filter((b) => b.on === "start").forEach((b) => { const t = U.find((u) => u.slot === b.slot); if (t) { addMod(t, b, 0, false); spdInfo.push(`${t.name}: ${bTxt(b)}`); } });
  const spdStart = U.filter((u) => u.k < 2).map((u) => ({ name: u.name, spd: u.spd }));   // SPD em batalha no início (com buffs)
  const afterBuffs = (a, T) => BF.forEach((b) => { if (b.slot === a.slot && ((b.on === "after" && a.n === b.n) || (b.on === "enh" && enhNow))) { addMod(a, b, T, true); note({ av: T }, `↳ ${a.name}: ${bTxt(b)}`); } });
  let nAct = 0, guard = 0;
  while (nAct < 250 && guard++ < 3000) {
    let a = U[0]; for (const u of U) if (u.next < a.next - 1e-9) a = u;
    const pend = avEv.find((x) => !x.done && x.av < a.next - 1e-9 && x.av <= base + 1e-9);
    if (pend) { pend.done = true; fire(pend.ru, pend.av, `no AV ${pend.av}`); flush(pend.av); continue; }
    if (a.next > base + 1e-9) break;
    const T = a.next; a.n++; nAct++; const e0 = { av: T, who: a.name, n: a.n, k: a.k, i: a.i, slot: a.slot }; ev.push(e0); spStep(a, e0); afterBuffs(a, T);
    a.next = T + 10000 / a.spd;
    if (a.mods.length) { a.mods.forEach((m) => m.left--); if (a.mods.some((m) => m.left <= 0)) { a.mods = a.mods.filter((m) => m.left > 0); chg(a, T); } }
    const mine = (ru) => ru.a === a.slot && (!ru.ns || ru.ns.has(a.n)), src = `${a.name} (${a.n}ª ação)`;
    rules.forEach((ru) => { if (mine(ru) && ru.w === "d") fire(ru, T, src); });
    flush(T);
    rules.forEach((ru) => { if (mine(ru) && ru.w !== "d") fire(ru, T, src); });
    avEv.forEach((x) => { if (!x.done && x.av <= T + 1e-9) { x.done = true; fire(x.ru, T, `no AV ${x.av}`); } });
    flush(T);
    if (usesSP && a.k < 2) { e0.sp = sp.cur; if (GK && String(a.slot) === GKslot) e0.gem = gem; }   // SP exibido na ação: depois do rótulo e das regras dessa ação
  }
  return { ev, units: U, ign, usesSP, sp: sp.cur, spStart, spMax: sp.max, kitNames: kl.map((k) => k.name), hasUlt: !!ultK, spdInfo, spdStart, hasGem: !!GK };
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
