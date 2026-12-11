// node vel/test/presets.test.js — times prontos: personagens reconhecidos pelo Auto, Eagle/DDD certos, SPD mantida por nome, nada mais mexe.
const assert = require("assert"), { PRESETS, build } = require("../presets.js"), { matchKit, KITS } = require("../kits.core.js");
const PRE = { eagle: 25, ddd1: 16, ddd2: 18, ddd3: 20, ddd4: 22, ddd5: 24 };
assert.strictEqual(PRESETS.length, 2); PRESETS.forEach((p) => { assert.strictEqual(p.team.length, 4, p.name); p.team.forEach((m) => assert(matchKit(m.n), `o Auto não reconhece “${m.n}”`)); });
const cur = { m: "pf", c: "3", t: "enemyFirst", e: [["Boss", "120"]], n: "Sparkle", s: "148", a: [["Rin", "134"], ["", ""]], i: "vonwacq" };
const A = build(PRESETS[0], cur, PRE);
assert.deepStrictEqual(A.n, "Archer"); assert.deepStrictEqual(A.a.map((r) => r[0]), ["Rin", "Sparkle", "Tribbie"]);
assert.deepStrictEqual([A.s, ...A.a.map((r) => r[1])], ["", "134", "148", ""], "SPD mantida por nome (Rin e Sparkle já estavam), o resto vazio");
assert.deepStrictEqual(A.ad, [["0", "0", ""], ["0", "0", ""], ["0", "25", ""], ["0", "25", ""]], "Archer e Rin sem relíquia; Sparkle e Tribbie com Eagle");
assert.deepStrictEqual(A.lc, [["", "1"], ["", "1"], ["ddd", "5"], ["ddd", "5"]], "DDD S5 pela lista de cones (Sparkle e Tribbie)");
assert(A.m === "pf" && A.c === "3" && A.t === "enemyFirst" && A.e === cur.e, "modo, ciclos, empate e inimigos não mudam"); assert(A.i === "" && A.l && !Object.keys(A.l).length && !A.r.length, "linha do tempo e regras zeradas");
const B = build(PRESETS[1], cur, PRE);
assert.deepStrictEqual([B.n, ...B.a.map((r) => r[0])], ["Acheron", "Mortenax Blade", "Tribbie", "Desbravador da Recordação"]);
assert.deepStrictEqual(B.ad, [["0", "25", ""], ["0", "25", ""], ["0", "25", ""], ["0", "25", ""]], "todos com Eagle");
assert.deepStrictEqual(B.lc.map((x) => x[0]), ["", "", "ddd", ""], "só a Tribbie com DDD");
assert.deepStrictEqual(KITS[matchKit("Desbravador da Recordação")].name, "Desbravador da Recordação");
console.log("ok — times prontos: 2 times, Eagle/DDD por personagem, SPD mantida por nome");
