// node vel/engine.test.js — testes do motor puro (ordem de turnos, SP e solver de SPD necessária)
const assert = require("assert"), { simulate, solve } = require("./engine.js");
const U = [
  { name: "A", spd: 100, k: 0, i: 0, slot: 0, S: 0 },
  { name: "B", spd: 120, k: 1, i: 0, slot: 1, S: 0 },
  { name: "E", spd: 110, k: 2, i: 0, slot: 10, S: 0 },
];
const inp = (o) => ({ units: U, rules: [], base: 300, names: ["A", "B"], labels: {}, ...o });
const R = (o) => ({ a: 0, o: -1, t: 0, ns: null, pct: 0, extra: 0, spd: [], sp: 0, w: "a", ri: -1, ...o });
const act = (s, who) => s.ev.filter((e) => !e.mark && !e.x && e.who === who);

// ordem: 10000/SPD  (B 83,3 · E 90,9 · A 100)
assert.deepStrictEqual(simulate(inp()).ev.slice(0, 3).map((e) => e.who), ["B", "E", "A"]);
assert.strictEqual(simulate(inp()).usesSP, false);                      // sem rótulos/regras de SP: nada de SP na tela

// SP: começa em 3, S gasta 1 (⚠ se zerado), B ganha 1
let s = simulate(inp({ base: 500, labels: { "0:1": "S", "0:2": "S", "0:3": "S", "0:4": "S", "0:5": "B" } }));
assert.deepStrictEqual(act(s, "A").map((e) => e.sp), [2, 1, 0, 0, 1]);
assert.deepStrictEqual(act(s, "A").map((e) => !!e.short), [false, false, false, true, false]);
// regra sp4 ao agir (limite 5) e sp-1
s = simulate(inp({ base: 300, labels: { "0:1": "S", "0:2": "B" }, rules: [R({ ns: new Set([1]), sp: 4 })] }));
assert.strictEqual(act(s, "A")[1].sp, 5);
assert(s.ev.some((e) => e.mark && /\+4 SP/.test(e.text)));
s = simulate(inp({ labels: { "0:1": "B" }, rules: [R({ sp: -1 })] }));
assert.deepStrictEqual(act(s, "A").map((e) => e.sp), [3, 2, 1]);        // 1ª: B +1 → 4, regra −1 → 3 · depois só a regra: 2, 1

// solver: 3 ações até 300 AV exigem exatamente 100 SPD; agir antes do inimigo (110, empate favorece a ordem da lista) = 110
let r = solve(inp(), 0, { type: "acts", n: 3, av: 300 });
assert.strictEqual(r.spd, 100); assert(r.stable);
r = solve(inp(), 1, { type: "before", k: 1, m: 1, vs: 10 });
assert.strictEqual(r.spd, 110);
assert.strictEqual(solve(inp(), 0, { type: "acts", n: 3, av: 300 }, 90), null);   // inalcançável no teto informado
// o resultado do solver realmente cumpre a condição e 0,01 a menos não
const cnt = (v) => act(simulate(inp({ base: 300 }), { spd: { slot: 0, value: v } }), "A").length;
assert(cnt(100) >= 3 && cnt(99.99) < 3);

// ---------- kits (Sparkle, Archer, Rin) ----------
const { resolve } = require("./kits.js");
const kit = (id, e, tech) => resolve(id, e || 0, !!tech);
assert.strictEqual(kit("sparkle", 4).cap, 3); assert.strictEqual(kit("sparkle", 4).U.sp, 7); assert.strictEqual(kit("sparkle", 3).U.sp, 6); assert.strictEqual(kit("sparkle").bank, 10);
assert.strictEqual(kit("archer", 0).S.e1, undefined); assert.strictEqual(kit("archer", 1).S.e1.at, 3); assert.strictEqual(kit("archer", 0, true).fu.c0, 2);
const T3 = [   // Sparkle lenta, Archer 400, Rin 300 (Archer 25 · Rin 33,3 · Archer 50 · Rin 66,7 …)
  { name: "Sparkle", spd: 50, k: 0, i: 0, slot: 0, S: 0 }, { name: "Archer", spd: 400, k: 1, i: 0, slot: 1, S: 0 },
  { name: "Rin", spd: 300, k: 1, i: 1, slot: 2, S: 0 }, { name: "Inimigo", spd: 10, k: 2, i: 0, slot: 10, S: 0 }];
