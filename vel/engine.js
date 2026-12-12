// vel/engine.js — motor do simulador de turnos (puro: sem DOM). Extraído do index.html sem mudar o comportamento.
// simulate(inp[, opt]):  inp = { units, rules, base, names, labels, sp? }  ->  { ev, units, ign, usesSP, sp }
//   units: [{ name, spd, k (0 foco, 1 aliado, 2 inimigo, 3 invocação), i, slot, S (avanço de início %), own?, pc? }]
//   rules: [{ a, o, t, ns, pct, extra, spd: [{ p, n, b? }] (p = % de SPD; b = SPD base: com b o buff vale b × p/100 fixos, sem b o % incide na SPD digitada), sp, w, avs, ri }]   labels: { "slot:n": "B"|"S"|"S2".."S5"|"U" }   kits: [{ slot, kit }]   spdBuffs: [{ slot, f|p (+ base opcional: p% da SPD base), turns, on: "start"|"after", n }]   ults: { "slot:n": 0..5 }
//   ultAdv?: { <slot>: { all (% de avanço em todos os aliados quando esse personagem usa a Ult: DDD), self (% nele mesmo: Eagle) } }   skillAdv?: { <slot>: slot do aliado que a Skill avança (kits com S.adv: Sparkle) }
//   energy?: { startPct? (% da Energia máxima no início da luta; padrão 50), cfg: { <slot>: { start (Energia inicial extra), err (% de regeneração) } } } — liga o modelo de Energia (kit.energy = { max, B, S, U, ally?, fu?, start? })
//   ultList?: { "slot:n": [{ slot (quem usa a Ult), at (0 = antes de gastar SP · 1..5 = depois do uso nº da Skill · 9 = no fim) }] } — Ults fora do turno, quantas quiser (com Energia: ⚠ se faltar)
//   opt:   { spd: { slot, value }, base }  — sobrescreve a SPD de uma unidade / o limite de AV (usado pelo solve)
//   Invocações / memoespíritos no MEIO da luta:
//     units[i].join = { a: slot do dono, n }  →  a unidade (k: 3) só entra em campo depois da ação nº n de `a` (age 10000/SPD de AV depois; sem join ela existe desde o AV 0)
//     mecânicas (mechanics.js) declaram unidades por `units(kit, slot)` e as chamam/removem por X.summon(u) / X.dismiss(u); `act(inst, X)` decide o que a unidade faz no turno dela
//     inp.memoTarget?: { <slot do dono>: slot do aliado que o Apoio do memoespírito avança }   inp.memoGone?: { <slot do dono>: nº da ação do memoespírito depois da qual ele é derrotado }
//     kit.startAdv (% de avanço do dono no início da luta) · kit.techDelay (% de atraso dos inimigos com a Técnica)
//     inp.debuff?: { <slot do aliado>: "BSUFM" }  ataques do aliado que aplicam debuff — B Básico · S Skill · U Ult · F ataque extra (Follow-Up) · M memoespírito (alimentam o Slashed Dream do Acheron) · inp.debuffAll?: true = todo ataque do time aplica debuff (Hysilens, Silver Wolf E2…)
//     inp.zoneCfg?: { <slot do Mortenax Blade>: { hits, hitsOut, dmg, heal } }  golpes sofridos por ação inimiga (na Zona / fora), dano por golpe e cura por ação de aliado (% do HP máx.)
//     inp.defDown?: { <slot>: "BSUFM" } ataques de cada aliado que aplicam DEF− nos inimigos · inp.defTurns?: { <slot>: nº } duração em turnos de inimigo (sem valor = 2). O estado fica no motor (X.defActive()): vários aplicadores, cada um com a sua duração; reaplicar renova; cai 1 a cada ação de inimigo
//     inp.eAtk?: { "<inimigo>:<nº da ação>" ou "<inimigo>:*": [{ t: "st"|"bl"|"aoe", s: slot do alvo (aliado 0–3 ou memoespírito 20+dono), e?: Energia por aliado atingido (5/10/15/20/25; sem e = 0), d?: dano do golpe antes da DEF (só para mecânicas que usam HP: Castorice) }] }  ataques inimigos (Single / Blast = alvo + vizinhos / AoE = todos). Golpe no memoespírito dá a Energia ao dono (com ERR); AoE em dono + memoespírito conta 2 golpes
//     kit.energy.cap (Energia que pode passar do máximo e fica guardada) · kit.energy.floor (fração mínima da Energia no início)
//          stop?: (e) => bool — chamada a cada ação (e = linha do evento já registrada); true encerra a simulação ali (usado pelo solver para parar quando a condição já se decidiu)
(function (root) {
const MECH = typeof module !== "undefined" ? require("./mechanics.js") : root.HSRMech;
const SP0 = { start: 3, max: 5 };
const EPS = 1e-9, r2 = (x) => Math.round(x * 100) / 100;

// ── Mods de SPD de uma unidade (peças puras do motor; o simulate só as chama) ───────────────────────────────────────────────────────────
// mod = { p (% da SPD base), f (SPD fixa), left (ações do dono que restam; 1e9 = sempre), src (origem: a mesma origem RENOVA em vez de somar) }
// SPD em batalha = base × (1 + Σp/100) + Σf, no mínimo 1.
const spdOf = (t) => Math.max(1, t.base * (1 + t.mods.reduce((a, m) => a + m.p, 0) / 100) + t.mods.reduce((a, m) => a + (m.f || 0), 0));
// Mod de um buff { p | f, base? }: com `base`, o p% incide na SPD BASE (vale base × p/100 fixos); sem ele, p% fica sobre a SPD digitada.
// `bare` (mods de regra): sem `f` quando não há base — o formato que as regras sempre tiveram (o golden confere o formato).
const makeMod = (b, left, src, bare) => (b.base != null && b.p ? { p: 0, f: (b.base * b.p) / 100, left, src } : bare ? { p: b.p, left, src } : { p: b.p || 0, f: b.f || 0, left, src });
const putMod = (t, mod) => { t.mods = t.mods.filter((m) => m.src !== mod.src); t.mods.push(mod); };
// Gasta 1 ação de duração dos mods de `a` e devolve os que expiraram (já removidos de a.mods). O chamador recalcula a SPD.
const tickMods = (a) => { a.mods.forEach((m) => m.left--); const gone = a.mods.filter((m) => m.left <= 0); if (gone.length) a.mods = a.mods.filter((m) => m.left > 0); return gone; };
const modName = (m) => `SPD ${m.p ? (m.p > 0 ? "+" : "") + r2(m.p) + "%" : "+" + r2(m.f || 0)}${m.src ? ` (${m.src})` : ""}`;

// ── Fila de AV: quem age agora e com quem empatou ───────────────────────────────────────────────────────────────────────────────────────
// Menor AV age primeiro. Empate (diferença ≤ 1e-9): vale `prio` (menor primeiro) e, se igual, quem vem antes na lista U (foco, aliados, inimigos, invocações).
const pickNext = (U, prio) => { let a = U[0]; for (const u of U) if (u.next < a.next - EPS || (Math.abs(u.next - a.next) <= EPS && prio(u) < prio(a))) a = u; return a; };
const tiedWith = (U, a) => U.filter((u) => u !== a && Math.abs(u.next - a.next) <= EPS);
function simulate(inp, opt) {
  opt = opt || {};
  const rules = inp.rules, base = opt.base != null ? opt.base : inp.base, labels = inp.labels || {};
  const U = inp.units.map((u) => ({ ...u }));
  if (opt.spd) { const t = U.find((u) => u.slot === opt.spd.slot); if (t) { t.spd = opt.spd.value; U.forEach((m) => { if (m.own === t.slot) m.spd = (t.spd * m.pc) / 100; }); } }
  // SP: sem kit → B +1 · S −1 (⚠ se não houver) · U 0. Com kit (inp.kits = [{ slot, kit }], ver kits.core.js) valem as regras do personagem.
  // O que é número (cap, custos, eidolons) é lido direto do kit; o que é regra própria (Gem, SP guardado, Cargas, ataque conjunto)
  // vem de mechanics.js: cada kit liga as suas pelos campos (kit.gem, kit.bank…) e o motor só chama os ganchos.
  const KS = {}; (inp.kits || []).forEach((k) => { KS[k.slot] = k.kit; });
  const kl = Object.values(KS), spb = inp.sp || SP0;
  const sp = { max: spb.max + kl.reduce((t, k) => t + (k.cap || 0), 0) };
  let spv = Math.min(sp.max, spb.start + kl.reduce((t, k) => t + (k.start || 0), 0)), muted = false;
  const usesSP = Object.keys(labels).some((k) => labels[k]) || rules.some((r) => r.sp) || Object.keys(inp.ultList || {}).some((k) => (inp.ultList[k] || []).length), spStart = spv;
  const insts = [], H = {};   // instâncias de mecânicas (uma por kit que usa a mecânica) e a ordem de execução de cada gancho
  const hooks = (h) => H[h] || (H[h] = insts.map((i, ix) => ({ i, ix })).filter(({ i }) => i.m[h])
    .sort((x, y) => ((x.i.m.order && x.i.m.order[h]) ?? MECH.list.indexOf(x.i.m)) - ((y.i.m.order && y.i.m.order[h]) ?? MECH.list.indexOf(y.i.m)) || x.ix - y.ix).map(({ i }) => i));
  const runAll = (h, X) => hooks(h).reduce((r, i) => (i.m[h](i, X) ? true : r), false);                       // todas as instâncias; true se alguma tratou
  const runOwn = (h, slot, X) => hooks(h).filter((i) => i.slot === slot).reduce((r, i) => (i.m[h](i, X) ? true : r), false);   // só as do personagem `slot`
  let gainHook = null;   // buffs que reagem a SP recuperado (Archer: CRIT DMG com SP ≥ 4)
  const gain = (x) => { sp.cur = Math.max(0, Math.min(sp.max, sp.cur + x)); if (x > 0 && gainHook) gainHook(); };
  Object.defineProperty(sp, "cur", { get: () => spv, set: (v) => { const from = spv; spv = v; if (!muted && from !== v) runAll("spChange", { from, to: v }); } });
  sp.silent = (v) => { muted = true; sp.cur = v; muted = false; };   // escreve o SP sem avisar as mecânicas (elas já contabilizaram)
  Object.keys(KS).forEach((q) => MECH.list.forEach((m) => { if (KS[q][m.key]) insts.push(Object.assign({ m, slot: +q, kit: KS[q] }, m.create ? m.create(KS[q], +q, { kits: KS }) : {})); }));
  // Unidades que uma mecânica declara (memoespírito): nascem DORMENTES — fora da fila de AV (next = Infinity) — e entram na luta por X.summon(u). inst.units[id] = a unidade.
  insts.forEach((i) => { if (!i.m.units) return; i.units = {}; i.m.units(i.kit, i.slot).forEach((d) => { const u = { name: d.name, spd: d.spd, k: 3, i: d.i, slot: d.slot, S: 0, own: -1, dormant: true, inst: i, id: d.id }; U.push(u); i.units[d.id] = u; }); });
  // Energia (só com inp.energy): cada kit com kit.energy tem { cur, max, err }. B/S dão energia ao agir, a Ult gasta `max` e devolve energia.U; passar do máximo se perde.
  const EN = inp.energy, ENG = {}, TEAM_EN = kl.reduce((t, k) => t + (k.teamEn || 0), 0);   // TEAM_EN: Energia no início da luta para TODOS os aliados (cones Fine Fruit, Past Self in Mirror), soma dos portadores
  if (EN) Object.keys(KS).forEach((q) => { const en = KS[q].energy; if (en && en.max > 0) { const cf = (EN.cfg || {})[q] || {}; ENG[q] = { kit: KS[q], max: en.max, cap: Math.max(en.max, en.cap || 0), cur: 0, err: (Number(cf.err) || 0) + (en.err || 0) }; ENG[q].cur = ENG[q].init = Math.max(Math.min(en.max, Math.max(0, (en.max * (EN.startPct == null ? 50 : Number(EN.startPct) || 0)) / 100 + (en.start || 0) + TEAM_EN + (Number(cf.start) || 0))), (en.floor || 0) * en.max); } });   // cap: Energia que pode passar do máximo (fica guardada; a Ult gasta só `max`) · floor: fração mínima da Energia no início da luta   // começa com startPct% (padrão 50) da Energia máxima + o que o kit dá (en.start) + o extra da tela
  let curT = 0, phase, curX = null;   // phase: etapa da ação em curso ("Antes do turno", "Início do turno", "Antes dos gastos de SP", "Ação", "Fim das ações", "Fim do turno"): vai em cada aviso para a tela agrupar   // AV da ação em curso: avisos que nascem fora de uma ação (Ult disponível) são marcados nele
  const gainEn = (slot, base, raw) => {   // devolve a Energia ganha (já com ERR; raw = regen fixo, sem ERR); avisa quando a Ult passa a estar disponível
    const t = ENG[slot]; if (!t || !(base > 0)) return 0;
    const g = raw ? base : base * (1 + t.err / 100), was = t.cur; t.cur = Math.min(t.cap, t.cur + g);
    if (was < t.max && t.cur >= t.max) note({ av: curT }, `↳ ${t.kit.name}: Ult disponível (Energia ${t.max}/${t.max})`).rdy = Number(slot);   // rdy: quem ficou com a Ult pronta (a tela oferece "marcar Ult aqui")
    if (curX) runAll("energyGain", { ...curX, src: Number(slot), g, eff: t.cur - was });   // energyGain: Energia ganha por qualquer aliado. g = com ERR; eff = o que de fato entrou (o excesso acima do máximo se perde). Charge do Mem: 1% a cada 10 de eff
    return g;
  };
  const ults = inp.ults || {}, uw = insts.find((i) => i.m.ultWindow && i.m.ultWindow(i.kit));   // uw: kit cuja Ult o jogador marca para o turno de outro aliado (ults[ação] = nº de usos da Skill antes dela; 0 = antes de gastar)
  // Ult de um personagem (no turno dele ou marcada no turno de outro): o SP é tratado pela mecânica (ultSp) ou, sem ela, aplica kit.U.sp; depois os efeitos extras
  const castUlt = (slot, X) => {
    const es = ENG[slot];
    ultLog.push({ av: X.e.av, slot: Number(slot), name: (U.find((u) => u.slot === Number(slot) && u.k < 2) || KS[slot]).name, host: { k: X.e.k, i: X.e.i, n: X.e.n, x: !!X.e.x, who: X.e.who }, when: X.when });
    if (es) {   // Energia: gasta o máximo (⚠ se faltava) e ganha a energia da própria Ult
      const before = es.cur; if (before + 1e-9 < es.max) { X.e.ushort = true; X.note(X.e, `⚠ ${KS[slot].name}: Ult sem Energia suficiente (${r2(before)}/${es.max})`); }
      es.cur = Math.max(0, before - es.max); gainEn(slot, es.kit.energy.U); X.note(X.e, `↳ ${KS[slot].name}: Ult${X.when ? " " + X.when : ""} · Energia ${r2(before)} → ${r2(es.cur)}`);
    }
    if (!runOwn("ultSp", slot, X)) gain(KS[slot].U.sp || 0); runOwn("ult", slot, X);
    if (X.when && KS[slot].U.atk !== false) attack(slot, KS[slot].U.tg, 0, 1, X, undefined, "U");   // Ult marcada pelo ⚡ que ataca: conta como ataque de aliado (na Ult do próprio turno, quem conta é o fim da ação)
    runAll("anyUlt", { ...X, caster: slot });
    const ua = (inp.ultAdv || {})[slot];   // avanço que o equipamento dá na hora da Ult: all = % em todos os aliados (DDD) · self = % em quem usou (Eagle)
    if (ua && (ua.all > 0 || ua.self > 0)) { if (ua.all > 0) advQ.push({ pct: ua.all }); if (ua.self > 0) advQ.push({ slots: [slot], pct: ua.self }); note(X.e, `↳ ${KS[slot].name}: avanço da Ult${ua.all > 0 ? ` ${ua.all}% no time todo` : ""}${ua.self > 0 ? ` · ${ua.self}% nela` : ""}`); }
    bApply("U", slot, X.e.av, X.a.slot);
    if ((KS[slot].U.sp || 0) > 0) bFire("sp", { actor: X.a, all: true });   // Ult que devolve SP ao time: todos recuperam SP   // anyUlt: reação à Ult de QUALQUER aliado (ataque extra do Talento da Tribbie)
    const ex = KS[slot].U.extra, t = ex && U.find((u) => u.slot === slot && u.k < 2);   // U.extra: a Ult dá turnos extras ao dono (E6 da Rin)
    if (t) { xtra.set(t, (xtra.get(t) || 0) + ex); X.note(X.e, `↳ ${KS[slot].name}: Ult dá ${ex} turno extra`); }
  };
  const note = (e, text) => { const m = { mark: true, av: e.av, ri: -1, text, ph: phase }; ev.push(m); return m; };   // devolve a linha: quem chama pode completar o texto depois
  // Ataques de aliado: quantos alvos foram atingidos depende do tipo do ataque (tg: "st" 1 · "blast" até 3 · "aoe" todos) e dos inimigos preenchidos na tela (sem inimigo = 1).
  // allyEnergy dá a energia "por alvo atingido" de quem tem kit.energy.ally (Tribbie); attack também avisa as mecânicas (hook allyAttack: ataque extra do Archer).
  const nEn = U.filter((u) => u.k === 2).length, hitsOf = (tg) => (tg === "aoe" ? Math.max(1, nEn) : tg === "blast" ? Math.min(3, Math.max(1, nEn)) : 1);
  // sink (lista de textos): em vez de uma linha própria, a energia entra na linha do ataque que a causou (ataque extra, ataque conjunto)
  const allyEnergy = (src, tg, extra, times, X, sink) => Object.keys(ENG).forEach((q) => {
    const al = ENG[q].kit.energy.ally; if (+q === src || !al) return;
    const h = hitsOf(tg) * times + extra, g = al * h * (1 + ENG[q].err / 100);
    if (sink) sink.push(`${ENG[q].kit.name} +${r2(g)}${h > 1 ? ` (${h} alvos)` : ""}`);
    else {   // uma linha por ação e por quem recebe: cada golpe soma nela (Skill ×5 = 5 golpes)
      const k = q + ":" + src, A = X.agg[k] || (X.agg[k] = { g: 0, h: 0, n: 0, m: null }); A.g += g; A.h += h; A.n++;
      const txt = `↳ ${ENG[q].kit.name}: +${r2(A.g)} Energia (${A.n > 1 ? `${A.n} golpes · ` : ""}${A.h} alvo${A.h > 1 ? "s" : ""} atingido${A.h > 1 ? "s" : ""} por ${KS[src] ? KS[src].name : "aliado"})`;
      if (A.m) A.m.text = txt; else A.m = note(X.e, txt);
    }
    gainEn(+q, al * h);
  });
  // DEF− nos inimigos (o motor não escolhe o inimigo atingido: vale para os inimigos em geral). Cada aplicador tem a própria duração, em turnos de inimigo; cada ação de inimigo tira 1 de todos.
  const DEFS = [], DEF_TURNS = 2;
  const defActive = () => DEFS.some((x) => x.left > 0);
  const defApply = (owner, e) => {   // o ataque de `owner` aplica DEF−: começa (ou renova) a duração dele
    const n = Math.max(1, Math.floor(Number((inp.defTurns || {})[owner]) || DEF_TURNS)), nm = (U.find((u) => u.slot === owner) || {}).name || "Aliado", cur = DEFS.find((x) => x.src === owner);
    if (cur) cur.left = n; else DEFS.push({ src: owner, left: n });
    note(e || { av: curT }, `↳ ${nm}: DEF− nos inimigos${cur ? " renovado" : ""} (${n} turno${n > 1 ? "s" : ""} de inimigo)`);
  };
  const defTick = (T) => {   // depois de cada ação de inimigo
    if (!DEFS.length) return;
    DEFS.forEach((x) => { x.left--; });
    const gone = DEFS.filter((x) => x.left <= 0), nm = (x) => (U.find((u) => u.slot === x.src) || {}).name || "Aliado";
    DEFS.splice(0, DEFS.length, ...DEFS.filter((x) => x.left > 0));
    gone.forEach((x) => note({ av: T }, `↳ DEF− de ${nm(x)} acabou`));
    if (DEFS.length) note({ av: T }, `↳ DEF− nos inimigos: ${DEFS.map((x) => `${nm(x)} ${x.left} turno${x.left > 1 ? "s" : ""}`).join(" · ")}`);
  };
  const attack = (src, tg, extra, times, X, sink, kind) => {
    // kind: B/S = Básico/Skill no turno de quem atacou · U = Ult · F = ataque extra (Follow-Up) · M = memoespírito. Sem kind: memoespírito (slot 20–23) = M; ataque do próprio dono da ação = o rótulo dele; qualquer outro = F
    const kd = kind || (src >= 20 && src <= 23 ? "M" : X.a && src === X.a.slot && (X.L === "B" || X.L === "S") ? X.L : "F");
    const dOwner = src >= 20 ? src - 20 : src; if (String((inp.defDown || {})[dOwner] || "").includes(kd)) defApply(dOwner, X.e);   // DEF− aplicado antes dos ganchos: o cone do portador já enxerga o DEF− do próprio ataque
    runAll("allyAttack", { ...X, attacker: src, tg, kind: kd }); allyEnergy(src, tg, extra, times, X, sink);
  };
  // Memoespíritos/invocações no meio da luta. Unidade "dormente" (u.dormant): fora da fila de AV até entrar; ao sair (derrotada) volta a ficar dormente e perde os buffs.
  const summonUnit = (u, T, o) => {   // entra em campo: age em T + 10000/SPD (o.adv = % de avanço já na entrada); false se já estava em campo
    if (!u || !u.dormant) return false;
    u.dormant = false; u.gone = false; u.mods = [];
    if (u.own >= 0 && u.pc) { const ow = U.find((x) => x.slot === u.own); if (ow) u.base = (ow.spd * u.pc) / 100; }   // invocação que acompanha o dono: SPD que ele tem agora
    u.spd = u.base; u.next = T + 10000 / u.spd;
    if (o && o.adv > 0) u.next = Math.max(T, u.next - (100 * o.adv) / u.spd);
    return true;
  };
  const dismissUnit = (u) => {
    if (!u || u.dormant) return false;
    u.dormant = true; u.gone = true; u.next = Infinity; u.mods = [];
    for (let x = BL.length - 1; x >= 0; x--) if (BL[x].holder === u) BL.splice(x, 1);
    return true;
  };
  // Contexto que as mecânicas recebem (ação de um personagem ou de uma unidade com act). f = campos próprios da ação (L, n, kit, d…)
  const mkX = (a, e, f) => {
    const X = { a, e, L: "", n: 1, kit: KS[a.slot], d: null, sp, gain, note, enh: false, when: null, j: 0, addEnergy: gainEn, defActive, attack: (s, tg, ex, sink, kind) => attack(s, tg, ex || 0, 1, X, sink, kind), allyEnergy: (s, tg, ex, sink) => allyEnergy(s, tg, ex || 0, 1, X, sink), uses: 0, bounces: 0, agg: {}, energyOf: (s) => (ENG[s] ? ENG[s].cur : undefined), hitsOf, spdBuff: (who, f, turns, src) => spdBuff(who, f, turns, src), kitOf: (s) => KS[s],
      heal: (slots, fn, why) => runAll("heal", { ...X, healTargets: slots, healFn: fn, healWhy: why }), hpLost: (slot) => runAll("hpLost", { ...X, lostSlot: Number(slot) }), hpDrain: (pct, why, out) => runAll("hpDrain", { ...X, drainPct: pct, drainWhy: why, drainOut: out }),   // hpDrain: consome pct% do HP atual de todos os aliados com HP informado (out.lost/out.who recebem o resultado)
        // heal: cura de aliados (fn({cur,max}) → HP curado) · hpLost: um aliado perdeu HP
            inp, insts: (key) => insts.filter((q) => q.m.key === key), hooked: (h) => hooks(h), strike: (s, tg, kind) => { const Y = { ...X, attacker: s, tg, kind: kind || "F" }; hooks("allyAttack").forEach((q) => { if (q.m.key !== "fu") q.m.allyAttack(q, Y); }); }, unit: (s) => U.find((u) => u.slot === Number(s)), summon: (u, o) => summonUnit(u, curT, o), dismiss: (u) => dismissUnit(u), advance: (u, pct) => { if (u && pct > 0) advQ.push({ slots: [u.slot], pct }); }, delay: (u, pct) => { if (u && !u.dormant && pct > 0) u.next += (100 * pct) / u.spd; }, buff: (when, owner) => bApply(when, owner, curT, a.slot) };   // advance: vale quando a ação em curso termina
    return Object.assign(X, f);
  };
  // Ação de inimigo: inp.eAtk["<inimigo>:<ação>" ou "<inimigo>:*"] = [{ t: "st" | "bl" | "aoe", s: slot do alvo, e: Energia por golpe }]. Single atinge o alvo; Blast o alvo e os vizinhos; AoE todo mundo em campo.
  // Em campo = os aliados na ordem dos slots e, logo depois do dono, o memoespírito dele (mecânica com `memosprite: true`) quando está em campo.
  // Cada atingido: Energia `e` (com ERR) para o aliado, ou para o DONO se foi o memoespírito (AoE pega os dois: 2 golpes); gancho `hit` do kit do aliado (X.target, X.etype) e `anyHit` para todas as mecânicas (X.memo = foi o memoespírito). e.atk = texto para a tela.
  const enemyTurn = (a, e) => {
    const E = inp.eAtk || {}, list = [...(E[a.i + ":*"] || []), ...(E[a.i + ":" + a.n] || [])];
    if (!list.length && !hooks("enemyAct").length) return;
    const X = mkX(a, e, {}); curX = X; curA = null; phase = "Ação"; runAll("enemyAct", X);   // enemyAct: o inimigo agiu (sem saber em quem)
    if (!list.length) return;
    const field = [];
    U.filter((u) => u.k < 2).sort((p, q) => p.slot - q.slot).forEach((u) => { field.push(u); const m = U.find((x) => x.inst && x.inst.m.memosprite && x.inst.slot === u.slot && !x.dormant); if (m) field.push(m); });
    const TN = { st: "Single", bl: "Blast", aoe: "AoE" }, txt = [];
    list.forEach((atk) => {
      const j = field.findIndex((u) => u.slot === Number(atk.s)), tgt = atk.t === "aoe" ? field : j < 0 ? null : atk.t === "bl" ? field.filter((_, q) => Math.abs(q - j) <= 1) : [field[j]], he = Number(atk.e) > 0 ? Number(atk.e) : 0;
      if (!tgt) { note(e, `⚠ ${a.name}: ataque ${TN[atk.t] || atk.t} num alvo que não está em campo (slot ${atk.s}) — ignorado`); return; }
      txt.push(`${TN[atk.t] || atk.t}${atk.t === "aoe" ? "" : " em " + field[j].name}${he ? ` (+${he})` : ""}`);
      tgt.forEach((u) => {
        const memo = u.k === 3, own = memo ? u.inst.slot : u.slot;
        if (he) gainEn(own, he);
        const XH = { ...X, target: u.slot, etype: atk.t, memo, dmg: Number(atk.d) > 0 ? Number(atk.d) : 0 }; if (!memo) runOwn("hit", u.slot, XH); runAll("anyHit", XH);   // dmg: dano do golpe antes da DEF (campo d do ataque registrado)
      });
    });
    if (txt.length) e.atk = txt.join(" · ");
    runAll("afterEnemyAct", X);   // fim da ação do inimigo (Little Ica cura quem perdeu HP; zera o teto de conversão da Castorice)
  };
  // Turno de uma unidade com mecânica própria (Mem): m.act(inst, X) decide o que ela faz. Não gasta SP nem usa rótulos.
  const unitAct = (a, e) => { const X = mkX(a, e, {}); curX = X; curA = null; phase = "Ação"; a.inst.m.act(a.inst, X); };
  let enhNow = false;   // a ação atual usou a Skill aprimorada (gatilho de buffs de SPD)
  const spStep = (a, e, xj) => {   // xj: nº do turno extra (1, 2…) — o rótulo dele é "slot:n" + "x" + xj
    enhNow = false; if (a.k >= 2) return; curA = a;
    const key = (a.k === 0 ? 0 : a.i + 1) + ":" + a.n + (xj ? "x" + xj : ""), raw = labels[key] || "", L = xj && raw[0] === "U" ? "" : raw[0] || "", n = Number(raw.slice(1)) || 1, kit = KS[a.slot], d = (kit && kit[L]) || null;   // turno extra: sem Ult (E6 da Rin)
    const X = mkX(a, e, { L, n, kit, d }); curX = X;   // contexto que as mecânicas recebem
    // Ults marcadas para esta ação: a do kit com janela (Sparkle, número em `ults`) e as da lista `ultList` (qualquer personagem, quantas quiser)
    const ents = [];
    if (uw && ults[key] !== undefined && ults[key] !== "") ents.push({ slot: uw.slot, at: Number(ults[key]) });
    ((inp.ultList || {})[key] || []).forEach((q) => { if (KS[q.slot]) ents.push({ slot: Number(q.slot), at: q.at == null ? 9 : Number(q.at) }); });
    const ultNow = (when, pred) => ents.forEach((q) => {   // dispara as Ults pendentes que combinam com o momento
      if (q.done || !pred(q)) return; q.done = true;
      if (xj && q.slot === a.slot && KS[q.slot].U.extra) { note(e, `⚠ ${KS[q.slot].name}: não pode usar Ult no turno extra`); return; }
      castUlt(q.slot, { ...X, when });
    });
    // Ordem de uma ação (cada aviso mostra a fase em que aconteceu):
    //   1 antes do turno (Ult at −1) → 2 início do turno (duração de Zona/Numinosity, SP de turno) → 3 antes dos gastos de SP (Ult at 0)
    //   → 4 a ação: cada golpe já credita a Energia própria, o ataque extra do Archer e o regen por alvo da Tribbie; Ult "depois do uso N" vê tudo isso
    //   → 5 fim das ações (Ult at 9, depois SP guardado voltando). Nada da ação fica para depois da Ult marcada para o fim.
    phase = "Antes do turno"; ultNow("(antes do turno)", (q) => q.at === -1);
    phase = "Início do turno"; if (!xj) bTick(a, e.av, "start");
    if (kit && kit.turnStart && !xj) { gain(kit.turnStart); note(e, `↳ ${kit.name}: +${kit.turnStart} SP no início do turno`); }   // E6 do Archer
    if (!xj) runOwn("turnStart", a.slot, X);   // turnStart: efeito próprio do personagem no início do turno (E2 do Acheron: +1 ponto)
    phase = "Antes dos gastos de SP"; ultNow("(antes dos gastos do turno)", (q) => q.at === 0);
    phase = "Ação";
    let eNote = null, eSum = 0;   // Energia da própria ação: uma linha só (Skill ×N soma os usos)
    const ownEn = (what, base) => { const t = ENG[a.slot]; if (!t || !(base > 0)) return; eSum += base * (1 + t.err / 100); const txt = `↳ ${kit.name}: ${what} +${r2(eSum)} Energia`; if (eNote) eNote.text = txt; else eNote = note(e, txt); gainEn(a.slot, base); };
    const hit = (tg) => { if (!d || d.atk !== false) attack(a.slot, tg, 0, 1, X, undefined, L === "U" ? "U" : L); };   // o golpe acontece agora: ataque extra do Archer e regen da Tribbie
    if (!kit) { if (L === "B") gain(1); else if (L === "S") { if (sp.cur > 0) sp.cur--; else e.short = true; } if (L && !e.short) hit(); }   // Skill sem SP não sai: não é golpe
    else if (L === "B") {
      runOwn("basic", a.slot, X);   // mecânica própria pode aprimorar o Básico: X.enh, X.enhName, X.enB (Energia), X.tg (alvos)
      if (X.enh) { e.enh = true; if (X.enhName) e.enhName = X.enhName; }
      gain(d.sp != null ? d.sp : 1); ownEn(X.enh && X.enhName ? X.enhName : "Básico", X.enB != null ? X.enB : kit.energy && kit.energy.B); hit(X.tg || d.tg);
    }
    else if (L === "U") { castUlt(a.slot, X); hit(d.tg); }
    else if (L === "S" && runOwn("skillBlock", a.slot, X)) { e.short = true; }   // skillBlock: a mecânica diz que a Skill não pode ser usada agora (Mortenax Blade fora da Zona): a ação não acontece
    else if (L === "S") {
      let done = runOwn("skill", a.slot, X);   // mecânica própria pode tratar a Skill sozinha (Rin: aprimorada por Gem)
      if (!done && d.enh && sp.cur >= d.enh.min) { X.enh = true; const take = Math.max(0, sp.cur - d.enh.to); if (take) sp.cur = d.enh.to; done = true; }   // Skill aprimorada por SP
      if (X.enh) { enhNow = true; e.enh = true; }   // e.enh: só para a tela mostrar "Skill aprimorada"
      if (done) { ownEn(X.enh ? "Skill aprimorada" : "Skill", kit.energy && kit.energy.S); hit(X.enh ? (d.enh && d.enh.tg) || "aoe" : d.tg); }
      if (!done) {
        const cost = -(d.sp != null ? d.sp : -1), uses = d.multi ? Math.min(n, d.multi) : 1;
        for (let j = 1; j <= uses; j++) {
          if (sp.cur < cost) { e.short = true; break; }
          sp.cur -= cost; X.uses = j; phase = uses > 1 ? `Ação · ${j}º uso` : "Ação"; ownEn(j > 1 ? `Skill ×${j}` : "Skill", kit.energy && kit.energy.S);   // cada uso da Skill é um ataque
          if (d.e1 && j === d.e1.at) gain(d.e1.sp);
          X.j = j; runAll("skillUse", X);   // ex.: ataque conjunto
          hit(X.tg || d.tg);   // a mecânica pode trocar os alvos da Skill (Boneclaw da Castorice vira AoE)
          ultNow(`(depois da ${j}ª flecha)`, (q) => q.at === j);
        }
      }
    }
    phase = "Ação";
    if (L === "S" && d && d.adv) { const tg = (inp.skillAdv || {})[a.slot], tu = tg === undefined || tg === "" ? null : U.find((u) => u.slot === Number(tg)); if (tu && tu.slot !== a.slot) { advQ.push({ slots: [tu.slot], pct: d.adv.pct }); note(e, `↳ ${kit.name}: Skill avança ${tu.name} em ${d.adv.pct}%`); } }   // na própria usuária a Sparkle não avança
    if (L === "S") bApply("S", a.slot, e.av, a.slot);
    if ((L === "B" || L === "S") && !e.short) bFire("sp", { actor: a });   // Rin: quem gasta ou recupera SP ganha CRIT DMG   // buffs do kit que a Skill dá (Numinosity, bônus de CRIT DMG da Sparkle)
    phase = "Fim das ações";
    ultNow("(no fim das ações do turno)", () => true);   // Ult marcada para o fim (ou para depois de mais usos do que o turno teve)
    runAll("afterAction", X);                // SP guardado voltando, renovação do ataque conjunto…
    if (usesSP) e.sp = sp.cur;
  };
  U.forEach((u) => { u.base = u.spd; u.mods = []; });
  U.forEach((u) => { if (u.join) u.dormant = true; u.n = 0; u.next = u.dormant ? Infinity : Math.max(0, 10000 - 100 * (u.S + ((u.k < 2 && KS[u.slot] && KS[u.slot].startAdv) || 0))) / u.spd; });   // startAdv do kit soma ao avanço de início da tela
  const ign = rules.filter((ru) => (ru.a !== -2 && !U.some((u) => u.slot === ru.a)) || (ru.t !== -3 && !U.some((u) => u.slot === ru.t))).length;
  const ev = [], avEv = [], ultLog = [];   // ultLog: toda Ult que saiu { av, slot, name, host: { k, i, n, x, who } (a ação em que saiu), when } — vai em sim.ults
  rules.forEach((ru) => { if (ru.avs) ru.avs.forEach((x) => avEv.push({ av: x, ru, done: false })); });
  avEv.sort((p, q) => p.av - q.av);
  const nm = inp.names, xtra = new Map();
  const chg = (t, T) => { const s = spdOf(t), rem = (t.next - T) * t.spd; t.spd = s; t.next = T + rem / s; U.forEach((m) => { if (m.own === t.slot) { m.base = (t.spd * m.pc) / 100; chg(m, T); } }); };
  const fire = (ru, T, src) => {
    const ts = ru.t === -3 ? U.filter((u) => u.slot >= 0 && u.slot <= 3) : U.filter((u) => u.slot === ru.t); if (!ts.length) return;
    if (ru.pct) ts.forEach((t) => { t.next = Math.max(T, t.next - (100 * ru.pct) / t.spd); });
    // SPD de regra: mesma regra + mesmo buff renova (não soma), como os buffs de kit (src por regra)
    if (ru.spd && ru.spd.length) ts.forEach((t) => { ru.spd.forEach((m, mi) => { const src = `regra:${ru.ri != null ? ru.ri : rules.indexOf(ru)}:${mi}`; putMod(t, makeMod({ p: m.p, base: m.b }, m.n || 1e9, src, true)); }); chg(t, T); });
    if (ru.extra) ts.forEach((t) => xtra.set(t, (xtra.get(t) || 0) + ru.extra));
    if (ru.sp) sp.cur = Math.max(0, Math.min(sp.max, sp.cur + ru.sp));
    const what = [ru.pct ? (ru.pct > 0 ? `+${ru.pct}%` : `atraso ${-ru.pct}%`) : "", ...(ru.spd || []).map((m) => `SPD ${m.p > 0 ? "+" : ""}${m.p}%${m.b != null ? " da base " + m.b : ""}${m.n ? " x" + m.n : ""}`), ru.extra ? `+${ru.extra} extra` : "", ru.sp ? `${ru.sp > 0 ? "+" : ""}${ru.sp} SP` : ""].filter(Boolean).join(" ");
    ev.push({ mark: true, av: T, ri: ru.ri, text: `↳ ${ru.o >= 0 ? nm[ru.o] : src}: ${what} > ${ru.t === -3 ? "time todo" : ts[0].name}${ru.t !== -3 && ru.pct ? ` (age em ${ts[0].next.toFixed(1)} AV)` : ""}` });
  };
  // Avanços causados no MEIO de uma ação (Ult com DDD/Eagle, Skill da Sparkle) ficam numa fila e valem quando a ação acaba: o próximo turno de quem está agindo só é calculado no fim da ação e apagaria o avanço.
  const advQ = [], applyAdv = (T) => { while (advQ.length) { const q = advQ.shift(), ts = q.slots ? U.filter((u) => q.slots.includes(u.slot)) : U.filter((u) => u.slot >= 0 && u.slot <= 3); ts.forEach((t) => { t.next = Math.max(T, t.next - (100 * q.pct) / t.spd); }); } };
  const pendX = [];   // turnos extras com rótulo: o SP deles é contado depois que a ação que os causou registra o próprio SP
  const flush = (T) => {
    const q = [...xtra]; xtra.clear();
    q.forEach(([u, k]) => {
      for (let j = 1; j <= Math.min(k, 8); j++) {
        const ex = { av: T, who: u.name, n: u.n, k: u.k, i: u.i, slot: u.slot, x: j }; ev.push(ex);
        const kx = (u.k === 0 ? 0 : u.i + 1) + ":" + u.n + "x" + j;
        if (usesSP && u.k < 2 && (labels[kx] || ((inp.ultList || {})[kx] || []).length)) pendX.push({ u, ex, j, T });   // só turno extra com rótulo mexe no SP (sem rótulo, tudo como antes)
      }
    });
  };
  const runX = () => { while (pendX.length) { const { u, ex, j, T } = pendX.shift(); curT = T; spStep(u, ex, j); phase = "Fim do turno"; afterBuffs(u, T); applyAdv(T); ex.buffs = bSnap(u); ex.sp = sp.cur; if (ENG[u.slot]) { ex.en = r2(ENG[u.slot].cur); ex.enMax = ENG[u.slot].max; } runOwn("expose", u.slot, { e: ex }); flush(T); } };   // flush: a Ult não sai em turno extra, mas outro efeito pode dar mais turnos
  // Buffs de SPD — do kit (kit.spdBuff) e manuais (inp.spdBuffs). SPD em batalha = base × (1 + p%) + f (SPD fixo).
  // Duração em ações do próprio alvo: um buff dado na ação do alvo vale para as PRÓXIMAS `turns` ações; renova (não acumula) com a mesma origem.
  const fmt2 = (x) => Math.round(x * 100) / 100, spdInfo = [], BF = [];
  Object.keys(KS).forEach((q) => {
    const b = KS[q].spdBuff; if (!b) return; const f = ((b.base || 0) * (b.pct || 0)) / 100, src = b.label || KS[q].name;
    BF.push({ slot: +q, f, turns: b.mode === "always" ? 0 : b.turns, on: "start", src });
    if (b.mode === "kit") BF.push({ slot: +q, f, turns: b.turns, on: "enh", src });   // renova depois da Skill aprimorada
  });
  Object.keys(KS).forEach((q) => {   // cones de SPD: River Flows in Spring (% do portador, sempre) e Mediation (+SPD fixo para todos os aliados na 1ª ação de cada um)
    const L = KS[q].lcSpd, M = KS[q].startSpd;
    if (L) BF.push({ slot: +q, p: L.p, turns: 0, on: "start", src: L.src });
    if (M) U.filter((u) => u.slot >= 0 && u.slot <= 3).forEach((u) => BF.push({ slot: u.slot, f: M.f, turns: 1, on: "start", src: M.src }));
  });
  (inp.spdBuffs || []).forEach((b) => BF.push({ ...b, src: b.src || "manual" }));
  const addMod = (t, b, T, own) => { putMod(t, makeMod(b, b.turns ? b.turns + (own ? 1 : 0) : 1e9, b.src)); chg(t, T); };
  const spdBuff = (who, f, turns, src) => {   // buff de SPD fixo com duração em ações do alvo, dado no meio da luta (Echoes of the Coffin: +SPD em todos por 1 turno depois da Ult). who: "allies" | slot
    const acting = curA ? curA.slot : -1, ts = U.filter((u) => u.slot >= 0 && u.slot <= 3 && !u.dormant && (who === "allies" || u.slot === who));
    ts.forEach((u) => { putMod(u, makeMod({ f }, turns + (u.slot === acting ? 1 : 0), src)); chg(u, curT); });   // quem está agindo já gasta este turno: a duração começa no próximo
    if (ts.length) note({ av: curT }, `↳ ${src}: SPD +${fmt2(f)} em ${ts.length > 1 ? "todos os aliados" : ts[0].name} por ${turns} turno${turns > 1 ? "s" : ""}`);
  };
  const bTxt = (b) => `SPD +${b.f ? fmt2(b.f) : fmt2(b.p) + "%"}${b.turns ? ` por ${b.turns} ações` : " (sempre)"} · ${b.src}`;
  BF.filter((b) => b.on === "start").forEach((b) => { const t = U.find((u) => u.slot === b.slot); if (t) { addMod(t, b, 0, false); spdInfo.push(`${t.name}: ${bTxt(b)}`); } });
  const spdStart = U.filter((u) => u.k < 2).map((u) => ({ name: u.name, spd: u.spd }));   // SPD em batalha no início (com buffs)
  U.forEach((u) => { const k = u.k < 2 && KS[u.slot]; if (k && k.startAdv) ev.push({ mark: true, av: 0, ri: -1, text: `↳ ${k.name}: avanço de ${k.startAdv}% no início da luta (age em ${u.next.toFixed(1)} AV)`, ph: "Início da luta" }); });
  const tdel = Math.max(0, ...kl.map((k) => k.techDelay || 0));   // Técnica que atrasa os inimigos (kit.techDelay, só com a Técnica marcada); só vale 1 Dimensão: fica o maior
  if (tdel > 0) { const who = kl.find((k) => k.techDelay === tdel); U.forEach((u) => { if (u.k === 2) u.next += (100 * tdel) / u.spd; }); if (U.some((u) => u.k === 2)) ev.push({ mark: true, av: 0, ri: -1, text: `↳ ${who.name}: Técnica atrasa os inimigos em ${tdel}%`, ph: "Início da luta" }); }
  phase = "Início da luta"; insts.forEach((i) => { if (!i.m.start) return; const a = U.find((u) => u.slot === i.slot && u.k < 2); if (a) i.m.start(i, mkX(a, { av: 0 }, {})); }); applyAdv(0);   // start: gancho do início da luta (Técnica da Castorice invoca o Netherwing)
  const afterBuffs = (a, T) => BF.forEach((b) => { if (b.slot === a.slot && ((b.on === "after" && a.n === b.n) || (b.on === "enh" && enhNow))) { const had = a.mods.some((m) => m.src === b.src); addMod(a, b, T, true); note({ av: T }, `↳ ${a.name}: ${bTxt(b)}${had ? " · renovado" : ""}`); } });
  // ── Buffs com duração (kit.buffs): { id, name, icon, on: "U" | "S" | "start" (ou lista), who: "self" | "allies" | "target" | "enemies", turns,
  //    tick: "start" (diminui no INÍCIO de cada turno de quem tem o buff: Zona/Numinosity da Tribbie) | "end" (no fim), needTech (só no início da batalha, com a Técnica), field (aparece em todas as linhas) }.
  // Quem usa a Ult/Skill no meio do turno de outro não gasta a duração: ela só diminui nos turnos de quem tem o buff. SPD (kit e manual) usa a mesma exibição via mods.
  const BL = [];
  const bHolders = (def, owner, ctx) => {
    const al = () => U.filter((u) => u.slot >= 0 && u.slot <= 3), en = () => U.filter((u) => u.k === 2);
    if (def.who === "allies") return al(); if (def.who === "enemies") return en(); if (def.who === "enemy") return en().slice(0, 1);   // enemy: o alvo (1º inimigo da lista)
    if (def.who === "actor") return ctx && ctx.all ? al() : ctx && ctx.actor && ctx.actor.k < 2 ? [ctx.actor] : [];   // quem agiu (ou todos, se a Ult devolveu SP ao time)
    if (def.who === "supp") return U.filter((u) => { const v = (inp.memoTarget || {})[owner]; return v !== undefined && v !== "" && u.slot === Number(v); });   // alvo do Apoio do memoespírito (inp.memoTarget)
    if (def.who === "target") return U.filter((u) => { const v = (inp.skillAdv || {})[owner]; return v !== undefined && v !== "" && u.slot === Number(v); });
    return U.filter((u) => u.slot === owner);
  };
  const tn = (n) => `${n} turno${n > 1 ? "s" : ""}`;
  const bApply = (when, owner, T, actor, ctx) => { const k = KS[owner]; if (!k) return; (k.buffs || []).forEach((def) => {
    if (!([].concat(def.on)).includes(when) || (when === "start" && def.needTech && !k.tech) || (def.minSp && sp.cur < def.minSp)) return;
    const fresh = [], renewed = [];
    bHolders(def, owner, ctx).forEach((h) => {
      const key = owner + ":" + def.id + ":" + h.slot, old = BL.find((b) => b.key === key), left = def.turns + (def.tick === "end" && h.slot === actor ? 1 : 0);   // "end" aplicado no turno do próprio dono: esse turno não conta
      if (old) { if (old.left !== left) renewed.push(h); old.left = left; } else { BL.push({ key, def, owner, holder: h, left }); fresh.push(h); }
    });
    const who = (l) => (l.length === 1 && l[0].slot === owner ? "" : ` em ${l.map((h) => h.name).join(", ")}`);   // uma linha por grupo (Cipher no time todo = 1 linha)
    if (fresh.length) note({ av: T }, `↳ ${k.name}: ${def.name}${who(fresh)} · ativo por ${tn(def.turns)}`);
    if (renewed.length && !def.quiet) note({ av: T }, `↳ ${k.name}: ${def.name}${who(renewed)} · renovado (volta a ${tn(def.turns)})`);   // quiet: buffs que renovam a toda ação não geram linha
  }); };
  let curA = null;   // unidade agindo (buffs "de quem agiu")
  const bFire = (when, ctx) => Object.keys(KS).forEach((q) => bApply(when, +q, curT, curA ? curA.slot : -1, ctx));
  gainHook = () => { if (curA) bFire("gain", {}); };
  const bTick = (a, T, phase) => BL.filter((b) => b.holder === a && b.def.tick === phase).forEach((b) => { if (--b.left <= 0) { BL.splice(BL.indexOf(b), 1); note({ av: T }, `↳ ${KS[b.owner].name}: ${b.def.name}${a.slot !== b.owner ? ` em ${a.name}` : ""} · expirou`); } });
  const bSnap = () => [   // todos os buffs ativos agora: { n nome, ic ícone, l turnos que restam, h quem tem, o de quem veio, t quando diminui }
    ...BL.map((b) => ({ n: b.def.name, ic: b.def.icon || "✚", l: b.left, h: b.holder.name, o: KS[b.owner].name, t: b.def.tick })),
    ...U.flatMap((u) => u.mods.filter((m) => m.left < 1e8).map((m) => ({ n: modName(m), ic: "🚀", l: m.left, h: u.name, o: "", t: "end" }))),
  ];
  Object.keys(KS).forEach((q) => bApply("start", +q, 0, -1));
  let nAct = 0, guard = 0;
  // e0.tie = nomes das unidades com quem a ação empatou no AV.
  // Empate de AV (diferença ≤ 1e-9): por padrão age quem vem primeiro na lista (foco, aliados, inimigos, invocações).
  // inp.tieBreak = "enemyFirst" faz os inimigos agirem primeiro nos empates — o pior caso, para conferir se a conta aguenta.
  const prio = inp.tieBreak === "enemyFirst" ? (u) => (u.k === 2 ? 0 : 1) : () => 0, MAXACT = 250, MAXLOOP = 3000;
  while (nAct < MAXACT && guard++ < MAXLOOP) {
    const a = pickNext(U, prio);
    const pend = avEv.find((x) => !x.done && x.av < a.next - 1e-9 && x.av <= base + 1e-9);
    if (pend) { pend.done = true; fire(pend.ru, pend.av, `no AV ${pend.av}`); flush(pend.av); runX(); continue; }
    if (a.next > base + 1e-9) break;
    const T = a.next, tied = tiedWith(U, a); a.n++; nAct++; const e0 = { av: T, who: a.name, n: a.n, k: a.k, i: a.i, slot: a.slot }; if (tied.length) e0.tie = tied.map((u) => u.name); ev.push(e0); if (opt.stop && opt.stop(e0)) break; curT = T; phase = undefined; curA = null; if (a.k >= 2) { phase = "Início do turno"; bTick(a, T, "start"); } if (a.inst) unitAct(a, e0); else spStep(a, e0); if (a.k === 2) enemyTurn(a, e0);   // ataques inimigos registrados na tela (inp.eAtk) e o gancho enemyAct
    phase = "Fim do turno"; afterBuffs(a, T); if (a.k === 2) defTick(T);   // DEF− dos inimigos: cai 1 turno a cada ação de inimigo
    if (!a.dormant) a.next = T + 10000 / a.spd;   // dormente = saiu da luta nesta ação (derrotado): continua fora da fila
    if (a.mods.length) { const gone = tickMods(a); if (gone.length) { gone.forEach((m) => note({ av: T }, `↳ ${a.name}: ${modName(m)} · expirou`)); chg(a, T); } }
    bTick(a, T, "end");
    applyAdv(T);
    U.forEach((u) => { if (u.dormant && u.join && u.join.a === a.slot && u.join.n === a.n && summonUnit(u, T)) note({ av: T }, `↳ 🔹 ${u.name} entra em campo (depois da ${a.n}ª ação de ${a.name}) · age em ${u.next.toFixed(1)} AV`); });   // invocação com join: entra depois da ação nº n do dono
    const mine = (ru) => ru.a === a.slot && (!ru.ns || ru.ns.has(a.n)), src = `${a.name} (${a.n}ª ação)`;
    rules.forEach((ru) => { if (mine(ru) && ru.w === "d") fire(ru, T, src); });
    flush(T);
    rules.forEach((ru) => { if (mine(ru) && ru.w !== "d") fire(ru, T, src); });
    avEv.forEach((x) => { if (!x.done && x.av <= T + 1e-9) { x.done = true; fire(x.ru, T, `no AV ${x.av}`); } });
    flush(T);
    e0.buffs = bSnap(a);
    if (usesSP && a.k < 2) { e0.sp = sp.cur; if (ENG[a.slot]) { e0.en = r2(ENG[a.slot].cur); e0.enMax = ENG[a.slot].max; } runOwn("expose", a.slot, { e: e0 }); }   // SP exibido na ação: depois do rótulo e das regras dessa ação
    insts.forEach((q) => { if (q.m.rowInfo) q.m.rowInfo(q, mkX(a, e0, {})); });   // rowInfo: dados extras da linha de QUALQUER ação (HP na linha do tempo)
    runX();
  }
  // truncated: a simulação parou nos limites de segurança (250 ações / 3000 passos) com ações ainda dentro do AV pedido — o resultado está incompleto
  const truncated = (nAct >= MAXACT || guard >= MAXLOOP) && U.some((u) => u.next <= base + 1e-9);
  return { ev, ults: ultLog, units: U, ign, truncated, usesSP, sp: sp.cur, spStart, spMax: sp.max, kitNames: kl.map((k) => k.name), hasUlt: !!uw || Object.keys(ENG).length > 0 || insts.some((i) => i.m.hasUlt), ultCasters: Object.keys(ENG).length ? Object.keys(ENG).map((q) => ({ slot: +q, name: KS[q].name, max: ENG[q].max })) : uw ? [{ slot: uw.slot, name: uw.kit.name }] : [], energyOn: Object.keys(ENG).length > 0, energyInit: Object.fromEntries(Object.keys(ENG).map((q) => [q, { cur: r2(ENG[q].init), max: ENG[q].max }])), spdInfo, spdStart, hasGem: insts.some((i) => i.m.key === "gem") };
}

// A condição como função da SPD: ok(v) simula com a unidade `slot` valendo v e diz se a condição vale.
//   cond: { type: "acts", n, av }  ou  { type: "before", k, m, vs }
function okFn(inp, slot, cond) {
  // `stop`: o solver só precisa saber se a condição valeu; a simulação para na ação que decide (ev fica truncado ali, e a conta abaixo dá o mesmo resultado de simular tudo)
  const stop = cond.type === "acts" ? (e) => e.slot === slot && e.n >= cond.n : (e) => (e.slot === slot && e.n === cond.k) || (e.slot === cond.vs && e.n === cond.m);
  return (v) => {
    const s = simulate(inp, { spd: { slot, value: v }, base: cond.type === "acts" ? cond.av : undefined, stop });
    const mine = s.ev.filter((e) => !e.mark && !e.x && e.slot === slot);
    if (cond.type === "acts") return mine.filter((e) => e.av <= cond.av + 1e-9).length >= cond.n;
    const a = mine.find((e) => e.n === cond.k); if (!a) return false;
    const b = s.ev.find((e) => !e.mark && !e.x && e.slot === cond.vs && e.n === cond.m);
    return !b || s.ev.indexOf(a) < s.ev.indexOf(b);
  };
}

// menor SPD (passo 0,01) de uma unidade que cumpre a condição; null se nem com `hi`. `stable` = continua valendo com +3 e +10 SPD.
function solve(inp, slot, cond, hi) {
  hi = hi || 500;
  const ok = okFn(inp, slot, cond);
  let v1 = null; for (let v = 1; v <= hi; v++) if (ok(v)) { v1 = v; break; }
  if (v1 === null) return null;
  let f = v1; if (v1 > 1) for (let c = Math.round((v1 - 1) * 100) + 1; c <= v1 * 100; c++) if (ok(c / 100)) { f = c / 100; break; }
  return { spd: f, stable: ok(Math.min(hi, f + 3)) && ok(Math.min(hi, f + 10)) };
}

// TODAS as faixas de SPD que cumprem a condição, com bordas exatas (0,01). Varre de `step` em `step` SPD (padrão 0,5) e refina cada
// borda por bisseção. Faixa mais estreita que `step` pode passar despercebida. Devolve null se nenhuma SPD até `hi` cumpre.
//   → { ranges: [[de, até], …], min, open (a última faixa vai até `hi`: mais SPD nunca atrapalha), hi }
// solveRangesIter é a mesma conta como gerador: cada `yield` devolve o progresso (0 a 1) e o `return` final é o resultado; a tela
// consome em blocos curtos (sem travar) e mostra "calculando… N%". solveRanges roda tudo de uma vez, com o mesmo resultado.
function* solveRangesIter(inp, slot, cond, o) {
  o = o || {}; const lo = o.lo || 1, hi = o.hi || 500, step = o.step || 0.5, ok = okFn(inp, slot, cond);
  const edge = (a, b, rising) => {   // a e b têm resultados opostos; acha a borda com precisão de 0,01
    let l = Math.round(a * 100), h = Math.round(b * 100);
    while (h - l > 1) { const m = (l + h) >> 1, r = ok(m / 100); if (rising ? r : !r) h = m; else l = m; }
    return (rising ? h : l) / 100;
  };
  const xs = []; for (let v = lo; v < hi - 1e-9; v += step) xs.push(Math.round(v * 100) / 100); xs.push(hi);
  const ranges = []; let start = null, prev = null, prevOk = false;
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i], r = ok(v);
    if (r && !prevOk) start = prev === null ? v : edge(prev, v, true);
    else if (!r && prevOk) { ranges.push([start, edge(prev, v, false)]); start = null; }
    prev = v; prevOk = r; yield (i + 1) / xs.length;
  }
  if (prevOk) ranges.push([start, hi]);
  return ranges.length ? { ranges, min: ranges[0][0], open: prevOk, hi } : null;
}
function solveRanges(inp, slot, cond, o) { const g = solveRangesIter(inp, slot, cond, o); let r; do { r = g.next(); } while (!r.done); return r.value; }

const api = { simulate, solve, solveRanges, solveRangesIter, check: okFn };
if (typeof module !== "undefined") module.exports = api; else root.HSREngine = api;
})(typeof window !== "undefined" ? window : globalThis);
