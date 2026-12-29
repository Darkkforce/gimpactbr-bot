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
//   turnStart(inst, X)    início do turno do dono (antes dos gastos de SP): efeito próprio (E2 da Acheron)
//   skillBlock(inst, X)   true = o dono não pode usar a Skill agora (Mortenax Blade fora da Zona): a ação não acontece (e.short; escreva o motivo em X.e.blocked)
//   enemyAct(inst, X)     um inimigo agiu (X.a = o inimigo), sem dizer em quem
//   hit(inst, X)          o dono foi atingido por um ataque inimigo registrado na tela (X.a = o inimigo, X.target = slot, X.etype = st|bl|aoe): Charge e HP do Mortenax Blade
//   anyHit(inst, X)       qualquer aliado (ou memoespírito: X.memo = true, X.target = slot 20+dono) foi atingido. X.dmg = dano do golpe antes da DEF (campo d do ⚔; 0 se não informado)
//   heal(inst, X)         aliados foram curados (X.healTargets = slots, X.healFn({cur,max}) = HP curado em cada um, X.healWhy = texto). Quem rastreia HP (Castorice) restaura e converte
//   hpLost(inst, X)       um aliado perdeu HP (X.lostSlot): Skill da Castorice, golpe inimigo registrado. A Little Ica da Hyacine reage
//   hpDrain(inst, X)      consumo de X.drainPct% do HP atual de todos os aliados (cone Long May Rainbows): quem rastreia HP (Castorice) gasta, avisa hpLost e converte em Newbud; X.drainOut = { lost, who } recebe o resultado
//   afterEnemyAct(inst, X) fim da ação de um inimigo (depois dos golpes registrados)
//   memosprite: true      (campo da mecânica) a unidade dela é um memoespírito: pode ser alvo do ⚔ e a Energia do golpe vai para o dono
//   teamDebuff(inst, X)   true = agora TODO ataque de aliado aplica debuff nos inimigos (Zona do Mortenax Blade; Silver Wolf E2). Quem acumula por debuff (Acheron) pergunta a todas as mecânicas
//   hasUlt: true          a mecânica traz Ult que não usa Energia (pontos): a tela oferece “marcar Ult”
//   act(inst, X)          turno de uma unidade declarada por `units` (X.a = a unidade): o que ela faz quando age. Sem rótulo, sem SP.
//
// CONTEXTO X (ações): { a (quem agiu), e (evento), L (rótulo B/S/U), n, kit (kit de quem agiu), d (kit[L]), sp, gain(n), note(e, texto), enh, when, j }
//   X.heal(slots, fn, why) cura aliados (dispara heal) · X.hpLost(slot) avisa que um aliado perdeu HP (dispara hpLost) · X.hpDrain(pct, why, out) consome % do HP atual dos aliados (dispara hpDrain)
//   X.attack(slot, tg) registra um ataque de aliado (dispara allyAttack e a energia por alvo da Tribbie); X.allyEnergy(slot, tg) só a energia; X.energyOf(slot) · X.kitOf(slot)
//   Invocação no meio da luta: X.summon(u[, { adv }]) põe a unidade dormente em campo (age em 10000/SPD de AV; adv = % de avanço já na entrada) · X.dismiss(u) tira (derrotada; perde os buffs)
//   X.strike(slot, tg, kind) avisa as mecânicas (allyAttack) de um ataque que já pagou a própria Energia · X.attack(slot, tg, ex, sink, kind) registra um ataque (kind: B S U F M)
//   X.hooked("gancho") = instâncias que têm esse gancho · X.delay(u, pct) atrasa a unidade agora · X.addEnergy(slot, qtd[, true]) (true = regen fixo, sem ERR) · X.advance(u, pct) avança a unidade quando a ação em curso termina · X.unit(slot) · X.buff("support", dono) aplica os kit.buffs com esse gatilho · X.inp = a entrada do motor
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
  X.strike(i.slot, i.kit.fu.tg, "F");   // o ataque extra também conta para quem reage a ataques de aliado (Charge do Mortenax, debuff/EX1 da Acheron)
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

// ── Light Cone "Before the Tutorial Mission Starts" (Tutorial, Nihility): Energia ao atacar com DEF− ativo nos inimigos ──
// kit.tut = { en } (4 a 8 de Energia, vem do cone escolhido na lista do personagem). Cada ataque do PORTADOR com DEF− ativo (X.defActive(): aplicado por qualquer aliado e ainda dentro da duração) regenera `en`, 1× por ataque. O DEF− do próprio ataque já conta (o motor aplica antes dos ganchos). Regeneração fixa: não usa ERR.
register({
  key: "tut",
  create: () => ({}),
  allyAttack: (i, X) => {
    if (Number(X.attacker) !== i.slot || !X.defActive()) return;
    const g = X.addEnergy(i.slot, i.kit.tut.en, true); if (g) X.note(X.e, `↳ ${i.kit.name || "Portador"}: Tutorial +${r2(g)} de Energia (ataque com DEF− ativo)`);
  },
});

// ── Cones de Energia por ataque: Memories of the Past, Meshing Cogs (Harmonia) e Passkey (Erudição) ──
// kit.lcAtk = { en, name, hit?, skill? }. O PORTADOR ganha `en` de Energia ao atacar (hit: também ao ser atingido; skill: só depois da Skill), 1× por turno
// (= por ação em curso: a do portador, ou a do aliado em cuja ação o ataque extra dele saiu; ser atingido conta por ação de inimigo). Regeneração fixa: não usa ERR.
register({
  key: "lcAtk",
  create: () => ({ last: null, lastHit: null }),
  allyAttack: (i, X) => {
    const c = i.kit.lcAtk; if (Number(X.attacker) !== i.slot || X.kind === "M" || (c.skill && String(X.kind)[0] !== "S") || i.last === X.e) return;
    i.last = X.e; const g = X.addEnergy(i.slot, c.en, true); if (g) X.note(X.e, `↳ ${i.kit.name || "Portador"}: ${c.name} +${r2(g)} de Energia`);
  },
  hit: (i, X) => {
    const c = i.kit.lcAtk; if (!c.hit || i.lastHit === X.e) return;
    i.lastHit = X.e; const g = X.addEnergy(i.slot, c.en, true); if (g) X.note(X.e, `↳ ${i.kit.name || "Portador"}: ${c.name} +${r2(g)} de Energia (atingido)`);
  },
});

// ── Echoes of the Coffin (Abundância): Energia por inimigo atingido + SPD do time depois da Ult ──
// kit.lcEcho = { en, spd }. Depois de cada ataque do portador: `en` por inimigo diferente atingido (até 3 por ataque), fixa (sem ERR).
// Depois da Ult do portador: todos os aliados ganham +spd de SPD por 1 turno (a duração conta as ações de cada um).
register({
  key: "lcEcho",
  create: () => ({}),
  allyAttack: (i, X) => {
    if (Number(X.attacker) !== i.slot || X.kind === "M") return;
    const n = Math.min(3, X.hitsOf(X.tg)), g = X.addEnergy(i.slot, i.kit.lcEcho.en * n, true); if (g) X.note(X.e, `↳ ${i.kit.name || "Portador"}: Echoes of the Coffin +${r2(g)} de Energia (${n} alvo${n > 1 ? "s" : ""})`);
  },
  anyUlt: (i, X) => { if (Number(X.caster) === i.slot) X.spdBuff("allies", i.kit.lcEcho.spd, 1, "Echoes of the Coffin"); },
});