const kin = (labels, kits, o) => ({ units: T3, rules: [], base: 200, names: ["Sparkle", "Archer", "Rin"], labels, kits, ...o });
const KS3 = (e) => [{ slot: 0, kit: kit("sparkle") }, { slot: 1, kit: kit("archer", e) }, { slot: 2, kit: kit("rin") }];
const sps = (s, w) => s.ev.filter((x) => !x.mark && !x.x && x.who === w).map((x) => x.sp);
// limite 5+2+2+2 = 11; SP inicial 3 (+3 com a técnica da Sparkle)
let r2 = simulate(kin({ "1:1": "B" }, KS3(1)));
assert.strictEqual(r2.spMax, 11); assert.strictEqual(r2.spStart, 3);
assert.strictEqual(simulate(kin({ "1:1": "B" }, [{ slot: 0, kit: kit("sparkle", 0, true) }])).spStart, 6);
// Archer S5 com E1: S1 (3→1, ataque conjunto +4 → 5), S2 → 3, S3 → 1 (+2 do E1 → 3), S4 → 1, S5 sem SP (⚠)
r2 = simulate(kin({ "1:1": "S5" }, KS3(1)));
assert.deepStrictEqual([sps(r2, "Archer")[0], act(r2, "Archer")[0].short], [1, true]);
assert(r2.ev.some((x) => x.mark && /ataque conjunto/.test(x.text)));
// sem E1 o 3º uso não devolve SP: 5 → 3 → 1 → (S4: 1 < 2 ⚠) termina em 1 também, mas o E1 muda o caminho:
const noE1 = simulate(kin({ "1:1": "S3" }, KS3(0))), withE1 = simulate(kin({ "1:1": "S3" }, KS3(1)));
assert.deepStrictEqual([sps(noE1, "Archer")[0], sps(withE1, "Archer")[0]], [1, 3]);   // 3→1(+4=5)→3→1  ·  com E1: …→1+2 = 3
// ataque extra: Rin ataca → Archer gasta 1 Carga e dá +1 SP (começa com 1 Carga)
r2 = simulate(kin({ "2:1": "B", "2:2": "B" }, KS3(0)));
assert.deepStrictEqual(sps(r2, "Rin").slice(0, 2), [5, 6]);
// Ult do Archer dá +2 Cargas (1 → 3): três ataques extras seguidos
r2 = simulate(kin({ "1:1": "U", "2:1": "B", "2:2": "B", "2:3": "B", "2:4": "B" }, KS3(0)));
assert.deepStrictEqual(sps(r2, "Rin").slice(0, 4), [5, 7, 9, 10]);
// Skill e Ult da Sparkle não atacam: não gastam Carga do Archer
r2 = simulate({ units: [{ ...T3[0], spd: 400 }, { ...T3[1], spd: 100 }], rules: [], base: 100, names: [], labels: { "0:1": "S", "0:2": "B" }, kits: [{ slot: 0, kit: kit("sparkle") }, { slot: 1, kit: kit("archer") }] });
assert.deepStrictEqual(sps(r2, "Sparkle").slice(0, 2), [2, 4]);
// Rin: Skill aprimorada (SP ≥ 7) gasta SP até sobrar 2; abaixo disso é a Skill normal (−1)
const rinOnly = (st) => simulate(kin({ "2:1": "S" }, [{ slot: 2, kit: kit("rin") }], { sp: { start: st, max: 5 } }));
assert.deepStrictEqual([sps(rinOnly(9), "Rin")[0], sps(rinOnly(5), "Rin")[0]], [2, 2]);   // com 20 de Gem (≥ 15) a Skill já é aprimorada: gasta SP até sobrar 2
// Sparkle (Novaflare): Ult +6 · excesso guardado (até 10) · volta quando o turno de um aliado termina abaixo do limite
const sk2 = (st, labels, o) => simulate({ units: [{ name: "Sparkle", spd: 400, k: 0, i: 0, slot: 0, S: 0 }, { name: "Ali", spd: 300, k: 1, i: 0, slot: 1, S: 0 }, { name: "E", spd: 10, k: 2, i: 0, slot: 10, S: 0 }],
  rules: [], base: 150, names: [], labels, kits: [{ slot: 0, kit: kit("sparkle", o || 0) }], sp: { start: st, max: 5 } });
