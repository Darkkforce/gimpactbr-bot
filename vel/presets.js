// vel/presets.js — TIMES PRONTOS: monta um time conhecido pela comunidade (personagens + relíquia Eagle + Light Cone) com um toque.
// Só personagens e o que equipam; SPD e linha do tempo ficam por sua conta (a SPD de quem já estava no time com o mesmo nome é mantida).
// Para criar outro time, acrescente um item em PRESETS: team[0] é o personagem foco, os outros são os aliados (até 3), na ordem.
//   n: nome (precisa ser reconhecido pelo Auto dos kits)  ·  eagle: 1 = relíquia Eagle of Twilight Line (set de vento)  ·  lc: id do Light Cone da lista (LC em kits.core.js; ex.: "ddd" = Dance! Dance! Dance!)  ·  ls: sobreposição (1..5)
(function () {
const PRESETS = [
  { id: "archer-rin", name: "Archer · Rin · Sparkle · Tribbie", team: [{ n: "Archer" }, { n: "Rin" }, { n: "Sparkle", eagle: 1, lc: "ddd", ls: 5 }, { n: "Tribbie", eagle: 1, lc: "ddd", ls: 5 }] },
  { id: "acheron-mortenax", name: "Acheron · Mortenax Blade · Tribbie · Desbravador da Recordação", team: [{ n: "Acheron", eagle: 1 }, { n: "Mortenax Blade", eagle: 1 }, { n: "Tribbie", eagle: 1, lc: "ddd", ls: 5 }, { n: "Desbravador da Recordação", eagle: 1 }] },
];
// Monta o setup (formato de HSRApp.snap) a partir do atual: troca só o time; modo, ciclos, empate e inimigos ficam como estão.
function build(preset, cur, PRE) {
  const keep = {}; [[cur.n, cur.s]].concat(cur.a || []).forEach((r) => { if (r && r[0] && r[1]) keep[String(r[0]).trim().toLowerCase()] = r[1]; });
  const spd = (m) => keep[m.n.toLowerCase()] || "", T = preset.team;
  return { m: cur.m, c: cur.c, t: cur.t, e: cur.e, n: T[0].n, s: spd(T[0]), i: "", a: T.slice(1).map((m) => [m.n, spd(m)]), r: [], z: [], l: {},
    lc: T.map((m) => [m.lc || "", String(m.ls || 1)]),   // lc: [id do cone, sobreposição] por slot (lista de Light Cones)
    ad: T.map((m) => ["0", m.eagle ? String(PRE.eagle) : "0", ""]) };   // ad: [(DDD % — só setups antigos), Eagle %, Skill avança] por slot; o resto (kits, energia, ataques ⚔, buffs) volta ao padrão
}
if (typeof module !== "undefined") module.exports = { PRESETS, build };
if (typeof document === "undefined") return;

const App = window.HSRApp; if (!App) return;
const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LCN = { ddd: "DDD", tut: "Tutorial", shore: "Passing Shore" };   // nome curto dos cones na mensagem
const PRE = (window.HSRModel && HSRModel.PRE) || { eagle: 25, ddd1: 16, ddd2: 18, ddd3: 20, ddd4: 22, ddd5: 24 };
const card = document.createElement("div"); card.className = "card"; card.id = "presetCard";
card.innerHTML = `<h2 style="margin-top:0">📋 Times prontos</h2>
<div class="row" style="align-items:flex-end"><div style="flex:3 1 220px"><label for="pr_sel">Time</label><select id="pr_sel"><option value="">— escolher —</option>${PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></div><div style="flex:1 1 100px"><button type="button" id="pr_go" class="ubt" style="width:100%">Aplicar</button></div></div>
<div class="hint" id="pr_hint">Coloca os personagens do time, a relíquia Eagle (set de vento) e o Light Cone de quem usa. A SPD e a linha do tempo ficam por sua conta (a SPD de quem já estava no time é mantida); modo, ciclos e inimigos não mudam. Aplicar troca o time atual.</div>`;
($("nome").closest(".card")).before(card);
$("pr_go").onclick = () => {
  const p = PRESETS.find((x) => x.id === $("pr_sel").value); if (!p) { $("pr_hint").textContent = "Escolha um time na lista."; return; }
  const o = build(p, App.snap(), PRE); App.restore(o); if (!o.s) $("spd").value = "";   // o foco sem SPD conhecida fica vazio (restaurar sem valor manteria a do foco anterior)
  App.rerender();
  $("pr_hint").innerHTML = `✅ <b>${esc(p.name)}</b> aplicado: ${p.team.map((m) => esc(m.n) + (m.eagle || m.lc ? " (" + [m.eagle ? "Eagle" : "", m.lc ? (LCN[m.lc] || m.lc) + " S" + (m.ls || 1) : ""].filter(Boolean).join(" + ") + ")" : "")).join(" · ")}. Falta só a SPD de cada um.`;
};
})();