// ── Quid Pro Quo (Abundância): no início do turno do portador, Energia para um aliado com menos de 50% ──
// kit.lcQpq = { en }. O cone sorteia o aliado; aqui entra o de MENOR Energia (em % do máximo) entre os que têm menos de 50% (não o portador). Regeneração fixa (sem ERR).
register({
  key: "lcQpq",
  create: () => ({}),
  turnStart: (i, X) => {
    let best = null;
    [0, 1, 2, 3].forEach((s) => { const k = X.kitOf(s), cur = X.energyOf(s); if (s === i.slot || !k || !k.energy || cur === undefined) return; const f = cur / k.energy.max; if (f < 0.5 && (!best || f < best.f)) best = { s, f }; });
    if (!best) return; const g = X.addEnergy(best.s, i.kit.lcQpq.en, true); if (g) X.note(X.e, `↳ ${i.kit.name || "Portador"}: Quid Pro Quo +${r2(g)} de Energia para ${X.kitOf(best.s).name}`);
  },
});

// ── Long May Rainbows Adorn the Sky (Recordação) ───────────────────────────────────────────────
// kit.lcDrain = { use, add, vuln, name } (o SPD% do cone vai em kit.lcSpd). Quando o PORTADOR usa Básico, Skill ou Ult consome use% do HP atual de todos os aliados (X.hpDrain: só com HP informado e a Castorice
// no time, que é quem rastreia HP) e acumula. Depois do próximo ataque do memoespírito dele, o memoespírito causa Dano Adicional de add% do acumulado (o acúmulo zera). Quando o memoespírito ataca (Memosprite Skill)
// os inimigos recebem +vuln% de dano por 2 turnos. Dano e vulnerabilidade só aparecem nas notas (o simulador não calcula dano). Registrada ANTES da Hyacine: o consumo sai antes do ataque da Little Ica da mesma ação.
const lcUse = (i, X, what) => {
  const c = i.kit.lcDrain, out = {}; X.hpDrain(c.use, `${c.name} (${i.kit.name}: ${what})`, out); if (!(out.lost > 0)) return;
  i.tot += out.lost; X.note(X.e, `↳ ${i.kit.name}: ${c.name} · HP consumido acumulado ${Math.round(i.tot)} → Dano Adicional de ${Math.round((c.add / 100) * i.tot)} (${c.add}%) no próximo ataque do memoespírito`);
};
register({
  key: "lcDrain",
  create: () => ({ tot: 0, last: null }),
  skillUse: (i, X) => { if (X.a && X.a.slot === i.slot) lcUse(i, X, "Skill"); },
  afterAction: (i, X) => { if (X.a && X.a.slot === i.slot && X.L === "B") lcUse(i, X, "Básico"); },
  ult: (i, X) => lcUse(i, X, "Ult"),
  allyAttack: (i, X) => {   // ataque do memoespírito do portador (Little Ica: dono + kind M; Netherwing: slot 20+dono)
    const a = Number(X.attacker); if (!(a === i.slot + 20 || (a === i.slot && X.kind === "M"))) return;
    const c = i.kit.lcDrain, parts = [], dmg = i.tot > 0;   // o Dano Adicional sai SEMPRE no próximo ataque (cada um zera o acúmulo); a vulnerabilidade só é lembrada 1× por ação (Breath ×N não repete)
    if (!dmg && i.last === X.e) return; i.last = X.e;
    if (dmg) { parts.push(`Dano Adicional de ${Math.round((c.add / 100) * i.tot)} (${c.add}% de ${Math.round(i.tot)} de HP consumido)`); i.tot = 0; }
    parts.push(`inimigos recebem +${c.vuln}% de dano por 2 turnos`); X.note(X.e, `↳ ${i.kit.name}: ${c.name} · o memoespírito ataca: ${parts.join(" · ")}`);
  },
});

