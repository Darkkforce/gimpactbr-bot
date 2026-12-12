// node vel/test/castorice.test.js — Castorice: Newbud (por HP e manual), Ult, Netherwing (SPD 165, avança 100%, 3 turnos) e a conta de dano (HP, DEF, nível do inimigo).
const assert = require("assert"), { simulate } = require("../engine.js"), { resolve } = require("../kits.core.js");
const R = (x) => Math.round(x * 100) / 100;
const run = (o = {}) => simulate({ units: [{ name: "Cas", spd: 110, k: 0, i: 0, slot: 0, S: 0 }, { name: "Ali", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 90, k: 2, i: 0, slot: 10, S: 0 }, ...(o.extra || [])], rules: [], base: o.base || 400, names: ["Cas", "Ali"],
  labels: o.labels || { "0:1": "S", "0:2": "B", "0:3": "B", "0:4": "B" }, kits: [{ slot: 0, kit: resolve("castorice", o.eid || 0, !!o.tech) }], eAtk: o.eAtk, stats: o.stats, enemyLv: o.lv, nbCfg: o.cfg, ultList: o.ultList, energy: undefined });
const notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text)).map((e) => e.text), acts = (s, w) => s.ev.filter((e) => !e.mark && e.who === w);
// ---- modo HP: a Skill gasta 30% do HP atual de cada aliado com HP informado → 1 de HP perdido = 1 Newbud
let s = run({ stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, cfg: { 0: { max: 34000 } } });
let n = notes(s, /Newbud \+/); assert(/Newbud \+4500 \(4500\/34000\)/.test(n[0]), "30% de 10000 + 30% de 5000 = 4500: " + n[0]); assert(/Silence, Wraithfly's Caress gasta 30%/.test(notes(s, /gasta/)[0]));
// ---- dano inimigo: dano × (1 − DEF/(DEF + 200 + 10×nível)); nível padrão 80 → DEF 800: 800/(800+200+800) = 44,44% absorvido
s = run({ labels: { "0:1": "B" }, eAtk: { "0:*": [{ t: "st", s: 1, d: 900 }] }, stats: { 1: { hp: 5000, def: 800 } } });
n = notes(s, /perdeu/); assert(/Ali perdeu 500 de HP/.test(n[0]), "900 × (1 − 0,4444) = 500: " + n[0]);
s = run({ labels: { "0:1": "B" }, eAtk: { "0:*": [{ t: "st", s: 1, d: 900 }] }, stats: { 1: { hp: 5000, def: 800 } }, lv: 95 }); assert(/Ali perdeu 531 de HP/.test(notes(s, /perdeu/)[0]), "nível 95: 900 × (1 − 800/1950) = 531");
s = run({ labels: { "0:1": "B" }, eAtk: { "0:*": [{ t: "st", s: 1, d: 900 }] }, stats: { 1: { hp: 300, def: 0 } } }); assert(/Ali perdeu 300 de HP/.test(notes(s, /perdeu/)[0]), "o HP não passa de 0: perde só o que tinha");
s = run({ labels: { "0:1": "B" }, eAtk: { "0:*": [{ t: "st", s: 1, d: 900 }] } }); assert.strictEqual(notes(s, /Newbud \+/).length, 0, "sem HP informado não ganha Newbud");
// ---- modo manual: % do Newbud máximo por Skill e por golpe
s = run({ cfg: { 0: { mode: "manual", max: 1000, skill: 40, hit: 10 } }, eAtk: { "0:*": [{ t: "aoe" }] }, labels: { "0:1": "S" } });
assert(/Silence, Wraithfly's Caress → Newbud \+400 \(400\/1000\)/.test(notes(s, /Newbud \+/)[0]), "Skill manual 40%"); assert(notes(s, /golpe sofrido → Newbud \+100/).length >= 1, "golpe manual 10% de 1000");
// ---- Ult: precisa de Newbud cheio; zera, invoca o Netherwing (SPD 165, avança 100%) que age 3 turnos e sai; o Newbud recomeça do 0
const ULT = { "0:2": [{ slot: 0, at: 0 }] };
s = run({ cfg: { 0: { mode: "manual", max: 1000, skill: 100, hit: 0 } }, ultList: ULT, labels: { "0:1": "S", "0:2": "B", "0:3": "B", "0:4": "B" }, base: 500 });
assert(notes(s, /Ult disponível \(Newbud 1000\/1000\)/).length === 1, "avisa quando o Newbud enche"); assert(notes(s, /invoca o Netherwing \(SPD 165, HP 1000\)/).length === 1, "Ult invoca o Netherwing");
const nw = acts(s, "Netherwing"); assert.strictEqual(nw.length, 3, "age 3 vezes"); assert(notes(s, /Netherwing sai de campo/).length === 1);
const ultAv = s.ev.find((e) => e.mark && /invoca o Netherwing/.test(e.text)).av; assert(nw[0].av - ultAv < 1e-6 + 0, "avança 100%: age já ao fim da ação da Castorice (" + nw[0].av + " vs " + ultAv + ")"); assert.strictEqual(R(nw[1].av - nw[0].av), R(10000 / 165), "SPD 165");
// ---- Ult sem Newbud avisa e mesmo assim invoca (o jogador marcou)
s = run({ cfg: { 0: { mode: "manual", max: 1000, skill: 10, hit: 0 } }, ultList: ULT }); assert(notes(s, /Ult sem Newbud suficiente/).length === 1);
// ---- Breath Scorches: cada lance gasta 25% do HP máx. do Netherwing; com 4 lances/turno e HP 100%: 3 lances (75%) e o 4º (HP = 25%) vira Wings Sweep e ele sai no 1º turno
const M0 = { mode: "manual", max: 1000, skill: 100, hit: 0 }, NL = (l) => ({ "0:1": "S", "0:2": "B", "0:3": "B", "0:4": "B", ...l });   // rótulos do Netherwing: "11:n" (unidade i = 10 + slot da Castorice)
s = run({ cfg: { 0: M0 }, ultList: ULT, base: 500, labels: NL({ "11:1": "SA" }) }); assert.strictEqual(acts(s, "Netherwing").length, 1, "Breath até explodir: sai no 1º turno"); assert(/Wings Sweep the Ruins \(HP ≤ 25%: explode\)/.test(notes(s, /turno 1\/3/)[0]) && /Breath Scorches → HP 1/.test(notes(s, /turno 1\/3/)[0]), notes(s, /turno 1\/3/)[0]);
assert.strictEqual(acts(s, "Netherwing")[0].pickName, "Breath até explodir"); assert.strictEqual(acts(s, "Netherwing")[0].did, "Breath ×3 + Wings Sweep", "3 Breaths (75%→25%) e o 4º explode: " + acts(s, "Netherwing")[0].did);
const turn1 = (l) => notes(run({ cfg: { 0: M0 }, ultList: ULT, base: 500, labels: NL(l) }), /turno 1\/3/)[0];
assert(/Breath Scorches the Shadow · HP 750\/1000/.test(turn1({})), "sem rótulo = Breath ×1 (como antes): " + turn1({}));
assert(/Claw Splits the Veil \(sem custo de HP\) · HP 1000\/1000/.test(turn1({ "11:1": "B" })), "Garra não gasta HP: " + turn1({ "11:1": "B" }));
assert(/HP 500\/1000/.test(turn1({ "11:1": "S2" })) && /HP 250\/1000/.test(turn1({ "11:1": "S3" })), "Breath ×2 e ×3");
{ const g = run({ cfg: { 0: M0 }, ultList: ULT, base: 500, labels: NL({ "11:1": "B" }) }); assert.strictEqual(acts(g, "Netherwing")[0].pickName, "Garra"); assert.strictEqual(acts(g, "Netherwing")[0].pick, true); }
// ---- com o Netherwing em campo o HP perdido vira HP dele (e a Skill vira Boneclaw: 40%), sem Newbud
s = run({ stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 10000, def: 0 } }, cfg: { 0: { max: 4000 } }, ultList: { "0:3": [{ slot: 0, at: 0 }] }, labels: { "0:1": "S", "0:2": "S", "0:3": "B", "0:4": "S", "0:5": "B" }, base: 700 });
// ---- Boneclaw (Skill com o Netherwing em campo) é Joint Attack; antes da Ult a Skill continua só da Castorice
assert.strictEqual(notes(s, /Joint Attack/).length >= 1, true, "Boneclaw vira Joint Attack: " + notes(s, /Joint Attack/).length);
s = run({ labels: { "0:1": "S", "0:2": "S" } }); assert.strictEqual(notes(s, /Joint Attack/).length, 0, "sem Netherwing não há Joint Attack");
// ---- Técnica: o Netherwing entra no início da luta (avança 100%), com HP = 50% do Newbud máx. e gastando 40% do HP atual dos aliados
s = run({ tech: true, stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, cfg: { 0: { max: 20000 } }, labels: { "0:1": "B", "0:2": "B" }, base: 300 });
assert(/Técnica · invoca o Netherwing no início \(SPD 165, HP 10000\/20000/.test(notes(s, /Técnica/)[0]), "Técnica invoca: " + notes(s, /Técnica/)[0]);
assert(/Técnica gasta 40%/.test(notes(s, /gasta/)[0]) && /Netherwing \+6000 de HP \(16000\/20000\)/.test(notes(s, /Netherwing \+/)[0]), "40% de 10000+5000 = 6000 vira HP do Netherwing: " + notes(s, /Netherwing \+/)[0]);
assert.strictEqual(s.ev.filter((e) => !e.mark)[0].who, "Netherwing", "o Netherwing age primeiro (avanço de 100%)"); assert.strictEqual(R(s.ev.filter((e) => !e.mark)[0].av), 0, "no AV 0");
s = run({ stats: { 0: { hp: 10000, def: 0 } }, labels: { "0:1": "B" } }); assert.strictEqual(notes(s, /Técnica/).length, 0, "sem a Técnica marcada não invoca");
// ---- E2 + Técnica: a invocação adianta a Castorice 100% (ela age ANTES do Netherwing, 1 vez) e dá 2 pilhas de Ardent Will; depois de agir ela NÃO continua em 0 AV
const T2 = (eid, lb) => run({ tech: true, eid, stats: { 0: { hp: 10000, def: 0 } }, cfg: { 0: { max: 20000 } }, labels: { "0:1": "B", "0:2": "B", ...lb }, base: 300 }), seq = (sim) => sim.ev.filter((e) => !e.mark).slice(0, 4).map((e) => e.who + "@" + R(e.av));
let first = seq(T2(2, {})); assert.deepStrictEqual(first.slice(0, 2), ["Cas@0", "Netherwing@0"], "com E2 a Castorice age primeiro e o Netherwing em seguida, os dois no AV 0: " + first.join(" "));
assert(R(Number(first[2].split("@")[1])) > 0, "depois do Netherwing a Castorice NÃO volta ao AV 0 (o Breath com Ardent Will não a adianta de novo): " + first.join(" "));
first = seq(T2(2, { "11:1": "B" })); assert.deepStrictEqual(first.slice(0, 2), ["Cas@0", "Netherwing@0"], "o avanço é da invocação: vale mesmo com a Garra (sem Breath): " + first.join(" ")); assert(R(Number(first[2].split("@")[1])) > 0, first.join(" "));
first = seq(T2(0, {})); assert.strictEqual(first[0], "Netherwing@0"); assert(R(Number(first[1].split("@")[1])) > 0, "sem E2 a Castorice age depois, no AV dela: " + first.join(" "));
{ const c0 = T2(2, {}).ev.filter((e) => !e.mark && e.who === "Cas"); assert.strictEqual(c0.filter((e) => R(e.av) === 0).length, 1, "só UMA ação da Castorice no AV 0: " + seq(T2(2, {})).join(" ")); }
// ---- E2 + Ult: a invocação adianta a Castorice (age antes do Netherwing) e ela não volta ao AV do Netherwing por causa dos Breaths
{ const o = { cfg: { 0: { mode: "manual", max: 1000, skill: 100, hit: 0 } }, ultList: ULT, base: 400, labels: { "0:1": "S", "0:2": "B", "0:3": "B", "0:4": "B", "11:1": "S2" } }, casAtNw = (sim) => { const l = sim.ev.filter((e) => !e.mark), k = l.findIndex((e) => e.who === "Netherwing"); return l.slice(0, k).filter((e) => e.who === "Cas" && Math.abs(e.av - l[k].av) < 1e-6).length; }, casAfter = (sim) => { const l = sim.ev.filter((e) => !e.mark), k = l.findIndex((e) => e.who === "Netherwing"); return l.slice(k + 1).filter((e) => e.who === "Cas" && Math.abs(e.av - l[k].av) < 1e-6).length; };
  assert.strictEqual(casAtNw(run({ ...o, eid: 0 })), 1, "sem E2: só a ação da Ult antes do Netherwing"); assert.strictEqual(casAtNw(run({ ...o, eid: 2 })), 2, "E2: a ação da Ult e mais uma (o avanço da invocação) antes do Netherwing");
  assert.strictEqual(casAfter(run({ ...o, eid: 2 })), 0, "depois do Netherwing ela NÃO continua no mesmo AV (2 Breaths com Ardent Will não a adiantam de novo)"); }
// ---- E2: 2 Breath Scorches sem custo de HP, 1 vez por invocação (as pilhas não passam para a invocação seguinte); o avanço da Castorice é o da invocação
const e2 = (eid, lb) => run({ eid, cfg: { 0: { mode: "manual", max: 1000, skill: 100, hit: 0 } }, ultList: ULT, base: 500, labels: { "0:1": "S", "0:2": "B", "0:3": "B", "0:4": "B", "11:1": "S2", ...lb } });
const w0 = e2(0), w2 = e2(2);
assert((notes(w2, /Ardent Will, sem custo de HP/).join(" ").match(/Ardent Will, sem custo de HP/g) || []).length === 2, "2 lances com Ardent Will: " + notes(w2, /Ardent Will/).join(" | ")); assert(/HP 1000\/1000/.test(notes(w2, /turno 1\/3/)[0]), "o HP do Netherwing não cai: " + notes(w2, /turno 1\/3/)[0]);
assert(/HP 500\/1000/.test(notes(w0, /turno 1\/3/)[0]), "sem E2 gasta 2 × 25%: " + notes(w0, /turno 1\/3/)[0]);
const nextCas = (sim) => { const evs = sim.ev.filter((e) => !e.mark), k = evs.findIndex((e) => e.who === "Netherwing"); return evs.slice(k).find((e) => e.who === "Cas").av; };   // 1ª ação da Castorice depois da 1ª do Netherwing
assert.strictEqual(R(nextCas(w2)), R(nextCas(w0)), "os Breaths com Ardent Will não adiantam a Castorice de novo: " + R(nextCas(w2)) + " vs " + R(nextCas(w0)));
{ const o2 = e2(2, { "11:1": "B" }); assert(!/Ardent Will/.test(notes(o2, /turno 1\/3/)[0]), "com a Garra no 1º turno nenhuma pilha é gasta: " + notes(o2, /turno 1\/3/)[0]); assert(/Ardent Will/.test(notes(o2, /turno 2\/3/)[0]), "as 2 pilhas ficam para os Breaths seguintes: " + notes(o2, /turno 2\/3/)[0]); }
// 2ª invocação (Técnica + Ult): ganha 2 pilhas de novo; só 2 Breaths grátis por invocação
{ const g = run({ tech: true, eid: 2, stats: { 0: { hp: 10000, def: 0 } }, cfg: { 0: { max: 20000 } }, labels: { "0:1": "B", "11:1": "SA" }, base: 300 }); const ar = notes(g, /Ardent Will, sem custo de HP/).join(" ").match(/Ardent Will, sem custo de HP/g) || []; assert.strictEqual(ar.length, 2, "Técnica: só 2 Breaths grátis (os demais gastam HP): " + ar.length); }
// ---- HP na linha do tempo (rowInfo): aliados + Netherwing, só quando mudou
s = run({ stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, cfg: { 0: { max: 20000 } }, labels: { "0:1": "S", "0:2": "B" }, base: 300 });
const hpe = s.ev.filter((e) => !e.mark && e.hps); assert(hpe.length >= 2, "linhas com HP: " + hpe.length); assert.deepStrictEqual(hpe[0].hps.map((r) => [r.n, r.hp, r.mx]), [["Cas", 10000, 10000], ["Ali", 5000, 5000]], "1ª linha mostra o HP inicial");
assert(hpe.some((e) => e.hps.some((r) => r.n === "Cas" && r.hp === 7000)), "depois da Skill: 30% a menos"); assert(s.ev.filter((e) => !e.mark).length > hpe.length, "linhas sem mudança não repetem o HP");
s = run({ cfg: { 0: M0 }, ultList: ULT, base: 500, stats: { 0: { hp: 10000, def: 0 } } }); assert(s.ev.some((e) => e.hps && e.hps.some((r) => r.nw)), "o Netherwing aparece na lista de HP");
s = run({}); assert(!s.ev.some((e) => e.hps), "sem HP informado não aparece nada");
console.log(notes(s, /Netherwing|Boneclaw|Newbud|Ult/).slice(0, 12).join("\n"));
console.log("ok — Castorice: Newbud por HP/manual, conta de DEF, Ult e Netherwing");
