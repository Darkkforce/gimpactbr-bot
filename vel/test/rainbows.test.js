// node vel/test/rainbows.test.js — Long May Rainbows Adorn the Sky (cone da Hyacine): valores S1–S5, SEM SPD (o SPD fixo do cone já está no SPD total), consumo de HP (→ Newbud), Dano Adicional no ataque do memoespírito e vulnerabilidade.
const assert = require("assert"), { simulate } = require("../engine.js"), { resolve, lcList, LC } = require("../kits.core.js");
const R = (x) => Math.round(x * 100) / 100, RB = (id, ls, eid = 0, tech = false) => resolve(id, eid, tech, undefined, undefined, { lc: "rainbows", ls });

// ---- registro: só o Caminho da Recordação; valores por sobreposição da fonte (consumo 1/1,25/1,5/1,75/2 = 250/312,5/375/437,5/500 ÷ 250)
assert.deepStrictEqual(lcList(resolve("hyacine", 0, false)), ["rainbows"], "a Hyacine (Recordação) lista o cone");
assert.deepStrictEqual(lcList(resolve("castorice", 0, false)), ["rainbows"], "a Castorice também é Recordação");
assert(!lcList(resolve("tribbie", 0, false)).includes("rainbows") && !lcList(resolve("archer", 0, false)).includes("rainbows"), "outros Caminhos não listam");
const S = LC.rainbows.sup; assert(S.every((v) => v.spd === undefined), "o SPD incondicional do cone não é cadastrado: já está no campo de SPD total"); assert.deepStrictEqual(S.map((v) => v.use), [1, 1.25, 1.5, 1.75, 2]);
assert.deepStrictEqual(S.map((v) => v.add), [250, 312.5, 375, 437.5, 500]); assert.deepStrictEqual(S.map((v) => v.vuln), [18, 22.5, 27, 31.5, 36]);
S.forEach((v) => assert.strictEqual(v.add, 250 * v.use, "dano adicional = 250% × (consumo ÷ 1%)"));
assert(LC.rainbows.label(S[0]) && LC.rainbows.desc(S[4]), "o seletor mostra texto");
let k = RB("hyacine", 3); assert.deepStrictEqual(k.lc, { id: "rainbows", s: 3 }); assert(!k.lcSpd, "o cone não soma SPD"); assert.strictEqual(k.lcDrain.use, 1.5); assert.strictEqual(k.lcDrain.add, 375); assert.strictEqual(k.lcDrain.vuln, 27);
k = resolve("hyacine", 0, false); assert(!k.lc && !k.lcSpd && !k.lcDrain, "sem o cone nada muda");
k = resolve("tribbie", 0, false, undefined, undefined, { lc: "rainbows", ls: 1 }); assert(!k.lc && !k.lcDrain, "Caminho errado: o cone é ignorado");

// ---- cenário: Castorice (slot 0, HP 10000) e Hyacine (slot 1, HP 5000, SPD 100)
const run = (o = {}) => simulate({ units: [{ name: "Cas", spd: 110, k: 0, i: 0, slot: 0, S: 0 }, { name: "Hy", spd: 100, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 90, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: o.base || 130, names: ["Cas", "Hy"],
  labels: o.labels || { "1:1": "B" }, kits: [...(o.noCas ? [] : [{ slot: 0, kit: o.casKit || resolve("castorice", 0, false) }]), { slot: 1, kit: o.hyKit === undefined ? RB("hyacine", o.ls || 1) : o.hyKit }],
  stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, nbCfg: { 0: { max: 34000 } }, energy: { startPct: o.en || 0, cfg: {} }, ultList: o.ultList });
const notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text)).map((e) => e.text), hy = (s) => s.ev.filter((e) => !e.mark && e.who === "Hy");

// ---- SPD: o cone NÃO muda o SPD (o +18% a +30% fixo já está no campo de SPD total) → a 1ª ação da Hyacine fica no AV do SPD informado (100)
assert.strictEqual(R(hy(run())[0].av), 100, "S1: SPD informado (100), sem +18% por cima"); assert.strictEqual(R(hy(run({ ls: 5 }))[0].av), 100, "S5: idem");
assert.strictEqual(R(hy(run({ hyKit: resolve("hyacine", 0, false) }))[0].av), 100, "sem cone: 100");

