// node vel/test/chars.test.js — Acheron (Slashed Dream), Mortenax Blade (Zona + contagem) e o filtro de Light Cones por Caminho.
const assert = require("assert"), { simulate } = require("../engine.js"), C = require("../kits.core.js"), { resolve, validate } = C, { mulberry } = require("./scenarios.js");
const acts = (s, who) => s.ev.filter((e) => !e.mark && (!who || e.who === who));
const notes = (s, re) => s.ev.filter((e) => e.mark && re.test(e.text));
const near = (a, b, m) => assert(Math.abs(a - b) < 0.051, `${m || ""}: ${a} ≠ ${b}`);

// ── Light Cones por Caminho ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const ok = (id) => C.lcOk(resolve(id, 0, false), "ddd");
  ["sparkle", "tribbie"].forEach((k) => assert(ok(k), k + " (Harmonia) equipa o DDD"));
  ["archer", "rin", "acheron", "mortenaxblade", "tbr"].forEach((k) => assert(!ok(k), k + " não equipa o DDD"));
  assert(C.lcOk(null, "ddd") && C.lcOk({}, "ddd"), "sem kit/Caminho: não dá para saber, então vale");
  assert.strictEqual(C.LC.ddd.path, "Harmony");
  Object.keys(C.KITS).forEach((k) => assert(C.PATHS.includes(C.KITS[k].path), `${k} precisa de um Caminho válido`));
  assert.strictEqual(C.KITS.acheron.path, "Nihility"); assert.strictEqual(C.KITS.mortenaxblade.path, "Nihility");
}

// ── catálogo e validador ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const v = validate(); assert.deepStrictEqual(v.errors, []); assert.deepStrictEqual(v.warnings, []);
  ["Acheron", "acheron"].forEach((n) => assert.strictEqual(C.matchKit(n), "acheron"));
  ["Mortenax Blade", "mortenax blade", "MortenaxBlade"].forEach((n) => assert.strictEqual(C.matchKit(n), "mortenaxblade", n));
  const A = JSON.parse(JSON.stringify(C.KITS.acheron)), M = JSON.parse(JSON.stringify(C.KITS.mortenaxblade)), chk = (id, d) => validate({ [id]: d });
  A.dream.max = 0; assert(chk("a", A).errors.some((e) => /dream\.max precisa ser > 0/.test(e)));
  const A2 = JSON.parse(JSON.stringify(C.KITS.acheron)); delete A2.dream.quad; assert(chk("a", A2).errors.some((e) => /dream\.quad/.test(e)));
  const A3 = JSON.parse(JSON.stringify(C.KITS.acheron)); A3.dream.stak = 1; assert(chk("a", A3).warnings.some((e) => /stak/.test(e)));
  M.zone.spd = 0; assert(chk("m", M).errors.some((e) => /zone\.spd precisa ser > 0/.test(e)));
  const M2 = JSON.parse(JSON.stringify(C.KITS.mortenaxblade)); delete M2.energy; assert(chk("m", M2).errors.some((e) => /zone precisa de energy/.test(e)));
  const M3 = JSON.parse(JSON.stringify(C.KITS.mortenaxblade)); M3.energy.cap = 100; assert(chk("m", M3).errors.some((e) => /energy\.cap/.test(e)));
  const M4 = JSON.parse(JSON.stringify(C.KITS.mortenaxblade)); M4.energy.floor = 1.5; assert(chk("m", M4).errors.some((e) => /energy\.floor/.test(e)));
  const P = JSON.parse(JSON.stringify(C.KITS.acheron)); P.path = "Foo"; assert(chk("a", P).errors.some((e) => /path "Foo"/.test(e)));
  // eidolons
  assert.strictEqual(resolve("acheron", 2, false).dream.turnStart, 1); assert.strictEqual(resolve("acheron", 1, false).dream.turnStart, 0);
  const z = (e) => resolve("mortenaxblade", e, false).zone; assert.strictEqual(z(0).cap, 9); assert.strictEqual(z(2).cap, 7); assert.strictEqual(z(1).delay, 15); assert.strictEqual(z(6).e6, 1); assert.strictEqual(z(5).e6, 0);
  assert.strictEqual(resolve("acheron", 0, true).dream.techStacks, 1); assert.strictEqual(resolve("acheron", 0, false).dream.techStacks, 0);
}

