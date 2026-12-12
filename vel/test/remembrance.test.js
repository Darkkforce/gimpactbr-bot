// node vel/test/remembrance.test.js — Hyacine e Castorice (extraídos com tools/extract-kit.js + tools/wiki): reconhecimento pelo nome, SP/Energia da wiki e o Soar da Hyacine.
const assert = require("assert"), { simulate } = require("../engine.js"), { KITS, resolve, matchKit, validate, lcList } = require("../kits.core.js");
assert.deepStrictEqual(validate(KITS).errors, [], "catálogo válido com os dois novos"); assert.strictEqual(matchKit("Hyacine"), "hyacine"); assert.strictEqual(matchKit("castorice"), "castorice");
assert.strictEqual(KITS.hyacine.path, "Remembrance"); assert.strictEqual(KITS.castorice.path, "Remembrance"); assert.deepStrictEqual(lcList(resolve("hyacine", 0, false)), ["rainbows"], "Recordação: o cone da Hyacine (Long May Rainbows Adorn the Sky) é o único cadastrado");
const run = (id, labels, extra = {}) => simulate({ units: [{ name: "X", spd: 110, k: 0, i: 0, slot: 0, S: 0 }, { name: "Chefe", spd: 99, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 330, names: ["X"], labels, kits: [{ slot: 0, kit: resolve(id, 0, false) }], energy: id === "hyacine" ? { startPct: 0, cfg: {} } : undefined, ...extra });
const acts = (s) => s.ev.filter((e) => !e.mark && e.who === "X");
// Hyacine: Básico +1 SP/+20 Energia, Skill −1 SP/+30; a 1ª invocação (Skill) regenera +15 +30 (Soar), as seguintes não
const h = run("hyacine", { "0:1": "S", "0:2": "S", "0:3": "B" }), a = acts(h);
assert.deepStrictEqual(a.map((e) => e.en), [75, 105, 125], "S: 30 + 45 (Soar); S: +30; B: +20"); assert.deepStrictEqual(a.map((e) => e.sp), [2, 1, 2], "Skill −1 SP, Básico +1 SP");
assert.strictEqual(h.ev.filter((e) => e.mark && /Soar/.test(e.text)).length, 1, "o Soar só avisa na 1ª invocação");
// a Ult também invoca: com 140 de Energia (começa em 100%) a Ult gasta tudo, devolve 5 e o Soar entra (+45)
const u = run("hyacine", { "0:1": "B" }, { energy: { startPct: 100, cfg: {} }, ultList: { "0:1": [{ slot: 0, at: 0 }] } }); assert.strictEqual(u.ev.filter((e) => e.mark && /Soar/.test(e.text)).length, 1, "a Ult invoca a Little Ica");
// Little Ica: After Rain (Ult), Rainclouds no turno extra e Fall, Then Take Wing
const ult0 = { base: 400, energy: { startPct: 100, cfg: {} }, ultList: { "0:1": [{ slot: 0, at: 0 }] } };
const ica = run("hyacine", { "0:1": "B", "0:2": "B", "0:3": "B", "0:4": "B" }, ult0), tx = (s) => s.ev.filter((e) => e.mark).map((e) => e.text);
const rc = (s) => tx(s).filter((t) => /Rainclouds, Time to Go/.test(t)).length;
assert.strictEqual(rc(ica), 4, "Ult no turno 1 (depois do início): Rainclouds depois da Ult + Básico no turno 1, e nos turnos 2 e 3 (3 turnos de After Rain)");
assert.ok(tx(ica).some((t) => /After Rain acabou/.test(t)), "After Rain acaba no início do 4º turno dela");
assert.ok(tx(ica).some((t) => /After Rain por 3/.test(t)), "a Ult dá After Rain por 3 turnos");
assert.strictEqual(acts(ica)[0].en, 80, "turno 1: Ult devolve 5 + Soar 45 + Básico 20 + 2× Rainclouds (5 cada) = 80")
assert.strictEqual(rc(run("hyacine", { "0:1": "B", "0:2": "B" })), 0, "sem After Rain a Little Ica não age");
// a Little Ica some depois da ação nº 2: avança 30% e a próxima Skill invoca de novo (+15 de Energia, sem o +30 da 1ª)
const gone = run("hyacine", { "0:1": "S", "0:2": "B", "0:3": "S" }, { memoGone: { 0: 2 } });
assert.strictEqual(tx(gone).filter((t) => /Fall, Then Take Wing/.test(t)).length, 1, "avisa o avanço de 30%");
assert.deepStrictEqual(tx(gone).filter((t) => /Soar/.test(t)).map((t) => +t.match(/\+([\d.]+) de Energia/)[1]), [45, 15], "1ª invocação +45, nova invocação +15");
const keep = run("hyacine", { "0:1": "S", "0:2": "B", "0:3": "S" }); assert.strictEqual(tx(keep).filter((t) => /Soar/.test(t)).length, 1, "sem memoGone a Little Ica fica em campo");
const av = (s) => acts(s).map((e) => e.av); assert.ok(av(gone)[2] < av(keep)[2], "o avanço de 30% adianta a ação seguinte da Hyacine");
// Castorice: Básico +1 SP; a Skill (e a aprimorada) não gasta SP — gasta HP
const c = acts(run("castorice", { "0:1": "B", "0:2": "S", "0:3": "S" })); assert.deepStrictEqual(c.map((e) => e.sp), [4, 4, 4], "Básico +1 (3→4), Skill sem custo de SP");
console.log("ok — Hyacine (SP/Energia da wiki, Soar) e Castorice (Skill sem custo de SP)");
