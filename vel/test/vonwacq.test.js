// node vel/test/vonwacq.test.js — Vonwacq: o limite é por personagem (várias pessoas do time podem usar), não pelo time inteiro.
const assert = require("assert"), { advOf, compute, buildRules } = require("../model.js");
assert.strictEqual(advOf("vonwacq", "").von, 1, "um Vonwacq no aliado vale");
assert.ok(/uma vez só/.test(advOf("vonwacq vonwacq", "").err), "o mesmo personagem não usa 2×");
assert.ok(!advOf("vonwacq", "").err && !advOf("vonwacq+20", "").err, "um Vonwacq por personagem; ao somar com outro avanço é ok");
const src = require("fs").readFileSync(require("path").join(__dirname, "../index.html"), "utf8");
assert.ok(!/Vonwacq só pode estar equipado em 1 personagem/.test(src), "o index.html não trava mais o time inteiro");
console.log("ok — Vonwacq: limite só por personagem");
