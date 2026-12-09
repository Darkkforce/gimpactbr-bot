// node vel/test/eatk.test.js — ataques inimigos registrados na linha do tempo (inp.eAtk): Single / Blast / AoE, ganchos hit/anyHit, Energia por golpe (em cada ataque) e memoespírito atingido.
const assert = require("assert"), { simulate } = require("../engine.js"), MECH = require("../mechanics.js");
const seen = { hit: [], any: [] };
if (!MECH.keys().includes("hitspy")) MECH.register({ key: "hitspy", hit: (i, X) => { seen.hit.push([i.slot, X.target, X.etype, X.a.name]); }, anyHit: (i, X) => { if (i.slot === 0) seen.any.push([X.target, X.etype]); } });
const NAMES = ["A", "B", "C", "D"], kit = (s, extra) => ({ name: NAMES[s], B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 }, hitspy: {}, ...extra });
const BOSS = { name: "E", spd: 100, k: 2, i: 0, slot: 10, S: 0 };
const run = (eAtk, slots = [0, 1, 2, 3], o = {}) => {
  seen.hit.length = 0; seen.any.length = 0;
  const units = slots.map((s, j) => ({ name: NAMES[s], spd: 90 + j, k: s === 0 ? 0 : 1, i: s === 0 ? 0 : s - 1, slot: s, S: 0 })).concat([BOSS]);
  return simulate({ units, rules: [], base: 120, names: NAMES, labels: {}, kits: slots.map((s) => ({ slot: s, kit: kit(s, o.kit) })), eAtk, ...o.sim });
};
const targets = () => seen.hit.map((x) => x[1]), types = () => [...new Set(seen.hit.map((x) => x[2]))];
const note = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text));