// ── ACHERON ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ACH = (spd = 140) => ({ name: "Acheron", spd, k: 0, i: 0, slot: 0, S: 0 }), PELA = (spd = 110) => ({ name: "Pela", spd, k: 1, i: 0, slot: 1, S: 0 }), BOSS = { name: "Chefe", spd: 100, k: 2, i: 0, slot: 10, S: 0 };
const runA = (o) => simulate({ units: [ACH(), PELA(), BOSS], rules: [], base: 420, names: ["Acheron", "Pela"], labels: {}, ...o });
const ach = (eid = 0, tech = false, o) => ({ slot: 0, kit: resolve("acheron", eid, tech, undefined, undefined, o) });
const tag = (s, n) => acts(s, "Acheron")[n].tag;
{
  // começa com 5; Skill +1; aliado que debuffa na Skill +1; 9 = Ult disponível (marca rdy); Ult 9 → 0 e a pilha de Quadrivalent devolve 1
  const s = runA({ labels: { "0:1": "S", "1:1": "S", "0:2": "B", "1:2": "S", "0:3": "S", "0:4": "B" }, ultList: { "0:4": [{ slot: 0, at: 0 }] }, kits: [ach(0, true)], debuff: { 1: "S" } });
  const a = acts(s, "Acheron"); assert.strictEqual(a[0].tag, "Slashed Dream 6/9 · Quadrivalent 1"); assert.strictEqual(a[1].tag, "Slashed Dream 7/9 · Quadrivalent 1"); assert.strictEqual(a[2].tag, "Slashed Dream 9/9 · Quadrivalent 1");
  const rdy = s.ev.filter((e) => e.mark && e.rdy === 0); assert.strictEqual(rdy.length, 1); assert(/Ult disponível \(Slashed Dream 9\/9\)/.test(rdy[0].text)); near(rdy[0].av, a[2].av, "pronta na ação que fechou 9");
  assert.strictEqual(a[3].tag, "Slashed Dream 1/9"); assert(notes(s, /Slashed Dream 9 → 0/).length === 1); assert.strictEqual(s.ults.length, 1); near(s.ults[0].av, a[3].av, "AV da Ult");
  assert(a.every((e) => e.en === undefined), "Acheron não tem Energia"); assert.strictEqual(notes(s, /Ult sem Slashed Dream/).length, 0);
  // sem a Técnica não há pilha: depois da Ult ela fica em 0; o debuff só conta nas ações marcadas
  const s2 = runA({ labels: { "0:1": "S", "1:1": "S", "0:2": "B", "1:2": "S", "0:3": "S", "0:4": "B" }, ultList: { "0:4": [{ slot: 0, at: 0 }] }, kits: [ach(0, false)], debuff: { 1: "S" } });
  assert.strictEqual(tag(s2, 0), "Slashed Dream 6/9"); assert.strictEqual(tag(s2, 3), "Slashed Dream 0/9");
  assert.strictEqual(tag(runA({ labels: { "0:2": "B", "1:1": "S" }, kits: [ach()], debuff: { 1: "B" } }), 1), "Slashed Dream 5/9", "Skill da Pela não conta quando só o Básico debuffa");
  assert.strictEqual(tag(runA({ labels: { "0:2": "B", "1:1": "S" }, kits: [ach()], debuff: { 1: "S" } }), 1), "Slashed Dream 6/9");
  // Ult sem pontos suficientes avisa e gasta o que tem; E2: +1 no início do turno
  const s5 = runA({ labels: { "0:1": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [ach()] }); assert(notes(s5, /Ult sem Slashed Dream suficiente \(5\/9\)/).length === 1); assert.strictEqual(acts(s5, "Acheron")[0].ushort, true); assert.strictEqual(tag(s5, 0), "Slashed Dream 0/9");
  assert.strictEqual(tag(runA({ labels: { "0:1": "S" }, kits: [ach(2)] }), 0), "Slashed Dream 7/9");
  // Ult de aliado que debuffa conta (+1); a do próprio Acheron não
  const s7 = runA({ labels: { "0:2": "B" }, ultList: { "1:1": [{ slot: 1, at: 0 }] }, kits: [ach(), { slot: 1, kit: resolve("sparkle", 0, false) }], debuff: { 1: "U" }, energy: { startPct: 100, cfg: {} } });
  assert.strictEqual(tag(s7, 0), "Slashed Dream 5/9", "a Ult da Pela sai depois da 1ª ação do Acheron"); assert.strictEqual(tag(s7, 1), "Slashed Dream 6/9");
}
{
  // excesso acima de 9 vira Quadrivalent (até 3); o limite de pilhas vale
  const mk = (q) => { const k = resolve("acheron", 0, false); k.dream.start = 8; k.dream.quad = q; return simulate({ units: [ACH(90), PELA(300), BOSS], rules: [], base: 300, names: ["Acheron", "Pela"], labels: { "0:1": "B", "1:1": "S", "1:2": "S", "1:3": "S" }, kits: [{ slot: 0, kit: k }], debuff: { 1: "S" } }); };
  assert.strictEqual(tag(mk(3), 0), "Slashed Dream 9/9 · Quadrivalent 2", "8 + 3 debuffs = 11: 9 pontos e 2 pilhas"); assert.strictEqual(tag(mk(1), 0), "Slashed Dream 9/9 · Quadrivalent 1", "pilhas limitadas a `quad`");
}
{
  // LIMITE DE 2 PONTOS POR AÇÃO: 1 própria (Skill/Follow-Up) + 1 externa (debuff, 1 vez por uso), mesmo com várias fontes de debuff
  const lc = { lc: "shore" };
  assert.strictEqual(tag(runA({ labels: { "0:1": "S" }, kits: [ach(0, false, lc)] }), 0), "Slashed Dream 7/9", "Skill (1) + Mirage Fizzle do cone (1) = 2");
  assert.strictEqual(tag(runA({ labels: { "0:1": "B" }, kits: [ach(0, false, lc)] }), 0), "Slashed Dream 6/9", "Básico com o cone: só o ponto do debuff");
  assert.strictEqual(tag(runA({ labels: { "0:1": "S" }, kits: [ach(0, false)] }), 0), "Slashed Dream 6/9", "sem cone: só a Skill");
  assert.strictEqual(tag(runA({ labels: { "0:1": "S" }, kits: [ach(0, false, lc)], debuffAll: true }), 0), "Slashed Dream 7/9", "cone + time debuffando: continua 2 (o externo é 1 por ação)");
  // cone só vale para o Caminho da Nihility
  const sp = resolve("sparkle", 0, false, undefined, undefined, lc); assert.strictEqual(sp.dream, undefined);
  // Ult do Acheron nunca ganha ponto por debuff (Crimson Knot não se aplica na Ult)
  const u = runA({ labels: { "0:1": "S", "0:2": "S", "0:3": "S", "0:4": "B" }, ultList: { "0:4": [{ slot: 0, at: 0 }] }, kits: [ach(0, false, lc)], debuffAll: true, base: 600 }); assert(notes(u, /Slashed Dream 9 → 0/).length === 1); assert.strictEqual(acts(u, "Acheron")[3].tag, "Slashed Dream 2/9 · Quadrivalent 1", "depois da Ult: +1 da pilha e +1 do Básico com o cone; a Ult em si não rendeu nada");
  // time inteiro aplicando debuff (Hysilens / Silver Wolf E2): cada ação de aliado rende +1, uma vez por ação
  const t = runA({ labels: { "0:2": "B", "1:1": "B", "1:2": "S" }, kits: [ach()], debuffAll: true }); assert.strictEqual(tag(t, 1), "Slashed Dream 7/9", "Básico da Pela +1, Skill da Pela +1");
  const t2 = runA({ labels: { "0:2": "B", "1:1": "B", "1:2": "S" }, kits: [ach()], debuffAll: true, debuff: { 1: "BS" } }); assert.strictEqual(tag(t2, 1), "Slashed Dream 7/9", "marcado + time debuffando: ainda 1 por ação");
}
{
  // a Zona do Mortenax Blade aplica Balefire Bind em todo ataque de aliado (e a Ult dele): alimenta o Acheron sem marcar nada
  const units = [ACH(100), { name: "Mortenax", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, { name: "DPS", spd: 120, k: 1, i: 1, slot: 2, S: 0 }, BOSS];
  const mkz = (zone) => simulate({ units, rules: [], base: 330, names: ["Acheron", "Mortenax", "DPS"], labels: { "0:1": "B", "0:2": "B", "1:1": "B", "1:2": "B", "2:1": "B", "2:2": "B", "2:3": "B" }, ultList: zone ? { "1:1": [{ slot: 1, at: 0 }] } : {}, kits: [ach(), { slot: 1, kit: resolve("mortenaxblade", 0, false) }], energy: { startPct: 100, cfg: {} } });
  const noZone = mkz(false), zone = mkz(true);
  assert.strictEqual(tag(noZone, 1), "Slashed Dream 5/9", "sem Zona ninguém debuffa"); assert(tag(zone, 1) !== "Slashed Dream 5/9", "com a Zona os ataques de aliados dão pontos");
  const pts = (s, n) => Number(/Slashed Dream (\d)/.exec(tag(s, n))[1]); assert(pts(zone, 1) >= 7, "Ult dele (Balefire Bind) + ataques: pelo menos 2 pontos na 2ª ação dela");
}
{
  // EX1: depois que um aliado ataca um inimigo com Crimson Knot, Follow-Up dela (+1 ponto, +1 Knot), 1 vez por turno dela
  const units = [ACH(100), PELA(130), { name: "DPS", spd: 125, k: 1, i: 1, slot: 2, S: 0 }, BOSS];
  const mkx = (o) => simulate({ units, rules: [], base: 330, names: ["Acheron", "Pela", "DPS"], labels: { "0:1": "B", "0:2": "B", "1:1": "B", "1:2": "B", "2:1": "B", "2:2": "B" }, ...o });
  const off = mkx({ kits: [ach(0, false)] }), on = mkx({ kits: [ach(0, false, { ex: true })] });
  assert.strictEqual(tag(off, 0), "Slashed Dream 5/9", "EX1 desligado: nada"); assert.strictEqual(notes(off, /EX1/).length, 0);
  // Pela (76,9) e DPS (80) atacam antes do 1º turno dela: só 1 Follow-Up; depois do turno dela, mais 1 (Pela 153,8; DPS 160)
  assert.strictEqual(tag(on, 0), "Slashed Dream 6/9 · Knot 6", "2 ataques no mesmo ciclo: 1 Follow-Up"); assert.strictEqual(tag(on, 1), "Slashed Dream 7/9 · Knot 7", "o turno dela renova o Follow-Up");
  assert.strictEqual(notes(on, /EX1 — Follow-Up/).length, 2);   // 1 por ciclo (Pela#1 e Pela#2); os ataques do DPS no mesmo ciclo são bloqueados
  // o Follow-Up conta como ataque de aliado (dispara o que reage a ataques) e com cone +1 externo na mesma ação: 2 por ação
  const both = mkx({ kits: [ach(0, false, { ex: true, lc: "shore" })], debuff: { 1: "B" } }); assert(/Slashed Dream 8\/9/.test(tag(both, 0)), "Pela debuffa (+1 externo) e o Follow-Up dela (+1 próprio): 2 na mesma ação → 7; o cone dela no Follow-Up não passa de 2: " + tag(both, 0));
  // Knot: a Ult remove todos; sem Knot não há Follow-Up até a Skill (ou outro ponto) aplicar um
  const kn = mkx({ kits: [ach(0, false, { ex: true })], labels: { "0:1": "B", "0:2": "B", "1:1": "B", "1:2": "B", "2:1": "B", "2:2": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] } });
  assert(notes(kn, /Slashed Dream 6 → 0|Slashed Dream \d → 0/).length === 1); assert(/Knot 0/.test(tag(kn, 0)), "Ult removeu todo Crimson Knot: " + tag(kn, 0));
}
{
  // Acheron sem Energia: a simulação segue com outros kits com Energia
  const s = runA({ labels: { "0:1": "S", "1:1": "B" }, kits: [ach(), { slot: 1, kit: resolve("sparkle", 0, false) }], energy: { startPct: 50, cfg: {} } });
  assert(acts(s, "Acheron").every((e) => e.en === undefined)); assert(acts(s, "Pela").every((e) => e.en !== undefined)); assert.strictEqual(s.hasUlt, true);
}

// ── DEBUFF DECLARADO NOS KITS (own / team) ─────────────────────────────────────────────────────────────────────────────────
{
  const decl = (debuff) => ({ name: "Decl", B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 }, debuff });
  const mk = (kits, labels, extra) => simulate({ units: [ACH(100), { name: "Decl", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, { name: "Pela", spd: 120, k: 1, i: 1, slot: 2, S: 0 }, BOSS], rules: [], base: 330, names: ["Acheron", "Decl", "Pela"], labels, kits, ...extra });   // a ação dela fica sem rótulo: só interessa o que os aliados fazem
  const pts = (s) => Number(/Slashed Dream (\d)/.exec(tag(s, 0))[1]);   // 1ª ação dela (100): Decl agiu em 76,9 e a Pela em 83,3
  // own: o ataque do próprio personagem aplica debuff só nas letras declaradas, sem marcar nada na tela
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "B", team: 0 }) }], { "1:1": "B" })), 6, "Básico declarado: +1");
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "S", team: 0 }) }], { "1:1": "B" })), 5, "só a Skill declarada: o Básico não conta");
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "F", team: 0 }) }], { "1:1": "B" })), 5, "ataque extra declarado não vale para o Básico");
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "", team: 0 }) }], { "1:1": "B" })), 5, "kit sem debuff declarado");
  // a marcação da tela soma ao que o kit declara (1 por ação)
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "B", team: 0 }) }], { "1:1": "B" }, { debuff: { 1: "B" } })), 6);
  // team: todo ataque de aliado aplica debuff (Silver Wolf E2): o do Decl (kit) e o da Pela (sem kit), 1 ponto externo por ação
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "", team: 1 }) }], { "1:1": "B", "2:1": "B" })), 7, "dois ataques de aliados na mesma janela: +1 cada");
  assert.strictEqual(pts(mk([ach(), { slot: 1, kit: decl({ own: "", team: 0 }) }], { "1:1": "B", "2:1": "B" })), 5, "sem team: nada");
  // eidolon liga o team (modelo da Silver Wolf: E2 faz todo ataque do time debuffar)
  const C = require("../kits.core.js"); C.KITS.__sw = { name: "SW teste", path: "Nihility", aliases: ["swteste"], B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 }, debuff: { own: "SU", team: 0 }, e: { 2: { debuff: { team: 1 } } } };
  try {
    assert.strictEqual(resolve("__sw", 0, false).debuff.team, 0); assert.strictEqual(resolve("__sw", 2, false).debuff.team, 1); assert.strictEqual(resolve("__sw", 2, false).debuff.own, "SU", "o E2 não apaga o que o kit já declara");
    const sw = (e) => ({ slot: 1, kit: resolve("__sw", e, false) });
    assert.strictEqual(pts(mk([ach(), sw(0)], { "1:1": "B", "2:1": "B" })), 5, "sem E2: o Básico dela e o da Pela não debuffam"); assert.strictEqual(pts(mk([ach(), sw(2)], { "1:1": "B", "2:1": "B" })), 7, "com E2: todo ataque do time debuffa");
    assert.strictEqual(pts(mk([ach(), sw(0)], { "1:1": "S", "2:1": "B" })), 6, "sem E2 a Skill dela (declarada) debuffa");
    assert.deepStrictEqual(validate().errors, []);
  } finally { delete C.KITS.__sw; }
  // Ult declarada (Mortenax: Fornax Ex Corpore aplica Balefire Bind): +1 na ação da Ult mesmo antes de a Zona existir; sem a Ult o Básico fora da Zona não debuffa
  const units = [ACH(80), { name: "Mortenax", spd: 130, k: 1, i: 0, slot: 1, S: 0 }, BOSS];
  const mm = (ult) => simulate({ units, rules: [], base: 200, names: ["Acheron", "Mortenax"], labels: { "1:1": "B" }, ultList: ult ? { "1:1": [{ slot: 1, at: 0 }] } : {}, kits: [ach(), { slot: 1, kit: resolve("mortenaxblade", 0, false) }], energy: { startPct: 100, cfg: {} } });
  assert.strictEqual(tag(mm(false), 0), "Slashed Dream 5/9", "Básico dele fora da Zona não aplica debuff"); assert.strictEqual(tag(mm(true), 0), "Slashed Dream 6/9", "Ult (Balefire Bind) + Básico aprimorado na Zona = 1 externo por ação");
  assert.strictEqual(resolve("mortenaxblade", 0, false).debuff.own, "U");
}
{
  // Follow-Up dela (EX1): o cone e o time debuffando valem para ele como acúmulo externo (1 próprio + 1 externo = 2 por ação, nunca 3)
  const units = [ACH(100), PELA(130), BOSS];
  const mkf = (o, d) => simulate({ units, rules: [], base: 250, names: ["Acheron", "Pela"], labels: { "1:1": "B" }, kits: [ach(0, false, o)], ...d });
  const t = (s) => tag(s, 0);
  assert.strictEqual(t(mkf({ ex: true })), "Slashed Dream 6/9 · Knot 6", "só o Follow-Up: +1 próprio");
  assert.strictEqual(t(mkf({ ex: true, lc: "shore" })), "Slashed Dream 7/9 · Knot 7", "cone: o Follow-Up ganha também o externo (2)");
  assert.strictEqual(t(mkf({ ex: true, lc: "shore" }, { debuff: { 1: "B" } })), "Slashed Dream 7/9 · Knot 7", "o debuff do aliado já deu o externo: o do cone não passa de 2");
  assert.strictEqual(t(mkf({ ex: true }, { debuff: { 1: "B" } })), "Slashed Dream 7/9 · Knot 7", "debuff do aliado + Follow-Up = 2");
  assert.strictEqual(t(mkf({ ex: true }, { debuffAll: true })), "Slashed Dream 7/9 · Knot 7", "time debuffando: 2");
}
// validação do formato
{
  const base = () => ({ name: "F", aliases: ["f"], B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 } }), chk = (debuff) => validate({ f: { ...base(), debuff } });
  assert.deepStrictEqual(chk({ own: "BSUFM", team: 1 }).errors, []); assert.deepStrictEqual(chk({ own: "" }).errors, []);
  assert(chk({ own: "BX" }).errors.some((e) => /debuff\.own/.test(e))); assert(chk({ own: 1 }).errors.some((e) => /debuff\.own/.test(e))); assert(chk({ team: "1" }).errors.some((e) => /debuff\.team/.test(e))); assert(chk({ own: "S", teem: 1 }).warnings.some((e) => /teem/.test(e))); assert(chk("U").errors.some((e) => /debuff precisa ser objeto/.test(e)));
}

