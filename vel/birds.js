// birds.js — calculadora dos Songbirds (Robin • Summeretto), portada da planilha "Robin SP birds actions simulator" (by Ven).
// Independente do motor. Como a planilha, supõe que o Fever NÃO acaba (não conta Vibes nem a contagem regressiva).
(function () {
const DDD = [0.16, 0.18, 0.2, 0.22, 0.24];
function calc(p) {
  const team = 95 * (0.2 * p.lc + p.other / 100);
  const robin1 = ((1 - 0.2 - 0.4 * p.vw - 0.3 * p.lc) / (p.spd + team)) * 10000;   // Técnica sempre (−20%), como na planilha
  const birds = (p.spd + team + 95 * 0.08 * p.amp) * 1.8, boost = 95 * 1.8 * 0.3;
  const hy = p.e2 ? 10000 / (p.hySpd + 110 * (0.3 + 0.06 * p.relic + p.other / 100 + 0.2 * p.lc + 0.08 * p.amp)) : Infinity;   // 1º turno da Hyacine
  const summon = p.summon == null ? robin1 : p.summon;
  const run = (start, from, ddd) => {   // from = AV (nesta onda) em que o +30% da Hyacine E2 começa
    const out = []; let t = start;
    while (out.length < 60) {
      const need = 1 - (ddd.includes(out.length + 1) ? DDD[p.sup - 1] : 0), pre = Math.max(0, from - t), done = (pre * birds) / 10000;
      t = done >= need ? t + (need * 10000) / birds : t + pre + ((need - done) * 10000) / (birds + boost);
      if (t > p.limit + 1e-9) { out.next = t; break; }   // o 1º depois do limite: um DDD pode trazê-lo para dentro
      out.push(t);
    }
    return out;
  };
  return { birds, summon, w1: run(summon, hy, p.ddd1), w2: run(0, p.e2 ? 0 : Infinity, p.ddd2) };
}
if (typeof module !== "undefined") { module.exports = { calc }; return; }
const card = document.getElementById("birdsCard"); if (!card) return;
const num = (id, label, v) => `<div><label>${label}</label><input id="bd_${id}" inputmode="decimal" value="${v}"></div>`;
const chk = (id, label) => `<label style="flex:0 1 auto;display:flex;align-items:center;gap:5px;margin:4px 8px 4px 0;font-size:13px"><input type="checkbox" style="width:auto;margin:0" id="bd_${id}"> ${label}</label>`;
card.innerHTML = `<details><summary>🐦 Songbirds da Robin</summary>
<div class="row">${num("spd", "SPD da Robin (tela de status)", "")}${num("other", "Outros % de SPD do time", 0)}${num("summon", "Passarinhos entram no AV (vazio = 1º turno dela)", "")}</div>
<div class="row" style="flex-wrap:wrap">${chk("lc", "Cone assinatura")}${chk("amp", "Amphoreus")}${chk("vw", "Vonwacq")}${chk("e2", "Hyacine E2")}${chk("relic", "Hyacine com Warrior Goddess")}</div>
<div class="row">${num("hySpd", "SPD da Hyacine (só E2)", "")}${num("sup", "Superposição do DDD (1–5)", 5)}${num("limit", "Calcular até o AV", 450)}</div>
<p class="hint">Marque a caixa do turno em que o DDD é usado logo antes.</p>
<div id="bd_out"></div></details>`;
const $ = (id) => document.getElementById("bd_" + id), n = (id) => Number(String($(id).value).replace(",", "."));
const used = { 1: new Set(), 2: new Set() };   // turnos com DDD marcado, por onda
const box = (w, i, av, past) => `<label style="display:flex;align-items:center;gap:6px;padding:5px 0;margin:0;font-size:13px${past ? ";opacity:.55" : ""}"><input type="checkbox" style="width:auto;margin:0" data-w="${w}" data-n="${i}"${used[w].has(i) ? " checked" : ""}> ${i}º · AV ${av.toFixed(1)}${past ? " (fora)" : ""}</label>`;
const line = (w, t, a) => `<p style="margin-bottom:2px"><b>${t}: ${a.length} turno${a.length === 1 ? "" : "s"}</b></p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));column-gap:10px">${a.map((x, i) => box(w, i + 1, x)).join("")}${a.next ? box(w, a.length + 1, a.next, true) : ""}</div>`;
function draw() {
  const p = { spd: n("spd"), other: n("other") || 0, summon: $("summon").value.trim() === "" ? null : n("summon"), hySpd: n("hySpd"), sup: Math.min(5, Math.max(1, Math.round(n("sup")) || 5)), limit: n("limit"), ddd1: [...used[1]], ddd2: [...used[2]] };
  ["lc", "amp", "vw", "e2", "relic"].forEach((k) => (p[k] = $(k).checked ? 1 : 0));
  const bad = !(p.spd > 0) || !(p.limit > 0) || Number.isNaN(p.summon) || (p.e2 && !(p.hySpd > 0));
  if (bad) { $("out").textContent = "Preencha a SPD da Robin (e a da Hyacine, se marcar E2)."; return; }
  const r = calc(p);
  $("out").innerHTML = `<p>SPD dos Songbirds: ${r.birds.toFixed(1)} · entram no AV ${r.summon.toFixed(1)}</p>` + line(1, "Onda 1 / Anomaly", r.w1) + line(2, "MOC onda 2 (AV recomeça)", r.w2);
}
const changed = (e) => { const t = e.target; if (t.dataset.w) used[t.dataset.w][t.checked ? "add" : "delete"](Number(t.dataset.n)); draw(); };
card.addEventListener("input", changed); card.addEventListener("change", changed); draw();
})();
