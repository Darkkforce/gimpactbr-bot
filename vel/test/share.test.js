// node vel/test/share.test.js — a imagem do cenário (share.js): SVG bem-formado, textos escapados, limites e conteúdo do setup.
const assert = require("assert"), { JSDOM } = require("jsdom"), { simulate } = require("../engine.js"), { resolve } = require("../kits.core.js"), S = require("../share.js");
const parse = (svg) => { const d = new (new JSDOM().window.DOMParser)().parseFromString(svg, "image/svg+xml"); assert(!d.querySelector("parsererror"), "SVG malformado"); return d; };
const uc = (u) => (u.k === 0 ? "#2563eb" : u.k === 1 ? "#16a34a" : u.k === 2 ? "#dc2626" : "#0891b2");
const view = (inp, extra = {}) => { const sim = simulate(inp); return { focus: inp.units[0].name, spd: inp.units[0].spd, label: "Ciclos", cycle: "4 ciclos", base: inp.base, first: 150, isAS: false, fw: [], S: 0, sim, inp, color: uc, labelOf: (e) => (e.k < 2 ? inp.labels[(e.k === 0 ? 0 : e.i + 1) + ":" + e.n] || "" : ""), rules: [], stamp: "04/12/2026", ...extra }; };
const base = (o = {}) => ({ units: [{ name: "TB", spd: 150, k: 0, i: 0, slot: 0, S: 0 }, { name: "Archer", spd: 120, k: 1, i: 0, slot: 1, S: 0 }, { name: "Chefe", spd: 100, k: 2, i: 0, slot: 10, S: 0 }], rules: [], base: 330, names: ["TB", "Archer"], labels: { "0:2": "B", "0:3": "S" }, ultList: { "0:1": [{ slot: 0, at: 0 }] }, kits: [{ slot: 0, kit: resolve("tbr", 0, true) }, { slot: 1, kit: resolve("archer", 0, false) }], energy: { startPct: 100, cfg: {} }, memoTarget: { 0: 1 }, memoGone: { 0: 2 }, ...o });

// conteúdo: setup, memoespírito, linha do tempo e ordem
{
  const v = view(base()), o = S.svg(v), doc = parse(o.svg), txt = doc.documentElement.textContent;
  assert.strictEqual(doc.documentElement.getAttribute("width"), "1080"); assert.strictEqual(Number(doc.documentElement.getAttribute("height")), o.h); assert(o.h > 600);
  ["HSR · Ordem das ações", "TB — 150 SPD", "Setup", "kit: Desbravador da Recordação", "+30% início (traço)", "Memoespírito", "Mem", "130 SPD", "Apoio do Mem de TB: avança Archer", "Mem de TB some após a ação 2 dele", "Ults marcadas fora do turno: 1", "Linha do tempo · 0 → 330 AV", "Ordem das ações", "Energia · início → última ação", "04/12/2026"].forEach((t) => assert(txt.includes(t), "faltou: " + t));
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
  const inp = base({ base: 900, memoGone: {} }), v = view(inp), o = S.svg(v), total = v.sim.ev.filter((e) => !e.mark && !e.x).length;
  assert(total > 36); parse(o.svg); assert(o.svg.includes(`primeiras 36 de ${total}`)); assert(o.h < 2200, "altura razoável: " + o.h);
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
console.log("ok — imagem do cenário: SVG válido, setup + memoespírito + linha do tempo + ordem + Energia, escape, limite de 36 ações");