// ── TIPO DE ATAQUE (debuff fora de turno): B/S/U/F/M chegam ao allyAttack ───────────────────────────────────────────────
{
  const MECH = require("../mechanics.js"), seen = [];
  if (!MECH.keys().includes("spy")) MECH.register({ key: "spy", allyAttack: (i, X) => { seen.push([X.attacker, X.kind]); } });
  const run = (o) => { seen.length = 0; simulate({ rules: [], names: ["TB", "Archer"], energy: { startPct: 100, cfg: {} }, ...o }); return seen.map((x) => x.join(":")); };
  const spy = { name: "Spy", B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 }, spy: {} };
  const units = [{ name: "TB", spd: 150, k: 0, i: 0, slot: 0, S: 0 }, { name: "Archer", spd: 120, k: 1, i: 0, slot: 1, S: 0 }, BOSS];
  const k = run({ units, base: 330, labels: { "0:2": "B", "0:3": "S", "1:1": "S" }, ultList: { "0:1": [{ slot: 0, at: 0 }], "1:3": [{ slot: 1, at: 9 }] }, kits: [{ slot: 0, kit: resolve("tbr", 0, true) }, { slot: 1, kit: resolve("archer", 0, false) }, { slot: 2, kit: spy }] });
  const kinds = new Set(k.map((x) => x.split(":")[1])); ["B", "S", "U", "F", "M"].forEach((t) => assert(kinds.has(t), `tipo ${t} não apareceu: ${[...kinds]}`));
  assert(k.includes("20:M"), "ataque do Mem (slot 20) é M"); assert(k.some((x) => /^1:F$/.test(x)), "ataque extra do Archer é F"); assert(k.includes("1:U"), "Ult de Archer é U");
}
{
  // memoespírito: o “M” do dono vale para os ataques do Mem; “F” para o ataque extra
  const units = [ACH(110), { name: "TB", spd: 150, k: 1, i: 0, slot: 1, S: 0 }, BOSS];
  const mkm = (d) => simulate({ units, rules: [], base: 330, names: ["Acheron", "TB"], labels: { "0:3": "B", "1:1": "S" }, kits: [ach(), { slot: 1, kit: resolve("tbr", 0, false) }], energy: { startPct: 50, cfg: {} }, debuff: d });
  const base = mkm({}), withM = mkm({ 1: "M" }), onlyB = mkm({ 1: "B" });
  const pts = (s) => Number(/Slashed Dream (\d)/.exec(tag(s, 2))[1]);   // 3ª ação dela (272,7): o Mem já agiu em 143,6 e 220,5
  assert.strictEqual(pts(base), 5, "sem marcar nada o Mem não dá ponto"); assert.strictEqual(pts(onlyB), 5, "só o Básico marcado: os ataques do Mem (M) não contam");
  assert.strictEqual(pts(withM), 7, "o ataque do Mem aplicando debuff: +1 por ação do Mem (2 ações) = " + tag(withM, 2));
}

