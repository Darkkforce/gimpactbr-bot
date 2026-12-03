// node vel/test/gold.test.js — CASOS DE OURO + testes de propriedade.
// O golden.test.js só prova que o motor NÃO MUDOU. Aqui o motor é conferido contra fórmulas e exemplos de fora (guias da comunidade).
// Fontes: KQM (fórmulas de AV, avanço, atraso e mudança de SPD), genshintheory.github.io/hsr-speed, Beebom/gameplay.tips (exemplos),
// wiki do HSR (pontos de corte 160 e 171,5). O desempate de AV foi informado pelo dono do projeto (NÃO confirmado em fonte publicada).
const assert = require("assert"), { simulate } = require("../engine.js"), { makeScenario } = require("./scenarios.js"), { resolve } = require("../kits.js");
const near = (a, b, msg, eps = 0.01) => assert(Math.abs(a - b) <= eps, `${msg}: obtido ${a}, esperado ${b}`);
const R = (o) => ({ a: 0, o: -1, t: 0, ns: null, pct: 0, extra: 0, spd: [], sp: 0, w: "a", ri: 0, ...o });
const mk = (spds, rules, base, names) => ({ units: spds.map((v, i) => ({ name: (names && names[i]) || "U" + i, spd: v, k: i === 0 ? 0 : 1, i: 0, slot: i, S: 0 })), rules: rules || [], base, names: spds.map((_, i) => (names && names[i]) || "U" + i), labels: {} });
const acts = (s) => s.ev.filter((e) => !e.mark && !e.x);
const firstAv = (s, slot, n) => (acts(s).find((e) => e.slot === slot && e.n === n) || {}).av;
const count = (spd, base) => acts(simulate(mk([spd, 1], [], base))).filter((e) => e.slot === 0).length;

// 1) AV = 10000 / SPD (Beebom: 134 → 74,62 · gameplay.tips: 125 → 80)
near(firstAv(simulate(mk([134, 10], [], 200)), 0, 1), 74.627, "AV de 134 SPD"); near(firstAv(simulate(mk([125, 10], [], 200)), 0, 1), 80, "AV de 125 SPD"); near(firstAv(simulate(mk([160, 10], [], 200)), 0, 1), 62.5, "AV de 160 SPD");

// 2) pontos de corte: ciclo 0 = 150 AV, depois 100 AV por ciclo (Beebom: 134 SPD → 8 ações em 6 ciclos = 650 AV · wiki: 160 → 4 em 2 ciclos, 171,5 → 6 em 3 ciclos)
assert.strictEqual(count(134, 650), 8, "134 SPD em 650 AV");
assert.strictEqual(count(160, 250), 4, "160 SPD em 250 AV (borda exata)"); assert.strictEqual(count(159.99, 250), 3, "159,99 SPD fica 1 ação atrás");
assert.strictEqual(count(171.5, 350), 6, "171,5 SPD em 350 AV"); assert.strictEqual(count(171.4, 350), 5, "171,4 SPD fica 1 ação atrás");

// 3) avanço: novo AV = AV atual − AV base × % (KQM/gameplay.tips). U1 (120) age em 83,33 e avança U0 (80 SPD, AV base 125) em 30% → 125 − 37,5 = 87,5
near(firstAv(simulate(mk([80, 120], [R({ a: 1, t: 0, ns: new Set([1]), pct: 30 })], 130)), 0, 1), 87.5, "avanço de 30%");

// 4) atraso: soma ao AV base (genshintheory). U0 (100 SPD) atrasada 30% por U1 → 100 + 30 = 130
near(firstAv(simulate(mk([100, 120], [R({ a: 1, t: 0, ns: new Set([1]), pct: -30 })], 140)), 0, 1), 130, "atraso de 30%");

// 5) mudança de SPD no meio do caminho: novo AV = AV atual × SPD atual / nova SPD (KQM). Faltam 16,67; SPD 100 → 120 ⇒ 13,89 ⇒ age em 97,22
near(firstAv(simulate(mk([100, 120], [R({ a: 1, t: 0, ns: new Set([1]), spd: [{ p: 20, n: 0 }] })], 120)), 0, 1), 97.222, "+20% de SPD no meio do caminho");