// ── Little Ica da Hyacine: Soar, After Rain e Fall, Then Take Wing ──────────────────────────────
// kit.soar = { first, each, rain, rc, back }. A Little Ica tem SPD 0 (não está na ordem de ações): não é uma unidade, só um estado.
//  · Skill/Ult do dono invocam a Little Ica (se não estiver em campo): Hyacine regenera `each` de Energia (fixa) e, na 1ª invocação da luta, mais `first` (Soar, Unto the Sunlight).
//  · A Ult dá "After Rain" por `rain` turnos (−1 no início de cada turno da Hyacine; some quando chega a 0). Com After Rain e a Little Ica em campo, depois de cada habilidade da Hyacine
//    (Básico, Skill ou Ult) a Little Ica ganha um turno extra e usa Rainclouds, Time to Go!: ataque em todos os inimigos (conta como ataque de memoespírito) e +rc de Energia para a dona.
//  · inp.memoGone[slot] = n: a Little Ica é derrotada depois da ação nº n da Hyacine → a Hyacine avança `back`% (Fall, Then Take Wing) e a próxima Skill/Ult a invoca de novo (+each).
//    Sem isso ela fica em campo até o fim (o HP dela e a cura que ela gasta não são modelados).
//  · CURA (kit.soar.sP/sF · uP/uF · iP/iF): a Skill cura todos os aliados (sP% do HP máx. da Hyacine + sF), a Ult cura (uP% + uF) e a Little Ica, em campo, cura quem perdeu HP (iP% + iF) depois de qualquer ação (e, em After Rain,
//    cura todos de novo). + Bônus de cura do card (inp.stats[slot].heal, %); +low% se o alvo está com ≤ 50% do HP; +halt% por 1 de SPD acima de 200 (até 200) — tudo soma. Valores = Skill/Ult nv. 10 e Talent do memoespírito nv. 6 (máx. sem eidolons). Usa o HP máx. que você informa no card Kits (HP/DEF); a cura só importa para quem a aproveita (Castorice: vira Newbud).
const soarSummon = (i, X) => {
  if (i.on) return; i.on = true; const S = i.kit.soar;
  const g = X.addEnergy(i.slot, S.each + (i.sum === 0 ? S.first : 0), true); i.sum++;
  if (g) X.note(X.e, `↳ ${i.kit.name}: Soar, Unto the Sunlight +${r2(g)} de Energia (invocou a Little Ica)`);
};
const allyList = (X) => [0, 1, 2, 3].filter((s) => X.unit(s));
const healBonus = (X, slot) => Math.max(0, Number(((X.inp.stats || {})[slot] || {}).heal) || 0) / 100;   // Bônus de cura (Outgoing Healing Boost) informado no card Kits → HP/DEF/Cura, em %: soma com os bônus condicionais do kit
const hyHeal = (i, X, pct, flat, why, targets) => {   // cura da Hyacine ou da Little Ica: (pct% do HP máx. dela + flat) × (1 + bônus de cura do card + bônus condicionais)
  const S = i.kit.soar, hy = Number(((X.inp.stats || {})[i.slot] || {}).hp);
  if (!(hy > 0)) { if (!i.warnHp && X.insts("nb").length) { i.warnHp = true; X.note(X.e, `⚠ ${i.kit.name}: informe o HP máx. dela (card Kits → HP/DEF) para a cura dela virar Newbud`); } return; }
  const u = X.unit(i.slot), halt = Math.min(200, Math.max(0, (u ? u.spd : 0) - 200)) * (S.halt || 0) / 100, base = (pct / 100) * hy + flat;
  const hb = healBonus(X, i.slot);
  X.heal(targets, ({ cur, max }) => base * (1 + hb + (cur <= max * 0.5 ? (S.low || 0) / 100 : 0) + halt), why);
};
const flushIca = (i, X) => {   // Take Sky in Hand: a Little Ica cura quem perdeu HP depois de qualquer ação (e, em After Rain, todos os aliados)
  const lost = Object.keys(i.pend).map(Number); if (!i.on || !lost.length) return; i.pend = {};
  const S = i.kit.soar; hyHeal(i, X, S.iP, S.iF, "Little Ica (Take Sky in Hand) cura quem perdeu HP", lost);
  if (i.rain > 0) hyHeal(i, X, S.iP, S.iF, "Little Ica (After Rain) cura todos", allyList(X));
};
const icaCast = (i, X) => {   // turno extra da Little Ica (só com After Rain e ela em campo)
  if (!i.on || !(i.rain > 0)) return;
  X.note(X.e, `↳ Little Ica (turno extra, After Rain): Rainclouds, Time to Go! em todos os inimigos`);
  X.attack(i.slot, "aoe", 0, undefined, "M");
  const g = X.addEnergy(i.slot, i.kit.soar.rc || 0); if (g) X.note(X.e, `↳ ${i.kit.name}: +${r2(g)} de Energia (Rainclouds)`);
};
register({
  key: "soar",
  create: () => ({ on: false, sum: 0, rain: 0, pend: {} }),   // pend: aliados que perderam HP e esperam a cura da Little Ica
  skillUse: (i, X) => { if (X.a && X.a.slot === i.slot) { soarSummon(i, X); hyHeal(i, X, i.kit.soar.sP, i.kit.soar.sF, `${i.kit.name}: Skill cura`, allyList(X)); } },
  ult: (i, X) => {
    soarSummon(i, X); i.rain = i.kit.soar.rain || 3;
    X.note(X.e, `↳ ${i.kit.name}: After Rain por ${i.rain} turnos dela (−1 no início de cada turno)`); hyHeal(i, X, i.kit.soar.uP, i.kit.soar.uF, `${i.kit.name}: Ult cura`, allyList(X)); icaCast(i, X);
  },
  hpLost: (i, X) => { if (i.on && X.lostSlot >= 0 && X.lostSlot <= 3) i.pend[X.lostSlot] = 1; },   // só com a Little Ica em campo
  afterEnemyAct: (i, X) => flushIca(i, X),
  turnStart: (i, X) => {
    if (!(i.rain > 0)) return; i.rain--;
    X.note(X.e, i.rain > 0 ? `↳ ${i.kit.name}: After Rain, resta ${i.rain} turno${i.rain > 1 ? "s" : ""}` : `↳ ${i.kit.name}: After Rain acabou`);
  },
  afterAction: (i, X) => {   // fim da ação de qualquer aliado; a parte da própria Hyacine vem depois
    flushIca(i, X);
    if (!X.a || X.a.slot !== i.slot) return;
    if (X.L === "B" || X.L === "S") icaCast(i, X);
    const gone = (X.inp.memoGone || {})[i.slot];
    if (i.on && gone !== undefined && gone !== "" && X.e.n === Number(gone)) {
      i.on = false; X.advance(X.unit(i.slot), i.kit.soar.back || 0);
      X.note(X.e, `↳ Little Ica é derrotada · ${i.kit.name} avança ${i.kit.soar.back || 0}% (Fall, Then Take Wing)`);
    }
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

// ── Robin • Summeretto: Summer Songbirds (Vibes, Fever e contagem regressiva) ─────────────────
// Os passarinhos são UMA unidade na fila (SPD = % da SPD dela), que só age no Fever. A contagem (SPD 140) tira 50% das Vibes (mín. 12).
const bdSum = (i) => { if (i.sum) i.sum.text = `↳ 🐦 Songbirds: ${i.av.length} turno${i.av.length === 1 ? "" : "s"}${i.av.length ? " em AV " + i.av.join(" · ") : ""}`; };
const bdVibes = (i, X, n) => {
  const M = i.kit.birds; i.v = Math.min(M.cap, i.v + n); bdCheck(i, X);
};
const bdCheck = (i, X) => {
  const M = i.kit.birds; if (!i.n || i.fever) return;
  const n = i.v >= 12 ? 3 : i.v >= 6 ? 2 : 1; if (n <= i.n) return;
  i.n = n; X.note(X.e, `↳ ${i.kit.name}: ${n} Songbirds em campo (Vibes ${i.v})`);
  if (n < 3) return;
  i.fever = true; i.v = Math.min(M.cap, i.v + M.feverVibes);
  const r = X.unit(i.slot); r.dormant = true; r.next = Infinity;   // ela não age durante o Fever (mantém os buffs)
  const b = i.units.birds; b.pc = M.pct * (M.e4 ? 1.2 + i.v * 0.005 : 1);
  X.summon(b); X.summon(i.units.cd);
  if (M.e6 && !i.sum) X.addEnergy(i.slot, 140, true);
  X.note(X.e, `↳ ${i.kit.name}: FEVER (Vibes ${i.v}) · Songbirds SPD ${Math.round(b.spd * 10) / 10}, agem em ${b.next.toFixed(1)} AV · contagem em ${i.units.cd.next.toFixed(1)} AV`);
  if (!i.sum) { i.sum = X.note(X.e, ""); bdSum(i); }
};
register({
  key: "birds",
  resolve: (d, { eid, tech }) => ({ ...d.birds, cap: d.birds.cap + (eid >= 2 ? 20 : 0), e2: eid >= 2, e4: eid >= 4, e6: eid >= 6, feverVibes: eid >= 4 ? 12 : 0, start: tech ? d.birds.techVibes : 0 }),
  create: () => ({ v: 0, n: 0, fever: false, av: [], sum: null, hit: null, e2at: null }),
  units: (kit, slot) => [{ id: "birds", name: kit.birds.name, spd: 100, i: 10 + slot, slot: 20 + slot }, { id: "cd", name: "Contagem do Fever", spd: kit.birds.cd, i: 20 + slot, slot: 30 + slot }],
  start: (i) => { i.v = i.kit.birds.start; i.units.birds.own = i.slot; },
  skillUse: (i, X) => {
    if (X.a.slot !== i.slot) return;
    if (i.n) return bdVibes(i, X, 6);
    i.n = 1; X.addEnergy(i.slot, 20); X.note(X.e, `↳ ${i.kit.name}: invoca a Bessie (Vibes ${i.v})`); bdCheck(i, X);
  },
  allyAttack: (i, X) => {
    if (X.a && Number(X.attacker) === X.a.slot) i.hit = X.e;
    const bonus = i.kit.birds.e2 && i.e2at !== X.e ? 2 : 0; i.e2at = X.e;
    bdVibes(i, X, 1 + bonus);
  },
  afterAction: (i, X) => {   // aliado sem kit ou sem rótulo: conta como 1 ataque
    if (X.a.k < 2 && i.hit !== X.e && (!X.kit || !X.L)) bdVibes(i, X, 1);
  },
  act: (i, X) => {
    const T = Math.round(X.e.av * 10) / 10;
    if (X.a === i.units.birds) {
      i.av.push(T); bdSum(i); X.note(X.e, `↳ 🐦 Songbirds: turno nº ${i.av.length} (AV ${T}) · Chirrup Quartet`);
      X.addEnergy(i.slot, 20); X.attack(X.a.slot, "aoe");
      return;
    }
    const lost = Math.min(i.v, Math.max(12, Math.ceil(i.v / 2))); i.v -= lost;
    X.note(X.e, `↳ Contagem do Fever: −${lost} Vibes (restam ${i.v})`);
    if (i.kit.birds.e6) X.addEnergy(i.slot, 140, true);
    if (i.v > 0) return;
    X.dismiss(i.units.birds); X.dismiss(i.units.cd); i.fever = false; i.n = 0;
    const r = X.unit(i.slot); r.dormant = false; r.next = X.e.av + 5000 / r.spd;
    X.note(X.e, `↳ ${i.kit.name}: Fever acabou · ela age em ${r.next.toFixed(1)} AV`);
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
  memosprite: true,   // a unidade "mem" pode ser alvo de ataque inimigo (⚔): a Energia do golpe vai para o dono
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

// ── Quem aplica debuff (dados) ─────────────────────────────────────────────────────────────────
// kit.debuff = { own, team }. own: ataques DESTE personagem que aplicam debuff nos inimigos, em letras — B Básico · S Skill · U Ult · F ataque extra (Follow-Up) · M memoespírito; vale mesmo fora do turno dele (Ult, Follow-Up, memoespírito).
// team: 1 = enquanto ele estiver no time TODO ataque de aliado aplica debuff (Silver Wolf E2; use e: { 2: { debuff: { team: 1 } } }). Estados dinâmicos usam o gancho teamDebuff (a Zona do Mortenax Blade).
// Quem acumula por debuff (Slashed Dream da Acheron) soma isso ao que o jogador marcou em inp.debuff e a inp.debuffAll.
register({ key: "debuff", resolve: (d) => ({ own: "", team: 0, ...d.debuff }), teamDebuff: (i) => !!i.kit.debuff.team });
const debuffLetters = (X, owner) => String((X.inp.debuff || {})[owner] || "") + String(((X.kitOf(owner) || {}).debuff || {}).own || "");   // marcado na tela + declarado no kit
const teamDebuffOn = (X) => !!X.inp.debuffAll || X.hooked("teamDebuff").some((q) => q.m.teamDebuff(q, X));

// ── Slashed Dream (Acheron): a Ult não usa Energia, usa PONTOS ──────────────────────────────────
// kit.dream = { max (pontos para a Ult), start (pontos no início), knotStart (Crimson Knot no início), skill (pontos da Skill e do Follow-Up), debuff (pontos por habilidade que aplica debuff), turnStart (E2), quad (máx. de pilhas de Quadrivalent),
//               techStacks (pilhas com a Técnica), afterUlt (pontos que 1 pilha dá depois da Ult), fup (EX1: Follow-Up depois do ataque de um aliado em inimigo com Crimson Knot), fupBounces (golpes aleatórios dele), lc (cone Along the Passing Shore: o Básico/Skill dela aplicam debuff) }
// • A Ult gasta os 9 pontos e remove todo Crimson Knot; depois, 1 pilha de Quadrivalent vira 1 ponto (e 1 Knot). Pontos acima de 9 viram pilhas (até `quad`).
// • Cada ação rende no máximo 2 pontos: 1 PRÓPRIO (Skill ou Follow-Up) + 1 EXTERNO (talento: qualquer habilidade que aplique debuff, 1 vez por uso). O ponto do início do turno (E2) e o da pilha depois da Ult ficam fora desse limite.
// • O que aplica debuff: o declarado nos kits (kit.debuff: own/team), o marcado na tela (inp.debuff: B Básico, S Skill, U Ult, F ataque extra, M memoespírito), todo ataque do time com inp.debuffAll, estados que habilitam o time (teamDebuff: a Zona do Mortenax Blade) e o cone dela (lc). Tudo vale também para o Follow-Up dela.
const isAllyAttacker = (s) => (s >= 0 && s <= 3) || (s >= 20 && s <= 23);   // aliados e memoespíritos
register({
  key: "dream",
  hasUlt: true,
  resolve: (d, { tech }) => ({ ...d.dream, techStacks: tech ? d.dream.techStacks || 0 : 0 }),
  create: (kit) => ({ pts: kit.dream.start, quad: Math.min(kit.dream.quad, kit.dream.techStacks || 0), knots: kit.dream.knotStart, ready: kit.dream.start >= kit.dream.max, cap: { e: null, own: 0, ext: 0 }, fupN: 0 }),
  skillUse: (i, X) => { if (X.a.slot === i.slot) dreamGain(i, X, i.kit.dream.skill, "Skill", "own"); },
  turnStart: (i, X) => { i.fupN = 0; if (i.kit.dream.turnStart) dreamGain(i, X, i.kit.dream.turnStart, "início do turno (E2)", "turn"); },   // o Follow-Up do EX1 renova a cada turno dela
  allyAttack: (i, X) => {   // todo ataque de aliado: pode aplicar debuff (+1 externo) e, com o EX1, provocar o Follow-Up dela
    const src = X.attacker; if (!isAllyAttacker(src)) return;
    const why = dreamDebuff(i, X, src, X.kind); if (why) dreamGain(i, X, i.kit.dream.debuff, why, "ext");
    if (src !== i.slot && i.kit.dream.fup && i.knots > 0 && i.fupN < 1) {
      const M = i.kit.dream; i.fupN++;
      X.note(X.e, `↳ ${i.kit.name}: EX1 — Follow-Up depois do ataque de ${(X.unit(src % 20 === src ? src : src - 20) || {}).name || "aliado"} em inimigo com Crimson Knot (${i.knots})`);
      dreamGain(i, X, M.skill, "Follow-Up (EX1)", "own"); X.attack(i.slot, "aoe", M.fupBounces, undefined, "F");
    }
  },
  afterAction: (i, X) => {   // habilidade de aliado (Básico/Skill) marcada como debuff que não passou por um ataque
    const t = X.a; if (!t || t.k > 1 || t.slot === i.slot || !(X.L === "B" || X.L === "S") || X.e.short) return;
    if (debuffLetters(X, t.slot).includes(X.L)) dreamGain(i, X, i.kit.dream.debuff, `${t.name} aplicou debuff`, "ext");
  },
  anyUlt: (i, X) => {   // Ult de outro aliado que aplica debuff (a Ult não precisa passar por um ataque: Fornax Ex Corpore, Ult de suporte…)
    const c = X.caster; if (c === i.slot) return;
    if (debuffLetters(X, c).includes("U") || teamDebuffOn(X)) dreamGain(i, X, i.kit.dream.debuff, `Ult de ${(X.unit(c) || {}).name || "aliado"} aplicou debuff`, "ext");
  },
  ult: (i, X) => {
    const M = i.kit.dream, before = i.pts;
    if (before < M.max) { X.e.ushort = true; X.note(X.e, `⚠ ${i.kit.name}: Ult sem Slashed Dream suficiente (${before}/${M.max})`); }
    i.pts = Math.max(0, i.pts - M.max); i.ready = false; i.knots = 0;   // Stygian Resurge remove todo Crimson Knot; durante a Ult não se aplica Knot
    X.note(X.e, `↳ ${i.kit.name}: Ult${X.when ? " " + X.when : ""} · Slashed Dream ${before} → ${i.pts}`);
    if (i.quad > 0 && M.afterUlt) { i.quad--; dreamGain(i, X, M.afterUlt, "Quadrivalent Ascendance", "after"); }
  },
  expose: (i, X) => { X.e.tag = `Slashed Dream ${i.pts}/${i.kit.dream.max}${i.quad ? ` · Quadrivalent ${i.quad}` : ""}${i.kit.dream.fup ? ` · Knot ${i.knots}` : ""}`; },
});
function dreamDebuff(i, X, src, kind) {   // este ataque aplica debuff? devolve o motivo (texto) ou ""
  const M = i.kit.dream, self = src === i.slot, owner = src >= 20 && src <= 23 ? src - 20 : src;
  if (self && kind === "U") return "";   // na Ult dela não se aplica Crimson Knot
  if (self) { if (M.lc && (kind === "B" || kind === "S" || kind === "F")) return "Mirage Fizzle (cone)"; }   // vale também para o Follow-Up dela (acúmulo externo)
  else if (debuffLetters(X, owner).includes(kind)) return "ataque aplica debuff";
  if (teamDebuffOn(X)) return "o time aplica debuff";   // inclui o próprio Follow-Up dela (Zona do Mortenax, Silver Wolf E2…)
  return "";
}
function dreamGain(i, X, n, why, kind) {   // kind: own (Skill/Follow-Up) · ext (debuff) · turn (E2) · after (pilha depois da Ult)
  const M = i.kit.dream; if (!(n > 0)) return 0;
  if (kind === "own" || kind === "ext") {   // no máximo 1 ponto próprio + 1 externo por ação
    if (i.cap.e !== X.e) i.cap = { e: X.e, own: 0, ext: 0 };
    if (i.cap[kind] >= 1) return 0; i.cap[kind]++;
  }
  i.pts += n; i.knots += 1;   // cada ponto vem com 1 Crimson Knot
  if (i.pts > M.max) { i.quad = Math.min(M.quad, i.quad + (i.pts - M.max)); i.pts = M.max; }   // o excesso vira pilha de Quadrivalent
  if (!i.ready && i.pts >= M.max) { i.ready = true; X.note(X.e, `↳ ${i.kit.name}: Ult disponível (Slashed Dream ${M.max}/${M.max}) · ${why}`).rdy = i.slot; }
  return n;
}

// ── Zona e Infinite Fury (Mortenax Blade) ─────────────────────────────────────────────────────────
// kit.zone = { name (da contagem), spd (da contagem), cap (Charge para a Skill extra), regen (Energia que a Charge devolve), bounces (golpes aleatórios da Skill),
//              dmg (% do HP máx. perdido por golpe), heal (% do HP máx. curado a cada ação de aliado), skillHp (% do HP gasto por Skill), ultHp (% do HP gasto pela Ult que cria a Zona), revive (% do HP que volta no golpe fatal), e6 (E6: Charge ao gastar HP/sofrer dano, 1 vez por ação), delay (E1: atraso da contagem, %) }
// A Ult cria a Zona e uma CONTAGEM na fila de AV (unidade dormente, SPD fixa); no turno dela a Zona acaba. Na Zona: Básico aprimorado, Skill liberada (sem SP) e a Ult vira Tenax Per Ignem.
// Charge: +1 por ataque de aliado (Básico, Skill, Follow-Up, Ult — inclusive dele e de memoespíritos) e +1 por golpe sofrido (ataques inimigos registrados na linha do tempo: hook hit); só acumula com a Zona ativa e NÃO zera quando a Zona acaba. Com `cap`: gasta, devolve Energia e usa a Skill uma vez extra (Follow-Up) — só com HP > 1.
// HP (em % do máximo; “1 de HP” = quase 0): Skill e Ult gastam HP (nunca matam: vão a 1); golpe fatal na Zona não derruba: dispersa a Zona e devolve `revive`%. Com 1 de HP a Skill fica indisponível.
const HP1 = 0.01;   // “1 de HP” em % do HP máx.
const hpOk = (i) => i.hp > HP1 + 1e-9;
const hpTxt = (i) => (hpOk(i) ? `HP ${Math.round(i.hp * 10) / 10}%` : "HP 1");
const zcfg = (X, i, f) => { const c = (X.inp.zoneCfg || {})[i.slot]; return c && c[f] !== undefined && c[f] !== "" ? Number(c[f]) : i.kit.zone[f]; };   // valor da tela (inp.zoneCfg: dmg, heal) ou o padrão do kit
register({
  key: "zone",
  create: () => ({ on: false, charge: 0, hp: 100, e6: null }),
  units: (kit, slot) => [{ id: "cd", name: kit.zone.name, spd: kit.zone.spd, i: 10 + slot, slot: 20 + slot }],
  skillBlock: (i, X) => {
    const M = i.kit.zone; let why = "";
    if (!i.on) why = `Skill só com ${M.name}`; else if (!hpOk(i)) why = "Skill indisponível com 1 de HP";
    if (!why) return false;
    X.e.blocked = why; X.note(X.e, `⚠ ${i.kit.name}: ${why} — a ação não acontece`); return true;
  },
  skillUse: (i, X) => { if (X.a.slot === i.slot) zoneHpLoss(i, X, i.kit.zone.skillHp); },
  basic: (i, X) => { if (!i.on) return false; X.enh = true; X.enhName = "Básico aprimorado"; return true; },
  ult: (i, X) => {
    const M = i.kit.zone, cd = i.units.cd;
    if (!i.on) {   // Fornax Ex Corpore: cria a Zona e a contagem (gasta HP)
      X.summon(cd); i.on = true;
      X.note(X.e, `↳ ${i.kit.name}: Zona ativa · contagem do ${M.name} (SPD ${M.spd}) age em ${cd.next.toFixed(1)} AV · Charge mantida: ${i.charge}/${M.cap}`);
      zoneHpLoss(i, X, M.ultHp);
    } else { X.note(X.e, `↳ ${i.kit.name}: Tenax Per Ignem (Ult na Zona)`); X.attack(i.slot, "aoe", 0, undefined, "U"); }
  },
  teamDebuff: (i) => i.on,   // na Zona todo ataque de aliado aplica Balefire Bind
  allyAttack: (i, X) => { if (i.on && isAllyAttacker(X.attacker)) zoneCharge(i, X, 1, "ataque de aliado"); },
  afterAction: (i, X) => {   // cura recebida a cada ação de aliado
    const t = X.a, h = zcfg(X, i, "heal"); if (!t || t.k > 1 || t.slot === i.slot || !(h > 0) || i.hp >= 100) return;
    i.hp = Math.min(100, i.hp + h); zoneCharge(i, X, 0, "HP recuperado");   // com HP de volta, a Charge guardada pode soltar a Skill extra
  },
  hit: (i, X) => {   // atingido por um ataque inimigo (registrado na linha do tempo): HP (dano por golpe) e, na Zona, +1 de Charge
    const dmg = zcfg(X, i, "dmg"); if (dmg > 0) zoneHurt(i, X, dmg);
    if (i.on) zoneCharge(i, X, 1, "golpe sofrido");
  },
  act: (i, X) => {   // turno da contagem: a Zona acaba
    X.e.did = `Fim do ${i.kit.zone.name}`; X.note(X.e, `↳ ${i.kit.name}: a contagem acabou · Zona e ${i.kit.zone.name} encerrados`); zoneEnd(i, X);
  },
  expose: (i, X) => { X.e.tag = i.on || i.charge > 0 || i.hp < 100 ? `${i.on ? "Zona · " : ""}Charge ${i.charge}/${i.kit.zone.cap} · ${hpTxt(i)}` : ""; },
});
function zoneEnd(i, X) {   // a Zona acaba (contagem ou golpe fatal): sai do Infinite Fury, a Charge fica e a Energia volta a pelo menos o piso
  const en = i.kit.energy || {}, floor = (en.floor || 0) * en.max, cur = X.energyOf(i.slot);
  X.dismiss(i.units.cd); i.on = false;
  if (cur !== undefined && cur < floor - 1e-9) { X.addEnergy(i.slot, floor - cur, true); X.note(X.e, `↳ ${i.kit.name}: Energia regenerada até ${Math.round((en.floor || 0) * 100)}% (${r2(floor)})`); }
}
function zoneE6(i, X) { const M = i.kit.zone; if (M.e6 && i.on && i.e6 !== X.e) { i.e6 = X.e; zoneCharge(i, X, M.e6, "HP gasto/dano (E6)"); } }   // E6: 1 Charge por ação, ao gastar HP ou sofrer dano
function zoneHpLoss(i, X, pct) { if (pct > 0) { i.hp = Math.max(HP1, i.hp - pct); zoneE6(i, X); } }   // gasto de HP nunca mata: no mínimo 1
function zoneHurt(i, X, loss) {
  const M = i.kit.zone;
  if (i.hp - loss <= 1e-9) {   // golpe fatal
    if (i.on) { X.note(X.e, `↳ ${i.kit.name}: golpe fatal — não cai: a Zona é dispersa, sai do ${M.name} e recupera ${M.revive}% do HP`); zoneEnd(i, X); i.hp = Math.min(100, HP1 + M.revive); }
    else { X.note(X.e, `⚠ ${i.kit.name}: golpe fatal fora da Zona — ele cairia (o simulador o mantém com 1 de HP)`); i.hp = HP1; }
    return;
  }
  i.hp -= loss; zoneE6(i, X);
}
function zoneCharge(i, X, n, why) {
  const M = i.kit.zone; if (!i.on) return;
  i.charge += n;
  while (i.on && i.charge >= M.cap && hpOk(i)) {   // Skill extra (Follow-Up): gasta a Charge e HP, devolve Energia e ataca
    i.charge -= M.cap;
    X.note(X.e, `↳ ${i.kit.name}: Charge ${M.cap}/${M.cap} (${why}) · regenera ${M.regen} de Energia e usa a Skill uma vez extra (Follow-Up)`);
    X.addEnergy(i.slot, M.regen, true); X.addEnergy(i.slot, i.kit.energy.S);
    zoneHpLoss(i, X, M.skillHp);
    X.attack(i.slot, "aoe", M.bounces, undefined, "F");
    if (M.delay) { X.delay(i.units.cd, M.delay); X.note(X.e, `↳ ${i.kit.name}: contagem atrasada ${M.delay}% (E1) · age em ${i.units.cd.next.toFixed(1)} AV`); }
  }
}

// ── Newbud e Netherwing (Castorice): a Ult não usa Energia, usa NEWBUD (HP perdido pelos aliados) ──
// kit.nb = { max (Newbud máx.), skill (% do HP atual que a Skill gasta de cada aliado), bone (idem, Boneclaw com o Netherwing em campo), mSkill / mHit (modo manual: % do Newbud por Skill / por golpe sofrido), spd, turns, wing (fração do HP que cada Breath gasta) }
// Tela (inp.nbCfg[slot] = { mode: "hp"|"manual", max, skill, hit }), HP/DEF dos aliados (inp.stats[slot] = { hp, def }), nível do inimigo (inp.enemyLv) e dano por golpe (⚔: d).
// • Modo HP: cada golpe inimigo tira (dano × (1 − DEF/(DEF + 200 + 10×nível do inimigo))) do HP do aliado; a Skill gasta 30% do HP ATUAL de cada aliado (nunca abaixo de 1). 1 de HP perdido = 1 Newbud.
// • Modo manual: sem HP — a Skill e cada golpe sofrido enchem uma % fixa do Newbud máximo.
// • Com o Netherwing em campo não entra Newbud: o HP perdido pelos aliados vira HP do Netherwing (até o máximo). A Ult (marcada na linha do tempo; avisa se faltar Newbud) zera o Newbud e invoca o Netherwing (SPD 165, avança 100%, HP = Newbud máx.).
// • O Netherwing é uma unidade na barra de ações (SPD 165, até 3 turnos) e cada turno dele escolhe pelo botão da linha: Breath ×1 (padrão), Garra (Claw Splits the Veil, sem custo de HP), Breath ×2/×3 ou Breath até explodir (rótulos "", B, S2, S3, SA em inp.labels["i+1:n"]). Cada Breath gasta 25% do HP máx. dele; com HP ≤ 25% o Breath vai a HP 1 e vira Wings Sweep (explode: 6 golpes em inimigos aleatórios) e ele sai. Depois do 3º turno sai também. Quando sai, o Newbud recomeça do zero.
// rowInfo (hook novo): X.e.hps = HP dos aliados e do Netherwing na linha da ação (só quando mudou).
// • Técnica (kit.tech): no início da luta invoca o Netherwing (avança 100%, HP atual = 50% do Newbud máx.) e gasta 40% do HP atual dos aliados (vira HP do Netherwing). Boneclaw (Skill com o Netherwing em campo) é Joint Attack: a Skill vira AoE e o Netherwing também ataca em todos.
// • E2 (kit.nb.ardent): ao invocar o Netherwing (Ult ou Técnica) a Castorice avança 100% (age ANTES dele, 1× por invocação) e GANHA 2 pilhas de Ardent Will. Cada pilha paga o HP de um Breath Scorches (2 Breaths grátis por invocação; as sobras somem quando ele sai). O Breath com pilha NÃO a adianta de novo (ela não fica em 0 AV); kit.nb.ardentAdv = 1 religa esse avanço por pilha.
// • Cura (Contained Dark Tide, traço A2): a cura recebida pelos aliados (menos o Netherwing) vira Newbud (100% do HP de fato curado) ou, com o Netherwing em campo, HP dele. Cada aliado acumula no máx. 12% do Newbud máx. por janela; a janela zera depois que QUALQUER unidade age. E4 (kit.nb.inHeal): +20% de cura recebida. A cura vem de X.heal (Hyacine: Skill, Ult e Little Ica; o próprio Netherwing ao sair: exitPct% do HP máx. da Castorice + exitFlat). Só vale no modo HP (precisa do HP dos aliados).
// Não modelados: Mooncocoon (o Netherwing leva 500% do dano), dano e Territory, o Newbud +30% do E2 e o Newbud 30% da Técnica sem invocar.
const nbCfg = (X, i) => { const c = (X.inp.nbCfg || {})[i.slot] || {}, M = i.kit.nb, n = (v, d) => (v !== undefined && v !== "" && Number(v) >= 0 ? Number(v) : d); const r = { mode: c.mode === "manual" ? "manual" : "hp", max: n(c.max, 0) || M.max, skill: n(c.skill, M.mSkill), hit: n(c.hit, M.mHit) }; i.mx = r.max; return r; };   // i.mx: máximo em uso (o expose não recebe o contexto da tela)
const nbMit = (X, def) => { const lv = Number(X.inp.enemyLv) > 0 ? Number(X.inp.enemyLv) : 80; return def > 0 ? def / (def + 200 + 10 * lv) : 0; };   // fração do dano que a DEF absorve
const nbGain = (i, X, n, why) => {   // HP perdido pelos aliados → Newbud (ou HP do Netherwing, se ele está em campo)
  if (!(n > 0)) return; const c = nbCfg(X, i);
  if (i.on) { const was = i.nwHp; i.nwHp = Math.min(c.max, i.nwHp + n); if (i.nwHp - was > 0.5) X.note(X.e, `↳ ${i.kit.name}: ${why} → Netherwing +${Math.round(i.nwHp - was)} de HP (${Math.round(i.nwHp)}/${c.max})`); return; }   // já cheio: não repete a nota
  const was = i.nb; i.nb = Math.min(c.max, i.nb + n);
  if (i.nb - was > 0) X.note(X.e, `↳ ${i.kit.name}: ${why} → Newbud +${Math.round(i.nb - was)} (${Math.round(i.nb)}/${c.max})`);
  if (!i.ready && i.nb >= c.max - 1e-9) { i.ready = true; X.note(X.e, `↳ ${i.kit.name}: Ult disponível (Newbud ${c.max}/${c.max}) · ${why}`).rdy = i.slot; }
};
function nbDrain(i, X, pct) {   // Skill / Boneclaw: gasta pct% do HP atual de cada aliado com HP informado
  const st = X.inp.stats || {}; let lost = 0, who = [];
  [0, 1, 2, 3].forEach((s) => { const h = st[s] && Number(st[s].hp) > 0 ? Number(st[s].hp) : 0; if (!h || !X.unit(s)) return; if (i.hp[s] === undefined) i.hp[s] = h; const l = Math.min(i.hp[s] * (pct / 100), Math.max(0, i.hp[s] - 1)); i.hp[s] -= l; lost += l; who.push(`${(X.unit(s) || {}).name} −${Math.round(l)}`); if (l > 0) X.hpLost(s); });
  return { lost, who };
}
register({
  key: "nb",
  hasUlt: true,
  resolve: (d) => ({ ...d.nb }),
  create: () => ({ nb: 0, ready: false, on: false, nwHp: 0, turns: 0, hp: {}, wing: 0, ardent: 0, conv: {} }),   // conv: Newbud já convertido da cura por aliado nesta janela (teto de 12%)
  units: (kit, slot) => [{ id: "nw", name: "Netherwing", spd: kit.nb.spd, i: 10 + slot, slot: 20 + slot }],
  start: (i, X) => {   // Técnica: o Netherwing já entra no início da luta
    if (!i.kit.tech) return;
    const c = nbCfg(X, i), M = i.kit.nb, u = i.units.nw;
    i.on = true; i.turns = 0; i.nwHp = c.max * 0.5; i.ardent = M.ardent || 0; X.summon(u, { adv: 100 }); if (i.ardent) X.advance(X.unit(i.slot), 100);   // E2: o Netherwing avança 100% e a Castorice também (age ANTES dele, 1× por invocação) e ganha as 2 pilhas de Ardent Will
    X.note(X.e, `↳ ${i.kit.name}: Técnica · invoca o Netherwing no início (SPD ${M.spd}, HP ${Math.round(i.nwHp)}/${c.max}, age em ${u.next.toFixed(1)} AV)${i.ardent ? ` · E2: Ardent Will ×${i.ardent} · a Castorice avança 100% e age antes dele` : ""}`);
    if (c.mode === "manual") nbGain(i, X, c.max * c.skill / 100, "Técnica gasta HP dos aliados");
    else { const r = nbDrain(i, X, M.bone); if (r.who.length) { X.note(X.e, `↳ ${i.kit.name}: Técnica gasta ${M.bone}% do HP atual (${r.who.join(" · ")})`); nbGain(i, X, r.lost, "HP gasto pela Técnica"); } else X.note(X.e, `⚠ ${i.kit.name}: a Técnica gasta HP dos aliados, mas nenhum tem HP informado (campo “HP/DEF” no card Kits)`); }
  },
  skillUse: (i, X) => {   // Skill do dono: Silence, Wraithfly's Caress (30% do HP atual) ou, com o Netherwing em campo, Boneclaw (40%, Joint Attack)
    if (X.a.slot !== i.slot) return;
    const c = nbCfg(X, i), M = i.kit.nb, nm = i.on ? "Boneclaw" : "Silence, Wraithfly's Caress";
    if (i.on) { X.tg = "aoe"; X.attack(i.units.nw.slot, "aoe"); X.note(X.e, `↳ ${i.kit.name}: Boneclaw, Doomdrake's Embrace · Joint Attack (Castorice + Netherwing em todos os inimigos)`); }
    if (c.mode === "manual") { if (!i.on) nbGain(i, X, c.max * c.skill / 100, nm); return; }
    const r = nbDrain(i, X, i.on ? M.bone : M.skill);
    if (!r.who.length) { X.note(X.e, `⚠ ${i.kit.name}: ${nm} gasta HP dos aliados, mas nenhum tem HP informado (campo “HP/DEF” no card Kits) — nenhum Newbud foi ganho`); return; }
    X.note(X.e, `↳ ${i.kit.name}: ${nm} gasta ${i.on ? M.bone : M.skill}% do HP atual (${r.who.join(" · ")})`); nbGain(i, X, r.lost, "HP gasto pela Skill");
  },
  anyHit: (i, X) => {   // golpe inimigo num aliado
    if (X.memo) return; const c = nbCfg(X, i);
    if (c.mode === "manual") { if (!i.on) nbGain(i, X, c.max * c.hit / 100, "golpe sofrido"); return; }
    const st = (X.inp.stats || {})[X.target], h = st && Number(st.hp) > 0 ? Number(st.hp) : 0; if (!h || !(X.dmg > 0)) return;
    if (i.hp[X.target] === undefined) i.hp[X.target] = h;
    const dmg = X.dmg * (1 - nbMit(X, Number(st.def) || 0)), l = Math.min(dmg, i.hp[X.target]); i.hp[X.target] -= l; if (l > 0) X.hpLost(X.target);
    nbGain(i, X, l, `${(X.unit(X.target) || {}).name || "aliado"} perdeu ${Math.round(l)} de HP`);
  },
  hpDrain: (i, X) => {   // outro efeito consome % do HP atual dos aliados (cone Long May Rainbows): vira Newbud (ou HP do Netherwing) e avisa a Little Ica. Só no modo HP
    if (nbCfg(X, i).mode === "manual") return; const r = nbDrain(i, X, X.drainPct), o = X.drainOut;
    if (o) { o.lost = (o.lost || 0) + r.lost; o.who = (o.who || []).concat(r.who); }
    if (r.lost > 0) nbGain(i, X, r.lost, `${X.drainWhy} consome ${X.drainPct}% do HP atual (${r.who.join(" · ")})`);
  },
  heal: (i, X) => {   // Contained Dark Tide: cura recebida → Newbud (ou HP do Netherwing). Só no modo HP
    const c = nbCfg(X, i); if (c.mode === "manual") return;
    const st = X.inp.stats || {}, inc = 1 + (i.kit.nb.inHeal || 0) / 100, cap = 0.12 * c.max, parts = []; let got = 0;
    (X.healTargets || []).forEach((t) => {
      const s = st[t], mx = s && Number(s.hp) > 0 ? Number(s.hp) : 0; if (!mx) return;
      if (i.hp[t] === undefined) i.hp[t] = mx;
      const d = Math.max(0, Math.min(X.healFn({ cur: i.hp[t], max: mx }) * inc, mx - i.hp[t])); if (!(d > 0)) return;   // só o HP de fato restaurado conta (sem o excesso)
      i.hp[t] += d; const v = Math.min(d, Math.max(0, cap - (i.conv[t] || 0))); i.conv[t] = (i.conv[t] || 0) + v; got += v;
      parts.push(`${(X.unit(t) || {}).name} +${Math.round(d)}${v < d - 0.5 ? ` (teto 12%: ${Math.round(v)})` : ""}`);
    });
    if (parts.length) { X.note(X.e, `↳ ${X.healWhy}: ${parts.join(" · ")}${i.kit.nb.inHeal ? ` · E4 +${i.kit.nb.inHeal}% de cura` : ""}`); nbGain(i, X, got, "Contained Dark Tide"); }
  },
  afterAction: (i) => { i.conv = {}; },   // depois que qualquer unidade age, o teto de conversão zera
  afterEnemyAct: (i) => { i.conv = {}; },
  ult: (i, X) => {   // Doomshriek, Dawn's Chime: invoca o Netherwing (SPD 165, avança 100%)
    const c = nbCfg(X, i), M = i.kit.nb;
    if (i.nb < c.max - 1e-9 && !i.on) { X.e.ushort = true; X.note(X.e, `⚠ ${i.kit.name}: Ult sem Newbud suficiente (${Math.round(i.nb)}/${c.max})`); }
    const was = i.nb; i.nb = 0; i.ready = false;
    const u = i.units.nw; if (i.on) { X.note(X.e, `↳ ${i.kit.name}: Ult com o Netherwing em campo — nada muda`); return; }
    i.on = true; i.turns = 0; i.nwHp = c.max; i.ardent = M.ardent || 0; X.summon(u, { adv: 100 }); if (i.ardent) { X.advance(X.unit(i.slot), 100); X.note(X.e, `↳ ${i.kit.name}: E2 · Ardent Will ×${i.ardent} (2 Breaths sem custo de HP nesta invocação) · avança 100% e age antes do Netherwing`); }
    X.note(X.e, `↳ ${i.kit.name}: Ult${X.when ? " " + X.when : ""} · Newbud ${Math.round(was)} → 0 · invoca o Netherwing (SPD ${M.spd}, HP ${c.max}) · age em ${u.next.toFixed(1)} AV · ${M.turns} turnos`);
  },
  act: (i, X) => {   // turno do Netherwing: a ação vem do rótulo da linha dele ("" = Breath ×1 · B = Garra · S2/S3 = Breath ×N · SA = Breath até explodir)
    const c = nbCfg(X, i), M = i.kit.nb, u = X.a, e = X.e; i.turns++;
    const raw = String((X.inp.labels || {})[`${u.i + 1}:${u.n}`] || ""), claw = raw === "B", all = raw === "SA", cnt = claw ? 0 : all ? 99 : Math.max(1, Number(raw.slice(1)) || 1);
    e.pick = true; e.pickName = claw ? "Garra" : all ? "Breath até explodir" : `Breath ×${cnt}`;
    let left = false, did = [], br = 0;
    const sweep = (why) => { left = true; i.nwHp = 0; X.attack(u.slot, "st", M.sweep - 1); did.push(`Wings Sweep the Ruins (${why}) · ${M.sweep} golpes em inimigos aleatórios`); };
    if (claw) { X.attack(u.slot, "aoe"); did.push("Claw Splits the Veil (sem custo de HP)"); }
    for (let q = 0; q < cnt && !left; q++) {
      if (i.nwHp <= M.wing * c.max + 1e-9) { i.nwHp = 1; did.push("Breath Scorches → HP 1"); sweep("HP ≤ 25%: explode"); break; }
      br++;
      if (i.ardent > 0) { i.ardent--; did.push(`Breath Scorches the Shadow (Ardent Will, sem custo de HP · ${i.ardent} restante${i.ardent === 1 ? "" : "s"})`); if (M.ardentAdv) X.advance(X.unit(i.slot), 100); }   // E2: a pilha só paga o HP do Breath; o avanço de 100% já foi dado na invocação (ardentAdv: 1 no kit faz cada pilha adiantar de novo)
      else { i.nwHp -= M.wing * c.max; did.push("Breath Scorches the Shadow"); }
      X.attack(u.slot, "aoe");
    }
    if (!left && i.turns >= M.turns) sweep("acabaram os turnos");
    e.did = br > 1 ? `Breath ×${br}${left ? " + Wings Sweep" : ""}` : did.map((t) => t.replace(/ \(.*/, "")).join(" → ");
    X.note(e, `↳ ${u.name} (turno ${i.turns}/${M.turns}): ${did.join(" → ")} · HP ${Math.round(Math.max(0, i.nwHp))}/${c.max}`);
    if (left) { X.dismiss(u); i.on = false; i.nb = 0; i.ready = false; i.ardent = 0; X.note(e, `↳ ${u.name} sai de campo · ${i.kit.name}: Newbud recomeça do 0`);
      const cm = Number(((X.inp.stats || {})[i.slot] || {}).hp), ex = i.kit.nb.exitFlat !== undefined ? (i.kit.nb.exitPct / 100) * cm + i.kit.nb.exitFlat : 0;   // Netherwing some: cura exitPct% do HP máx. da Castorice + exitFlat em todos (Mooncocoon não modelado)
      if (cm > 0 && ex > 0) { const hb = healBonus(X, i.slot); X.heal([0, 1, 2, 3].filter((s) => X.unit(s)), () => ex * (1 + hb), `${u.name} ao sair cura os aliados`); }
    }
    i.conv = {};   // a ação do Netherwing também encerra a janela do teto de conversão
  },
  rowInfo: (i, X) => {   // HP dos aliados (e do Netherwing) na linha da ação, só quando mudou desde a última linha mostrada
    const st = X.inp.stats || {}, ks = Object.keys(st).filter((q) => st[q].hp > 0); if (!ks.length) return;
    const c = nbCfg(X, i), rows = ks.map((q) => ({ n: (X.unit(Number(q)) || {}).name || "Aliado " + q, hp: Math.round(i.hp[q] !== undefined ? i.hp[q] : st[q].hp), mx: st[q].hp }));
    if (i.on) rows.push({ n: "Netherwing", hp: Math.round(Math.max(0, i.nwHp)), mx: c.max, nw: 1 });
    const sig = rows.map((r) => r.n + r.hp).join("|"); if (sig === i.sig) return; i.sig = sig; X.e.hps = rows;
  },
  expose: (i, X) => { X.e.tag = i.on ? `Netherwing ${Math.round(i.nwHp)}` : `Newbud ${Math.round(i.nb)}/${i.mx || i.kit.nb.max}`; },
});

const api = { list, register, keys: () => list.map((m) => m.key) };
if (typeof module !== "undefined") module.exports = api; else root.HSRMech = api;
})(typeof window !== "undefined" ? window : globalThis);
