// node vel/test/memo.test.js — invocação de memoespíritos no MEIO da luta (motor) e o kit do Desbravador da Recordação (Mem).
// Os números esperados foram conferidos à mão (ver comentários); o golden dos kits antigos continua intocado.
const assert = require("assert"), { simulate, solve } = require("../engine.js"), { resolve, validate, matchKit } = require("../kits.core.js"), { mulberry } = require("./scenarios.js");
const near = (a, b, m) => assert(Math.abs(a - b) < 0.051, `${m || ""}: ${a} ≠ ${b}`);
const acts = (s, who) => s.ev.filter((e) => !e.mark && (!who || e.who === who));
const seq = (s) => acts(s).map((e) => `${e.who}#${e.n}@${e.av.toFixed(1)}`);
const notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text));

// ── 1) MOTOR: invocação genérica que entra depois da ação nº N do dono (units[].join) ─────────────────────────────────────────────────────
{
  const mk = (join, extra = {}) => [{ name: "A", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "Inv", spd: 80, k: 3, i: 0, slot: 4, S: 0, own: -1, ...(join ? { join } : {}), ...extra }, { name: "Boss", spd: 100, k: 2, i: 0, slot: 10, S: 0 }];
  const run = (units, base = 400) => simulate({ units, rules: [], base, names: ["A"], labels: {} });
  // sem join: age desde o início (AV 125, 250, 375)
  assert.deepStrictEqual(acts(run(mk(null)), "Inv").map((e) => e.av), [125, 250, 375]);
  // join depois da 2ª ação de A (AV 200): primeira ação dela em 200 + 10000/80 = 325 — nada antes disso
  let s = run(mk({ a: 0, n: 2 }));
  assert.deepStrictEqual(acts(s, "Inv").map((e) => e.av), [325]);
  const nt = notes(s, /Inv entra em campo/); assert.strictEqual(nt.length, 1); assert.strictEqual(nt[0].av, 200); assert(/depois da 2ª ação de A/.test(nt[0].text));
  assert.strictEqual(s.units.find((u) => u.name === "Inv").dormant, false);
  // dono nunca chega à ação nº pedida: a invocação nunca entra e a simulação termina (sem travar em Infinity)
  s = run(mk({ a: 0, n: 9 })); assert.strictEqual(acts(s, "Inv").length, 0); assert.strictEqual(s.units.find((u) => u.name === "Inv").dormant, true); assert(!s.truncated);
  // invocação que acompanha o SPD do dono (50%): ao entrar usa o SPD do dono naquele momento; SPD do solver também vale
  s = simulate({ units: [{ name: "A", spd: 120, k: 0, i: 0, slot: 0, S: 0 }, { name: "Inv", spd: 60, k: 3, i: 0, slot: 4, S: 0, own: 0, pc: 50, join: { a: 0, n: 1 } }], rules: [], base: 400, names: ["A"], labels: {} });
  near(acts(s, "Inv")[0].av, 10000 / 120 + 10000 / 60, "entra com 50% do SPD do dono");
  s = simulate({ units: [{ name: "A", spd: 120, k: 0, i: 0, slot: 0, S: 0 }, { name: "Inv", spd: 60, k: 3, i: 0, slot: 4, S: 0, own: 0, pc: 50, join: { a: 0, n: 1 } }], rules: [], base: 400, names: ["A"], labels: {} }, { spd: { slot: 0, value: 200 } });
  near(acts(s, "Inv")[0].av, 10000 / 200 + 10000 / 100, "override de SPD (solver) acompanha");
  // avanço de “time todo” e regras sobre a invocação dormente não a acordam nem geram NaN
  s = simulate({ units: mk({ a: 0, n: 99 }), rules: [{ a: 0, o: -1, t: -3, ns: null, pct: 50, extra: 0, spd: [], sp: 0, w: "a", ri: 0 }, { a: 0, o: -1, t: 4, ns: null, pct: 30, extra: 0, spd: [], sp: 0, w: "a", ri: 1 }], base: 300, names: ["A"], labels: {} });
  s.ev.forEach((e) => assert(Number.isFinite(e.av), "AV finito")); assert.strictEqual(s.units.find((u) => u.name === "Inv").dormant, true);
}

