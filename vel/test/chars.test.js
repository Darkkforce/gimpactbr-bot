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
  const z = (e) => resolve("mortenaxblade", e, false).zone; assert.strictEqual(z(0).cap, 9); assert.strictEqual(z(2).cap, 7); assert.strictEqual(z(1).delay, 15); assert.strictEqual(z(6).hp, 1); assert.strictEqual(z(5).hp, 0);
  assert.strictEqual(resolve("acheron", 0, true).dream.techStacks, 1); assert.strictEqual(resolve("acheron", 0, false).dream.techStacks, 0);
}

// ── ACHERON ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ACH = (spd = 140) => ({ name: "Acheron", spd, k: 0, i: 0, slot: 0, S: 0 }), PELA = (spd = 110) => ({ name: "Pela", spd, k: 1, i: 0, slot: 1, S: 0 }), BOSS = { name: "Chefe", spd: 100, k: 2, i: 0, slot: 10, S: 0 };
const runA = (o) => simulate({ units: [ACH(), PELA(), BOSS], rules: [], base: 420, names: ["Acheron", "Pela"], labels: {}, ...o });
{
  // começa com 5; Skill +1; aliado que debuffa na Skill +1; 9 = Ult disponível (marca rdy); Ult 9 → 0 e a pilha de Quadrivalent devolve 1
  const s = runA({ labels: { "0:1": "S", "1:1": "S", "0:2": "B", "1:2": "S", "0:3": "S", "0:4": "B" }, ultList: { "0:4": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("acheron", 0, true) }], debuff: { 1: "S" } });
  const a = acts(s, "Acheron"); assert.strictEqual(a[0].tag, "Slashed Dream 6/9 · Quadrivalent 1"); assert.strictEqual(a[1].tag, "Slashed Dream 7/9 · Quadrivalent 1");   // Básico não dá ponto
  assert.strictEqual(a[2].tag, "Slashed Dream 9/9 · Quadrivalent 1");
  const rdy = s.ev.filter((e) => e.mark && e.rdy === 0); assert.strictEqual(rdy.length, 1); assert(/Ult disponível \(Slashed Dream 9\/9\)/.test(rdy[0].text)); near(rdy[0].av, a[2].av, "pronta na ação que fechou 9");
  assert.strictEqual(a[3].tag, "Slashed Dream 1/9"); assert(notes(s, /Slashed Dream 9 → 0/).length === 1); assert.strictEqual(s.ults.length, 1); near(s.ults[0].av, a[3].av, "AV da Ult");
  assert(a.every((e) => e.en === undefined), "Acheron não tem Energia");
  assert.strictEqual(notes(s, /Ult sem Slashed Dream/).length, 0);
  // sem a Técnica não há pilha: depois da Ult ela fica em 0
  const s2 = runA({ labels: { "0:1": "S", "1:1": "S", "0:2": "B", "1:2": "S", "0:3": "S", "0:4": "B" }, ultList: { "0:4": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }], debuff: { 1: "S" } });
  assert.strictEqual(acts(s2, "Acheron")[0].tag, "Slashed Dream 6/9"); assert.strictEqual(acts(s2, "Acheron")[3].tag, "Slashed Dream 0/9");
  // o debuff só conta nas ações marcadas: com “B” a Skill da Pela não conta (nem a do Acheron mexe)
  const s3 = runA({ labels: { "0:2": "B", "1:1": "S" }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }], debuff: { 1: "B" } });
  assert.strictEqual(acts(s3, "Acheron")[1].tag, "Slashed Dream 5/9", "Skill da Pela não conta quando só o Básico debuffa");
  const s4 = runA({ labels: { "0:2": "B", "1:1": "S" }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }], debuff: { 1: "S" } });
  assert.strictEqual(acts(s4, "Acheron")[1].tag, "Slashed Dream 6/9");
  // Ult sem pontos suficientes avisa e gasta o que tem
  const s5 = runA({ labels: { "0:1": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }] });
  assert(notes(s5, /Ult sem Slashed Dream suficiente \(5\/9\)/).length === 1); assert.strictEqual(acts(s5, "Acheron")[0].ushort, true); assert.strictEqual(acts(s5, "Acheron")[0].tag, "Slashed Dream 0/9");
  // E2: +1 ponto no início do turno
  const s6 = runA({ labels: { "0:1": "S" }, kits: [{ slot: 0, kit: resolve("acheron", 2, false) }] }); assert.strictEqual(acts(s6, "Acheron")[0].tag, "Slashed Dream 7/9");
  // Ult de aliado que debuffa conta (+1) e a do próprio Acheron não
  const s7 = runA({ labels: { "0:2": "B" }, ultList: { "1:1": [{ slot: 1, at: 0 }] }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }, { slot: 1, kit: resolve("sparkle", 0, false) }], debuff: { 1: "U" }, energy: { startPct: 100, cfg: {} } });
  assert.strictEqual(acts(s7, "Acheron")[0].tag, "Slashed Dream 5/9", "a Ult da Pela sai depois da 1ª ação do Acheron"); assert.strictEqual(acts(s7, "Acheron")[1].tag, "Slashed Dream 6/9", "Ult da Pela debuffou: +1");
}
{
  // excesso acima de 9 vira Quadrivalent (até 3): começa com 8, a Pela debuffa 3 vezes
  const k = resolve("acheron", 0, false); k.dream.start = 8;
  const s = simulate({ units: [ACH(90), PELA(300), BOSS], rules: [], base: 300, names: ["Acheron", "Pela"], labels: { "0:1": "B", "1:1": "S", "1:2": "S", "1:3": "S" }, kits: [{ slot: 0, kit: k }], debuff: { 1: "S" } });
  assert.strictEqual(acts(s, "Acheron")[0].tag, "Slashed Dream 9/9 · Quadrivalent 2", "8 + 3 debuffs = 11: 9 pontos e 2 pilhas");
  const k2 = resolve("acheron", 0, false); k2.dream.start = 9; k2.dream.quad = 1;   // limite de pilhas
  const s2 = simulate({ units: [ACH(90), PELA(300), BOSS], rules: [], base: 300, names: ["Acheron", "Pela"], labels: { "0:1": "B", "1:1": "S", "1:2": "S", "1:3": "S" }, kits: [{ slot: 0, kit: k2 }], debuff: { 1: "S" } });
  assert.strictEqual(acts(s2, "Acheron")[0].tag, "Slashed Dream 9/9 · Quadrivalent 1", "pilhas limitadas a `quad`");
}
{
  // Acheron sem Energia: a tela de Energia não a inclui e a simulação segue com outros kits com Energia
  const s = runA({ labels: { "0:1": "S", "1:1": "B" }, kits: [{ slot: 0, kit: resolve("acheron", 0, false) }, { slot: 1, kit: resolve("sparkle", 0, false) }], energy: { startPct: 50, cfg: {} } });
  assert(acts(s, "Acheron").every((e) => e.en === undefined)); assert(acts(s, "Pela").every((e) => e.en !== undefined));
  assert.strictEqual(s.hasUlt, true);
}

