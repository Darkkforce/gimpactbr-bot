// node vel/test/viz.test.js — dados e SVG dos gráficos e a comparação A × B (parte pura do viz.js)
const assert = require("assert"), V = require("../viz.js"), E = require("../engine.js"), { resolve } = require("../kits.js");
const mk = (spds, o) => ({ units: spds.map((s, n) => ({ name: n === 0 ? "Foco" : "Ini" + n, spd: s, k: n === 0 ? 0 : 2, i: n === 0 ? 0 : n - 1, slot: n === 0 ? 0 : 10 + n - 1, S: 0 })), rules: [], base: 300, names: ["Foco"], labels: {}, ...o });
const countAt = (inp, v) => E.simulate(inp, { spd: { slot: 0, value: v } }).ev.filter((e) => !e.mark && !e.x && e.slot === 0 && e.av <= inp.base + 1e-9).length;

// ── curva de SP ──
const inp = mk([150, 110], { labels: { "0:1": "S", "0:2": "S", "0:3": "S", "0:4": "S" } });
const sim = E.simulate(inp), pts = V.spSeries(sim);
assert.deepStrictEqual(pts[0], { av: 0, sp: 3, who: "início", n: 0 }); assert.strictEqual(pts.length, 1 + sim.ev.filter((e) => !e.mark && !e.x && e.k < 2 && e.sp !== undefined).length);
assert(pts.some((p) => p.short), "a 4ª Skill sem SP deveria vir marcada"); assert.deepStrictEqual(pts.slice(1).map((p) => p.sp), sim.ev.filter((e) => !e.mark && e.k < 2 && e.sp !== undefined).map((e) => e.sp));
let svg = V.svgSP(pts, sim.spMax, inp.base);
assert(/^<svg /.test(svg) && /<\/svg>$/.test(svg) && /<path /.test(svg)); assert.strictEqual((svg.match(/<circle /g) || []).length, pts.length - 1); assert(/ef4444/.test(svg), "ponto vermelho do SP faltando");
assert(!/NaN|undefined|Infinity/.test(svg), "SVG com valor inválido");
assert(/Foco · 1ª ação · AV/.test(svg) || /Foco/.test(svg)); assert(!/<script/i.test(V.svgSP([{ av: 0, sp: 1, who: "x" }, { av: 5, sp: 2, who: '<script>"&', n: 1 }], 5, 10)), "nome sem escape");

// ── degraus de SPD ──
const si = mk([100, 90]), S = V.stairs(E, si, 0, { lo: 80, hi: 160 });
assert(S.breaks.length >= 2, "degraus esperados"); assert.strictEqual(S.samples[0].n, countAt(si, S.samples[0].spd));
for (const b of S.breaks) { assert.strictEqual(countAt(si, b.spd), b.to, `SPD ${b.spd} deveria dar ${b.to}`); assert.strictEqual(countAt(si, r(b.spd - 0.01)), b.from, `SPD ${r(b.spd - 0.01)} deveria dar ${b.from}`); }   // borda exata em 0,01
function r(x) { return Math.round(x * 100) / 100; }
assert(S.breaks.every((b, i, a) => i === 0 || b.spd > a[i - 1].spd)); const sv = V.svgStairs(S);
assert(/<svg /.test(sv) && !/NaN|undefined|Infinity/.test(sv)); assert(/atual 100/.test(sv), "marca da SPD atual"); assert.strictEqual(V.stairs(E, si, 99), null);
assert.strictEqual(V.stairs(E, mk([100]), 0, { lo: 100, hi: 101 }).breaks.length, 0);   // sem degraus: sem quebra
// kits entram na conta (Archer E6 não muda a contagem de ações, mas o motor roda com o kit sem erro)
assert(V.stairs(E, mk([134], { kits: [{ slot: 0, kit: resolve("archer", 6) }], labels: { "0:1": "S" } }), 0, { lo: 120, hi: 150 }).samples.length > 5);

// ── comparação A × B ──
const A = V.summary(E.simulate(mk([100, 90]))), B = V.summary(E.simulate(mk([100, 90])));
let d = V.diffRuns(A, B); assert.strictEqual(d.same, true); assert(/Sem diferenças/.test(V.diffHtml(d)));
d = V.diffRuns(A, V.summary(E.simulate(mk([150, 90])))); assert.strictEqual(d.same, false); assert(d.perUnit.some((x) => x.who === "Foco" && x.b > x.a)); assert(d.first && d.first.index >= 1);
const h = V.diffHtml(d); assert(/Foco<\/b>: \d+ → \d+ ações/.test(h) && /1ª diferença/.test(h));
const l1 = V.summary(E.simulate(mk([100, 90], { labels: { "0:1": "B" } }))), l2 = V.summary(E.simulate(mk([100, 90], { labels: { "0:1": "S" } })));
d = V.diffRuns(l1, l2); assert.strictEqual(d.same, false); assert.deepStrictEqual(d.perUnit, []); assert.notStrictEqual(d.sp.a, d.sp.b); assert(/SP no fim: \d+ → \d+/.test(V.diffHtml(d)));   // só o SP muda
assert(!/NaN|undefined/.test(V.diffHtml(V.diffRuns(A, V.summary(E.simulate(mk([100]))))))); // unidade que sumiu
console.log("ok — viz: curva de SP, degraus de SPD (bordas exatas), comparação A × B, SVG sem NaN e com escape");
