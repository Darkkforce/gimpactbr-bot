// node vel/test/model.test.js — regras puras da tela (model.js), sem DOM, e checagem cruzada com o motor de turnos
const assert = require("assert"), M = require("../model.js"), { simulate } = require("../engine.js"), { mulberry } = require("./scenarios.js");
const row = (o) => ({ q: "0", n: "", o: "=", t: "0", w: "a", v: "", ...o });

// ── parsing de avanço ──
assert.strictEqual(M.atom("49"), 49); assert.strictEqual(M.atom("-20"), -20); assert.strictEqual(M.atom("24.5"), 24.5); assert.strictEqual(M.atom("x"), null);
assert(M.atom("ddd5") > 0 && M.atom("eagle") > 0, "presets conhecidos");

// ── buildRules ──
let R = M.buildRules([row({ v: "ddd5" }), row({ v: "" }), row({ q: "1", n: "1,3", t: "2", v: "extra2 sp-1 spd20x2 10" })]);
assert.strictEqual(R.err, null); assert.strictEqual(R.rules.length, 2); assert.deepStrictEqual(R.rules.map((r) => r.row), [0, 2]);   // linha vazia é ignorada; `row` aponta para a linha
const r2 = R.rules[1]; assert.deepStrictEqual([r2.a, r2.t, r2.extra, r2.sp, r2.pct], [1, 2, 2, -1, 10]); assert.deepStrictEqual([...r2.ns], [1, 3]); assert.deepStrictEqual(r2.spd, [{ p: 20, n: 2 }]);
assert.strictEqual(R.other, true);
assert.deepStrictEqual(M.buildRules([row({ q: "1", n: "1", t: "1", v: "spd20b102x2" })]).rules[0].spd, [{ p: 20, n: 2, b: 102 }]);   // SPD base na regra
assert.deepStrictEqual(M.buildRules([row({ q: "1", n: "1", t: "1", v: "spd15b101.5" })]).rules[0].spd, [{ p: 15, n: 0, b: 101.5 }]);
assert(/SPD base inválida/.test(M.buildRules([row({ q: "1", n: "1", t: "1", v: "spd20b0" })]).err));
R = M.buildRules([row({ v: "30" })]); assert.strictEqual(R.other, false); assert.deepStrictEqual(R.selfFw.slice(0, 3), [30, 30, 30]);       // avanço próprio em toda ação
R = M.buildRules([row({ v: "30", n: "2" })]); assert.deepStrictEqual(R.selfFw, [0, 30]);
R = M.buildRules([row({ q: "av", n: "62.5, 130", v: "20" })]); assert.deepStrictEqual(R.rules[0].avs, [62.5, 130]); assert.strictEqual(R.rules[0].a, -2); assert.strictEqual(R.other, true);
const errOf = (rows) => M.buildRules(rows).err;
assert(/Avanço inválido: x/.test(errOf([row({ v: "x" })]))); assert(/Vonwacq/.test(errOf([row({ v: "vonwacq" })])));
assert(/Eagle só avança/.test(errOf([row({ v: "eagle", t: "team" })]))); assert.strictEqual(errOf([row({ v: "eagle" })]), null);
assert(/Ação inválida: 0/.test(errOf([row({ n: "0", v: "10" })]))); assert(/AV da regra/.test(errOf([row({ q: "av", n: "", v: "10" })])));

// ── compute ──
const C = (o) => M.compute({ mode: "moc", spd: 160, ciclos: "", ini: "", RL: M.buildRules([]), ...o });
assert(/Modo inválido/.test(C({ mode: "rin" }).err)); assert(/inválidos/.test(C({ spd: 0 }).err)); assert(/inválidos/.test(C({ ciclos: "-1" }).err));
assert(/em 1 personagem/.test(C({ ini: "vonwacq vonwacq" }).err)); assert(/início inválido: zz/.test(C({ ini: "zz" }).err));
assert.strictEqual(C({ RL: { err: "boom" } }).err, "boom");
let c = C({}); assert(c.acts >= 1 && c.need(1) >= 1 && c.dist(1) === 10000); assert(C({ ini: "40" }).dist(1) === 10000 - 4000);   // início reduz só a 1ª ação
assert(C({ ini: "200" }).S === 100);   // início limitado a 100%
assert(C({ spd: 200 }).acts >= C({ spd: 100 }).acts);
// avanço acima de 100% numa ação se perde: need() é monotônico e a 3ª ação nunca sai antes da 2ª (regressão: 24%+50% e +30% na 2ª = 104%)
c = C({ mode: "aa", ini: "40", RL: M.buildRules([row({ v: "24" }), row({ v: "50" }), row({ v: "30", n: "2" })]) });
assert.deepStrictEqual([1, 2, 3, 4, 5].map((n) => c.dist(n)), [6000, 8600, 8600, 11200, 13800]);
for (let n = 2; n <= 12; n++) assert(c.need(n) >= c.need(n - 1), `need(${n}) < need(${n - 1})`);
assert.strictEqual(C({ ini: "40", RL: M.buildRules([row({ v: "100" })]) }).dist(3), 6000);   // 100% por ação: da 2ª em diante é imediata

// ── checagem cruzada: "ações garantidas" (model) × motor de turnos (engine) ──
// need(n) = SPD inteira mínima para n ações até o AV-base; o motor, com essa SPD, tem que ter ≥ n ações, e com 1 SPD a menos, < n.
const r = mulberry(5); let checked = 0;
for (let t = 0; t < 120; t++) {
  const mode = ["moc", "pf", "aa"][t % 3], ini = ["", "40", "20", "100"][Math.floor(r() * 4)], k = Math.floor(r() * 4), rows = [];
  for (let i = 0; i < k; i++) rows.push(row({ v: String([10, 24, 30, 50][Math.floor(r() * 4)]), n: r() < 0.5 ? "" : String(1 + Math.floor(r() * 4)) }));
  const RL = M.buildRules(rows), c = M.compute({ mode, spd: 150, ciclos: String(Math.floor(r() * 4)), ini, RL });
  if (c.err) continue;
  const S = c.S, actsAt = (spd) => { const u = [{ name: "F", spd, k: 0, i: 0, slot: 0, S }];
    const s = simulate({ units: u, rules: RL.rules.map((x) => ({ ...x })), base: c.base, names: ["F"], labels: {} }); return s.ev.filter((e) => !e.mark && !e.x && e.slot === 0 && e.av <= c.base + 1e-9).length; };
  for (let n = 1; n <= 6; n++) { const need = c.need(n); checked++;
    assert(actsAt(need) >= n, `${mode} ini=${ini} regras=${rows.map((x) => x.v + "@" + x.n)}: SPD ${need} deveria dar ≥ ${n} ações, deu ${actsAt(need)}`);
    if (need > 1) assert(actsAt(need - 1) < n, `${mode} ini=${ini}: SPD ${need - 1} não deveria dar ${n} ações (deu ${actsAt(need - 1)})`); }
}
console.log(`ok — model: parsing, regras, validações, ações garantidas · ${checked} checagens cruzadas com o motor de turnos`);
