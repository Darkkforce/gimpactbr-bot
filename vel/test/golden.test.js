// node vel/test/golden.test.js            → confere o motor contra vel/test/golden.json
// node vel/test/golden.test.js --update   → regrava o golden com o motor atual (só depois de uma mudança intencional de comportamento!)
// GOLDEN_ENGINE=/caminho/engine.js node vel/test/golden.test.js --compare   → compara o motor atual com OUTRO motor (útil pra achar a 1ª divergência)
const assert = require("assert"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { makeScenario } = require("./scenarios.js"), { resolve } = require("../kits.js");
const N = 400, FILE = path.join(__dirname, "golden.json");
const digest = (x) => crypto.createHash("sha1").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const NEW = /· (expirou|ativo por|renovado \(volta)|Ult disponível/;   // avisos de duração de buff / Ult disponível: informativos, fora da referência de AV e SP
const clean = (s) => ({ ev: s.ev.filter((r) => !(r.mark && NEW.test(r.text))).map(({ tie, enh, buffs, ph, ...r }) => (r.mark ? { ...r, text: r.text.replace(/ · renovado$/, "") } : r)), units: s.units.map((u) => ({ n: u.name, spd: u.spd, next: u.next, c: u.n, m: u.mods })), ign: s.ign, usesSP: s.usesSP, sp: s.sp, spStart: s.spStart, spMax: s.spMax, kits: s.kitNames, ult: s.hasUlt, spd: s.spdInfo, st: s.spdStart, gem: s.hasGem });
function run(engine) {
  const out = [];
  for (let seed = 1; seed <= N; seed++) {
    const { inp, opt } = makeScenario(seed, resolve), s = engine.simulate(inp, opt);
    const row = { sim: digest(clean(s)) };
    if (seed % 8 === 0) { const sl = inp.units[0].slot, cond = seed % 16 === 0 ? { type: "acts", n: 3 + (seed % 4), av: inp.base } : { type: "before", k: 2, m: 2, vs: inp.units[inp.units.length - 1].slot };
      const r = engine.solve(inp, sl, cond); row.solve = r ? [r.spd, r.stable] : null; }
    out.push(row);
  }
  return out;
}
const mode = process.argv[2];
if (mode === "--compare") {
  const A = require(process.env.GOLDEN_ENGINE), B = require("../engine.js"); let bad = 0;
  for (let seed = 1; seed <= N; seed++) { const { inp, opt } = makeScenario(seed, resolve), a = JSON.stringify(clean(A.simulate(inp, opt))), b = JSON.stringify(clean(B.simulate(inp, opt)));
    if (a !== b) { bad++; if (bad <= 3) { let i = 0; while (a[i] === b[i]) i++; console.log("cenário", seed, "diverge perto de:\n  A:", a.slice(Math.max(0, i - 80), i + 120), "\n  B:", b.slice(Math.max(0, i - 80), i + 120)); } } }
  console.log(bad ? `❌ ${bad}/${N} cenários divergem` : `✅ ${N} cenários idênticos`); process.exit(bad ? 1 : 0);
}
const got = run(require(process.env.GOLDEN_ENGINE || "../engine.js"));
if (mode === "--update") { fs.writeFileSync(FILE, JSON.stringify(got)); console.log("golden gravado:", got.length, "cenários"); }
else { const exp = JSON.parse(fs.readFileSync(FILE, "utf8")); let bad = [];
  got.forEach((g, i) => { if (g.sim !== exp[i].sim || JSON.stringify(g.solve) !== JSON.stringify(exp[i].solve)) bad.push(i + 1); });
  assert.strictEqual(bad.length, 0, `cenários diferentes do golden: ${bad.slice(0, 15).join(", ")}${bad.length > 15 ? "…" : ""} (${bad.length}/${N}). Se a mudança é intencional: node vel/test/golden.test.js --update`);
  console.log(`ok — golden: ${N} cenários aleatórios idênticos ao motor de referência`); }
