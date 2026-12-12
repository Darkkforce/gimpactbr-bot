// node vel/test/cones.test.js — Light Cones cadastrados (LC em kits.core.js): lista por Caminho, valores por sobreposição e o efeito de cada um no motor
// (Energia por ataque / ao ser atingido / depois da Skill, Energia de equipe e inicial, ERR, SPD de equipe e do portador, Echoes of the Coffin, Quid Pro Quo).
const assert = require("assert"), { simulate } = require("../engine.js"), { resolve, lcList, KITS, LC } = require("../kits.core.js");
const eq = (id, o) => resolve(id, 0, false, undefined, undefined, o), R = (x) => Math.round(x * 100) / 100;
// ---- lista por Caminho (o que aparece na tela para cada personagem)
assert.deepStrictEqual(lcList(eq("sparkle")), ["ddd", "mop", "cogs", "mediation", "pastself", "bbio"], "Harmonia"); assert.deepStrictEqual(lcList(eq("tribbie")), lcList(eq("sparkle")));
assert.deepStrictEqual(lcList(eq("rin")), ["mwc", "passkey"], "Erudição"); assert.deepStrictEqual(lcList(eq("archer")), ["river"], "Caçada"); assert.deepStrictEqual(lcList(eq("tbr")), ["rainbows"], "Recordação: o cone da Hyacine (qualquer unidade da Recordação equipa)");
assert.deepStrictEqual(lcList(eq("mortenaxblade")), ["tut"]); assert.deepStrictEqual(lcList(eq("acheron")), ["shore"]);
Object.keys(LC).forEach((id) => { const C = LC[id]; assert(C.name && C.path && C.desc && C.apply !== undefined || id === "shore", id); if (C.sup) { assert.strictEqual(C.sup.length, 5, id + ": 5 sobreposições"); C.sup.forEach((v) => assert(C.label(v) && C.desc(v), id)); } });
// ---- resolve: o que cada cone muda no kit (S1 e S5 conferidos nas fontes; S2–S4 pela tabela)
const k = (id, lc, ls) => eq(id, { lc, ls });
assert.deepStrictEqual([1, 5].map((n) => k("tribbie", "mop", n).lcAtk.en), [4, 8]); assert.strictEqual(k("tribbie", "cogs", 5).lcAtk.hit, true); assert.strictEqual(k("tribbie", "mop", 5).lcAtk.hit, undefined);
assert.deepStrictEqual([1, 5].map((n) => k("tribbie", "mediation", n).startSpd.f), [12, 20]); assert.deepStrictEqual([1, 3, 5].map((n) => k("tribbie", "pastself", n).teamEn), [10, 15, 20]);
assert.deepStrictEqual([1, 5].map((n) => k("tribbie", "bbio", n).energy.err), [10, 18], "ERR do cone"); assert.strictEqual(k("tribbie", "bbio", 1).energy.max, 120, "o resto da Energia não muda");
assert.deepStrictEqual([1, 5].map((n) => k("rin", "mwc", n).energy.start), [20, 32]); assert.deepStrictEqual([1, 5].map((n) => k("rin", "passkey", n).lcAtk.en), [8, 12]); assert.strictEqual(k("rin", "passkey", 1).lcAtk.skill, true);
assert.deepStrictEqual([1, 5].map((n) => k("archer", "river", n).lcSpd.p), [8, 12]);
assert.strictEqual(k("archer", "mop", 5).lcAtk, undefined, "Harmonia não equipa na Caçada"); assert.strictEqual(k("rin", "ddd", 5).advAll, undefined); assert.strictEqual(k("tribbie", "river", 5).lcSpd, undefined);
// cones da Abundância/Quid Pro Quo existem, mas nenhum kit de Abundância está cadastrado: valem quando houver (apply direto)
const fake = { energy: { max: 100 } }; LC.echoes.apply(fake, LC.echoes.sup[4]); LC.qpq.apply(fake, LC.qpq.sup[0]); LC.finefruit.apply(fake, LC.finefruit.sup[4]); LC.postop.apply(fake, LC.postop.sup[0]);
assert.deepStrictEqual([fake.lcEcho, fake.lcQpq, fake.teamEn], [{ en: 5, spd: 20 }, { en: 8 }, 12], "Echoes S5, Quid Pro Quo S1, Fine Fruit S5");

