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
assert.deepStrictEqual(r.ranges, [[94.99, 97.73], [98.14, 300]]); assert.strictEqual(r.open, true);
assert.strictEqual(solve(inp, 2, C, 300).stable, false); assert.strictEqual(solve(inp, 2, C, 300).spd, r.min);
for (const [v, want] of [[94.98, false], [94.99, true], [97.73, true], [97.74, false], [98.13, false], [98.14, true]]) assert.strictEqual(ok(v), want, `SPD ${v}`);   // cada borda confere na simulação

// ── parada antecipada: o ok(v) do solver (que para na ação que decide) dá o MESMO resultado de simular o AV inteiro ──
const refOk = (inp, slot, cond) => (v) => {   // referência: simulação completa, sem `stop`
  const s = simulate(inp, { spd: { slot, value: v }, base: cond.type === "acts" ? cond.av : undefined }), mine = s.ev.filter((e) => !e.mark && !e.x && e.slot === slot);
  if (cond.type === "acts") return mine.filter((e) => e.av <= cond.av + 1e-9).length >= cond.n;
  const a = mine.find((e) => e.n === cond.k); if (!a) return false;
  const b = s.ev.find((e) => !e.mark && !e.x && e.slot === cond.vs && e.n === cond.m);
  return !b || s.ev.indexOf(a) < s.ev.indexOf(b);
};
let checked = 0;
for (let seed = 1; seed <= 120; seed++) {
  const { inp: I } = makeScenario(seed, resolve), slots = I.units.map((u) => u.slot), slot = slots[seed % slots.length], other = slots.find((q) => q !== slot);
  const conds = [{ type: "acts", n: 1 + (seed % 5), av: I.base }, { type: "before", k: 1 + (seed % 3), m: 1 + ((seed >> 1) % 3), vs: other }, { type: "before", k: 2, m: 2, vs: slot }];   // o último: mesma unidade, k = m (mesma ação nos dois lados)
  for (const c of conds) { const fast = check(I, slot, c), ref = refOk(I, slot, c); for (const v of [30, 80, 100, 125, 170, 260]) { assert.strictEqual(fast(v), ref(v), `parada antecipada difere: seed ${seed} ${JSON.stringify(c)} SPD ${v}`); checked++; } }
}
// solveRangesIter: progresso crescente até 1 e o mesmo resultado de solveRanges
{ const { solveRangesIter } = require("../engine.js"), g = solveRangesIter(inp, 2, C, { hi: 300 }); let prev = 0, x; while (!(x = g.next()).done) { assert(x.value >= prev && x.value <= 1); prev = x.value; } assert.strictEqual(prev, 1); assert.deepStrictEqual(x.value, solveRanges(inp, 2, C, { hi: 300 })); }
console.log(`ok — empates marcados/configuráveis · truncamento sinalizado · solver por faixas (bordas exatas, janelas) · parada antecipada = simulação completa (${checked} pontos) · solveRangesIter`);
