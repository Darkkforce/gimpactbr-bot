// node vel/test/tutorial.test.js — DEF− com duração (inp.defDown / inp.defTurns) e o cone Tutorial: o PORTADOR ataca com DEF− ativo → Energia fixa (4 a 8 por sobreposição); o DEF− do próprio ataque já conta.
const assert = require("assert"), { simulate } = require("../engine.js"), { resolve, lcOk, lcList, KITS, LC } = require("../kits.core.js");
// ---- lista de cones por Caminho
const byPath = (p) => Object.keys(KITS).filter((k) => KITS[k].path === p), mort = "mortenaxblade";
assert.deepStrictEqual(lcList(resolve(mort, 0, false)), ["tut"], "Mortenax (Inexistência, com Energia): Tutorial"); assert.deepStrictEqual(lcList(resolve("acheron", 0, false)), ["shore"], "Acheron: só o Along the Passing Shore (sem Energia, o Tutorial não serve)");
assert(lcList(resolve("sparkle", 0, false)).includes("ddd") && !lcList(resolve("sparkle", 0, false)).includes("tut")); assert.deepStrictEqual(lcList(resolve("tbr", 0, false)), ["rainbows"], "Recordação: só o cone da Recordação aparece (nenhum de outro Caminho)");
Object.keys(LC).forEach((id) => assert(LC[id].name && LC[id].path, `${id}: nome e Caminho`));
// ---- resolve
const eq = (id, o) => resolve(id, 0, false, undefined, undefined, o);
[1, 2, 3, 4, 5].forEach((n) => { const k = eq(mort, { lc: "tut", ls: n }); assert.strictEqual(k.tut.en, 3 + n, `S${n} = ${3 + n}`); assert.deepStrictEqual(k.lc, { id: "tut", s: n }); assert.strictEqual(k.defWatch, true, "o cone usa o DEF−"); });
assert.strictEqual(eq(mort, {}).tut, undefined); assert.strictEqual(eq(mort, { lc: "tut" }).tut.en, 4, "sem sobreposição = S1"); assert.strictEqual(eq(mort, { lc: "tut", ls: 9 }).tut.en, 8, "sobreposição acima de 5 = S5");
assert.strictEqual(eq("sparkle", { lc: "tut", ls: 3 }).tut, undefined, "outro Caminho não equipa"); assert.strictEqual(eq("acheron", { lc: "tut", ls: 3 }).tut, undefined, "sem Energia não equipa");
assert.strictEqual(eq("tribbie", { lc: "ddd", ls: 5 }).advAll, 24, "DDD S5 = 24%"); assert.strictEqual(eq("tribbie", { lc: "ddd", ls: 1 }).advAll, 16); assert.strictEqual(eq("archer", { lc: "ddd", ls: 5 }).advAll, undefined, "DDD é da Harmonia");
assert(eq("acheron", { lc: "shore" }).dream, "Along the Passing Shore continua pelo lcFx"); assert.strictEqual(lcOk(resolve("sparkle", 0, false), "tut"), false);

