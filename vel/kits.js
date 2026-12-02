// vel/kits.js — TELA dos kits (contagem de SP): escolha de kit/eidolon/técnica por personagem, buffs manuais de SPD e botões de Ult.
// Os dados ficam em kits.data.js, a lógica em kits.core.js e as mecânicas próprias em mechanics.js. Aqui só há interface.
(function () {
const Core = typeof module !== "undefined" ? require("./kits.core.js") : window.HSRKitsCore;
const { KITS, resolve, matchKit } = Core;
if (typeof module !== "undefined") module.exports = Core;   // compatibilidade: require("./kits.js") ainda entrega { KITS, resolve }
if (typeof document === "undefined") return;

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const App = window.HSRApp, anchor = App && App.card;
if (!anchor) return;
const KO = Object.keys(KITS), SLOTS = [0, 1, 2, 3], ults = {}, UO = [undefined, 1, 0, 2, 3, 4, 5], MB = [0, 1, 2];
const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">🧩 Kits (contagem de SP)</h2>
<div class="hint">Aplica as regras de SP de cada personagem na simulação: limite de SP, SP inicial, custo das skills, recuperações e ataques extras. <b>Auto</b> reconhece o kit pelo nome do personagem. Só muda a contagem de SP (que aparece quando você usa os rótulos B/S/U), nunca a ordem de turnos.</div>
<details style="margin:4px 0 8px"><summary class="hint" style="cursor:pointer">📖 O que cada kit faz</summary>
${KO.map((k) => `<div class="hint" style="margin:4px 0"><b>${esc(KITS[k].name)}</b> — ${esc(KITS[k].desc || "sem descrição")}${KITS[k].todo ? ` <i>Não modelado ainda: ${esc(KITS[k].todo)}</i>` : ""}</div>`).join("")}
<div class="hint" style="margin:4px 0"><b>⚡ Ult da Sparkle no turno</b> — com a Sparkle no time, cada ação de aliado ganha um botão ⚡. <b>⚡1</b> = a Ult entra depois da 1ª flecha (1º uso da Skill) do turno, <b>⚡2</b> depois da 2ª, e assim por diante; <b>⚡0</b> = antes de gastar SP no turno. Cada toque passa para a próxima opção: nenhum, ⚡1, ⚡0, ⚡2…⚡5.</div>
</details>
${SLOTS.map((i) => `<div class="row"><div style="flex:2"><label id="ki_l${i}"></label><select id="ki_k${i}"><option value="auto">Auto (pelo nome)</option><option value="none">Nenhum</option>${KO.map((k) => `<option value="${k}">${KITS[k].name}</option>`).join("")}</select></div>
<div><label>Eidolon</label><select id="ki_e${i}">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select></div>
<div><label>Técnica</label><select id="ki_t${i}"><option>Não</option><option>Sim</option></select></div>
<div id="ki_ww${i}" style="display:none"><label>Buff de SPD</label><select id="ki_w${i}"><option value="always">Sempre ativo</option><option value="kit">Início + Skill aprimorada</option><option value="off">Desligado</option></select></div></div><div class="hint" id="ki_i${i}" style="margin:-4px 0 6px"></div>`).join("")}
<h2>🚀 Buffs de SPD (manual)</h2>
<div class="hint">Para o que não vem do kit: relíquias, Light Cones, buffs de outros personagens. O campo SPD de cada personagem deve ser a SPD <b>sem</b> buffs de batalha; aqui você soma o buff como SPD fixo. Duração em ações do próprio personagem (vazio = sempre). <b>Início</b> vale desde o começo da luta; <b>Após a ação nº</b> liga o buff depois dessa ação e vale para as próximas. Buffs em % ou com outros gatilhos continuam nas regras (ex.: <code>spd12x1</code>).</div>
${MB.map((j) => `<div class="row"><div style="flex:2"><label>Unidade</label><select id="mb_u${j}"></select></div><div><label>+SPD</label><input id="mb_f${j}" type="number" step="any" inputmode="decimal" placeholder="0"></div><div><label>Ações</label><input id="mb_t${j}" type="number" min="1" inputmode="numeric" placeholder="sempre"></div><div><label>Quando</label><select id="mb_w${j}"><option value="start">Início da luta</option><option value="after">Após a ação nº</option></select></div><div><label>Nº</label><input id="mb_n${j}" type="number" min="1" value="1"></div></div>`).join("")}`;
anchor.previousElementSibling.before(card);

function read() {   // kits em uso: [{ slot, kit }]
  const nm = App.names(), out = [];
  SLOTS.forEach((i) => {
    const c = $("ki_k" + i).value; if (c === "none") return;
    const id = c === "auto" ? matchKit(nm[i] || "") : c; if (!id) return;
    out.push({ slot: i, kit: resolve(id, Number($("ki_e" + i).value), $("ki_t" + i).value === "Sim", $("ki_w" + i).value) });
  });
  return out;
}
function refresh() {
  const nm = App.names(), used = read();
  MB.forEach((j) => {
    const sel = $("mb_u" + j), cur = sel.value;
    sel.innerHTML = SLOTS.filter((i) => i === 0 || nm[i] !== undefined).map((i) => `<option value="${i}">${String(nm[i] || "Você").replace(/[&<>"]/g, "")}</option>`).join("");
    sel.value = [...sel.options].some((o) => o.value === cur) ? cur : "0";
  });
  SLOTS.forEach((i) => {
    $("ki_l" + i).textContent = i === 0 ? `Foco · ${nm[0] || "Você"}` : nm[i] !== undefined ? `Aliado ${i} · ${nm[i]}` : `Aliado ${i}`;
    const u = used.find((x) => x.slot === i), wm = $("ki_w" + i).value;
    const sb = u && resolve(u.kit.id, Number($("ki_e" + i).value), false, "always").spdBuff;   // buff de SPD disponível neste Eidolon
    $("ki_ww" + i).style.display = sb ? "" : "none";
    [...$("ki_w" + i).options].forEach((o) => { o.hidden = o.value === "kit" && !(u && KITS[u.kit.id].S.enh); });   // "Início + Skill aprimorada" só existe para quem tem Skill aprimorada
    $("ki_i" + i).textContent = u ? `Kit aplicado: ${u.kit.name} · limite de SP +${u.kit.cap}${u.kit.start ? ` · SP inicial +${u.kit.start}` : ""}${sb && wm !== "off" ? ` · ${sb.label}: SPD +${Math.round(sb.base * sb.pct) / 100} (${wm === "kit" && sb.turns ? `início + Skill aprimorada, ${sb.turns} ações` : "sempre ativo"})` : ""}` : "Sem kit (rótulos: B +1, S −1, U 0).";
  });
}
function cycle(slot) {   // rótulos disponíveis no botão da ação (Archer: S até S5)
  const k = read().find((x) => x.slot === slot), m = k && k.kit.S.multi;
  return m ? ["", "B", "S", ...Array.from({ length: m - 1 }, (_, j) => "S" + (j + 2)), "U"] : null;
}
function buffs() {   // buffs manuais válidos: [{ slot, f, turns, on, n, src }]
  return MB.map((j) => ({ slot: Number($("mb_u" + j).value), f: Number($("mb_f" + j).value), turns: Number($("mb_t" + j).value) || 0, on: $("mb_w" + j).value, n: Number($("mb_n" + j).value) || 1, src: "manual " + (j + 1) }))
    .filter((b) => b.f && b.slot >= 0);
}
function setB(b) { MB.forEach((j) => { const v = (b && b[j]) || ["0", "", "", "start", "1"]; ["u", "f", "t", "w", "n"].forEach((c, x) => { $("mb_" + c + j).value = v[x]; }); }); }
function cycleUlt(key) { const n = UO[(UO.indexOf(ults[key]) + 1) % UO.length]; if (n === undefined) delete ults[key]; else ults[key] = n; }
function setK(k) {
  SLOTS.forEach((i) => { const v = (k && k[i]) || ["auto", "0", "Não", "always"]; $("ki_k" + i).value = v[0]; $("ki_e" + i).value = v[1]; $("ki_t" + i).value = v[2]; $("ki_w" + i).value = v[3] || "always"; });
  refresh();
}
card.addEventListener("change", () => { refresh(); App.rerender(); });
card.addEventListener("focusin", refresh);
card.addEventListener("input", (e) => { if (/^mb_/.test(e.target.id)) App.rerender(); });
document.addEventListener("input", (e) => { if (!card.contains(e.target)) refresh(); });
// os kits entram nos setups salvos e nos links (chave k); estados sem k voltam ao padrão
HSRApp.on("snap", (o) => { o.k = SLOTS.map((i) => [$("ki_k" + i).value, $("ki_e" + i).value, $("ki_t" + i).value, $("ki_w" + i).value]); o.u = { ...ults }; o.b = MB.map((j) => ["u", "f", "t", "w", "n"].map((c) => $("mb_" + c + j).value)); });
HSRApp.on("restore", (o) => { Object.keys(ults).forEach((x) => delete ults[x]); Object.assign(ults, (o && o.u) || {}); setK(o && o.k); setB(o && o.b); });   // estados sem k voltam ao padrão
window.HSRKits = { read, cycle, cycleUlt, ults, buffs, resolve };
refresh();
})();
