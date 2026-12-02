// node vel/test/solver.test.js — empates de AV, truncamento e solver por faixas (itens 4 e 3)
const assert = require("assert"), { simulate, solve, solveRanges, check } = require("../engine.js");
const { makeScenario } = require("./scenarios.js"), { resolve } = require("../kits.js");
const mk = (spds, o) => ({ units: spds.map((s, n) => ({ name: "UN" + n, spd: s, k: n === 0 ? 0 : 2, i: 0, slot: n === 0 ? 0 : 10 + n, S: 0 })), rules: [], base: 300, names: ["UN0"], labels: {}, ...o });
const acts = (s) => s.ev.filter((e) => !e.mark && !e.x);

// ── 4a) empate de AV: marcado e resolvido pela ordem da lista (padrão) ou contra o aliado (enemyFirst) ──
let s = simulate(mk([100, 100]));
assert.deepStrictEqual(acts(s).slice(0, 2).map((e) => e.who), ["UN0", "UN1"]);        // padrão: aliado primeiro
assert.deepStrictEqual(acts(s)[0].tie, ["UN1"]); assert.strictEqual(acts(s)[1].tie, undefined);   // só quem agiu no empate leva a marca
s = simulate(mk([100, 100], { tieBreak: "enemyFirst" }));
assert.deepStrictEqual(acts(s).slice(0, 2).map((e) => e.who), ["UN1", "UN0"]);
assert.deepStrictEqual(acts(s)[0].tie, ["UN0"]);
s = simulate(mk([100, 99.99])); assert.strictEqual(acts(s)[0].tie, undefined);         // sem empate: sem marca
// o solver respeita a regra de empate: agir antes do inimigo de 100 SPD
const bef = { type: "before", k: 1, m: 1, vs: 11 };
assert.strictEqual(solve(mk([50, 100]), 0, bef).spd, 100);
assert.strictEqual(solve(mk([50, 100], { tieBreak: "enemyFirst" }), 0, bef).spd, 100.01);
assert.strictEqual(solveRanges(mk([50, 100], { tieBreak: "enemyFirst" }), 0, bef).min, 100.01);

// ── 4b) truncamento: aviso quando a simulação para no limite de 250 ações com ação ainda pendente ──
assert.strictEqual(simulate(mk([500], { base: 4000 })).truncated, false);              // 200 ações: cabe
s = simulate(mk([500], { base: 6000 })); assert.strictEqual(s.truncated, true); assert.strictEqual(acts(s).length, 250);
assert.strictEqual(simulate(mk([500], { base: 5000 })).truncated, false);              // exatamente 250 ações e nada mais dentro do AV: completo

// ── 3) solver por faixas ──
const A3 = { type: "acts", n: 3, av: 300 };
let r = solveRanges(mk([50, 100]), 0, A3);
assert.deepStrictEqual(r.ranges, [[100, 500]]); assert.strictEqual(r.min, 100); assert.strictEqual(r.open, true); assert.strictEqual(r.hi, 500);
assert.strictEqual(solve(mk([50, 100]), 0, A3).spd, r.min);                            // o mínimo é o mesmo do solver antigo
assert(check(mk([50, 100]), 0, A3)(r.min) && !check(mk([50, 100]), 0, A3)(r.min - 0.01));   // borda exata em 0,01
assert.strictEqual(solveRanges(mk([50, 100]), 0, A3, { hi: 90 }), null);               // inalcançável no teto
assert.deepStrictEqual(solveRanges(mk([50, 100]), 0, A3, { lo: 120, hi: 200 }).ranges, [[120, 200]]);   // já cumpre desde o início da varredura

// caso real (cenário 680 do gerador): a condição vale, QUEBRA numa fresta estreita e volta a valer — antes só aparecia "instável"
const { inp } = makeScenario(680, resolve), C = { type: "before", k: 3, m: 3, vs: 10 }, ok = check(inp, 2, C);
r = solveRanges(inp, 2, C, { hi: 300 });
assert.deepStrictEqual(r.ranges, [[94.99, 97.73], [98.11, 300]]); assert.strictEqual(r.open, true);
assert.strictEqual(solve(inp, 2, C, 300).stable, false); assert.strictEqual(solve(inp, 2, C, 300).spd, r.min);
for (const [v, want] of [[94.98, false], [94.99, true], [97.73, true], [97.74, false], [98.10, false], [98.11, true]]) assert.strictEqual(ok(v), want, `SPD ${v}`);   // cada borda confere na simulação
console.log("ok — empates marcados/configuráveis · truncamento sinalizado · solver por faixas (bordas exatas, janelas)");