// ---- motor: W (slot 0, portador) · A (slot 1) · Chefe (slot 10, SPD 99 → age em 101)
const kitW = (en, extra) => ({ name: "W", B: { sp: 1 }, S: { sp: 0 }, U: { sp: 0 }, energy: { max: 300, B: 0, S: 0, U: 0 }, tut: { en }, ...extra }), kitA = { name: "A", B: { sp: 1 }, S: { sp: 0 }, U: { sp: 0 } };
const run = (o) => simulate({ units: [{ name: "W", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "A", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 99, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 330, names: ["W", "A"], labels: o.labels || { "0:1": "B", "0:2": "B", "0:3": "B", "1:1": "B", "1:2": "B", "1:3": "B", "1:4": "B" }, kits: [{ slot: 0, kit: kitW(o.en || 4, o.kit) }, { slot: 1, kit: kitA }], energy: { startPct: 0, cfg: o.cfg || {} }, defDown: o.defDown, defTurns: o.defTurns });
const tut = (s) => s.ev.filter((e) => e.mark && /Tutorial \+/.test(e.text)), txt = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text)), wEn = (s) => s.ev.filter((e) => !e.mark && e.who === "W" && e.en !== undefined).map((e) => e.en);
assert.strictEqual(tut(run({})).length, 0, "nada marcado: sem DEF−, sem Energia"); assert.strictEqual(txt(run({}), /DEF−/).length, 0);
// aliado aplica DEF− só na ação 1 (Skill) por 1 turno de inimigo: o ataque do portador em 100 está dentro; o de 200 já não
const L1 = { "0:1": "B", "0:2": "B", "0:3": "B", "1:1": "S", "1:2": "B", "1:3": "B", "1:4": "B" };
const a1 = run({ labels: L1, defDown: { 1: "S" }, defTurns: { 1: 1 } }); assert.strictEqual(tut(a1).length, 1, "1 turno: só o 1º ataque do portador"); assert.deepStrictEqual(wEn(a1).slice(0, 2), [4, 4], "4 de Energia uma vez");
assert(txt(a1, /A: DEF− nos inimigos \(1 turno de inimigo\)/).length === 1 && txt(a1, /DEF− de A acabou/).length === 1, "avisa quando começa e quando acaba");
const a2 = run({ labels: L1, defDown: { 1: "S" }, defTurns: { 1: 2 } }); assert.strictEqual(tut(a2).length, 2, "2 turnos: os ataques de 100 e de 200"); assert(txt(a2, /DEF− nos inimigos: A 1 turno/).length >= 1, "mostra quanto falta");
const a3 = run({ labels: L1, defDown: { 1: "S" } }); assert.strictEqual(tut(a3).length, 2, "sem duração informada = 2 turnos de inimigo");
// o portador só ganha quando ELE ataca: o ataque do aliado sozinho não regenera
const a4 = run({ labels: { "1:1": "S", "1:2": "B" }, defDown: { 1: "S" }, defTurns: { 1: 3 } }); assert.strictEqual(tut(a4).length, 0, "portador não atacou: sem Energia");
// o portador aplica o próprio DEF−: o 1º ataque já dá Energia (o cone vem depois das aplicações)
const b = run({ labels: { "0:1": "B", "0:2": "B", "0:3": "B" }, defDown: { 0: "B" }, defTurns: { 0: 1 } }); assert.strictEqual(tut(b).length, 3, "cada ataque do portador renova o DEF− e conta, inclusive o primeiro"); assert.strictEqual(wEn(b)[0], 4, "já no 1º ataque");
// tipo que não aplica DEF− (Skill marcada, Básico usado): nada
assert.strictEqual(tut(run({ labels: { "0:1": "B", "1:1": "B" }, defDown: { 1: "S" }, defTurns: { 1: 3 } })).length, 0);
// renovar: aplicador repete antes de acabar → a duração volta ao valor cheio
const c = run({ labels: { "0:1": "B", "0:2": "B", "0:3": "B", "1:1": "B", "1:2": "B", "1:3": "B", "1:4": "B" }, defDown: { 1: "B" }, defTurns: { 1: 2 } }); assert(txt(c, /renovado/).length >= 1, "reaplicar renova"); assert.strictEqual(tut(c).length, 3, "DEF− sempre ativo: todos os ataques do portador");
// vários aplicadores: o DEF− só acaba quando o último acaba
const d = run({ labels: { "0:1": "B", "0:2": "B", "0:3": "B", "1:1": "S", "1:2": "B" }, defDown: { 1: "S", 0: "B" }, defTurns: { 1: 1, 0: 1 } }); assert.strictEqual(tut(d).length, 3);
// regeneração fixa (ERR não multiplica) e S5 = 8
const e1 = run({ labels: L1, defDown: { 1: "S" }, defTurns: { 1: 1 }, cfg: { 0: { err: 50 } }, en: 8 }); assert.deepStrictEqual(wEn(e1).slice(0, 1), [8], "S5: 8 de Energia, sem ERR");
// memoespírito do aplicador também aplica (slot 20+dono, tipo M) e o motor aceita sem quebrar
assert.doesNotThrow(() => run({ labels: L1, defDown: { 1: "SM" }, defTurns: { 1: 2 } }));
console.log("ok — lista de cones por Caminho, DEF− com duração (turnos de inimigo) e cone Tutorial (portador ataca com DEF− ativo)");
