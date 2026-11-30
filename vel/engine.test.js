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
console.log("ok — motor, SP e solver");