{
  // Single: só o alvo · Blast: o alvo e os vizinhos (nas pontas, só um) · AoE: todos · o gancho `hit` vai ao atingido, `anyHit` a todas as mecânicas
  run({ "0:1": [{ t: "st", s: 2 }] }); assert.deepStrictEqual(targets(), [2]); assert.deepStrictEqual(types(), ["st"]); assert.deepStrictEqual(seen.any, [[2, "st"]]); assert.strictEqual(seen.hit[0][3], "E", "X.a é o inimigo");
  run({ "0:1": [{ t: "bl", s: 1 }] }); assert.deepStrictEqual(targets(), [0, 1, 2], "Blast no 2º: 1º, 2º e 3º");
  run({ "0:1": [{ t: "bl", s: 0 }] }); assert.deepStrictEqual(targets(), [0, 1], "Blast na ponta esquerda"); run({ "0:1": [{ t: "bl", s: 3 }] }); assert.deepStrictEqual(targets(), [2, 3], "Blast na ponta direita");
  run({ "0:1": [{ t: "aoe", s: 0 }] }); assert.deepStrictEqual(targets(), [0, 1, 2, 3]); assert.deepStrictEqual(seen.any.map((x) => x[0]), [0, 1, 2, 3]);
  run({ "0:1": [{ t: "aoe" }] }); assert.deepStrictEqual(targets(), [0, 1, 2, 3], "AoE não precisa de alvo");
  // vizinhança pela ordem dos aliados presentes (sem o slot 2, o 3 é vizinho do 1)
  run({ "0:1": [{ t: "bl", s: 1 }] }, [0, 1, 3]); assert.deepStrictEqual(targets(), [0, 1, 3]);
  // vários ataques na mesma ação, em ordem; texto na ação do inimigo
  const s = run({ "0:1": [{ t: "st", s: 0 }, { t: "aoe", s: 0 }, { t: "bl", s: 2 }] }); assert.deepStrictEqual(targets(), [0, 0, 1, 2, 3, 1, 2, 3]);
  assert.strictEqual(s.ev.find((e) => !e.mark && e.who === "E").atk, "Single em A · AoE · Blast em C");
  assert.strictEqual(run({ "0:1": [{ t: "bl", s: 1 }] }).ev.find((e) => !e.mark && e.who === "E").atk, "Blast em B");
  // sem ataque registrado: nada acontece (e o evento não tem texto)
  const none = run({}); assert.deepStrictEqual(targets(), []); assert.strictEqual(none.ev.find((e) => !e.mark && e.who === "E").atk, undefined);
  // alvo que não está no time: avisa e ignora (AoE continua valendo)
  const bad = run({ "0:1": [{ t: "st", s: 7 }, { t: "bl", s: 9 }] }); assert.deepStrictEqual(targets(), []); assert.strictEqual(note(bad, /num alvo que não está em campo \(slot 7\)/).length, 1); assert.strictEqual(note(bad, /ataque Blast num alvo/).length, 1);
}
{
  // “todas as ações” (inimigo:*) soma com “só esta ação” (inimigo:n); ações de inimigos diferentes não se misturam
  const mk = (eAtk) => { seen.hit.length = 0; return simulate({ units: [{ name: "A", spd: 50, k: 0, i: 0, slot: 0, S: 0 }, { name: "B", spd: 50, k: 1, i: 0, slot: 1, S: 0 }, BOSS, { name: "F", spd: 90, k: 2, i: 1, slot: 11, S: 0 }], rules: [], base: 230, names: ["A", "B"], labels: {}, kits: [{ slot: 0, kit: kit(0) }, { slot: 1, kit: kit(1) }], eAtk }); };
  const s = mk({ "0:*": [{ t: "st", s: 0 }], "0:2": [{ t: "st", s: 1 }], "1:*": [{ t: "aoe" }] });
  const E = s.ev.filter((e) => !e.mark && e.who === "E"), F = s.ev.filter((e) => !e.mark && e.who === "F");
  assert.strictEqual(E.length, 2); assert.strictEqual(E[0].atk, "Single em A"); assert.strictEqual(E[1].atk, "Single em A · Single em B", "a 2ª ação: todas + só esta");
  assert(F.length >= 2 && F.every((e) => e.atk === "AoE"), "o 2º inimigo (i = 1) usa o próprio wildcard");
}
{
  // Energia por golpe: cada ataque registrado traz a própria (e), com ERR; só kits com Energia; sem e = 0
  const en = (extra) => ({ max: 100, B: 0, S: 0, U: 0, ...extra }), val = (s, who = "A") => s.ev.find((e) => !e.mark && e.who === who && e.en !== undefined).en;
  const sim = (eAtk, o) => run(eAtk, [0, 1], { kit: { energy: en() }, sim: { labels: { "0:1": "B", "1:1": "B" }, energy: { startPct: 0, cfg: {} }, ...o } });
  const one = (e) => ({ "0:1": [{ t: "st", s: 0, e }] });
  assert.strictEqual(val(sim(one(10))), 10, "10 por golpe"); assert.strictEqual(val(sim(one(10)), "B"), 0, "quem não foi atingido não ganha");
  assert.strictEqual(val(sim({ "0:1": [{ t: "aoe", e: 15 }] }), "B"), 15, "AoE: todos");
  assert.strictEqual(val(sim({ "0:1": [{ t: "st", s: 0, e: 10 }, { t: "st", s: 0, e: 25 }] })), 35, "vários golpes, cada um com a própria Energia");
  assert.strictEqual(val(sim({ "0:1": [{ t: "bl", s: 0, e: 5 }, { t: "aoe", e: 20 }] }), "B"), 25, "Blast (vizinho) + AoE na mesma ação");
  assert.strictEqual(val(sim(one(10), { energy: { startPct: 0, cfg: { 0: { err: 50 } } } })), 15, "com ERR");
  assert.strictEqual(val(sim(one(undefined))), 0, "sem e não ganha"); assert.strictEqual(val(sim(one(0))), 0, "e = 0 não ganha"); assert.strictEqual(val(sim(one(-5))), 0, "negativo é ignorado");
  assert.strictEqual(val(sim({ "0:*": [{ t: "st", s: 0, e: 5 }], "0:1": [{ t: "st", s: 0, e: 10 }] })), 15, "“todas as ações” + “só esta” somam");
  assert.strictEqual(run(one(10), [0, 1], { kit: { energy: en() }, sim: { labels: { "0:1": "B" }, energy: { startPct: 0, cfg: {} } } }).ev.find((e) => !e.mark && e.who === "E").atk, "Single em A (+10)", "o texto da ação mostra a Energia");
  // kit sem Energia: o golpe não gera nada e não quebra
  assert.doesNotThrow(() => run(one(10), [0, 1]));
}
{
  // Memoespírito (Mem do Desbravador): golpe nele dá a Energia ao DONO; Blast inclui o Mem como vizinho (logo depois do dono); AoE em dono + Mem = 2 golpes
  const { resolve: res0 } = require("../kits.core.js"), resolve = (...a) => { const k = res0(...a); k.memo.per = 1e9; return k; };   // per enorme: a Energia dos golpes não mexe na Charge do Mem, então a linha do tempo é a mesma e só a Energia da TB muda
  const U = [{ name: "TB", spd: 150, k: 0, i: 0, slot: 0, S: 30 }, { name: "DPS", spd: 100, k: 1, i: 0, slot: 1, S: 0 }, { name: "Boss", spd: 100, k: 2, i: 0, slot: 10, S: 0 }];
  const go = (eAtk, labels = { "0:1": "S", "0:2": "B" }) => simulate({ units: U, rules: [], base: 200, names: ["TB", "DPS"], labels, kits: [{ slot: 0, kit: resolve("tbr", 0, false) }], energy: { startPct: 20, cfg: {} }, memoTarget: { 0: 1 }, eAtk });
  const tb3 = (s) => s.ev.filter((e) => !e.mark && e.who === "TB")[2], base = tb3(go({})).en, d = (eAtk) => +(tb3(go(eAtk)).en - base).toFixed(2);   // 3ª ação da TB (AV 160): depois do Boss (AV 100); Energia inicial baixa para nunca bater no máximo
  assert.strictEqual(d({ "0:1": [{ t: "st", s: 0, e: 10 }] }), 10, "Single na TB");
  assert.strictEqual(d({ "0:1": [{ t: "st", s: 20, e: 10 }] }), 10, "Single no Mem: a Energia vai para a TB");
  assert.strictEqual(d({ "0:1": [{ t: "st", s: 1, e: 10 }] }), 0, "Single no DPS (sem Energia no modelo)");
  assert.strictEqual(d({ "0:1": [{ t: "aoe", e: 10 }] }), 20, "AoE: TB e Mem, os dois golpes dão Energia à TB");
  assert.strictEqual(d({ "0:1": [{ t: "bl", s: 0, e: 10 }] }), 20, "Blast na TB: TB e Mem (o Mem fica logo depois do dono)");
  assert.strictEqual(d({ "0:1": [{ t: "bl", s: 1, e: 10 }] }), 10, "Blast no DPS: Mem e DPS — só o Mem conta para a TB");
  assert.strictEqual(d({ "0:1": [{ t: "bl", s: 20, e: 10 }] }), 20, "Blast no Mem: TB, Mem e DPS");
  assert.strictEqual(go({ "0:1": [{ t: "st", s: 20, e: 10 }] }).ev.find((e) => !e.mark && e.who === "Boss").atk, "Single em Mem (+10)");
  // com ERR da TB a Energia do golpe no Mem também é multiplicada
  const err = simulate({ units: U, rules: [], base: 200, names: ["TB", "DPS"], labels: { "0:1": "S", "0:2": "B" }, kits: [{ slot: 0, kit: resolve("tbr", 0, false) }], energy: { startPct: 20, cfg: { 0: { err: 50 } } }, memoTarget: { 0: 1 }, eAtk: {} }), err2 = simulate({ units: U, rules: [], base: 200, names: ["TB", "DPS"], labels: { "0:1": "S", "0:2": "B" }, kits: [{ slot: 0, kit: resolve("tbr", 0, false) }], energy: { startPct: 20, cfg: { 0: { err: 50 } } }, memoTarget: { 0: 1 }, eAtk: { "0:1": [{ t: "st", s: 20, e: 10 }] } });
  assert.strictEqual(+(tb3(err2).en - tb3(err).en).toFixed(2), 15, "Mem atingido + ERR 50%");
  // Mem ainda não invocado (só Básico): não é alvo — avisa e ignora
  const none = go({ "0:1": [{ t: "st", s: 20, e: 10 }] }, { "0:1": "B", "0:2": "B" }); assert.strictEqual(none.ev.filter((e) => e.mark && /não está em campo \(slot 20\)/.test(e.text)).length, 1, "Mem dormente não é alvo");
  assert.strictEqual(tb3(none).en, tb3(go({}, { "0:1": "B", "0:2": "B" })).en, "e nada de Energia");
  // AoE antes de o Mem entrar: só a TB
  assert.strictEqual(+(tb3(go({ "0:1": [{ t: "aoe", e: 10 }] }, { "0:1": "B", "0:2": "B" })).en - tb3(go({}, { "0:1": "B", "0:2": "B" })).en).toFixed(2), 10);
}
{
  // determinismo e entrada inválida não quebram a simulação
  const a = JSON.stringify(run({ "0:*": [{ t: "bl", s: 1 }, { t: "aoe" }] }).ev), b = JSON.stringify(run({ "0:*": [{ t: "bl", s: 1 }, { t: "aoe" }] }).ev); assert.strictEqual(a, b);
  assert.doesNotThrow(() => run({ "0:*": [{ t: "zzz", s: 0 }, { t: "st", s: "x" }, {}] }));
}
console.log("ok — ataques inimigos registrados: Single/Blast/AoE, vizinhança, “todas as ações” + “só esta”, ganchos hit/anyHit, Energia em cada golpe (ERR) e memoespírito atingido (Energia ao dono)");
