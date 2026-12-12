// node vel/test/heal.test.js — cura → Newbud (Contained Dark Tide da Castorice) com a Hyacine, o Netherwing ao sair, teto de 12%, E4, bônus de cura e a Little Ica; E2 (a Castorice age antes do Netherwing, uma vez).
const assert = require("assert"), { simulate } = require("../engine.js"), { resolve } = require("../kits.core.js");
const R = (x) => Math.round(x * 100) / 100;
// Castorice (slot 0) + Hyacine (slot 1) + chefe. Números redondos: Hyacine 5000 de HP, SPD < 200 (sem bônus de SPD), alvos acima de 50% (sem bônus de ≤ 50%).
const run = (o = {}) => simulate({ units: [{ name: "Cas", spd: o.casSpd || 110, k: 0, i: 0, slot: 0, S: 0 }, { name: "Hy", spd: o.hySpd || 100, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 90, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: o.base || 150, names: ["Cas", "Hy"],
  labels: o.labels || { "0:1": "S", "1:1": "S" }, kits: [{ slot: 0, kit: resolve("castorice", o.eid || 0, !!o.tech) }, ...(o.noHy ? [] : [{ slot: 1, kit: resolve("hyacine", 0, false) }])],
  stats: o.stats || { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, nbCfg: { 0: { max: o.max || 34000 } }, ultList: o.ultList, eAtk: o.eAtk, energy: undefined });
const notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text)).map((e) => e.text), acts = (s) => s.ev.filter((e) => !e.mark);

// ---- a Skill da Hyacine cura 8% do HP máx. + 160 (= 560) em quem tem HP a recuperar, e isso vira Newbud (100% do HP de fato curado)
let s = run();   // Cas age primeiro (AV 90,9): Skill gasta 30% (Cas 10000→7000, Hy 5000→3500 = Newbud +4500); depois a Hyacine cura
assert(/Hyacine: Skill cura: Cas \+560 · Hy \+560/.test(notes(s, /Skill cura/)[0]), "cura 8% de 5000 + 160 = 560 em cada um: " + notes(s, /Skill cura/)[0]);
assert(/Contained Dark Tide → Newbud \+1120 \(5620\/34000\)/.test(notes(s, /Contained Dark Tide/)[0]), "560 × 2 alvos = +1120 Newbud: " + notes(s, /Contained Dark Tide/)[0]);
// o HP curado volta para a conta: a linha da Hyacine já mostra o HP novo
const hyRow = acts(s).find((e) => e.who === "Hy" && e.hps); assert(hyRow && hyRow.hps.some((r) => r.n === "Cas" && r.hp === 7560), "o HP da Castorice subiu de 7000 para 7560");
// só conta o HP de fato restaurado: com todos no HP máximo nada vira Newbud
s = run({ labels: { "1:1": "S" }, casSpd: 50 }); assert.strictEqual(notes(s, /Skill cura/).length, 0, "ninguém com HP a recuperar: sem cura e sem Newbud");

// ---- E4: +20% de cura recebida (560 → 672)
s = run({ eid: 4 }); assert(/Cas \+672 · Hy \+672/.test(notes(s, /Skill cura/)[0]) && /E4 \+20% de cura/.test(notes(s, /Skill cura/)[0]), "E4: 560 × 1,2 = 672: " + notes(s, /Skill cura/)[0]);
assert(/Newbud \+1344/.test(notes(s, /Contained Dark Tide/)[0]), "e vira +1344 de Newbud");

// ---- teto: cada aliado converte no máx. 12% do Newbud máx. (4080 de 34000) por janela; o HP é curado inteiro
s = run({ stats: { 0: { hp: 20000, def: 0 }, 1: { hp: 50000, def: 0 } } });   // Hyacine 50000 de HP: Skill = 4160 por alvo
assert(/Cas \+4160 \(teto 12%: 4080\) · Hy \+4160 \(teto 12%: 4080\)/.test(notes(s, /Skill cura/)[0]), "cura 4160 mas converte só 4080: " + notes(s, /Skill cura/)[0]);
assert(/Newbud \+8160/.test(notes(s, /Contained Dark Tide/)[0]), "2 × 4080 = 8160");

// ---- sem o HP da Hyacine: avisa (uma vez) e não cura; sem Castorice não muda nada
s = run({ stats: { 0: { hp: 10000, def: 0 } } }); assert.strictEqual(notes(s, /informe o HP máx\. dela/).length, 1, "avisa uma vez"); assert.strictEqual(notes(s, /Skill cura/).length, 0);
s = simulate({ units: [{ name: "Hy", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "Chefe", spd: 90, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 150, names: ["Hy"], labels: { "0:1": "S" }, kits: [{ slot: 0, kit: resolve("hyacine", 0, false) }], energy: undefined });
assert.strictEqual(notes(s, /cura|Newbud|informe/).length, 0, "sem Castorice a cura da Hyacine não faz nada (nem avisa)");

// ---- Little Ica (Take Sky in Hand): em campo, cura 2% do HP da Hyacine + 20 (= 120) quem perdeu HP, depois da ação de quem gastou o HP
s = run({ hySpd: 120, casSpd: 100 });   // Hy age 1º (Skill: invoca a Little Ica, ninguém ferido), depois a Cas gasta HP → a Ica cura ao fim da ação dela
let ica = notes(s, /Little Ica \(Take Sky in Hand\)/); assert.strictEqual(ica.length, 1, "uma cura da Little Ica depois da Skill da Cas: " + ica.join(" | ")); assert(/Cas \+120 · Hy \+120/.test(ica[0]), "2% de 5000 + 20 = 120: " + ica[0]);
assert(/Newbud \+240/.test(notes(s, /Contained Dark Tide/)[0]), "e vira +240 de Newbud");
assert.strictEqual(notes(s, /After Rain/).length, 0, "sem After Rain não há a 2ª cura em todos");
// a Little Ica só reage com ela em campo: sem a Skill da Hyacine não há cura nenhuma
s = run({ labels: { "0:1": "S", "1:1": "B" }, hySpd: 120, casSpd: 100 }); assert.strictEqual(notes(s, /Little Ica \(Take Sky/).length, 0, "sem a Little Ica em campo ninguém cura");

// ---- Netherwing ao sair cura todos (6% do HP máx. da Castorice + 800 = 1400) → Newbud recomeça do 0 e já ganha esse valor
const T = (lb, eid = 0) => run({ tech: true, eid, noHy: true, stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0 } }, labels: { "0:1": "B", "11:1": "SA", ...lb }, base: 120 });
s = T({}); const ex = notes(s, /ao sair cura os aliados/)[0]; assert(/Cas \+1400 · Hy \+1400/.test(ex), "6% de 10000 + 800 = 1400 em cada um: " + ex);
assert(/Newbud \+2800 \(2800\/34000\)/.test(notes(s, /Contained Dark Tide/)[0]), "o Newbud recomeça do 0 e a cura de saída já entra: " + notes(s, /Contained Dark Tide/)[0]);
// com o Netherwing ainda em campo a cura vira HP DELE (Hyacine: Skill no turno em que ele está)
s = run({ tech: true, noHy: false, labels: { "0:1": "B", "1:1": "S" }, base: 100 }); assert.strictEqual(notes(s, /Contained Dark Tide → Netherwing \+1120 de HP/).length, 1, "a cura (560 × 2) com o Netherwing em campo vira HP dele, não Newbud: " + notes(s, /Contained Dark Tide/).join(" | "));

// ---- E2: a invocação adianta a Castorice 100% (ela age ANTES do Netherwing, 1 vez) e dá 2 pilhas; depois de agir ela não fica em 0 AV
s = T({}, 2); const first = acts(s).slice(0, 3).map((e) => e.who + "@" + R(e.av));
assert.deepStrictEqual(first.slice(0, 2), ["Cas@0", "Netherwing@0"], "Castorice primeiro, Netherwing em seguida: " + first.join(" "));
assert.strictEqual(acts(s).filter((e) => e.who === "Cas" && R(e.av) === 0).length, 1, "só UMA ação da Castorice no AV 0: " + first.join(" "));
assert(R(acts(s).filter((e) => e.who === "Cas")[1].av) > 0, "a ação seguinte da Castorice já sai do AV 0");

// ---- Bônus de cura (stats[slot].heal, em %): soma com os bônus do kit (+25% em alvo ≤ 50% de HP, +1% por SPD acima de 200); vale para a Hyacine e para o Netherwing ao sair (bônus da Castorice)
s = run({ stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0, heal: 20 } } }); assert(/Cas \+672 · Hy \+672/.test(notes(s, /Skill cura/)[0]), "Skill 560 × (1 + 20%) = 672: " + notes(s, /Skill cura/)[0]); assert(/Newbud \+1344/.test(notes(s, /Contained Dark Tide/)[0]), "vira +1344 de Newbud");
s = run({ hySpd: 220, casSpd: 300, stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0, heal: 20 } } }); assert(/Cas \+784 · Hy \+784/.test(notes(s, /Skill cura/)[0]), "SPD 220 (+20%) + bônus 20% somam: 560 × 1,4 = 784: " + notes(s, /Skill cura/)[0]);
s = run({ hySpd: 220, casSpd: 300 }); assert(/Cas \+672 · Hy \+672/.test(notes(s, /Skill cura/)[0]), "sem o campo só o +20% do SPD: 560 × 1,2 = 672: " + notes(s, /Skill cura/)[0]);
s = run({ stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0, heal: "" } } }); assert(/Cas \+560 · Hy \+560/.test(notes(s, /Skill cura/)[0]), "campo vazio = 0%: " + notes(s, /Skill cura/)[0]);
s = run({ eid: 4, stats: { 0: { hp: 10000, def: 0 }, 1: { hp: 5000, def: 0, heal: 20 } } }); assert(/Cas \+806 · Hy \+806/.test(notes(s, /Skill cura/)[0]), "o bônus de quem cura (20%) e o E4 de quem recebe (20%) são multiplicativos entre si: 560 × 1,2 × 1,2 = 806,4: " + notes(s, /Skill cura/)[0]);
s = run({ tech: true, noHy: true, stats: { 0: { hp: 10000, def: 0, heal: 50 }, 1: { hp: 10000, def: 0 } }, labels: { "0:1": "B", "11:1": "SA" }, base: 120 }); assert(/Cas \+2100 · Hy \+2100/.test(notes(s, /ao sair cura os aliados/)[0]), "Netherwing ao sair: 1400 × (1 + 50% da Castorice) = 2100: " + notes(s, /ao sair cura os aliados/)[0]);
console.log("ok — cura → Newbud (Hyacine, Little Ica, Netherwing ao sair), teto de 12%, E4, bônus de cura e E2 (a Castorice age antes do Netherwing)");
