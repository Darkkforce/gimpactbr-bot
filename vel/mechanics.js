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
//
// CONTEXTO X (ações): { a (quem agiu), e (evento), L (rótulo B/S/U), n, kit (kit de quem agiu), d (kit[L]), sp, gain(n), note(e, texto), enh, when, j }
//   X.attack(slot, tg) registra um ataque de aliado (dispara allyAttack e a energia por alvo da Tribbie); X.allyEnergy(slot, tg) só a energia; X.energyOf(slot) · X.kitOf(slot)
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
  afterAction: (i, X) => {
    if (!(X.L && (!X.d || X.d.atk !== false))) return;   // só ataques (Skill/Ult sem dano não ativam)
    fuHit(i, X, X.a.slot);
  },
  allyAttack: (i, X) => fuHit(i, X, X.attacker),   // qualquer outro ataque de aliado: ataque conjunto, Ult marcada pelo ⚡, ataque extra do Talento da Tribbie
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

const api = { list, register, keys: () => list.map((m) => m.key) };
if (typeof module !== "undefined") module.exports = api; else root.HSRMech = api;
})(typeof window !== "undefined" ? window : globalThis);