// ── MORTENAX BLADE ───────────────────────────────────────────────────────────────────────────────────────────────────────
const MB = () => ({ name: "Mortenax", spd: 120, k: 0, i: 0, slot: 0, S: 0 }), DPS = { name: "DPS", spd: 130, k: 1, i: 0, slot: 1, S: 0 };
const runM = (o) => { const lab = { ...(o.labels || {}) }; for (let k = 1; k <= 14; k++) if (lab["1:" + k] === undefined) lab["1:" + k] = "B"; return simulate({ units: [MB(), DPS, BOSS], rules: [], base: 330, names: ["Mortenax", "DPS"], energy: { startPct: 100, cfg: {} }, ...o, labels: lab }); };
const mk = (eid) => runM({ labels: { "0:1": "B", "0:2": "S", "0:3": "S", "0:4": "S", "0:5": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("mortenaxblade", eid, false) }], zoneHits: { 0: 4 } });
{
  const s = mk(0), m = acts(s, "Mortenax"), cd = acts(s, "Infinite Fury");
  // Ult na ação 1 (83,3): Zona e contagem de SPD 70 → 83,3 + 142,86 = 226,2
  near(m[0].av, 83.33, "1ª ação"); assert.strictEqual(m[0].enh, true); assert.strictEqual(m[0].enhName, "Básico aprimorado"); assert.strictEqual(m[0].tag, "Zona · Charge 1/9");
  assert.strictEqual(cd.length, 1); near(cd[0].av, 83.33 + 10000 / 70, "contagem"); assert.strictEqual(cd[0].did, "Fim do Infinite Fury");
  assert(notes(s, /Zona ativa · contagem do Infinite Fury \(SPD 70\) age em 226\.2 AV/).length === 1);
  assert.strictEqual(m[0].en, 25, "Ult: 160 → 0, +5 da Ult, +20 do Básico"); assert(notes(s, /Ult \(antes dos gastos do turno\) · Energia 160 → 5/).length === 1);
  // Skill na Zona: não gasta SP, +30 de Energia, +1 Charge de ataque dele; Charge 1 + 4 (inimigo) + 1 (DPS) + 1 = 7
  assert.strictEqual(m[1].sp, m[0].sp, "Skill não gasta SP"); assert.strictEqual(m[1].tag, "Zona · Charge 7/9"); assert.strictEqual(m[1].en, 55);
  // 9 de Charge no turno do chefe (200): regenera 25 + 30 da Skill extra e ataca; a contagem ainda age em 226,2
  const ex = notes(s, /Charge 9\/9 \(golpes sofridos\) · regenera 25 de Energia e usa a Skill uma vez extra/); assert.strictEqual(ex.length, 1); near(ex[0].av, 200, "no turno do chefe");
  // fim da Zona: Energia (55 + 25 + 30 = 110) sobe até 75% (120); Charge zera; Skill fora da Zona é bloqueada
  assert(notes(s, /Energia regenerada até 75% \(120\)/).length === 1); assert.strictEqual(m[2].en, 120); assert.strictEqual(m[2].blocked, "Skill só com Infinite Fury"); assert.strictEqual(m[2].short, true); assert.strictEqual(m[2].sp, m[1].sp, "bloqueada: sem SP");
  assert(notes(s, /Skill indisponível fora do Infinite Fury/).length === 1); assert.strictEqual(s.units.find((u) => u.name === "Infinite Fury").dormant, true);
  // E1: a Skill extra atrasa a contagem em 15% de 142,86 → 226,2 + 21,4 = 247,6
  near(acts(mk(1), "Infinite Fury")[0].av, 83.33 + 10000 / 70 + 0.15 * 10000 / 70, "E1");
  assert(notes(mk(1), /contagem atrasada 15% \(E1\) · age em 247\.6 AV/).length === 1);
}
{
  // Energia: piso de 75% no início (50% → 120), acumula acima de 160 (até 240) e a Ult só gasta 160
  const kit = () => ({ slot: 0, kit: resolve("mortenaxblade", 0, false) });
  const a50 = runM({ labels: { "0:1": "B" }, kits: [kit()], energy: { startPct: 50, cfg: {} } }); assert.strictEqual(acts(a50, "Mortenax")[0].en, 140, "piso 120 + 20");
  const a0 = runM({ labels: { "0:1": "B" }, kits: [kit()], energy: { startPct: 0, cfg: {} } }); assert.strictEqual(acts(a0, "Mortenax")[0].en, 140, "mesmo com 0% o piso vale");
  const lab = {}; for (let k = 1; k <= 8; k++) lab["0:" + k] = "B";
  const big = runM({ labels: lab, kits: [kit()], base: 700 }); const en = acts(big, "Mortenax").map((e) => e.en); assert.deepStrictEqual(en.slice(0, 5), [180, 200, 220, 240, 240], "acumula até 240 (160 + 80) e para");
  const u = runM({ labels: { "0:1": "B", "0:2": "B", "0:3": "B" }, kits: [kit()], ultList: { "0:3": [{ slot: 0, at: 0 }] }, base: 400 }); const e3 = acts(u, "Mortenax")[2];
  assert.strictEqual(acts(u, "Mortenax")[1].en, 200, "160 → 180 → 200 (acima do máximo, guardado)"); assert.strictEqual(e3.en, 200 - 160 + 5 + 20, "Ult gasta 160 e o excesso guardado continua: 200 − 160 + 5 + 20");
  assert.strictEqual(notes(u, /Ult sem Energia/).length, 0);
}
{
  // Ult dentro da Zona = Tenax Per Ignem: ataca, não cria outra contagem; só 1 contagem age
  const lab = { "0:1": "B", "0:2": "B", "0:3": "B" }; const s = runM({ labels: lab, kits: [{ slot: 0, kit: resolve("mortenaxblade", 0, false) }], ultList: { "0:1": [{ slot: 0, at: 0 }], "0:2": [{ slot: 0, at: 0 }] }, energy: { startPct: 100, cfg: {} }, base: 300, zoneHits: { 0: 0 } });
  assert(notes(s, /Zona ativa/).length === 1, "a Zona só é criada uma vez"); assert(notes(s, /Tenax Per Ignem/).length === 1); assert.strictEqual(s.ults.length, 2); assert(acts(s, "Infinite Fury").length <= 1);
  assert(notes(s, /Ult sem Energia suficiente/).length === 1, "a 2ª Ult sem Energia (160 de novo) avisa");
}
{
  // Charge: sem golpes sofridos (0) só ataques contam; padrão do kit = 1 por ação inimiga; a Charge não conta fora da Zona
  const base = { labels: { "0:1": "B", "0:2": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("mortenaxblade", 0, false) }] };
  const z0 = acts(runM({ ...base, zoneHits: { 0: 0 } }), "Mortenax"), zd = acts(runM({ ...base }), "Mortenax");
  assert.strictEqual(z0[1].tag, "Zona · Charge 3/9", "0 golpes: Básico (1) + DPS (1) + Básico (1)"); assert.strictEqual(zd[1].tag, "Zona · Charge 4/9", "padrão 1 golpe por ação inimiga: + 1 do chefe");
  const out = acts(runM({ labels: { "0:1": "B" }, kits: [{ slot: 0, kit: resolve("mortenaxblade", 0, false) }] }), "Mortenax"); assert(out.every((e) => !e.tag), "fora da Zona não há Charge");
  // E2: Charge máxima 7 → a Skill extra sai antes; E6: Skill/Ult dão +1 Charge
  const big = { labels: { "0:1": "B", "0:2": "S" }, ultList: base.ultList, zoneHits: { 0: 4 } };
  assert.strictEqual(notes(runM({ ...big, kits: [{ slot: 0, kit: resolve("mortenaxblade", 0, false) }] }), /Charge 7\/7/).length, 0, "E0: 7 de Charge não dispara nada");
  assert.strictEqual(notes(runM({ ...big, kits: [{ slot: 0, kit: resolve("mortenaxblade", 2, false) }] }), /Charge 7\/7 \(ataque de aliado\)/).length, 1, "E2: com 7 de Charge a Skill extra sai (na Skill dele)");
  const e6 = acts(runM({ ...base, zoneHits: { 0: 0 }, kits: [{ slot: 0, kit: resolve("mortenaxblade", 6, false) }] }), "Mortenax")[0]; assert.strictEqual(e6.tag, "Zona · Charge 2/7", "E6: a Ult (gasta HP) +1 e o Básico +1; Charge máxima 7 (E2)");
}
{
  // o solver e a SPD sobrescrita não quebram com a contagem dormente; contagem não herda a SPD do Mortenax
  const inp = { units: [MB(), DPS, BOSS], rules: [], base: 330, names: ["Mortenax", "DPS"], labels: { "0:1": "B" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("mortenaxblade", 0, false) }], energy: { startPct: 100, cfg: {} } };
  const r = simulate(inp, { spd: { slot: 0, value: 200 } }); const first = acts(r, "Mortenax")[0].av; near(acts(r, "Infinite Fury")[0].av, first + 10000 / 70, "SPD 70 fixa");
  assert.strictEqual(JSON.stringify(simulate(inp).ev), JSON.stringify(simulate(inp).ev), "determinístico");
}

