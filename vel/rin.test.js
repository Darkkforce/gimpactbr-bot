// node vel/rin.test.js — regressão contra o notebook original (valores gerados com o Python do notebook)
const assert = require("assert"), { run, grid } = require("./rin.js");
const B = { sparkleSpd: 177, e1: false, eagle: true, lc: "DDD S5", vonw: false, archerSpd: 105, archerDdd: true, perm: 0, fail: 0, avs: [300, 500] };
// [override, [turnos Archer, turnos Rin, ótima, máxima] por AV]   (máxima: tolerância 0.011 — o Python acumula float)
const cases = [
  [{}, [[6, 5, 145.16, 156.60], [10, 9, 156.37, 156.60]]],
  [{ e1: true }, [[6, 5, 159.33, 171.75], [11, 9, 155.21, 179.60]]],
  [{ lc: "Sunday LC" }, [[5, 4, 136.94, 156.60], [10, 8, 139.73, 179.60]]],
  [{ archerDdd: false }, [[6, 5, 149.33, 156.60], [10, 8, 144.53, 179.60]]],
  [{ fail: 1 }, [[6, 4, 103.72, 179.60], [10, 8, 132.86, 179.60]]],
  [{ vonw: true }, [[6, 5, 155.80, 179.60], [11, 10, 167.57, 179.60]]],
  [{ eagle: false }, [[5, 4, 118.39, 156.60], [9, 8, 138.13, 156.60]]],
];
for (const [o, exp] of cases) run({ ...B, ...o }).forEach((r, i) => {
  const [a, t, opt, max] = exp[i], tag = JSON.stringify(o) + " " + r.av + "AV";
  assert.strictEqual(r.archerTurns, a, tag); assert.strictEqual(r.rinTurns, t, tag);
  assert(Math.abs(r.opt - opt) < 0.011, tag + " opt " + r.opt); assert(Math.abs(r.max - max) < 0.011, tag + " max " + r.max);
});
// o mapa precisa concordar com o cálculo direto (500 AV: Rin 156.5 vale com 0 falhas; 100 não vale)
const g = grid({ ...B }, { av: 500, sr: 0, rMin: 156.5, rMax: 156.5, rStep: 1 });
assert.strictEqual(g.rows[0].cells[0], 0);
assert.strictEqual(grid({ ...B }, { av: 500, sr: 0, rMin: 100, rMax: 100, rStep: 1 }).rows[0].cells[0], -1);
// cenário gerado p/ o simulador (conferido contra o simulador real via jsdom: ordem de Sparkle, Archer e Rin idêntica)
const st = run(B)[1].state;
assert.strictEqual(st.m, "as"); assert.strictEqual(st.c, "500"); assert.strictEqual(st.a[1][0], "Rin");
assert.deepStrictEqual(st.r.filter((x) => x[4] === "d").map((x) => x[1] + ">" + x[3]), ["1>1", "1>2", "4>1", "4>2", "7>1", "7>2", "10>1", "10>2"]);
// migração para o simulador: SPDs base + E1 da Sparkle e buff da Rin pelos kits (sem somar nada nos campos)
const b1 = run({ ...B, e1: true, avs: [500] })[0], b0 = run({ ...B, avs: [500] })[0];
assert.strictEqual(b1.state.s, "177"); assert.strictEqual(b1.state.k[0][1], "1"); assert.strictEqual(b0.state.k[0][1], "0");
assert.strictEqual(Number(b0.state.a[1][1]), b0.opt); assert.strictEqual(b0.state.k[2][3], "always"); assert.deepStrictEqual(b0.state.b[0], ["0", "", "", "start", "1"]);
const bx = run({ ...B, rinBuff: 25, avs: [500] })[0];   // premissa diferente de 20,4: buff manual no lugar do kit
assert.strictEqual(bx.state.k[2][3], "off"); assert.deepStrictEqual(bx.state.b[0], ["2", "25", "", "start", "1"]);
// ponte completa: rótulos de SP (Sparkle: Skill em todo turno · Archer nos turnos de DDD: 1 flecha + Ult da Sparkle)
const nSp = Object.keys(b0.state.l).filter((x) => x.startsWith("0:")).length;
assert(nSp >= 5 && Object.keys(b0.state.l).filter((x) => x.startsWith("0:")).every((x) => b0.state.l[x] === "S"));
assert.deepStrictEqual(Object.keys(b0.state.u).sort(), ["1:1", "1:4", "1:7", "1:10"].sort()); assert(Object.keys(b0.state.u).every((x) => b0.state.u[x] === 1 && b0.state.l[x] === "S"));
assert.deepStrictEqual(Object.keys(run({ ...B, archerDdd: false, avs: [500] })[0].state.u), []);   // sem "1 flecha antes da ult": sem ⚡
console.log("ok —", cases.length * 2 + 14, "verificações");