// ---- motor: W (slot 0, SPD 100) · A (slot 1, SPD 130) · Chefe (slot 10, SPD 99 → age em 101)
const B = { sp: 1 }, base = (extra) => ({ B, S: { sp: 0 }, U: { sp: 0 }, energy: { max: 300, B: 0, S: 0, U: 0 }, ...extra });
const run = (o = {}) => simulate({ units: [{ name: "W", spd: o.wspd || 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "A", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, ...(o.enemies || [{ name: "Chefe", spd: 99, k: 2, i: 0, slot: 10, S: 0 }])], rules: [], base: o.base || 330, names: ["W", "A"],
  labels: o.labels || { "0:1": "B", "0:2": "B", "0:3": "B", "1:1": "B", "1:2": "B", "1:3": "B" }, kits: [{ slot: 0, kit: base({ name: "W", ...o.w }) }, { slot: 1, kit: base({ name: "A", ...o.a }) }], energy: { startPct: o.pct || 0, cfg: o.cfg || {} }, eAtk: o.eAtk, ultList: o.ultList });
const acts = (s, who) => s.ev.filter((e) => !e.mark && e.who === who), en = (s, who) => acts(s, who).map((e) => e.en), notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text));
// Memories of the Past: +5 por ataque do portador (fixo: ERR de 50% não multiplica); o aliado não ganha
let s = run({ w: { lcAtk: { en: 5, name: "Memories of the Past" } }, cfg: { 0: { err: 50 } } }); assert.deepStrictEqual(en(s, "W").slice(0, 3), [5, 10, 15], "mop: +5 por turno do portador"); assert.deepStrictEqual(en(s, "A").slice(0, 2), [0, 0]);
// Passkey: só depois da Skill
s = run({ w: { lcAtk: { en: 8, name: "Passkey", skill: true } }, labels: { "0:1": "S", "0:2": "B", "0:3": "S" } }); assert.deepStrictEqual(en(s, "W").slice(0, 3), [8, 8, 16], "Passkey: Básico não conta");
// Meshing Cogs: também ao ser atingido (1× por ação de inimigo), mesmo sem o portador atacar; Memories não reage a golpe sofrido
const hitW = { "0:1": [{ t: "st", s: 0 }, { t: "st", s: 0 }] };
s = run({ w: { lcAtk: { en: 4, name: "Meshing Cogs", hit: true } }, labels: { "1:1": "B" }, eAtk: hitW }); assert.strictEqual(notes(s, /Meshing Cogs \+4 de Energia \(atingido\)/).length, 1, "dois golpes na mesma ação de inimigo = 1 vez");
s = run({ w: { lcAtk: { en: 4, name: "Memories of the Past" } }, labels: { "1:1": "B" }, eAtk: hitW }); assert.strictEqual(notes(s, /atingido/).length, 0, "Memories of the Past não reage a golpe sofrido");
// Make the World Clamor / Fine Fruit: Energia inicial (startPct 0 → só o que o cone dá); Fine Fruit entra em todos os aliados com Energia
const inicio = (x, who) => { const e = acts(x, who)[0]; return R(e.en - 0); };
s = run({ w: { teamEn: 12 }, base: 120, labels: { "0:1": "B", "1:1": "B" } }); assert.strictEqual(inicio(s, "W"), 12, "Fine Fruit: o portador começa com 12"); assert.strictEqual(inicio(s, "A"), 12, "e o aliado também");
s = run({ w: { energy: { max: 300, B: 0, S: 0, U: 0, start: 20 } }, base: 120 }); assert.strictEqual(inicio(s, "W"), 20, "Make the World Clamor: +20 na entrada"); assert.strictEqual(inicio(s, "A"), 0);
// ERR do cone (kit.energy.err) soma ao da tela e multiplica os ganhos normais
s = run({ w: { energy: { max: 300, B: 10, S: 0, U: 0, err: 20 } }, cfg: { 0: { err: 30 } }, base: 120 }); assert.strictEqual(inicio(s, "W"), 15, "Básico +10 × (1 + 20% + 30%)");
// Mediation: +12 de SPD em todos por 1 turno → a 1ª ação de A sai mais cedo e a 2ª volta ao normal
const t0 = run({}), tM = run({ w: { startSpd: { f: 12, src: "Mediation" } } });
assert(acts(tM, "A")[0].av < acts(t0, "A")[0].av - 1 && acts(tM, "W")[0].av < acts(t0, "W")[0].av - 1, "1ª ação adiantada para os dois"); assert.strictEqual(R(acts(tM, "A")[1].av - acts(tM, "A")[0].av), R(10000 / 130), "a partir da 2ª volta à SPD normal");
// River Flows in Spring: +10% de SPD do portador, sempre
const tR = run({ w: { lcSpd: { p: 10, src: "River Flows in Spring" } } }); assert.strictEqual(R(acts(tR, "W")[0].av), R(10000 / 110)); assert.strictEqual(R(acts(tR, "W")[1].av - acts(tR, "W")[0].av), R(10000 / 110), "sempre ativo");
// Echoes of the Coffin: Energia por inimigo atingido (até 3) + SPD do time por 1 turno depois da Ult do portador
const en4 = [1, 2, 3, 4].map((j) => ({ name: "E" + j, spd: 99 - j, k: 2, i: j, slot: 10 + j, S: 0 }));
s = run({ w: { lcEcho: { en: 3, spd: 12 }, B: { sp: 1, tg: "aoe" } }, enemies: en4 }); assert.strictEqual(en(s, "W")[0], 9, "AoE em 4 inimigos: no máximo 3 × 3");
s = run({ w: { lcEcho: { en: 3, spd: 12 } } }); assert.strictEqual(en(s, "W")[0], 3, "1 alvo = 3");
s = run({ w: { lcEcho: { en: 3, spd: 12 }, energy: { max: 100, B: 0, S: 0, U: 0 } }, pct: 100, base: 400, ultList: { "0:1": [{ slot: 0, at: 0 }] } });
assert.strictEqual(notes(s, /Echoes of the Coffin: SPD \+12 em todos os aliados por 1 turno/).length, 1, "a Ult do portador dá +12 de SPD ao time");
// Quid Pro Quo: no início do turno do portador, o aliado com menos de 50% de Energia ganha (portador fora; quem tem 50% ou mais não)
s = run({ w: { lcQpq: { en: 8 } }, a: { energy: { max: 100, B: 0, S: 0, U: 0 } }, pct: 0, base: 120 }); assert.strictEqual(notes(s, /Quid Pro Quo \+8 de Energia para A/).length >= 1, true, "A está com menos de 50%");
s = run({ w: { lcQpq: { en: 8 } }, a: { energy: { max: 100, B: 0, S: 0, U: 0 } }, pct: 60, base: 120 }); assert.strictEqual(notes(s, /Quid Pro Quo/).length, 0, "A com 60%: ninguém recebe");
console.log("ok — Light Cones: lista por Caminho (Harmonia 6 · Erudição 2 · Caçada 1 · Inexistência 2 · Abundância 4), valores por sobreposição e efeito no motor");