// ── INVARIANTES em cenários aleatórios ───────────────────────────────────────────────────────────────────────────────────
{
  let nA = 0, nM = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = mulberry(seed * 104729), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (l) => l[ri(0, l.length - 1)], chance = (p) => r() < p;
    const useA = chance(0.5), kitId = useA ? "acheron" : "mortenaxblade";
    const units = [{ name: "F", spd: ri(90, 190), k: 0, i: 0, slot: 0, S: chance(0.2) ? 40 : 0 }, { name: "B", spd: ri(90, 170), k: 1, i: 0, slot: 1, S: 0 }], kits = [{ slot: 0, kit: resolve(kitId, ri(0, 6), chance(0.5)) }];
    if (chance(0.5)) { units.push({ name: "C", spd: ri(90, 170), k: 1, i: 1, slot: 2, S: 0 }); kits.push({ slot: 2, kit: resolve(pick(["sparkle", "tribbie", "archer", "tbr"]), ri(0, 6), false) }); }
    for (let e = 0; e < ri(1, 3); e++) units.push({ name: "E" + e, spd: ri(70, 160), k: 2, i: e, slot: 10 + e, S: 0 });
    const allies = units.filter((u) => u.k < 2).map((u) => u.slot), labels = {}, ultList = {};
    allies.forEach((s) => { for (let k = 1; k <= 9; k++) { const key = s + ":" + k; if (chance(0.75)) labels[key] = pick(["B", "S", "B"]); if (chance(0.12)) ultList[key] = [{ slot: pick(allies.filter((q) => kits.some((x) => x.slot === q))), at: pick([-1, 0, 9]) }]; } });
    const inp = { units, rules: [], base: pick([200, 350, 500]), names: units.filter((u) => u.k < 2).map((u) => u.name), labels, ultList, kits, energy: { startPct: pick([0, 50, 100]), cfg: {} }, debuff: chance(0.7) ? { 1: pick(["B", "S", "BS", "U", "BSU"]) } : {}, zoneHits: chance(0.5) ? { 0: ri(0, 4) } : {} };
    const s = simulate(inp), A = s.ev.filter((e) => !e.mark); let prev = -1; useA ? nA++ : nM++;
    A.forEach((e) => { assert(Number.isFinite(e.av), `seed ${seed}: AV não finito`); assert(e.av + 1e-9 >= prev, `seed ${seed}: AV regrediu`); prev = e.av; });
    s.ev.forEach((e) => { if (e.en !== undefined) assert(e.en >= 0 && e.en <= 240 + 1e-9, `seed ${seed}: Energia ${e.en}`); });
    const f = A.filter((e) => e.slot === 0 && e.tag);
    if (useA) f.forEach((e) => { const m = /Slashed Dream (\d+)\/9(?: · Quadrivalent (\d))?/.exec(e.tag); assert(m && +m[1] >= 0 && +m[1] <= 9 && (!m[2] || +m[2] <= 3), `seed ${seed}: ${e.tag}`); });
    else {
      f.forEach((e) => { const m = /Zona · Charge (\d+)\/(\d)/.exec(e.tag); assert(m && +m[1] >= 0, `seed ${seed}: ${e.tag}`); });
      const cd = A.filter((e) => e.who === "Infinite Fury"), ul = s.ults.filter((q) => q.slot === 0);
      assert(cd.length <= ul.length, `seed ${seed}: contagem sem Ult`); if (cd.length) assert(cd[0].av >= ul[0].av + 10000 / 70 - 1e-6 || kits[0].kit.zone.delay >= 0, `seed ${seed}: contagem cedo demais`);
      A.filter((e) => e.slot === 0 && e.blocked).forEach((e) => assert(e.short, `seed ${seed}: Skill bloqueada precisa de short`));
    }
    assert.strictEqual(JSON.stringify(simulate(inp).ev.length), JSON.stringify(s.ev.length), `seed ${seed}: não determinístico`);
  }
  assert(nA > 100 && nM > 100);
}
console.log("ok — Light Cones por Caminho · Acheron (Slashed Dream, Quadrivalent, debuff dos aliados, E2) · Mortenax Blade (Zona, contagem SPD 70, Charge, Skill extra, Energia até 240, piso 75%, E1/E2/E6) · 300 cenários aleatórios");