// ── 2) O KIT: catálogo, nome, resolve ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const v = validate(); assert.deepStrictEqual(v.errors, []); assert.deepStrictEqual(v.warnings, []);
  ["Desbravador da Recordação", "desbravador da recordacao", "Desbravadora da Recordação", "Trailblazer Remembrance", "playergirl4"].forEach((n) => assert.strictEqual(matchKit(n), "tbr", n));
  assert.strictEqual(matchKit("Trailblazer"), undefined); assert.strictEqual(matchKit("Mem"), undefined);   // "Mem" sozinho não pode capturar o nome da unidade
  const k0 = resolve("tbr", 0, false), k1 = resolve("tbr", 0, true);
  assert.strictEqual(k0.startAdv, 30); assert.strictEqual(k0.techDelay, undefined); assert.strictEqual(k1.techDelay, 50);   // atraso só com a Técnica
  assert.strictEqual(k0.energy.max, 160); assert.strictEqual(k0.B.sp, 1); assert.strictEqual(k0.S.sp, -1); assert.strictEqual(k0.memo.spd, 130);
  // o validador pega erro de digitação no memo
  const base = () => ({ name: "F", aliases: ["f"], B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 }, memo: JSON.parse(JSON.stringify(require("../kits.data.js").tbr.memo)) });
  const chk = (m) => { const d = base(); m(d); return validate({ f: d }); };
  assert.deepStrictEqual(chk(() => {}).errors, []);
  assert(chk((d) => { d.memo.spd = "130"; }).errors.some((e) => /memo\.spd/.test(e)));
  assert(chk((d) => { d.memo.per = 0; }).errors.some((e) => /memo\.per precisa ser > 0/.test(e)));
  assert(chk((d) => { delete d.memo.reset; }).errors.some((e) => /memo\.reset/.test(e)));
  assert(chk((d) => { d.memo.chrge = 1; }).warnings.some((e) => /chrge/.test(e)));
  assert(chk((d) => { d.startAdv = "30"; }).errors.some((e) => /startAdv/.test(e)));
  assert(chk((d) => { d.buffs = [{ id: "s", name: "S", on: "support", who: "supp", turns: 3, tick: "end" }]; }).errors.length === 0);
}