// ---- consumo no Básico: 1% do HP ATUAL de todos (Cas 10000 → −100, Hy 5000 → −50) vira Newbud (+150)
let s = run(); assert(/Cas −100 · Hy −50/.test(notes(s, /consome/)[0]) && /Newbud \+150 \(150\/34000\)/.test(notes(s, /consome/)[0]), "1% de 10000 e de 5000: " + notes(s, /consome/)[0]);
assert(/HP consumido acumulado 150 → Dano Adicional de 375 \(250%\)/.test(notes(s, /acumulado/)[0]), "250% × 150 = 375");
// S3 (1,5%): −150/−75; S5 (2%): −200/−100
assert(/Cas −150 · Hy −75/.test(notes(run({ ls: 3 }), /consome/)[0]), "S3: 1,5%"); assert(/Cas −200 · Hy −100/.test(notes(run({ ls: 5 }), /consome/)[0]), "S5: 2%");
// Skill também consome (1 vez por uso); a Ult também
s = run({ labels: { "1:1": "S" } }); assert(notes(s, /\(Hyacine: Skill\) consome/).length === 1, "a Skill consome"); assert(/Newbud \+150/.test(notes(s, /\(Hyacine: Skill\) consome/)[0]));
s = run({ labels: { "1:1": "B", "1:2": "B" }, en: 100, ultList: { "1:1": [{ slot: 1, at: 0 }] }, base: 100 }); assert(notes(s, /\(Hyacine: Ult\) consome/).length === 1, "a Ult consome");
// sem a Castorice ninguém rastreia o HP: nada é consumido
s = run({ noCas: true }); assert.strictEqual(notes(s, /consome|acumulado/).length, 0, "sem Castorice não há HP rastreado"); assert.strictEqual(R(hy(s)[0].av), 100, "o SPD continua o informado");

// ---- Ult com After Rain: o consumo sai ANTES do ataque da Little Ica da mesma ação, então o Dano Adicional já inclui o da Ult
s = run({ labels: { "1:1": "B", "1:2": "B" }, en: 100, ultList: { "1:2": [{ slot: 1, at: 0 }] }, base: 210 });   // Básico (acumula 150) e depois, na 2ª ação, Ult → Ica ataca
const atk = notes(s, /o memoespírito ataca/); assert(atk.length >= 1, "a Little Ica ataca"); assert(/Dano Adicional de 746 \(250% de 299 de HP consumido\)/.test(atk[0]) && /\+18% de dano por 2 turnos/.test(atk[0]), "Básico 150 + Ult 148,5 = 298,5 → 746: " + atk[0]);
// o acúmulo zera depois do ataque: o ataque seguinte sem consumo novo só lembra a vulnerabilidade
s = run({ labels: { "1:1": "B", "1:2": "B", "1:3": "B" }, en: 100, ultList: { "1:2": [{ slot: 1, at: 0 }] }, base: 310 });
const all = notes(s, /o memoespírito ataca/); assert(all.length >= 2, "mais de um ataque da Little Ica"); assert(all.every((t, q) => q === 0 || !/Dano Adicional de 746/.test(t)), "o 746 não se repete: " + all.join(" | "));
// cada ataque consome o acúmulo que houver (Ult + Skill na mesma ação = 2 ataques da Little Ica, 2 Danos Adicionais)
s = run({ labels: { "1:1": "S" }, en: 100, ultList: { "1:1": [{ slot: 1, at: 0 }] }, base: 110 }); assert.strictEqual(notes(s, /Dano Adicional de \d+ \(250% de/).length, 2, "Ult e Skill da mesma ação: cada ataque leva o seu acúmulo: " + notes(s, /o memoespírito ataca/).join(" | "));

// ---- a Little Ica reage ao HP consumido pelo cone (hpLost): com ela em campo cura quem perdeu HP depois da ação
s = run({ labels: { "1:1": "S", "1:2": "B" }, base: 210 }); assert(notes(s, /Little Ica \(Take Sky in Hand\)/).length >= 1, "o HP consumido pelo cone chama a cura da Little Ica");

// ---- portador Castorice: o ataque do Netherwing (slot 20+dono) conta como ataque do memoespírito (1 nota por ação, mesmo com Breath ×N)
s = simulate({ units: [{ name: "Cas", spd: 110, k: 0, i: 0, slot: 0, S: 0 }, { name: "Chefe", spd: 90, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 60, names: ["Cas"], labels: { "0:1": "B", "11:1": "S3" }, kits: [{ slot: 0, kit: resolve("castorice", 0, true, undefined, undefined, { lc: "rainbows", ls: 1 }) }], stats: { 0: { hp: 10000, def: 0 } }, nbCfg: { 0: { max: 20000 } }, energy: undefined });
assert.strictEqual(notes(s, /o memoespírito ataca/).length, 1, "Breath ×3 num turno do Netherwing = 1 nota: " + notes(s, /o memoespírito ataca/).join(" | "));
console.log("ok — Long May Rainbows Adorn the Sky: S1–S5, sem SPD, consumo de HP → Newbud, Dano Adicional e vulnerabilidade");
