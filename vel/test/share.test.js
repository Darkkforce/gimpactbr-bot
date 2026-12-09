// node vel/test/share.test.js — a imagem do cenário (share.js): SVG bem-formado, textos escapados, limites e conteúdo do setup.
const assert = require("assert"), { JSDOM } = require("jsdom"), { simulate } = require("../engine.js"), { resolve } = require("../kits.core.js"), S = require("../share.js");
const near = (a, b, m) => assert(Math.abs(a - b) < 0.051, `${m || ""}: ${a} ≠ ${b}`);
const parse = (svg) => { const d = new (new JSDOM().window.DOMParser)().parseFromString(svg, "image/svg+xml"); assert(!d.querySelector("parsererror"), "SVG malformado"); return d; };
const uc = (u) => (u.k === 0 ? "#2563eb" : u.k === 1 ? "#16a34a" : u.k === 2 ? "#dc2626" : "#0891b2");
const view = (inp, extra = {}) => { const sim = simulate(inp); return { focus: inp.units[0].name, spd: inp.units[0].spd, label: "Ciclos", cycle: "4 ciclos", base: inp.base, first: 150, isAS: false, fw: [], S: 0, sim, inp, color: uc, labelOf: (e) => { const l = e.k < 2 ? inp.labels[(e.k === 0 ? 0 : e.i + 1) + ":" + e.n] || "" : ""; return l === "U" ? "Ult" : l; }, rules: [], stamp: "04/12/2026", ...extra }; };
const base = (o = {}) => ({ units: [{ name: "TB", spd: 150, k: 0, i: 0, slot: 0, S: 0 }, { name: "Archer", spd: 120, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 100, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 330, names: ["TB", "Archer"], labels: { "0:2": "B", "0:3": "S" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("tbr", 0, true) }, { slot: 1, kit: resolve("archer", 0, false) }], energy: { startPct: 100, cfg: {} }, memoTarget: { 0: 1 }, memoGone: { 0: 2 }, ...o });

// conteúdo: setup, memoespírito, linha do tempo e ordem
{
  const v = view(base()), o = S.svg(v), doc = parse(o.svg), txt = doc.documentElement.textContent;
  assert.strictEqual(doc.documentElement.getAttribute("width"), "1080"); assert.strictEqual(Number(doc.documentElement.getAttribute("height")), o.h); assert(o.h > 600);
  ["HSR · Ordem das ações", "TB — 150 SPD", "Setup", "+30% início (traço)", "Memoespírito", "Mem", "130 SPD", "Apoio do Mem de TB: avança Archer", "Mem de TB some após a ação 2 dele", "Linha do tempo · 0 → 330 AV", "Ordem das ações", "04/12/2026"].forEach((t) => assert(txt.includes(t), "faltou: " + t));
  ["kit:", "buffs", "marcada", "Curva de SP", "Avisos da simulação"].forEach((t) => assert(!txt.includes(t), "não deveria aparecer: " + t));
  assert(!/NaN|undefined|Infinity|\[object/.test(o.svg), "valor inválido no SVG");
  const acts = v.sim.ev.filter((e) => !e.mark && !e.x); const n = doc.querySelectorAll("circle").length; assert(n >= acts.length, "um ponto por ação");
  const rows = S.setupRows(v).rows; assert.deepStrictEqual(rows.map((r) => r.u.name), ["TB", "Archer", "Chefe", "Mem"]); assert.strictEqual(rows[3].role, "Memoespírito");
  assert(/Apoio/.test(txt) && /Ataque/.test(txt), "ação do Mem em palavra curta");
  assert(!/Chefe S\b/.test(txt.replace(/\s+/g, " ")), "inimigo não herda o rótulo de aliado");
}
// nomes com caracteres especiais são escapados (nada de quebrar o XML)
{
  const inp = base(); inp.units[0].name = 'A<B&"C'; inp.units[1].name = "Ça>va"; const o = S.svg(view(inp)); parse(o.svg); assert(o.svg.includes("A&lt;B&amp;&quot;C"));
}
// muitas ações: só as 36 primeiras na ordem, avisando o total; a imagem cresce, mas não quebra
{
  const inp = base({ base: 900, memoGone: {} }), v = view(inp), o = S.svg(v), total = S.orderItems(v, v.sim.ev.filter((e) => !e.mark && !e.x)).length;   // ações + Ults
  assert(total > 36); parse(o.svg); assert(o.svg.includes(`primeiras 36 de ${total}`)); assert(o.h < 4200, "altura limitada pelos tetos de linhas: " + o.h);
}
// sem kits e sem Energia: cenário simples continua gerando
{
  const inp = { units: [{ name: "A", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "B", spd: 110, k: 1, i: 0, slot: 1, S: 0 }], rules: [], base: 200, names: ["A", "B"], labels: {}, ultList: {} }, o = S.svg(view(inp)); parse(o.svg); assert(!o.svg.includes("Energia ·"));
}
// invocação que entra no meio da luta aparece com a condição; regras/ truncamento
{
  const inp = { units: [{ name: "A", spd: 100, k: 0, i: 0, slot: 0, S: 0 }, { name: "Inv", spd: 50, k: 3, i: 0, slot: 4, S: 0, own: 0, pc: 50, join: { a: 0, n: 2 } }], rules: [], base: 400, names: ["A"], labels: {}, ultList: {} }, v = view(inp, { rules: ["A (ação 1) → Inv · após o turno · 30"] }), txt = parse(S.svg(v).svg).documentElement.textContent;
  assert(txt.includes("50% da SPD de A") && txt.includes("entra após a ação 2 de A") && txt.includes("Regra: A (ação 1) → Inv"));
}
// seções: Resultado, Resumo, Curva de SP, Detalhes, Avisos e Energia — ligadas por padrão, cada uma pode ser desligada
{
  const res = { big: "5 ações garantidas com 150 SPD", ideal: "Run ideal (sem atraso): 6 ações garantidas", rows: [1, 2, 3, 4, 5, 6].map((n) => ({ label: `${n} ações`, value: `${60 + n * 14} SPD`, cur: n === 5 })) };
  const v = view(base(), { res }), all = parse(S.svg(v).svg).documentElement.textContent, ALL = { res: 1, sum: 1, det: 1 };
  ["Resultado", "5 ações garantidas com 150 SPD", "Run ideal (sem atraso)", "74 SPD", "Resumo", "Unidade", "1ª ação (AV)", "Ults (AV)", "SP: início 3", "Detalhes das ações", "Básico aprimorado", "Lemme! Help You!", "Charge", "Energia"].forEach((t) => assert(all.includes(t), "faltou: " + t));
  const off = { res: 0, sum: 0, det: 0 }, none = S.svg(v, off), nt = parse(none.svg).documentElement.textContent;
  ["Resultado", "Resumo", "Detalhes das ações", "Energia ·"].forEach((t) => assert(!nt.includes(t), "deveria sumir: " + t));
  assert(!all.includes("Energia ·"), "a seção Energia foi removida");
  ["Setup", "Linha do tempo", "Ordem das ações"].forEach((t) => assert(nt.includes(t), "sempre aparece: " + t)); assert(none.h < S.svg(v).h / 2, "desligar as seções encurta a imagem");
  Object.keys(ALL).forEach((k) => { const t = parse(S.svg(v, { ...off, [k]: 1 }).svg).documentElement.textContent; assert.strictEqual(S.SECS.find((q) => q[0] === k)[1] && true, true); assert(t.length > nt.length, "seção " + k + " não acrescentou nada"); });
  assert.strictEqual(S.svg(v).svg, S.svg(v, ALL).svg, "padrão = tudo ligado");
  // sem resultado montado pela tela, a seção some sem quebrar
  assert(!parse(S.svg(view(base())).svg).documentElement.textContent.includes("Resultado"));
  // resumo: contagens batem com as ações simuladas
  const st = S.stats(v), A = v.sim.ev.filter((e) => !e.mark && !e.x); assert.strictEqual(st.per.reduce((a, r) => a + r.n, 0), A.length); assert.strictEqual(st.per.find((r) => r.u.name === "Mem").n, A.filter((e) => e.who === "Mem").length);
  assert(st.sp.min <= st.sp.start && st.sp.max >= st.sp.start && st.sp.max <= st.sp.lim); assert.strictEqual(st.groups.reduce((a, b) => a + b, 0), A.length);
}
// rótulos por extenso e extras por ação
{
  assert.strictEqual(S.actLabel({}, "B"), "Básico"); assert.strictEqual(S.actLabel({}, "S"), "Skill"); assert.strictEqual(S.actLabel({}, "S×2"), "Skill ×2"); assert.strictEqual(S.actLabel({}, "Ult"), "Ult");
  assert.strictEqual(S.actLabel({ enh: true, enhName: "Básico aprimorado" }, "S★"), "Básico aprimorado"); assert.strictEqual(S.actLabel({ enh: true }, "S★"), "Skill aprimorada");
  assert.strictEqual(S.actLabel({}, "S+Ult"), "Skill"); assert.strictEqual(S.actLabel({}, "+Ult"), "—"); assert.strictEqual(S.actLabel({ did: "Baddies! Trouble!" }, ""), "Baddies! Trouble!"); assert.strictEqual(S.actLabel({}, ""), "—");
  assert.strictEqual(S.extras({ chg: 90, epic: 1, buffs: [{ n: "A", l: 2 }], tie: ["X"], short: true }), "Charge 90% · Epic 1 · empate de AV · sem SP para a Skill");   // buffs ficam de fora (poluem)
}
// tetos: a ordem (36) e os detalhes (30) não crescem sem limite
{
  const lab = {}; for (let k = 1; k <= 30; k++) { lab["0:" + k] = k % 3 ? "S" : "B"; lab["1:" + k] = "S"; }
  const v = view(base({ base: 1200, memoGone: { 0: 3 }, labels: lab })), t = parse(S.svg(v).svg).documentElement.textContent, acts = v.sim.ev.filter((e) => !e.mark && !e.x), items = S.orderItems(v, acts).length;
  assert(items > 36); assert(t.includes(`Ordem das ações · primeiras 36 de ${items}`)); assert(t.includes(`Detalhes das ações · primeiras 30 de ${items}`));
}
// Ults: cada uma aparece com o AV em que saiu (item “U” na ordem, ◆ na linha do tempo, coluna no resumo); Ult no próprio turno não duplica
{
  const v = view(base({ ultList: { "0:1": [{ slot: 0, at: 0 }], "1:3": [{ slot: 1, at: 9 }] } })), acts = v.sim.ev.filter((e) => !e.mark && !e.x), it = S.orderItems(v, acts), us = it.filter((x) => x.u);
  assert.strictEqual(v.sim.ults.length, 2); assert.strictEqual(us.length, 2);
  us.forEach((x) => { const k = it.indexOf(x), host = it[k - 1].a; assert(host, "a Ult vem logo depois da ação em que saiu"); assert.strictEqual(host.n, x.u.host.n); assert.strictEqual(host.who, x.u.host.who); near(host.av, x.u.av, "AV da Ult = AV da ação"); });
  assert.deepStrictEqual(us.map((x) => x.u.name), ["TB", "Archer"]);
  const svgs = S.svg(v).svg, txt = parse(svgs).documentElement.textContent;
  assert.strictEqual((svgs.match(/<polygon/g) || []).length, 2, "um ◆ por Ult"); assert(txt.includes("◆ Ult") && txt.includes("Ults (AV)") && txt.includes("na ação 1 de TB") && txt.includes("na ação 3 de Archer"));
  assert(!txt.includes("marcada"));
  const st = S.stats(v); assert.deepStrictEqual(st.per.find((r) => r.u.name === "TB").ults.map((a) => a.toFixed(1)), ["46.7"]); assert.strictEqual(st.per.find((r) => r.u.name === "Chefe").ults.length, 0);
  // Ult no turno do próprio personagem (rótulo U): aparece como a ação “Ult”, sem item duplicado
  const v2 = view(base({ ultList: {}, labels: { "0:1": "U" } })), a2 = v2.sim.ev.filter((e) => !e.mark && !e.x), it2 = S.orderItems(v2, a2);
  assert.strictEqual(v2.sim.ults.length, 1); assert.strictEqual(it2.filter((x) => x.u).length, 0); assert.strictEqual(S.actLabel(a2[0], v2.labelOf(a2[0])), "Ult");
}
// ataques inimigos registrados aparecem no setup e nos detalhes da ação do inimigo
{
  const v = view(base({ eAtk: { "0:*": [{ t: "bl", s: 1, e: 10 }, { t: "aoe", s: 0, e: 5 }], "0:2": [{ t: "st", s: 0, e: 10 }] } })), txt = parse(S.svg(v).svg).documentElement.textContent;
  assert(txt.includes("Ataques inimigos registrados: 3 · Energia por golpe sofrido: 5, 10"), "setup: " + txt.slice(0, 400)); assert(/ataca: Blast em Archer \(\+10\) · AoE \(\+5\)/.test(txt), "detalhes da ação do inimigo");
  assert.strictEqual(S.extras({ atk: "Single em A · AoE" }), "ataca: Single em A · AoE");
  assert(!parse(S.svg(view(base())).svg).documentElement.textContent.includes("Ataques inimigos registrados"), "sem ataques: sem linha");
}
console.log("ok — imagem do cenário: SVG válido, setup + memoespírito + linha do tempo + ordem + Energia, escape, limite de 36 ações");