// ── 3) O KIT NA LUTA ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const TB = (spd = 150) => ({ name: "TB", spd, k: 0, i: 0, slot: 0, S: 0 }), DPS = { name: "DPS", spd: 120, k: 1, i: 0, slot: 1, S: 0 }, ARC = { name: "Archer", spd: 120, k: 1, i: 0, slot: 1, S: 0 }, BOSS = { name: "Boss", spd: 100, k: 2, i: 0, slot: 10, S: 0 };
const run = (o) => simulate({ rules: [], names: ["TB", "DPS"], labels: {}, energy: { startPct: 50, cfg: {} }, ...o });
const tbKit = (tech) => ({ slot: 0, kit: resolve("tbr", 0, !!tech) });
{
  // A) Skill na 1ª ação. Avanço de 30%: 10000×0,7/150 = 46,67. Mem entra com 50 + 40 (1ª vez) = 90% e age em 46,67 + 10000/130 = 123,59.
  //    Básico (20 de Energia) = +2% (92); a ação do Mem dá 10 de Energia à TB (+1%) e Baddies +5% → 98; Básico +2% → 100 (e a TB fica com 160/160) → o Mem age NO MESMO AV da TB e o DPS logo em seguida.
  const s = run({ units: [TB(), DPS, BOSS], base: 200, labels: { "0:1": "S", "0:2": "B", "0:3": "B" }, kits: [tbKit()], memoTarget: { 0: 1 } });
  assert.deepStrictEqual(seq(s), ["TB#1@46.7", "DPS#1@83.3", "Boss#1@100.0", "TB#2@113.3", "Mem#1@123.6", "DPS#2@166.7", "TB#3@180.0", "Mem#2@180.0", "DPS#3@180.0", "Boss#2@200.0"]);
  const tb = acts(s, "TB"); assert.strictEqual(tb[0].chg, 90); assert.strictEqual(tb[1].chg, 92); assert.strictEqual(tb[2].chg, 100);
  assert.strictEqual(tb[0].sp, 2); assert.strictEqual(tb[0].en, 110);   // 50% de 160 = 80, +30 da Skill
  const mem = acts(s, "Mem"); assert.strictEqual(mem[0].did, "Baddies! Trouble!"); assert.strictEqual(mem[0].chg, 98); assert.strictEqual(mem[1].did, "Lemme! Help You!");
  assert.strictEqual(mem[1].chg, 0);   // Charge volta a 0; a TB está com 160/160, então os 10 de Energia da ação do Mem não entram e não dão +1%
  assert(notes(s, /invoca Mem \(SPD 130\) · age em 123\.6 AV/).length === 1);
  assert(notes(s, /Charge em 100% \(Energia do time\)/).length === 1);
  // Apoio: DPS avança 100% (age em 180 em vez de 250) e fica com o buff por 3 turnos (conta o turno imediato)
  assert(notes(s, /Lemme! Help You! em DPS · avança 100%/).length === 1);
  const sup = (e) => (e.buffs || []).filter((b) => /Mem's Support/.test(b.n)); assert.strictEqual(sup(acts(s, "DPS")[2])[0].l, 2); assert.strictEqual(sup(acts(s, "DPS")[2])[0].h, "DPS");
  // o Mem não age antes de a Skill invocá-lo
  assert(acts(s, "Mem")[0].av > tb[0].av);
}
{
  // B) Ult na 1ª ação com Energia cheia (Archer no time): invoca (50+40) +40 → 100% (cortado): o Mem age no mesmo AV, com Apoio no Archer.
  //    Ult gasta 160 e devolve 5; a Ult dá 1 Epic; o ataque do Mem na Ult ativa o ataque extra do Archer (+1 SP). Básico seguinte = ataque conjunto (gasta o Epic, 30 de Energia, +10% de Charge).
  //    Mem some depois da 2ª ação: Charge/Mem saem, a TB avança 25% (180 → 163,3) e a próxima Skill invoca de novo com 50% (sem o bônus de 1ª vez).
  const s = run({ units: [TB(), ARC, BOSS], base: 330, names: ["TB", "Archer"], labels: { "0:2": "B", "0:3": "S", "1:1": "S" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [tbKit(true), { slot: 1, kit: resolve("archer", 0, false) }], energy: { startPct: 100, cfg: {} }, memoTarget: { 0: 1 }, memoGone: { 0: 2 } });
  assert.deepStrictEqual(seq(s), ["TB#1@46.7", "Mem#1@46.7", "Archer#1@46.7", "TB#2@113.3", "Mem#2@123.6", "Archer#2@130.0", "Boss#1@150.0", "TB#3@163.3", "Archer#3@213.3", "TB#4@230.0", "Mem#3@240.3", "Boss#2@250.0", "TB#5@296.7", "Archer#4@296.7", "Mem#4@317.2"]);
  assert.strictEqual(acts(s, "Boss")[0].av, 150);   // Técnica: inimigo atrasado 50% (100 → 150)
  const tb = acts(s, "TB"), mem = acts(s, "Mem");
  assert.strictEqual(tb[0].en, 5); assert.strictEqual(tb[0].epic, 1); assert.strictEqual(tb[0].chg, 100); assert.strictEqual(mem[0].did, "Lemme! Help You!");
  assert(notes(s, /Ult \(antes dos gastos do turno\) · Energia 160 → 5/).length === 1);
  assert.strictEqual(s.ults.length, 1); const ul = s.ults[0]; near(ul.av, 46.67, "AV da Ult"); assert.strictEqual(ul.slot, 0); assert.strictEqual(ul.name, "TB"); assert.deepStrictEqual({ ...ul.host }, { k: 0, i: 0, n: 1, x: false, who: "TB" }); assert(/antes dos gastos/.test(ul.when), "sim.ults guarda quando a Ult saiu");
  assert(notes(s, /Archer: ataque extra \+1 SP/).length >= 1, "ataque do Mem ativa o ataque extra do Archer");
  assert.strictEqual(tb[1].enh, true); assert.strictEqual(tb[1].enhName, "Básico aprimorado"); assert.strictEqual(tb[1].epic, 0); assert.strictEqual(tb[1].sp, 3);   // Básico aprimorado: +1 SP, gasta o Epic
  assert(notes(s, /Together, We Script Tomorrow! — ataque conjunto com Mem \(Epic 0\/2\)/).length === 1);
  assert.strictEqual(mem[1].chg, undefined);   // derrotado: sem Charge
  assert(notes(s, /Mem desaparece \(derrotado\) · Desbravador da Recordação avança 25%/).length === 1);
  assert.strictEqual(acts(s).filter((e) => e.who === "Mem" && e.av > 123.7 && e.av < 240).length, 0, "dormente enquanto some: nenhuma ação do Mem entre a saída e a nova invocação");
  assert.strictEqual(tb[2].chg, 50, "re-invocação: 50% (o bônus da 1ª vez não repete)");
  assert.strictEqual(s.units.find((u) => u.name === "Mem").dormant, false);
  // buff de Apoio fica com o Archer depois de o Mem sair e expira no 3º turno dele
  assert(notes(s, /Mem's Support em Archer · expirou/).length === 1);
}
{
  // C) Sem alvo escolhido: avisa e não avança ninguém; o alvo pode ser o próprio Mem (sem avanço)
  const base = { units: [TB(), DPS, BOSS], base: 200, labels: { "0:1": "S", "0:2": "B", "0:3": "B" }, kits: [tbKit()] };
  let s = run({ ...base }); assert(notes(s, /Lemme! Help You! sem alvo/).length === 1); assert(!acts(s, "DPS").some((e) => e.av === 180));
  s = run({ ...base, memoTarget: { 0: 20 } }); assert(notes(s, /em Mem \(nele mesmo: sem avanço\)/).length === 1); assert(!acts(s, "DPS").some((e) => e.av === 180));
  s = run({ ...base, memoTarget: { 0: 3 } }); assert(notes(s, /Lemme! Help You! sem alvo/).length === 1, "alvo que não existe = sem alvo");
}
{
  // C2) Energia cheia não gera Charge; só conta a parte que de fato entra (Skill invoca com 90%; o Básico de 20 de Energia seguinte)
  const chgAt2 = (pct) => acts(run({ units: [TB(), DPS, BOSS], base: 120, labels: { "0:1": "S", "0:2": "B" }, kits: [tbKit()], energy: { startPct: pct, cfg: {} }, memoTarget: { 0: 1 } }), "TB")[1].chg;
  assert.strictEqual(chgAt2(0), 92);     // 30 → 50 de Energia: +20 entram → +2%
  assert.strictEqual(chgAt2(100), 90);   // TB já com 160/160: nada entra → sem Charge
  assert.strictEqual(chgAt2(80), 90);    // 128 + 30 = 158; o Básico só encaixa 2 de 20 → 0,2 de 10 → ainda sem +1%
  assert.strictEqual(chgAt2(70), 91);    // 112 + 30 = 142; o Básico encaixa 18 → +1%
}
{
  // D) Charge só com o Mem em campo e Energia só de quem tem kit: sem Skill/Ult o Mem nunca aparece, e Básicos não acumulam Charge
  const s = run({ units: [TB(), DPS, BOSS], base: 300, labels: { "0:1": "B", "0:2": "B", "0:3": "B" }, kits: [tbKit()], memoTarget: { 0: 1 } });
  assert.strictEqual(acts(s, "Mem").length, 0); assert(acts(s, "TB").every((e) => e.chg === undefined));
  assert.strictEqual(acts(s, "TB")[0].epic, 0);
  // Básico com Epic mas SEM Mem em campo não aprimora
  const s2 = run({ units: [TB(), DPS, BOSS], base: 120, labels: { "0:1": "B" }, ultList: { "0:1": [{ slot: 0, at: 9 }] }, kits: [tbKit()], energy: { startPct: 100, cfg: {} }, memoGone: { 0: 1 } });
  assert(!acts(s2, "TB")[0].enh);
}
{
  // E) o solver e o SPD sobrescrito funcionam com unidades dormentes; o Mem não herda o SPD da TB (130 fixo)
  const inp = { units: [TB(), DPS, BOSS], rules: [], base: 300, names: ["TB", "DPS"], labels: { "0:1": "S" }, kits: [tbKit()], energy: { startPct: 50, cfg: {} }, memoTarget: { 0: 1 } };
  const a = simulate(inp, { spd: { slot: 0, value: 250 } }); near(acts(a, "Mem")[0].av, 10000 * 0.7 / 250 + 10000 / 130, "Mem não herda o SPD da TB");
  const r = solve(inp, 1, { type: "before", k: 2, m: 2, vs: 10 }); assert(r === null || Number.isFinite(r.spd));
  assert.deepStrictEqual(JSON.stringify(simulate(inp).ev), JSON.stringify(simulate(inp).ev), "determinístico");
}

// ── 4) INVARIANTES em cenários aleatórios (TB com e sem Archer/Tribbie, Técnica, Ult, Mem derrotado…) ─────────────────────────────────────
{
  let n = 0, withMem = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = mulberry(seed * 7919), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (l) => l[ri(0, l.length - 1)], chance = (p) => r() < p;
    const units = [{ name: "TB", spd: ri(90, 190), k: 0, i: 0, slot: 0, S: chance(0.2) ? 40 : 0 }], names = ["TB"], kits = [{ slot: 0, kit: resolve("tbr", ri(0, 6), chance(0.5)) }];
    if (chance(0.8)) { units.push({ name: "Archer", spd: ri(90, 170), k: 1, i: 0, slot: 1, S: 0 }); names.push("Archer"); kits.push({ slot: 1, kit: resolve("archer", ri(0, 6), false) }); }
    if (chance(0.6)) { units.push({ name: "Tribbie", spd: ri(90, 170), k: 1, i: 1, slot: units.length, S: 0 }); names.push("Tribbie"); kits.push({ slot: units.length - 1, kit: resolve("tribbie", ri(0, 6), false) }); }
    for (let e = 0; e < ri(1, 3); e++) units.push({ name: "E" + e, spd: ri(70, 160), k: 2, i: e, slot: 10 + e, S: 0 });
    const allies = units.filter((u) => u.k < 2).map((u) => u.slot), labels = {}, ultList = {};
    allies.forEach((s) => { for (let k = 1; k <= 8; k++) { const key = s + ":" + k; if (chance(0.7)) labels[key] = s === 0 ? pick(["B", "S", "B", "S"]) : pick(["B", "S"]); if (chance(0.12)) ultList[key] = [{ slot: pick(allies), at: pick([-1, 0, 9]) }]; } });
    const inp = { units, rules: [], base: pick([200, 350, 500]), names, labels, ultList, kits, energy: { startPct: pick([0, 50, 100]), cfg: {} }, memoTarget: chance(0.8) ? { 0: pick([...allies, 20]) } : {}, memoGone: chance(0.4) ? { 0: ri(1, 4) } : {} };
    const s = simulate(inp); n++;
    const A = s.ev.filter((e) => !e.mark); let prev = -1, firstMemo = null;
    A.forEach((e) => { assert(Number.isFinite(e.av), `seed ${seed}: AV não finito`); assert(e.av + 1e-9 >= prev, `seed ${seed}: AV regrediu ${prev} → ${e.av}`); prev = e.av; });
    s.ev.forEach((e) => { if (e.chg !== undefined) assert(e.chg >= 0 && e.chg <= 100, `seed ${seed}: Charge ${e.chg}`); if (e.epic !== undefined) assert(e.epic >= 0 && e.epic <= 2, `seed ${seed}: Epic ${e.epic}`); });
    const mem = A.filter((e) => e.who === "Mem"); if (mem.length) { withMem++; const t0 = A.find((e) => e.slot === 0 && (e.chg !== undefined || e.epic !== undefined)); assert(mem[0].av + 1e-9 >= 0); mem.forEach((e, j) => assert.strictEqual(e.n, j + 1, `seed ${seed}: n do Mem`)); }
    const gone = (inp.memoGone || {})[0]; if (gone) assert(mem.length <= gone + Math.ceil(inp.base / (10000 / 130)), `seed ${seed}: Mem agiu demais`);
    assert.deepStrictEqual(simulate(inp).ev.length, s.ev.length, `seed ${seed}: não determinístico`);
  }
  assert(withMem > 100, "os cenários precisam exercitar o Mem (veio " + withMem + ")");
}
console.log("ok — invocação no meio da luta (join, dormente, solver) · Desbravador da Recordação: Skill/Ult/Epic/Básico aprimorado/Apoio/Mem derrotado e re-invocado/Técnica/Archer · 300 cenários aleatórios");
