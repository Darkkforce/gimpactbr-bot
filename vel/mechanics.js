// vel/mechanics.js — mecânicas próprias de personagens, plugáveis no motor (engine.js).
//
// POR QUE EXISTE: a maior parte de um personagem é DADO (limite de SP, custo das skills, buff de SPD, eidolons — ver kits.data.js).
// Mas alguns têm regras que não cabem em número: Gem Energy da Rin, SP guardado da Sparkle, Cargas do Archer…
// Cada uma dessas vira uma "mecânica": um objeto com ganchos que o motor chama nos momentos certos.
// O kit liga a mecânica pela CHAVE dela (ex.: kit.gem = { … } liga a mecânica "gem"). Personagem novo que só usa
// campos genéricos não precisa de nada aqui; personagem com regra inédita ganha uma mecânica nova (register) — sem mexer no motor.
//
// ESTRUTURA DE UMA MECÂNICA
//   key        campo do kit que a ativa (kit[key] truthy)
//   resolve?   (dados do personagem, { eid, tech }) → valor do campo no kit já resolvido (eidolon/técnica aplicados)
//   create?    (kit, slot, { kits }) → estado da instância (cada personagem com o kit tem a sua)
//   order?     { <gancho>: n } ordem de execução quando várias mecânicas respondem ao mesmo gancho (padrão: ordem de registro)
//   ultWindow? (kit) → true se este kit tem Ult que o jogador marca para sair no turno de outro aliado (botão ⚡)
//   units?     (kit, slot) → [{ id, name, spd, i, slot }]  unidades que a mecânica traz para a luta (memoespírito). Nascem dormentes (fora da fila de AV); inst.units[id] = a unidade.
//              Convenção de slots: memoespírito do personagem `s` usa slot 20+s e i 10+s (slots 4–9 são das invocações da tela, 10+ dos inimigos, 20–23 dos memoespíritos).
//
// GANCHOS (todos opcionais; `inst` = instância, `X` = contexto da ação)
//   spChange(inst, X)     qualquer mudança de SP, de qualquer fonte. X = { from, to }
//   skill(inst, X)        o dono usou a Skill; devolve true se tratou o gasto sozinho (Skill aprimorada)
//   skillUse(inst, X)     depois de cada uso da Skill por QUALQUER aliado (X.j = nº do uso no turno)
//   ultSp(inst, X)        a Ult do dono mexe no SP; devolve true se tratou (senão o motor aplica kit.U.sp simples)
//   ult(inst, X)          efeitos extras da Ult do dono (Gem, Cargas…)
//   anyUlt(inst, X)       depois da Ult de QUALQUER aliado, inclusive do dono. X.caster = slot de quem usou
//   allyAttack(inst, X)   um aliado atacou fora do fluxo normal da ação (ataque conjunto, Ult marcada pelo ⚡, ataque extra). X.attacker = slot de quem atacou, X.tg = tipo
//   afterAction(inst, X)  fim da ação de QUALQUER aliado
//   expose(inst, X)       campos extras para mostrar no evento do dono (ex.: 💎)
//   basic(inst, X)        o dono vai usar o Básico: pode aprimorá-lo (X.enh = true; X.enhName, X.enB = Energia, X.tg = alvos); devolve true se aprimorou
//   energyGain(inst, X)   qualquer aliado com Energia no modelo ganhou Energia. X.src = slot de quem ganhou, X.g = quanto (já com ERR), X.eff = quanto de fato entrou (0 com a Energia cheia)
//   act(inst, X)          turno de uma unidade declarada por `units` (X.a = a unidade): o que ela faz quando age. Sem rótulo, sem SP.
//
// CONTEXTO X (ações): { a (quem agiu), e (evento), L (rótulo B/S/U), n, kit (kit de quem agiu), d (kit[L]), sp, gain(n), note(e, texto), enh, when, j }
//   X.attack(slot, tg) registra um ataque de aliado (dispara allyAttack e a energia por alvo da Tribbie); X.allyEnergy(slot, tg) só a energia; X.energyOf(slot) · X.kitOf(slot)
//   Invocação no meio da luta: X.summon(u[, { adv }]) põe a unidade dormente em campo (age em 10000/SPD de AV; adv = % de avanço já na entrada) · X.dismiss(u) tira (derrotada; perde os buffs)
//   X.advance(u, pct) avança a unidade quando a ação em curso termina · X.unit(slot) · X.buff("support", dono) aplica os kit.buffs com esse gatilho · X.inp = a entrada do motor
//   sp.cur lê/escreve o SP (dispara spChange); sp.silent(v) escreve sem disparar; sp.max é o limite.
(function (root) {
const list = [];
const register = (m) => { if (list.some((x) => x.key === m.key)) throw new Error("mecânica repetida: " + m.key); list.push(m); return m; };

// ── Ataque extra por Cargas (Archer) ───────────────────────────────────────────────────────────
// kit.fu = { c0 (Cargas iniciais), max, sp }. Cada ataque de OUTRO aliado gasta 1 Carga e dá +sp. A Ult do dono dá Cargas (kit.U.ch).
const fuHit = (i, X, who) => {
  if (i.slot === who || !(i.ch > 0)) return;
  i.ch--; X.gain(i.kit.fu.sp);
  const m = X.note(X.e, `↳ ${i.kit.name}: ataque extra +${i.kit.fu.sp} SP (Cargas: ${i.ch})`), parts = [];
  const g = i.kit.energy && i.kit.energy.fu ? X.addEnergy(i.slot, i.kit.energy.fu) : 0; if (g) parts.push(`${i.kit.name} +${r2(g)}`);
  X.allyEnergy(i.slot, i.kit.fu.tg, 0, parts);   // o próprio ataque extra também é um ataque de aliado (Tribbie ganha energia)
  if (parts.length) m.text += ` · Energia: ${parts.join(", ")}`;   // quem recebe, na mesma linha
};
register({
  key: "fu",
  order: { afterAction: 0 },
  resolve: (d, { tech }) => ({ ...d.fu, c0: d.fu.c0 + (tech ? d.techCharges || 0 : 0) }),
  create: (kit) => ({ ch: kit.fu.c0 }),
  ult: (i, X) => { if (i.kit.U.ch) i.ch = Math.min(i.kit.fu.max, i.ch + i.kit.U.ch); },
  allyAttack: (i, X) => fuHit(i, X, X.attacker),   // qualquer ataque de outro aliado, NO MOMENTO do golpe: Básico/Skill/Ult, ataque conjunto, Ult marcada pelo ⚡, ataque extra do Talento da Tribbie
});

// ── SP guardado da Ult (Sparkle) ───────────────────────────────────────────────────────────────
// kit.bank = máx. guardado. A Ult recupera SP até o limite e guarda o excesso; ele volta quando o turno de um aliado termina abaixo do limite.
register({
  key: "bank",
  order: { afterAction: 1 },
  resolve: (d) => d.bank,
  create: () => ({ bank: 0 }),
  ultWindow: (kit) => !!(kit.U && kit.U.sp > 0),
  ultSp: (i, X) => {
    const inc = i.kit.U.sp || 0; if (!(inc > 0)) return false;
    const sp = X.sp, got = Math.min(inc, Math.max(0, sp.max - sp.cur)); sp.cur += got;
    if (X.when) X.note(X.e, `↳ ${i.kit.name}: Ult +${inc} SP ${X.when}`);   // Ult marcada para o turno de outro aliado
    i.bank = Math.min(i.kit.bank, i.bank + inc - got);
    if (inc > got) X.note(X.e, `↳ ${i.kit.name}: excesso de ${inc - got} SP guardado (total ${i.bank})`);
    return true;
  },
  afterAction: (i, X) => {
    if (i.bank > 0 && X.sp.cur < X.sp.max) { const x = Math.min(i.bank, X.sp.max - X.sp.cur); X.gain(x); i.bank -= x; X.note(X.e, `↳ ${i.kit.name}: SP guardado devolve +${x} (restam ${i.bank})`); }
  },
});

// ── Gem Energy + Skill aprimorada (Rin) ────────────────────────────────────────────────────────
// kit.gem = { start, ult }. +1 Gem por SP gasto/recuperado por qualquer aliado; a Ult dá +ult. A Skill aprimorada (kit.S.enh = { min, gem, to, per })
// vale com SP ≥ min ou Gem ≥ gem: gasta SP até sobrar `to` (+per Gem por SP) e depois 3 Gem por repetição.
register({
  key: "gem",
  resolve: (d, { tech }) => ({ start: d.gem.start + (tech ? d.gem.techStart : 0), ult: d.gem.ult }),
  create: (kit) => ({ gem: kit.gem.start }),
  spChange: (i, X) => { i.gem += Math.abs(X.to - X.from); },
  skill: (i, X) => {
    const d = X.d, sp = X.sp; if (!d.enh || !(sp.cur >= d.enh.min || i.gem >= d.enh.gem)) return false;
    X.enh = true; const take = Math.max(0, sp.cur - d.enh.to);
    sp.silent(sp.cur - take); i.gem += take * d.enh.per; let c = 0; for (; i.gem >= 3 && c < 33; c++) i.gem -= 3; X.bounces = c;   // cada repetição é mais um alvo atingido (energia da Tribbie)
    return true;
  },
  ult: (i) => { if (i.kit.gem.ult) i.gem += i.kit.gem.ult; },
  expose: (i, X) => { X.e.gem = i.gem; },
});

// ── Ataque conjunto (Rin + Archer) ─────────────────────────────────────────────────────────────
// kit.joint = { by (id do kit parceiro), sp, atMost, uses }. Depois de uma Skill do parceiro, se o SP está ≤ atMost (ou no uso nº `uses`),
// dá +sp — uma vez por turno do dono, renovado quando o turno do dono termina.
register({
  key: "joint",
  order: { afterAction: 2 },
  resolve: (d) => ({ ...d.joint }),
  create: (kit, slot, { kits }) => { const q = Object.keys(kits).find((s) => kits[s].id === kit.joint.by); return { jt: false, arc: q === undefined ? undefined : +q }; },
  skillUse: (i, X) => {
    const J = i.kit.joint; if (X.a.slot !== i.arc || i.jt) return;
    if (X.sp.cur <= J.atMost || X.j === J.uses) { i.jt = true; X.gain(J.sp); const m = X.note(X.e, `↳ ataque conjunto (${i.kit.name} + ${X.kit.name}): +${J.sp} SP`), parts = [], g = i.kit.energy && i.kit.energy.joint ? X.addEnergy(i.slot, i.kit.energy.joint) : 0; if (g) parts.push(`${i.kit.name} +${r2(g)}`); X.attack(i.slot, J.tg, 0, parts); if (parts.length) m.text += ` · Energia: ${parts.join(", ")}`; }   // o ataque conjunto é um ataque de aliado: ativa o ataque extra do Archer
  },
  afterAction: (i, X) => { if (X.a.slot === i.slot) i.jt = false; },
});

// ── Ataque extra do Talento depois da Ult de outro aliado (Tribbie) ─────────────────────────────
// kit.fua = { en (Energia que o ataque extra dá ao dono), self? (E6: também dispara depois da Ult do próprio dono) }.
// Dispara 1× por personagem; quando o dono usa a Ult, o contador dos outros é zerado. Não gasta nem dá SP, mas conta como ataque de aliado (ativa o ataque extra do Archer).
const r2 = (x) => Math.round(x * 100) / 100;
register({
  key: "fua",
  create: () => ({ used: new Set() }),
  anyUlt: (i, X) => {
    const c = X.caster, strike = (why) => {
      const b = X.energyOf(i.slot), m = X.note(X.e, `↳ ${i.kit.name}: ataque extra do Talento (${why})`);   // sem o modelo de Energia o ataque extra só vale como ataque de aliado
      if (b !== undefined) { X.addEnergy(i.slot, i.kit.fua.en); m.text += ` · Energia ${r2(b)} → ${r2(X.energyOf(i.slot))}`; }
      X.attack(i.slot, i.kit.fua.tg);   // é um ataque: ativa o ataque extra do Archer
    };
    if (c === i.slot) { i.used.clear(); if (i.kit.fua.self) strike("depois da própria Ult · E6"); return; }
    if (i.used.has(c)) return; i.used.add(c);
    strike(`depois da Ult de ${X.kitOf(c).name}`);
  },
});

// ── Memoespírito com Charge (Desbravador da Recordação: Mem) ────────────────────────────────────
// kit.memo = { name, spd (SPD fixa do Mem), per (Energia dos aliados para 1% de Charge), summon (Charge ao entrar), first (Charge extra na 1ª vez), skill (Skill com o Mem em campo), ult, baddies, joint (ataque conjunto),
//              en (Energia que cada ação do Mem dá ao dono), reset (Charge depois do Apoio), epic (máx. de pilhas), enhEn (Energia do Básico aprimorado), adv (avanço do Apoio), back (avanço do dono quando o Mem some), bounces (golpes aleatórios do Baddies) }
// Skill/Ult do dono chamam o Mem (X.summon). Charge 100% → o Mem age logo depois da ação em curso e usa o Apoio (avança o aliado de inp.memoTarget e aplica o buff "support" do kit); senão usa Baddies! Trouble!.
// Ult dá 1 Epic; com Epic e o Mem em campo o Básico vira o ataque conjunto (gasta 1 Epic, +joint de Charge). inp.memoGone = { dono: n } faz o Mem sumir depois da ação nº n dele (o dono avança `back`%).
const r1 = (x) => Math.round(x * 10) / 10;
const memoU = (i) => i.units.mem;
const memoCharge = (i, X, pct, why) => {   // Charge só existe com o Mem em campo; chegou a 100%: ele age logo depois da ação em curso
  if (!i.on || !(pct > 0)) return;
  i.charge = Math.min(100, i.charge + pct);
  if (!i.ready && i.charge >= 100) { i.ready = true; X.advance(memoU(i), 100); X.note(X.e, `↳ ${memoU(i).name}: Charge em 100% (${why}) · age logo depois desta ação e usa “Lemme! Help You!”`); }
};
const memoEnter = (i, X) => {
  const M = i.kit.memo, u = memoU(i), first = !i.seen; i.seen = true;
  X.summon(u); i.on = true; i.charge = 0; i.ready = false; i.acc = 0;
  X.note(X.e, `↳ ${i.kit.name}: invoca ${u.name} (SPD ${r2(u.spd)}) · age em ${u.next.toFixed(1)} AV`);
  memoCharge(i, X, M.summon + (first ? M.first : 0), "ao entrar");
};
register({
  key: "memo",
  resolve: (d) => ({ ...d.memo }),
  create: () => ({ on: false, charge: 0, acc: 0, ready: false, seen: false, epic: 0 }),
  units: (kit, slot) => [{ id: "mem", name: kit.memo.name, spd: kit.memo.spd, i: 10 + slot, slot: 20 + slot }],
  skillUse: (i, X) => {   // Skill do dono (I Choose You!)
    if (X.a.slot !== i.slot) return;
    if (!i.on) return memoEnter(i, X);
    X.note(X.e, `↳ ${i.kit.name}: I Choose You! cura ${memoU(i).name} (+${i.kit.memo.skill}% Charge)`); memoCharge(i, X, i.kit.memo.skill, "Skill");
  },
  ult: (i, X) => {   // Together, Mem!: invoca se preciso, +Charge, 1 Epic e o Mem ataca todos
    const M = i.kit.memo; if (!i.on) memoEnter(i, X);
    memoCharge(i, X, M.ult, "Ult"); i.epic = Math.min(M.epic, i.epic + 1);
    X.attack(memoU(i).slot, "aoe");   // o ataque é do Mem: conta como ataque de aliado (Archer, Tribbie)
  },
  basic: (i, X) => {   // Together, We Script Tomorrow! (Epic + Mem em campo)
    const M = i.kit.memo; if (!i.on || !(i.epic > 0)) return false;
    i.epic--; X.enh = true; X.enhName = "Básico aprimorado"; X.enB = M.enhEn; X.tg = "aoe";
    X.note(X.e, `↳ ${i.kit.name}: Together, We Script Tomorrow! — ataque conjunto com ${memoU(i).name} (Epic ${i.epic}/${M.epic})`);
    X.attack(memoU(i).slot, "aoe");   // a parte do Mem no ataque conjunto
    memoCharge(i, X, M.joint, "ataque conjunto"); return true;
  },
  energyGain: (i, X) => {   // a cada `per` de Energia que os aliados regeneram (no total), +1% de Charge
    if (!i.on || i.ready) return;
    i.acc += X.eff; const n = Math.floor(i.acc / i.kit.memo.per + 1e-9);
    if (n > 0) { i.acc -= n * i.kit.memo.per; memoCharge(i, X, n, "Energia do time"); }
  },
  act: (i, X) => {   // turno do Mem
    const M = i.kit.memo, u = X.a, e = X.e;
    if (i.ready) {   // Charge cheia: Lemme! Help You!
      const v = (X.inp.memoTarget || {})[i.slot], tu = v === undefined || v === "" ? null : X.unit(v);
      e.did = "Lemme! Help You!";
      if (!tu) X.note(e, `⚠ ${u.name}: Lemme! Help You! sem alvo — escolha o aliado em “Apoio do Mem” (card Kits)`);
      else { const self = tu === u; if (!self) X.advance(tu, M.adv); X.buff("support", i.slot); X.note(e, `↳ ${u.name}: Lemme! Help You! em ${tu.name}${self ? " (nele mesmo: sem avanço)" : ` · avança ${M.adv}%`} · Mem's Support por 3 turnos`); }
      i.charge = M.reset; i.ready = false;
    } else {         // Baddies! Trouble!: 4 golpes em inimigos aleatórios + 1 em todos
      e.did = "Baddies! Trouble!"; X.attack(u.slot, "aoe", M.bounces); memoCharge(i, X, M.baddies, "Baddies! Trouble!");
    }
    X.addEnergy(i.slot, M.en);   // Energia da ação do Mem vai para o dono (só com o modelo de Energia)
    const gone = (X.inp.memoGone || {})[i.slot];
    if (gone !== undefined && gone !== "" && u.n === Number(gone)) {   // derrotado depois desta ação: No... Regrets avança o dono
      X.dismiss(u); i.on = false; i.charge = 0; i.ready = false; i.acc = 0;
      X.advance(X.unit(i.slot), M.back); X.note(e, `↳ ${u.name} desaparece (derrotado) · ${i.kit.name} avança ${M.back}% (No... Regrets)`);
    }
    e.chg = i.on ? r1(i.charge) : undefined;
  },
  expose: (i, X) => { X.e.chg = i.on ? r1(i.charge) : undefined; X.e.epic = i.epic; },
});

const api = { list, register, keys: () => list.map((m) => m.key) };
if (typeof module !== "undefined") module.exports = api; else root.HSRMech = api;
})(typeof window !== "undefined" ? window : globalThis);