let b = sk2(5, { "0:1": "U", "1:1": "S", "1:2": "S", "1:3": "S" });          // limite 7 (5+2), começa em 5 → Ult: 7, guarda 4
assert.deepStrictEqual([sps(b, "Sparkle")[0], sps(b, "Ali").slice(0, 3)], [7, [7, 7, 7]]);   // cada Skill gasta 1 e o guardado repõe 1 (4 → 3 → 2 → 1)
assert(b.ev.some((x) => x.mark && /excesso de 4 SP guardado/.test(x.text)) && b.ev.some((x) => x.mark && /restam 1\)/.test(x.text)));
b = sk2(1, { "0:1": "U" });                                                    // 1 + 6 = 7: cabe, nada guardado
assert.strictEqual(sps(b, "Sparkle")[0], 7); assert(!b.ev.some((x) => x.mark && /guardado/.test(x.text)));
b = sk2(5, { "0:1": "U" }, 4);                                                 // E4: limite 8 e Ult +7 → 8, guarda 4
assert(b.ev.some((x) => x.mark && /excesso de 4 SP guardado/.test(x.text)) && sps(b, "Sparkle")[0] === 8);
const cap10 = sk2(5, { "0:1": "U", "0:2": "U", "0:3": "U" });                 // o guardado nunca passa de 10
assert(cap10.ev.filter((x) => x.mark).every((x) => !/total (1[1-9]|[2-9]\d)\)/.test(x.text)));
// ---------- Ult da Sparkle dentro do turno do Archer (⚡) ----------
const U4 = (ults, o) => simulate(kin({ "1:1": "S4" }, KS3(0), { ults, ...o }));
const archer1 = (s) => act(s, "Archer")[0];
let u = U4({});                                   // sem Ult: 3→1, ataque conjunto +4 → 5, 3, 1, e o 4º uso falta SP
assert.deepStrictEqual([archer1(u).sp, !!archer1(u).short, u.hasUlt], [1, true, true]);
u = U4({ "1:1": 1 });                             // Ult depois da 1ª flecha: …→ 5, Ult +6 = 11, depois 9, 7, 5 (nenhum uso falta SP)
assert.deepStrictEqual([archer1(u).sp, !!archer1(u).short], [5, false]);
assert(u.ev.some((x) => x.mark && /Ult \+6 SP \(depois da 1ª flecha\)/.test(x.text)));
u = U4({ "1:1": 1 }, { sp: { start: 8, max: 5 } });   // 8→6, Ult 6+6 = 12 (limite 11): guarda 1; 9, 7, 5; no fim do turno o guardado volta: 6
assert.strictEqual(archer1(u).sp, 6);
assert(u.ev.some((x) => x.mark && /excesso de 1 SP guardado/.test(x.text)) && u.ev.some((x) => x.mark && /devolve \+1/.test(x.text)));
u = U4({ "1:1": 0 }, { sp: { start: 8, max: 5 } });   // Ult antes de gastar: 14 → 11 (guarda 3); 9, 7, 5, 3 → ataque conjunto +4 = 7; fim do turno +3 = 10
assert.strictEqual(archer1(u).sp, 10);
u = simulate(kin({ "1:1": "S2" }, KS3(0), { ults: { "1:1": 3 } }));   // Ult marcada para depois da 3ª flecha, mas o turno só teve 2: entra no fim (3→1+4=5, 3, Ult → 9)
assert.strictEqual(archer1(u).sp, 9); assert(u.ev.some((x) => x.mark && /no fim das ações do turno/.test(x.text)));
const noSp = simulate(kin({ "1:1": "S4" }, [{ slot: 1, kit: kit("archer") }, { slot: 2, kit: kit("rin") }], { ults: { "1:1": 1 } }));   // sem Sparkle no time o ⚡ não faz nada
assert.deepStrictEqual([noSp.hasUlt, archer1(noSp).sp, noSp.ev.some((x) => x.mark && /Ult/.test(x.text))], [false, 1, false]);
// ---------- buffs de SPD (kit e manuais) ----------
const near = (x, y, m) => assert(Math.abs(x - y) < 0.01, `${m}: ${x} ≠ ${y}`);
const SU = [{ name: "A", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "E", spd: 1, k: 2, i: 0, slot: 10, S: 0 }];
const sb = (o) => simulate({ units: SU, rules: [], base: 400, names: [], labels: {}, kits: [], ...o });
const avs = (s) => s.ev.filter((x) => !x.mark && !x.x && x.who === "A").map((x) => x.av);
const MBF = (o) => ({ slot: 0, f: 20, turns: 0, on: "start", n: 1, src: "manual 1", ...o });
// manual: +20 SPD desde o início, sempre → 10000/120
let w = avs(sb({ spdBuffs: [MBF()] })); near(w[0], 83.333, "sempre 1"); near(w[1], 166.667, "sempre 2");
// manual: dura 1 ação → só o 1º intervalo é rápido
w = avs(sb({ spdBuffs: [MBF({ turns: 1 })] })); near(w[0], 83.333, "1 ação"); near(w[1], 183.333, "1 ação, depois normal");
// manual: liga depois da 2ª ação e vale para os próximos intervalos
w = avs(sb({ spdBuffs: [MBF({ on: "after", n: 2 })] })); near(w[1], 200, "antes"); near(w[2], 283.333, "depois da ação 2");
// manual: liga depois da 1ª ação por 2 ações → intervalos após a1 e a2 são rápidos, depois volta
w = avs(sb({ spdBuffs: [MBF({ on: "after", n: 1, turns: 2 })] })); [100, 183.333, 266.667, 366.667].forEach((v, i) => near(w[i], v, "após a1 por 2 ações #" + (i + 1)));
// kit da Rin (Ladylike Poise): +20% de 102 = +20,4
const rk2 = (mode) => [{ slot: 0, kit: resolve("rin", 0, false, mode) }];
w = avs(sb({ kits: rk2("always") })); near(w[0], 83.0565, "kit sempre 1"); near(w[2], 249.169, "kit sempre 3"); near(w[3], 332.226, "kit sempre 4 (continua rápido)");
w = avs(sb({ kits: rk2("kit") })); near(w[2], 249.169, "kit início 3"); near(w[3], 349.169, "kit início: buff acabou depois de 3 ações");
w = avs(sb({ kits: rk2("kit"), labels: { "0:3": "S" }, sp: { start: 9, max: 5 } })); near(w[3], 332.226, "Skill aprimorada renova o buff");
w = avs(sb({ kits: rk2("off") })); near(w[0], 100, "buff desligado");
assert(sb({ kits: rk2("always") }).spdInfo[0].includes("Ladylike Poise") && sb({ kits: rk2("always") }).spdInfo[0].includes("20.4"));
assert(sb({ kits: rk2("kit"), labels: { "0:3": "S" }, sp: { start: 9, max: 5 } }).ev.some((x) => x.mark && /SPD \+20\.4 por 3 ações/.test(x.text)));
// E1 da Sparkle: +15% da SPD base 101 = +15,15, sempre ativo (só a partir do Eidolon 1)
assert.strictEqual(resolve("sparkle", 0, false, "always").spdBuff, undefined);
assert.strictEqual(resolve("sparkle", 1, false, "always").spdBuff.pct, 15); assert.strictEqual(resolve("sparkle", 4, false, "always").spdBuff.pct, 15);
assert.strictEqual(resolve("sparkle", 1, false, "off").spdBuff, undefined);
const spk = (e, mode) => avs(simulate({ units: [{ name: "A", spd: 153.3, k: 0, i: 0, slot: 0, S: 0 }, { name: "E", spd: 1, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 100, names: [], labels: {}, kits: [{ slot: 0, kit: resolve("sparkle", e, false, mode) }] }));
near(spk(0, "always")[0], 10000 / 153.3, "Sparkle E0"); near(spk(1, "always")[0], 10000 / 168.45, "Sparkle E1 = 168,45"); near(spk(1, "off")[0], 10000 / 153.3, "E1 com buff desligado");
// ---------- Gem Energy da Rin ----------
const gems = (s) => act(s, "Rin").map((x) => x.gem);
const RK = (tech) => [{ slot: 2, kit: resolve("rin", 0, !!tech, "always") }];
assert.strictEqual(resolve("rin", 0, false, "always").gem.start, 20); assert.strictEqual(resolve("rin", 0, true, "always").gem.start, 30);
// SP 5, Gem 20: Skill aprimorada → gasta 3 SP (5→2), +2 Gem por SP = 26, depois 3 Gem por repetição (8×) → sobra 2
let g = simulate(kin({ "2:1": "S", "2:2": "S" }, RK(), { sp: { start: 5, max: 5 } }));
assert.deepStrictEqual([sps(g, "Rin")[0], gems(g)[0]], [2, 2]);
assert.deepStrictEqual([sps(g, "Rin")[1], gems(g)[1]], [1, 3]);   // Gem 2 < 15 e SP 2 < 7: Skill normal (−1 SP → +1 Gem)
g = simulate(kin({ "2:1": "S" }, RK(true), { sp: { start: 5, max: 5 } }));   // Técnica: 30 +6 = 36 → 12 repetições → 0
assert.deepStrictEqual([sps(g, "Rin")[0], gems(g)[0]], [2, 0]);
g = simulate(kin({ "2:1": "U" }, RK()));                                      // Ult: SP +1 (→ +1 Gem) e +12 Gem: 20 + 1 + 12
assert.strictEqual(gems(g)[0], 33);
g = simulate(kin({ "1:1": "B", "2:1": "B" }, [{ slot: 1, kit: kit("archer") }, { slot: 2, kit: kit("rin") }]));   // SP de outros aliados também conta: Archer B (+1), Rin B (+1) e ataque extra (+1)
assert.strictEqual(gems(g)[0], 23);
// ---------- E6 do Archer: +1 SP no início do turno ----------
assert.strictEqual(resolve("archer", 5).turnStart, undefined); assert.strictEqual(resolve("archer", 6).turnStart, 1);
const ar6 = (e) => simulate(kin({ "1:1": "S" }, [{ slot: 1, kit: resolve("archer", e) }]));
assert.deepStrictEqual([sps(ar6(0), "Archer")[0], sps(ar6(6), "Archer")[0]], [1, 2]);   // 3−2 = 1 · com E6: 3+1−2 = 2
assert(ar6(6).ev.some((x) => x.mark && /\+1 SP no início do turno/.test(x.text)));
// ---------- E6 da Rin: Ult dá +24 Gem (36 com o traço) e 1 turno extra (sem Ult nele) ----------
assert.deepStrictEqual([resolve("rin", 5).U.extra, resolve("rin", 5).gem.ult], [undefined, 12]); assert.deepStrictEqual([resolve("rin", 6).U.extra, resolve("rin", 6).gem.ult], [1, 36]);
const rin6 = (e, L) => simulate(kin(L, [{ slot: 2, kit: resolve("rin", e) }]));
const rows = (g, x) => g.ev.filter((e) => !e.mark && e.who === "Rin" && (x ? e.x : !e.x));
let g6 = rin6(6, { "2:1": "U" });                                        // sem rótulo no turno extra: a linha existe, mas não mexe no SP
assert.strictEqual(rows(g6, true).length, 1); assert.strictEqual(rows(g6, true)[0].sp, undefined);
assert.deepStrictEqual([rows(g6)[0].sp, rows(g6)[0].gem], [4, 57]);       // Ult: +1 SP (3 → 4) e Gem 20 + 1 + 36
assert(g6.ev.some((x) => x.mark && /Ult dá 1 turno extra/.test(x.text)));
assert.strictEqual(rows(rin6(0, { "2:1": "U" }), true).length, 0);        // sem E6: nada de turno extra
g6 = rin6(6, { "2:1": "U", "2:1x1": "S" });                                // extra com Skill: aprimorada (Gem 57) → SP 4 → 2, +4 Gem = 61, 20 repetições → 1
assert.deepStrictEqual([rows(g6)[0].sp, rows(g6)[0].gem], [4, 57]);       // a linha da Ult mostra o estado ANTES do turno extra
assert.deepStrictEqual([rows(g6, true)[0].sp, rows(g6, true)[0].gem], [2, 1]);
assert.deepStrictEqual([rows(g6)[1].sp, rows(g6)[1].gem], [2, 1]);        // sem rótulo nas ações seguintes o SP segue de 2
g6 = rin6(6, { "2:1": "U", "2:1x1": "U" });                                // no turno extra não há Ult
assert.deepStrictEqual([rows(g6, true)[0].sp, rows(g6, true)[0].gem], [4, 57]);
g6 = rin6(6, { "2:1": "U", "2:1x1": "B" });                                // extra com Básico: +1 SP e +1 Gem
assert.deepStrictEqual([rows(g6, true)[0].sp, rows(g6, true)[0].gem], [5, 58]);
// ---------- Energia e Ults fora do turno ----------
const KE = (e6) => [{ slot: 0, kit: kit("sparkle") }, { slot: 1, kit: kit("archer") }, { slot: 2, kit: kit("rin", e6 || 0) }];
const ens = (s, w) => s.ev.filter((x) => !x.mark && !x.x && x.who === w).map((x) => x.en);
const marks = (s, re) => s.ev.filter((x) => x.mark && re.test(x.text)).length;
const ult2 = { "1:1": [{ slot: 2, at: 0 }] };                                       // Rin usa a Ult no 1º turno do Archer, antes dele gastar SP
let q = simulate(kin({}, KE(), { ultList: ult2 }));                                  // sem Energia ligada: a Ult sai sem checar nada (Gem: 20 + 1 SP + 12)
assert.strictEqual(gems(q)[0], 33); assert.strictEqual(marks(q, /Energia/), 0); assert.strictEqual(ens(q, "Rin")[0], undefined);
q = simulate(kin({}, KE(), { ultList: ult2, energy: { cfg: { 2: { start: 160 } } } }));   // com Energia cheia: gasta 160, ganha 5
assert.strictEqual(gems(q)[0], 33); assert.strictEqual(marks(q, /Rin: Ult \(antes dos gastos do turno\) · Energia 160 → 5/), 1); assert.strictEqual(marks(q, /sem Energia/), 0);
assert.strictEqual(ens(q, "Rin")[0], 5 + 0);                                          // Rin ainda não agiu: a linha dela mostra o que sobrou
q = simulate(kin({}, KE(), { ultList: ult2, energy: { cfg: { 2: { start: 100 } } } }));   // Energia faltando: avisa, mas a Ult sai (para comparar cenários)
assert.strictEqual(marks(q, /Ult sem Energia suficiente \(100\/160\)/), 1);
// ganho por ação: Archer Skill (30) · Básico da Rin (20) · limite no máximo · ERR multiplica
q = simulate(kin({ "1:1": "S", "2:1": "B" }, KE(), { energy: { cfg: { 2: { start: 150 } } } }));
assert.deepStrictEqual([ens(q, "Archer")[0], ens(q, "Rin")[0]], [30, 160]);           // 150 + 20 passa do máximo: fica em 160
q = simulate(kin({ "1:1": "S" }, KE(), { energy: { cfg: { 1: { err: 50 } } } })); assert.strictEqual(ens(q, "Archer")[0], 45);
q = simulate(kin({ "1:1": "S2" }, KE(), { energy: { cfg: {} } }));                    // Skill usada 2× no turno: 30 cada
assert.strictEqual(ens(q, "Archer")[0], 60);
// Ult com energia sobrando e Energia inicial da Técnica: Sparkle ganha 20 com a Técnica
assert.strictEqual(simulate(kin({ "0:1": "B" }, [{ slot: 0, kit: kit("sparkle", 0, true) }], { energy: { cfg: {} } })).ev.find((x) => x.who === "Sparkle").en, 50 + 0);   // 20 (Técnica) + 30 (Básico da Sparkle)
// várias Ults: duas conjuradoras na mesma ação, e a mesma conjuradora duas vezes (a 2ª não tem energia)
q = simulate(kin({}, KE(), { ultList: { "1:1": [{ slot: 2, at: 0 }, { slot: 1, at: 9 }] }, energy: { cfg: { 1: { start: 220 }, 2: { start: 160 } } } }));
assert.strictEqual(marks(q, /Energia 160 → 5/), 1); assert.strictEqual(marks(q, /Energia 220 → 5/), 1); assert.strictEqual(marks(q, /sem Energia/), 0);
q = simulate(kin({}, KE(), { ultList: { "1:1": [{ slot: 2, at: 0 }, { slot: 2, at: 9 }] }, energy: { cfg: { 2: { start: 160 } } } }));
assert.strictEqual(marks(q, /Energia 160 → 5/), 1); assert.strictEqual(marks(q, /Ult sem Energia suficiente \(5\/160\)/), 1);
// Archer: o ataque extra dá 5 de Energia (Básico 20 + extra da Rin 5); o 2º turno dele sem rótulo não ganha nada
q = simulate(kin({ "1:1": "B", "2:1": "B" }, KE(), { energy: { cfg: {} } })); assert.deepStrictEqual(ens(q, "Archer").slice(0, 2), [20, 25]);
// Ult fora do turno em turno extra (E6 da Rin): outra conjuradora pode; a própria Rin não
q = simulate(kin({ "2:1": "U" }, KE(6), { ultList: { "2:1x1": [{ slot: 2, at: 9 }] } }));
assert.strictEqual(marks(q, /não pode usar Ult no turno extra/), 1);
// o que não muda: sem inp.energy/ultList o resultado é idêntico (o golden confere); ultCasters e hasUlt
assert.strictEqual(simulate(kin({}, KE(), { energy: { cfg: {} } })).energyOn, true); assert.deepStrictEqual(simulate(kin({}, KE(), { energy: { cfg: {} } })).ultCasters.map((c) => c.name), ["Sparkle", "Archer", "Rin"]);
assert.strictEqual(simulate(kin({}, KE())).energyOn, false);
// ---------- SPD em batalha no início ----------
const ss = simulate({ units: SU, rules: [], base: 100, names: [], labels: {}, kits: [], spdBuffs: [{ slot: 0, f: 20, turns: 0, on: "start", n: 1, src: "m" }] });
assert.deepStrictEqual(ss.spdStart, [{ name: "A", spd: 120 }]);   // só foco e aliados
console.log("ok — motor, SP e solver · kits Sparkle/Archer/Rin · Ult no turno · buffs de SPD · E1 da Sparkle · Gem Energy · E6");