// 6) SPD% incide na SPD BASE: SPD = base × (1 + %) + fixo (genshintheory). Total 160 com base 102: +20% da base = +20,4 (sem base informada, o % vale sobre a digitada: 192)
for (const [typed, want] of [[100, 120.4], [160, 180.4], [200, 220.4]]) near(simulate(mk([typed, 300], [R({ a: 1, t: 0, ns: new Set([1]), spd: [{ p: 20, n: 0, b: 102 }] })], 100)).units[0].spd, want, `+20% da base 102 com SPD digitada ${typed}`, 1e-9);
near(simulate(mk([160, 300], [R({ a: 1, t: 0, ns: new Set([1]), spd: [{ p: 20, n: 0 }] })], 100)).units[0].spd, 192, "sem base: % sobre a digitada", 1e-9);

// 7) avanço de 100% (AV falta ≤ base): age em seguida, no mesmo AV
{ const s = simulate(mk([100, 120], [R({ a: 1, t: 0, ns: new Set([1]), pct: 100 })], 120)); near(firstAv(s, 0, 1), firstAv(s, 1, 1), "avanço de 100% = age junto"); assert.deepStrictEqual(acts(s).slice(0, 2).map((e) => e.who), ["U1", "U0"]); }

// 8) desempate de AV = ordem do teambuilding (informado pelo dono do projeto; sem fonte publicada). archer–rin–sparkle–tribbie, Sparkle e Tribbie empatadas
{ const N = ["Archer", "Rin", "Sparkle", "Tribbie"], s = simulate(mk([120, 110, 130, 130], [], 200, N)), a = acts(s);
  assert.deepStrictEqual(a.slice(0, 2).map((e) => e.who), ["Sparkle", "Tribbie"], "no empate, quem está na frente no time age primeiro"); near(a[0].av, a[1].av, "mesmo AV no empate", 1e-9);
  const sw = simulate(mk([120, 110, 130, 130], [], 200, ["Archer", "Rin", "Tribbie", "Sparkle"])); assert.deepStrictEqual(acts(sw).slice(0, 2).map((e) => e.who), ["Tribbie", "Sparkle"], "trocando a ordem no time, troca o desempate"); }

// ── propriedades ────────────────────────────────────────────────────────────────────────────────────
// (a) sem regras nem kits, mais SPD nunca reduz o número de ações
{ let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let t = 0; t < 60; t++) { const others = [1, 2, 3].slice(0, 1 + Math.floor(rnd() * 3)).map(() => 60 + rnd() * 140), base = 150 + Math.floor(rnd() * 600); let prev = 0;
    for (let v = 40; v <= 300; v += 4.5) { const n = acts(simulate(mk([v, ...others], [], base))).filter((e) => e.slot === 0).length; assert(n >= prev, `mais SPD reduziu as ações (teste ${t}, SPD ${v}: ${n} < ${prev})`); prev = n; } } }
// (b) a ordem dos eventos nunca regride no AV (400 cenários do gerador, com kits, Ults, buffs e regras)
for (let sd = 1; sd <= 400; sd++) { const { inp, opt } = makeScenario(sd, resolve), ev = simulate(inp, opt).ev.filter((e) => !e.x); let prev = -Infinity;
  for (const e of ev) { assert(e.av >= prev - 1e-9, `AV regrediu no cenário ${sd}: ${e.av} depois de ${prev}`); prev = e.av; } }
// (c) o ganho de SPD% com base é fixo: independe da SPD digitada (diferença final = base × p / 100)
for (const [b, p] of [[102, 20], [95, 12], [110.5, 30]]) for (const typed of [90, 134, 180]) near(simulate(mk([typed, 300], [R({ a: 1, t: 0, ns: new Set([1]), spd: [{ p, n: 0, b }] })], 100)).units[0].spd - typed, (b * p) / 100, `ganho fixo (base ${b}, ${p}%, SPD ${typed})`, 1e-9);

console.log("ok — casos de ouro (AV, pontos de corte 134/160/171,5, avanço, atraso, mudança de SPD, SPD% sobre a base, desempate) · propriedades (SPD↑ ⇒ ações↑, AV não regride em 400 cenários, ganho fixo com base)");