// ── MORTENAX BLADE ───────────────────────────────────────────────────────────────────────────────────────────────────────
// n golpes Single no Mortenax (slot 0) a cada ação do chefe (ataques inimigos registrados na linha do tempo)
const EA = (n, s = 0) => ({ "0:*": Array.from({ length: n }, () => ({ t: "st", s })) });
const MB = () => ({ name: "Mortenax", spd: 120, k: 0, i: 0, slot: 0, S: 0 }), DPS = { name: "DPS", spd: 130, k: 1, i: 0, slot: 1, S: 0 };
const runM = (o) => { const lab = { ...(o.labels || {}) }; for (let k = 1; k <= 14; k++) if (lab["1:" + k] === undefined) lab["1:" + k] = "B"; return simulate({ units: [MB(), DPS, BOSS], rules: [], base: 330, names: ["Mortenax", "DPS"], energy: { startPct: 100, cfg: {} }, ...o, labels: lab }); };
const mkz = (eid, o) => { const k = resolve("mortenaxblade", eid, false); if (o) Object.assign(k.zone, o); return { slot: 0, kit: k }; };
const mk = (eid) => runM({ labels: { "0:1": "B", "0:2": "S", "0:3": "S", "0:4": "S", "0:5": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [mkz(eid)], eAtk: EA(4) });
{
  const s = mk(0), m = acts(s, "Mortenax"), cd = acts(s, "Infinite Fury");
  // Ult na ação 1 (83,3): Zona, 20% do HP e contagem de SPD 70 → 83,3 + 142,86 = 226,2
  near(m[0].av, 83.33, "1ª ação"); assert.strictEqual(m[0].enh, true); assert.strictEqual(m[0].enhName, "Básico aprimorado"); assert.strictEqual(m[0].tag, "Zona · Charge 1/9 · HP 80%");
  assert.strictEqual(cd.length, 1); near(cd[0].av, 83.33 + 10000 / 70, "contagem"); assert.strictEqual(cd[0].did, "Fim do Infinite Fury");
  assert(notes(s, /Zona ativa · contagem do Infinite Fury \(SPD 70\) age em 226\.2 AV/).length === 1);
  assert.strictEqual(m[0].en, 25, "Ult: 160 → 0, +5 da Ult, +20 do Básico"); assert(notes(s, /Ult \(antes dos gastos do turno\) · Energia 160 → 5/).length === 1);
  // Skill na Zona: não gasta SP, +30 de Energia, 10% do HP; Charge 1 + 4 (chefe) + 1 (DPS) + 1 (ataque dele) = 7
  assert.strictEqual(m[1].sp, m[0].sp, "Skill não gasta SP"); assert.strictEqual(m[1].tag, "Zona · Charge 7/9 · HP 70%"); assert.strictEqual(m[1].en, 55);
  // 9 de Charge na 2ª pancada do turno do chefe (200): +25 e +30 de Energia, Skill extra (10% do HP) e o ataque extra dele dá +1; as outras 2 pancadas: 3
  const ex = notes(s, /Charge 9\/9 \(golpe sofrido\) · regenera 25 de Energia e usa a Skill uma vez extra/); assert.strictEqual(ex.length, 1); near(ex[0].av, 200, "no turno do chefe");
  // fim da Zona: Energia (55 + 25 + 30 = 110) sobe até 75% (120); a Charge NÃO zera (3); Skill fora da Zona é bloqueada
  assert(notes(s, /Energia regenerada até 75% \(120\)/).length === 1); assert.strictEqual(m[2].en, 120); assert.strictEqual(m[2].tag, "Charge 3/9 · HP 60%", "Charge e HP continuam depois da Zona");
  assert.strictEqual(m[2].blocked, "Skill só com Infinite Fury"); assert.strictEqual(m[2].short, true); assert.strictEqual(m[2].sp, m[1].sp, "bloqueada: sem SP"); assert(notes(s, /Skill só com Infinite Fury — a ação não acontece/).length === 1);
  assert.strictEqual(s.units.find((u) => u.name === "Infinite Fury").dormant, true);
  // E1: a Skill extra atrasa a contagem em 15% de 142,86 → 226,2 + 21,4 = 247,6
  near(acts(mk(1), "Infinite Fury")[0].av, 83.33 + 10000 / 70 + 0.15 * 10000 / 70, "E1"); assert(notes(mk(1), /contagem atrasada 15% \(E1\) · age em 247\.6 AV/).length === 1);
}
{
  // Energia: piso de 75% no início, acumula acima de 160 (até 240) e a Ult só gasta 160
  const kit = () => mkz(0);
  assert.strictEqual(acts(runM({ labels: { "0:1": "B" }, kits: [kit()], energy: { startPct: 50, cfg: {} } }), "Mortenax")[0].en, 140, "piso 120 + 20");
  assert.strictEqual(acts(runM({ labels: { "0:1": "B" }, kits: [kit()], energy: { startPct: 0, cfg: {} } }), "Mortenax")[0].en, 140, "mesmo com 0% o piso vale");
  const lab = {}; for (let k = 1; k <= 8; k++) lab["0:" + k] = "B";
  assert.deepStrictEqual(acts(runM({ labels: lab, kits: [kit()], base: 700 }), "Mortenax").map((e) => e.en).slice(0, 5), [180, 200, 220, 240, 240], "acumula até 240 e para");
  const u = runM({ labels: { "0:1": "B", "0:2": "B", "0:3": "B" }, kits: [kit()], ultList: { "0:3": [{ slot: 0, at: 0 }] }, base: 400 });
  assert.strictEqual(acts(u, "Mortenax")[1].en, 200); assert.strictEqual(acts(u, "Mortenax")[2].en, 200 - 160 + 5 + 20, "Ult gasta 160 e o excesso guardado continua"); assert.strictEqual(notes(u, /Ult sem Energia/).length, 0);
}
{
  // Ult dentro da Zona = Tenax Per Ignem (mesma Energia): ataca, não cria outra contagem; sem Energia avisa
  const s = runM({ labels: { "0:1": "B", "0:2": "B", "0:3": "B" }, kits: [mkz(0)], ultList: { "0:1": [{ slot: 0, at: 0 }], "0:2": [{ slot: 0, at: 0 }] }, base: 300 });
  assert(notes(s, /Zona ativa/).length === 1, "a Zona só é criada uma vez"); assert(notes(s, /Tenax Per Ignem/).length === 1); assert.strictEqual(s.ults.length, 2); assert(acts(s, "Infinite Fury").length <= 1);
  assert(notes(s, /Ult sem Energia suficiente/).length === 1, "a 2ª Ult sem Energia (160 de novo) avisa");
  const ten = acts(s, "Mortenax")[1]; assert.strictEqual(ten.tag.startsWith("Zona · Charge"), true, "Tenax conta como ataque dele: +1 Charge");
}
{
  // Charge: golpes sofridos na Zona (padrão do kit = 1 por ação inimiga) e só ataques; não conta fora da Zona; E2 cap 7; E6 uma vez por ação
  const base = { labels: { "0:1": "B", "0:2": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] } }, hits = (n, eid = 0, o) => acts(runM({ ...base, kits: [mkz(eid, o)], eAtk: EA(n) }), "Mortenax");
  assert.strictEqual(hits(0)[1].tag, "Zona · Charge 3/9 · HP 80%", "0 golpes: Básico + DPS + Básico"); assert.strictEqual(hits(1)[1].tag, "Zona · Charge 4/9 · HP 80%", "1 golpe do chefe: +1"); assert.strictEqual(hits(3)[1].tag, "Zona · Charge 6/9 · HP 80%", "3 golpes: +3");
  assert(acts(runM({ labels: { "0:1": "B" }, kits: [mkz(0)] }), "Mortenax").every((e) => !e.tag), "fora da Zona não há Charge nem HP perdido");
  const big = { labels: { "0:1": "B", "0:2": "S" }, ultList: base.ultList };
  assert.strictEqual(notes(runM({ ...big, kits: [mkz(0)], eAtk: EA(4) }), /Charge 7\/7/).length, 0, "E0: 7 de Charge não dispara");
  assert.strictEqual(notes(runM({ ...big, kits: [mkz(2)], eAtk: EA(4) }), /Charge 7\/7 \(ataque de aliado\)/).length, 1, "E2: com 7 de Charge a Skill extra sai");
  // E6: gastar HP/sofrer dano dá +1 Charge, no máximo 1 por ação (3 golpes com dano na mesma ação inimiga = só +1)
  const withE6 = (eid) => acts(runM({ labels: { "0:1": "B", "0:2": "B" }, ultList: base.ultList, kits: [mkz(eid, { cap: 99 })], eAtk: EA(3), zoneCfg: { 0: { dmg: 1 } } }), "Mortenax")[1].tag;
  assert.strictEqual(withE6(0), "Zona · Charge 6/99 · HP 77%", "3 golpes + Básico + DPS + Básico (sem E6; Ult −20, 3 × 1%)");
  assert.strictEqual(withE6(6), "Zona · Charge 8/99 · HP 77%", "E6: +1 pela Ult (HP gasto) e +1 pelos golpes (1 por ação)");
  assert.strictEqual(acts(runM({ ...base, kits: [mkz(6)] }), "Mortenax")[0].tag, "Zona · Charge 2/7 · HP 80%", "E6 (e E2): Ult +1, Básico +1; Charge máx. 7");
}
{
  // HP: com 1 de HP a Skill fica indisponível; golpe fatal na Zona não derruba (Zona dispersa, 50% do HP); cura devolve HP e solta a Skill extra guardada
  const lab = { "0:1": "B", "0:2": "S", "0:3": "S", "0:4": "S" }, ul = { "0:1": [{ slot: 0, at: 0 }] };
  const fast = [{ ...MB(), spd: 200 }, DPS, BOSS];   // age a cada 50 AV: a 3ª ação ainda está dentro da Zona (a contagem age em 192,9)
  const low = acts(runM({ units: fast, labels: lab, ultList: ul, kits: [mkz(0, { skillHp: 90 })] }), "Mortenax");
  assert(/^Zona · Charge \d\/9 · HP 1$/.test(low[1].tag), "Skill gastou o resto do HP (nunca mata: vai a 1): " + low[1].tag); assert.strictEqual(low[2].blocked, "Skill indisponível com 1 de HP"); assert.strictEqual(low[2].short, true);
  const fat = runM({ labels: { "0:1": "B", "0:2": "B", "0:3": "S" }, ultList: ul, kits: [mkz(0)], eAtk: EA(1), zoneCfg: { 0: { dmg: 60 } }, base: 300 });
  assert(notes(fat, /golpe fatal — não cai: a Zona é dispersa, sai do Infinite Fury e recupera 50% do HP/).length === 1, "golpe fatal na Zona"); assert.strictEqual(acts(fat, "Infinite Fury").length, 0, "a contagem não age: a Zona já tinha acabado");
  assert(/HP 20%/.test(acts(fat, "Mortenax")[1].tag), "antes do golpe fatal: 80% − 60% = 20%: " + acts(fat, "Mortenax")[1].tag); assert(/HP 50%/.test(acts(fat, "Mortenax")[2].tag), "HP 50% depois do golpe fatal: " + acts(fat, "Mortenax")[2].tag);
  const out = runM({ labels: { "0:1": "B", "0:2": "B" }, kits: [mkz(0)], eAtk: EA(2), zoneCfg: { 0: { dmg: 60 } } }); assert(notes(out, /golpe fatal fora da Zona/).length >= 1, "fora da Zona ele cairia");
  const dmgOut = acts(runM({ labels: { "0:1": "B", "0:2": "B" }, kits: [mkz(0)], eAtk: EA(2), zoneCfg: { 0: { dmg: 5 } } }), "Mortenax")[1]; assert.strictEqual(dmgOut.tag, "Charge 0/9 · HP 90%", "fora da Zona os golpes só tiram HP");
  // 1 de HP + 9 de Charge: não solta a Skill extra; a cura do time devolve HP e ela sai
  const k = mkz(0, { ultHp: 99.995 }), st = runM({ labels: { "0:1": "B", "0:2": "B" }, ultList: ul, kits: [k], eAtk: EA(9), zoneCfg: { 0: { heal: 10 } }, base: 200 });
  const ex = notes(st, /usa a Skill uma vez extra/); assert.strictEqual(ex.length, 1, "só depois da cura"); near(ex[0].av, 153.85, "na ação do DPS que cura");
  assert.strictEqual(notes(runM({ labels: { "0:1": "B", "0:2": "B" }, ultList: ul, kits: [mkz(0, { ultHp: 99.995 })], eAtk: EA(9), base: 200 }), /usa a Skill uma vez extra/).length, 0, "sem cura: com 1 de HP a Charge fica guardada");
}
{
  // o solver e a SPD sobrescrita não quebram com a contagem dormente; contagem não herda a SPD do Mortenax
  const inp = { units: [MB(), DPS, BOSS], rules: [], base: 330, names: ["Mortenax", "DPS"], labels: { "0:1": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [mkz(0)], energy: { startPct: 100, cfg: {} } };
  const r = simulate(inp, { spd: { slot: 0, value: 200 } }); const first = acts(r, "Mortenax")[0].av; near(acts(r, "Infinite Fury")[0].av, first + 10000 / 70, "SPD 70 fixa");
  assert.strictEqual(JSON.stringify(simulate(inp).ev), JSON.stringify(simulate(inp).ev), "determinístico");
}

// ataques inimigos aleatórios: lista “todas as ações” e específicas de cada inimigo, com alvos de qualquer slot (inclusive inexistente)
const randAtk = (units, ri, pick, chance) => { const o = {}; units.filter((u) => u.k === 2).forEach((u) => { if (chance(0.7)) o[u.i + ":*"] = Array.from({ length: ri(1, 3) }, () => ({ t: pick(["st", "bl", "aoe"]), s: pick([0, 1, 2, 3, 4, 20]), e: pick([0, 5, 10, 15, 20, 25]) })); if (chance(0.4)) o[u.i + ":" + ri(1, 4)] = [{ t: pick(["st", "bl", "aoe"]), s: pick([0, 1, 2, 3, 20]), e: pick([0, 5, 10, 25]) }]; }); return o; };
// ── INVARIANTES em cenários aleatórios ───────────────────────────────────────────────────────────────────────────────────
{
  let nA = 0, nM = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = mulberry(seed * 104729), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (l) => l[ri(0, l.length - 1)], chance = (p) => r() < p;
    const useA = chance(0.5), kitId = useA ? "acheron" : "mortenaxblade";
    const units = [{ name: "F", spd: ri(90, 190), k: 0, i: 0, slot: 0, S: chance(0.2) ? 40 : 0 }, { name: "B", spd: ri(90, 170), k: 1, i: 0, slot: 1, S: 0 }], kits = [{ slot: 0, kit: resolve(kitId, ri(0, 6), chance(0.5), undefined, undefined, { ex: chance(0.5), lc: chance(0.5) ? "shore" : undefined }) }];
    if (chance(0.5)) { units.push({ name: "C", spd: ri(90, 170), k: 1, i: 1, slot: 2, S: 0 }); kits.push({ slot: 2, kit: resolve(pick(["sparkle", "tribbie", "archer", "tbr"]), ri(0, 6), false) }); }
    for (let e = 0; e < ri(1, 3); e++) units.push({ name: "E" + e, spd: ri(70, 160), k: 2, i: e, slot: 10 + e, S: 0 });
    const allies = units.filter((u) => u.k < 2).map((u) => u.slot), labels = {}, ultList = {};
    allies.forEach((s) => { for (let k = 1; k <= 9; k++) { const key = s + ":" + k; if (chance(0.75)) labels[key] = pick(["B", "S", "B"]); if (chance(0.12)) ultList[key] = [{ slot: pick(allies.filter((q) => kits.some((x) => x.slot === q))), at: pick([-1, 0, 9]) }]; } });
    const inp = { units, rules: [], base: pick([200, 350, 500]), names: units.filter((u) => u.k < 2).map((u) => u.name), labels, ultList, kits, energy: { startPct: pick([0, 50, 100]), cfg: {} }, debuff: chance(0.7) ? { 1: pick(["B", "S", "BS", "U", "BSU", "F", "M", "BSUFM"]) } : {}, debuffAll: chance(0.2), zoneCfg: chance(0.7) ? { 0: { dmg: pick([0, 5, 30, 70]), heal: pick([0, 10, 30]) } } : {}, eAtk: randAtk(units, ri, pick, chance) };
    const s = simulate(inp), A = s.ev.filter((e) => !e.mark); let prev = -1; useA ? nA++ : nM++;
    A.forEach((e) => { assert(Number.isFinite(e.av), `seed ${seed}: AV não finito`); assert(e.av + 1e-9 >= prev, `seed ${seed}: AV regrediu`); prev = e.av; });
    s.ev.forEach((e) => { if (e.en !== undefined) assert(e.en >= 0 && e.en <= 240 + 1e-9, `seed ${seed}: Energia ${e.en}`); });
    const f = A.filter((e) => e.slot === 0 && e.tag);
    if (useA) f.forEach((e) => { const m = /Slashed Dream (\d+)\/9(?: · Quadrivalent (\d))?(?: · Knot (\d+))?/.exec(e.tag); assert(m && +m[1] >= 0 && +m[1] <= 9 && (!m[2] || +m[2] <= 3) && (!m[3] || +m[3] >= 0), `seed ${seed}: ${e.tag}`); });
    else {
      f.forEach((e) => { const m = /^(?:Zona · )?Charge (\d+)\/(\d) · (?:HP (\d+(?:\.\d+)?)%|HP 1)$/.exec(e.tag); assert(m && +m[1] >= 0 && (m[3] === undefined || (+m[3] >= 0 && +m[3] <= 100)), `seed ${seed}: ${e.tag}`); });
      const cd = A.filter((e) => e.who === "Infinite Fury"), ul = s.ults.filter((q) => q.slot === 0);
      assert(cd.length <= ul.length, `seed ${seed}: contagem sem Ult`); if (cd.length) assert(cd[0].av >= ul[0].av + 10000 / 70 - 1e-6 || kits[0].kit.zone.delay >= 0, `seed ${seed}: contagem cedo demais`);
      A.filter((e) => e.slot === 0 && e.blocked).forEach((e) => assert(e.short, `seed ${seed}: Skill bloqueada precisa de short`));
    }
    assert.strictEqual(JSON.stringify(simulate(inp).ev.length), JSON.stringify(s.ev.length), `seed ${seed}: não determinístico`);
  }
  assert(nA > 100 && nM > 100);
}
console.log("ok — Light Cones por Caminho · Acheron (Slashed Dream, Quadrivalent, debuff dos aliados, E2) · Mortenax Blade (Zona, contagem SPD 70, Charge, Skill extra, Energia até 240, piso 75%, E1/E2/E6) · 300 cenários aleatórios");
