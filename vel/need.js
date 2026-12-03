// vel/need.js — SPD necessária de qualquer unidade (usa o cenário da tela + HSREngine.solve)
(function () {
const $ = (id) => document.getElementById(id);
const App = window.HSRApp, anchor = App && App.card;
if (!anchor || !window.HSREngine) return;

const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">🎚️ SPD necessária (qualquer unidade)</h2>
<div class="hint"><b>O que responde:</b> usando o cenário montado acima (aliados, inimigos, invocações e regras), qual a menor SPD que uma unidade precisa ter para cumprir uma condição. A SPD das outras unidades não muda.</div>
<details style="margin:4px 0 8px"><summary class="hint" style="cursor:pointer">📖 Campos</summary>
<div class="hint" style="margin:4px 0"><b>Unidade</b> — quem terá a SPD ajustada (foco, aliado, inimigo ou invocação). Se for dono de invocações, elas acompanham.</div>
<div class="hint" style="margin:4px 0"><b>Fazer N ações até um AV</b> — a unidade precisa completar N ações até o AV pedido (em branco = o limite atual da simulação). Turnos extras não contam.</div>
<div class="hint" style="margin:4px 0"><b>Agir antes de outra unidade</b> — a ação nº K da unidade precisa acontecer antes da ação nº M da outra, dentro do limite de AV da simulação.</div>
<div class="hint" style="margin:4px 0"><b>Resultado</b> — a SPD mínima (passo de 0,01) comparada à atual. Se a condição deixa de valer com ainda mais SPD (acontece com regras que dependem da ordem), aparece um aviso.</div></details>
<div class="row"><div><label>Unidade</label><select id="nd_u"></select></div>
<div><label>Condição</label><select id="nd_c"><option value="acts">Fazer N ações até um AV</option><option value="before">Agir antes de outra unidade</option></select></div></div>
<div class="row" id="nd_a"><div><label>Ações (N)</label><input id="nd_n" type="number" inputmode="numeric" min="1" value="3"></div>
<div><label>até o AV</label><input id="nd_av" type="number" inputmode="decimal" placeholder="limite atual"></div></div>
<div class="row" id="nd_b" style="display:none"><div><label>Ação nº (dela)</label><input id="nd_k" type="number" inputmode="numeric" min="1" value="1"></div>
<div><label>antes da ação nº</label><input id="nd_m" type="number" inputmode="numeric" min="1" value="1"></div>
<div><label>de</label><select id="nd_v"></select></div></div>
<button class="add" id="nd_go" type="button">Calcular SPD necessária</button>
<div id="nd_out"></div>`;
anchor.after(card);

const icon = (u) => (u.k === 2 ? "👾 " : u.k === 3 ? "🔹 " : "");
function fill() {   // atualiza as listas de unidades a partir do cenário atual
  const inp = App.input();
  if (inp.err) { $("nd_out").innerHTML = `<span class="err">❌ ${inp.err}</span>`; return null; }
  for (const id of ["nd_u", "nd_v"]) {
    const sel = $(id), cur = sel.value;
    sel.innerHTML = inp.units.map((u) => `<option value="${u.slot}">${icon(u)}${u.name.replace(/[&<>"]/g, "")} — ${Math.round(u.spd * 100) / 100} SPD</option>`).join("");
    if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
  }
  if ($("nd_v").value === $("nd_u").value && inp.units.length > 1) $("nd_v").value = String(inp.units.find((u) => String(u.slot) !== $("nd_u").value).slot);
  return inp;
}
card.addEventListener("focusin", fill);
$("nd_c").onchange = () => { const b = $("nd_c").value === "before"; $("nd_a").style.display = b ? "none" : ""; $("nd_b").style.display = b ? "" : "none"; };

$("nd_go").onclick = () => {
  const inp = fill(); if (!inp) return;
  const slot = Number($("nd_u").value), u = inp.units.find((x) => x.slot === slot), before = $("nd_c").value === "before", num = (id) => Number($(id).value);
  let cond, txt;
  if (!before) {
    cond = { type: "acts", n: num("nd_n"), av: num("nd_av") > 0 ? num("nd_av") : inp.base };
    if (!(cond.n >= 1) || !Number.isInteger(cond.n)) { $("nd_out").innerHTML = `<span class="err">❌ Informe um número inteiro de ações (≥ 1).</span>`; return; }
    txt = `${cond.n} ${cond.n > 1 ? "ações" : "ação"} até ${cond.av} AV`;
  } else {
    cond = { type: "before", k: num("nd_k"), m: num("nd_m"), vs: Number($("nd_v").value) };
    if (!(cond.k >= 1 && cond.m >= 1) || !Number.isInteger(cond.k) || !Number.isInteger(cond.m)) { $("nd_out").innerHTML = `<span class="err">❌ Informe números de ação inteiros (≥ 1).</span>`; return; }
    if (cond.vs === slot) { $("nd_out").innerHTML = `<span class="err">❌ Escolha outra unidade para comparar.</span>`; return; }
    const v = inp.units.find((x) => x.slot === cond.vs);
    txt = `a ${cond.k}ª ação acontecer antes da ${cond.m}ª de ${v.name}`;
  }
  const cur = Math.round(u.spd * 100) / 100, f2 = (x) => x.toFixed(2);
  const show = (res) => {
  if (!res) { $("nd_out").innerHTML = `<div class="warn">Nem com 500 SPD ${u.name} cumpre: ${txt}. Confira se a condição acontece dentro do limite de AV da simulação.</div>`; return; }
  const inside = res.ranges.find(([a, b]) => cur >= a && cur <= b), simple = res.open && res.ranges.length === 1;   // simple: mais SPD nunca atrapalha
  const fmt = ([a, b], i) => `<b>${f2(a)}</b> – ${res.open && i === res.ranges.length - 1 ? "mais" : `<b>${f2(b)}</b>`}`;
  $("nd_out").innerHTML = `<div class="big">🎯 ${u.name} ≥ ${f2(res.min)} SPD</div>
    <div class="hint">Condição: ${txt} · atual ${cur} SPD · ${res.min > cur ? "faltam +" + (res.min - cur).toFixed(2) : inside || simple ? "já cumpre (sobram " + (cur - res.min).toFixed(2) + ")" : "ESTÁ fora das faixas abaixo"}</div>` +
    (simple ? "" : `<div class="warn">⚠️ Mais SPD nem sempre ajuda (regras que dependem da ordem). Faixas de SPD que cumprem a condição:<br>${res.ranges.map((r, i) => `${r === inside ? "▶ " : "• "}${fmt(r, i)}`).join("<br>")}<br><span class="hint">Busca de 0,5 em 0,5 SPD com bordas exatas (0,01); uma faixa mais estreita que 0,5 pode não aparecer.</span></div>`);
  };
  // A varredura (~1000 simulações) roda em blocos de ~12 ms, com o botão mostrando o progresso: a tela não trava, e o resultado é o mesmo de solveRanges.
  const go = $("nd_go"), it = HSREngine.solveRangesIter(inp, slot, cond);
  go.disabled = true; go.textContent = "⏳ Calculando… 0%"; $("nd_out").innerHTML = "";
  const pump = () => {
    try {
      const t0 = performance.now(); let r;
      do { r = it.next(); } while (!r.done && performance.now() - t0 < 12);
      if (!r.done) { go.textContent = `⏳ Calculando… ${Math.round(r.value * 100)}%`; setTimeout(pump, 0); return; }
      go.disabled = false; go.textContent = "Calcular SPD necessária"; show(r.value);
    } catch (e) { go.disabled = false; go.textContent = "Calcular SPD necessária"; $("nd_out").innerHTML = `<span class="err">❌ Erro no cálculo: ${String(e.message || e).replace(/[&<>]/g, "")}</span>`; }
  };
  setTimeout(pump, 0);
};
fill();
})();
