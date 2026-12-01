// vel/kits.js — presets de kit para a contagem de SP (piloto: Sparkle, Archer, Rin Tohsaka)
// Valores conferidos nos dados do jogo (repositório Mar-7th/StarRailRes) e nas informações do Archer passadas pelo usuário.
// Campos: cap (+limite de SP) · tech* (efeito da Técnica, só se marcada) · B/S/U: { sp (variação), atk (false = não ataca) }
//   S.multi = máx. de usos no mesmo turno (rótulos S, S2…S5) · S.e1 = { at, sp } (recupera SP no uso nº at)
//   S.enh = { min, gem, to, per } (Skill aprimorada: com SP ≥ min ou Gem ≥ gem; gasta SP até sobrar `to`, +per Gem por SP) · gem = { start, techStart, ult } Gem Energy · turnStart = SP no início do turno · U.ch = Cargas ganhas ao usar a Ult
//   bank = SP excedente da Ult que fica guardado (máx.) e volta quando o turno de um aliado termina abaixo do limite
//   spdBuff = { label, base (SPD base), pct, turns } buff de SPD do kit (fixo = base × pct%)
//   fu = ataque extra { c0 (Cargas iniciais), max, sp } · joint = ataque conjunto { by, sp, atMost, uses }
//   e = { <eidolon>: ajuste } — vale do eidolon indicado em diante (cap e sp somam; o resto substitui)
(function () {
const KITS = {
  sparkle: { name: "Sparkle", match: /sparkle/i, cap: 2, techStart: 3, bank: 10,   // kit atualizado (Novaflare): ids 11306xx
    B: { sp: 1 }, S: { sp: -1, atk: false }, U: { sp: 6, atk: false },             // Ult +6; o excesso fica guardado (até `bank`)
    e: { 1: { spdBuff: { label: "E1", base: 101, pct: 15, turns: 0 } },   // E1: +15% da SPD base (101) = +15,15, sempre ativo (valor do tuning)
         4: { cap: 1, U: { sp: 1 } } } },                       // E4 (nos dados): Ult +1 SP e limite +1
  archer: { name: "Archer", match: /archer|emiya/i, cap: 2, techCharges: 1,
    B: { sp: 1 }, S: { sp: -2, multi: 5 }, U: { sp: 0, ch: 2 },
    fu: { c0: 1, max: 4, sp: 1 },
    e: { 1: { S: { e1: { at: 3, sp: 2 } } },
         6: { turnStart: 1 } } },                              // E6: +1 SP no início do turno                // E1: +2 SP depois do 3º uso da Skill no turno
  rin: { name: "Rin", match: /\brin\b|tohsaka/i, cap: 2,
    B: { sp: 1 }, S: { sp: -1, enh: { min: 7, gem: 15, to: 2, per: 2 } }, U: { sp: 1 },
    gem: { start: 20, techStart: 10, ult: 12 },                // Gem Energy: começa com 20 (+10 com a Técnica), Ult +12
    joint: { by: "archer", sp: 4, atMost: 3, uses: 5 },
    spdBuff: { label: "Ladylike Poise", base: 102, pct: 20, turns: 3 } },   // +20% da SPD base (102) = +20,4: início da luta e depois da Skill aprimorada
};

function resolve(id, eid, tech, spdMode) {   // kit pronto para o motor, com eidolon e técnica aplicados
  const d = KITS[id], k = { id, name: d.name, cap: d.cap || 0, start: tech ? d.techStart || 0 : 0,
    B: { ...d.B }, S: { ...d.S }, U: { ...d.U } };
  if (d.bank) k.bank = d.bank;
  if (d.gem) k.gem = { start: d.gem.start + (tech ? d.gem.techStart : 0), ult: d.gem.ult };
  if (d.spdBuff && spdMode !== "off") k.spdBuff = { ...d.spdBuff, mode: spdMode || "always" };
  if (d.fu) k.fu = { ...d.fu, c0: d.fu.c0 + (tech ? d.techCharges || 0 : 0) };
  if (d.joint) k.joint = { ...d.joint };
  Object.keys(d.e || {}).filter((n) => Number(n) <= eid).forEach((n) => {
    const p = d.e[n]; if (p.cap) k.cap += p.cap;
    if (p.turnStart) k.turnStart = (k.turnStart || 0) + p.turnStart;
    if (p.spdBuff && spdMode !== "off") k.spdBuff = { ...p.spdBuff, mode: spdMode || "always" };
    for (const L of ["B", "S", "U"]) for (const f in p[L] || {}) k[L][f] = f === "sp" ? (k[L].sp || 0) + p[L][f] : p[L][f];
  });
  return k;
}
if (typeof module !== "undefined") module.exports = { KITS, resolve };
if (typeof document === "undefined") return;

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const sim = $("sim"), anchor = sim && sim.closest(".card");
if (!anchor || typeof unitNames !== "function") return;
const KO = Object.keys(KITS), SLOTS = [0, 1, 2, 3], ults = {}, UO = [undefined, 1, 0, 2, 3, 4, 5], MB = [0, 1, 2];
const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">🧩 Kits (contagem de SP)</h2>
<div class="hint">Aplica as regras de SP de cada personagem na simulação: limite de SP, SP inicial, custo das skills, recuperações e ataques extras. <b>Auto</b> reconhece o kit pelo nome do personagem. Só muda a contagem de SP (que aparece quando você usa os rótulos B/S/U), nunca a ordem de turnos.</div>
<details style="margin:4px 0 8px"><summary class="hint" style="cursor:pointer">📖 O que cada kit faz</summary>
<div class="hint" style="margin:4px 0"><b>Sparkle</b> (kit Novaflare) — <b>E1:</b> SPD +15,15 (15% da base 101), sempre ativo (valor usado no tuning). Limite de SP +2 (+1 no E4). Técnica: +3 SP no início. Skill −1. Ult +6 SP (+1 no E4): o que passar do limite fica guardado (até 10) e volta quando o turno de um aliado termina com o SP abaixo do limite. Skill e Ult não atacam, então não ativam o ataque extra do Archer.</div>
<div class="hint" style="margin:4px 0"><b>Archer</b> — limite de SP +2 (E6: +1 SP no início do turno). Skill custa 2 SP e pode ser usada até 5 vezes no mesmo turno: o botão de rótulo passa por S, S2, S3, S4, S5. No E1, o 3º uso recupera 2 SP. Ataque extra: cada ataque de um aliado gasta 1 Carga e dá +1 SP; começa com 1 Carga, a Ult dá +2 (máx. 4) e a Técnica dá +1.</div>
<div class="hint" style="margin:4px 0"><b>Rin</b> — limite de SP +2. Ult +1 SP. <b>Gem Energy</b> 💎: começa com 20 (+10 com a Técnica); ganha +1 por SP gasto ou recuperado por qualquer aliado e +12 na Ult. Skill aprimorada com 💎 ≥ 15 <i>ou</i> SP ≥ 7: gasta SP até sobrar 2 (+2 💎 por SP) e depois gasta 3 💎 por repetição, sobrando 💎 mod 3. Ataque conjunto com o Archer: +4 SP quando, depois de uma Skill dele, o SP está em 3 ou menos (ou no 5º uso); uma vez por turno da Rin.</div>
<div class="hint" style="margin:4px 0"><b>⚡ Ult da Sparkle no turno</b> — com a Sparkle no time, cada ação de aliado ganha um botão ⚡. <b>⚡1</b> = a Ult entra depois da 1ª flecha (1º uso da Skill) do turno, <b>⚡2</b> depois da 2ª, e assim por diante; <b>⚡0</b> = antes de gastar SP no turno. Cada toque passa para a próxima opção: nenhum, ⚡1, ⚡0, ⚡2…⚡5.</div>
<div class="hint" style="margin:4px 0"><b>Não modelado ainda</b> — E1 e E6 da Rin (Shadow Gem; Ult com +24 de Gem e turno extra) e inimigos derrotados antes do ataque extra.</div></details>
${SLOTS.map((i) => `<div class="row"><div style="flex:2"><label id="ki_l${i}"></label><select id="ki_k${i}"><option value="auto">Auto (pelo nome)</option><option value="none">Nenhum</option>${KO.map((k) => `<option value="${k}">${KITS[k].name}</option>`).join("")}</select></div>
<div><label>Eidolon</label><select id="ki_e${i}">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select></div>
<div><label>Técnica</label><select id="ki_t${i}"><option>Não</option><option>Sim</option></select></div>
<div id="ki_ww${i}" style="display:none"><label>Buff de SPD</label><select id="ki_w${i}"><option value="always">Sempre ativo</option><option value="kit">Início + Skill aprimorada</option><option value="off">Desligado</option></select></div></div><div class="hint" id="ki_i${i}" style="margin:-4px 0 6px"></div>`).join("")}
<h2>🚀 Buffs de SPD (manual)</h2>
<div class="hint">Para o que não vem do kit: relíquias, Light Cones, buffs de outros personagens. O campo SPD de cada personagem deve ser a SPD <b>sem</b> buffs de batalha; aqui você soma o buff como SPD fixo. Duração em ações do próprio personagem (vazio = sempre). <b>Início</b> vale desde o começo da luta; <b>Após a ação nº</b> liga o buff depois dessa ação e vale para as próximas. Buffs em % ou com outros gatilhos continuam nas regras (ex.: <code>spd12x1</code>).</div>
${MB.map((j) => `<div class="row"><div style="flex:2"><label>Unidade</label><select id="mb_u${j}"></select></div><div><label>+SPD</label><input id="mb_f${j}" type="number" step="any" inputmode="decimal" placeholder="0"></div><div><label>Ações</label><input id="mb_t${j}" type="number" min="1" inputmode="numeric" placeholder="sempre"></div><div><label>Quando</label><select id="mb_w${j}"><option value="start">Início da luta</option><option value="after">Após a ação nº</option></select></div><div><label>Nº</label><input id="mb_n${j}" type="number" min="1" value="1"></div></div>`).join("")}`;
anchor.previousElementSibling.before(card);

function read() {   // kits em uso: [{ slot, kit }]
  const nm = unitNames(), out = [];
  SLOTS.forEach((i) => {
    const c = $("ki_k" + i).value; if (c === "none") return;
    const id = c === "auto" ? KO.find((k) => KITS[k].match.test(nm[i] || "")) : c; if (!id) return;
    out.push({ slot: i, kit: resolve(id, Number($("ki_e" + i).value), $("ki_t" + i).value === "Sim", $("ki_w" + i).value) });
  });
  return out;
}
function refresh() {
  const nm = unitNames(), used = read();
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
card.addEventListener("change", () => { refresh(); render(); });
card.addEventListener("focusin", refresh);
card.addEventListener("input", (e) => { if (/^mb_/.test(e.target.id)) render(); });
document.addEventListener("input", (e) => { if (!card.contains(e.target)) refresh(); });
// os kits entram nos setups salvos e nos links (chave k); estados sem k voltam ao padrão
const _snap = window.snap, _restore = window.restore;
window.snap = function () { const o = _snap(); o.k = SLOTS.map((i) => [$("ki_k" + i).value, $("ki_e" + i).value, $("ki_t" + i).value, $("ki_w" + i).value]); o.u = { ...ults }; o.b = MB.map((j) => ["u", "f", "t", "w", "n"].map((c) => $("mb_" + c + j).value)); return o; };
window.restore = function (o) { _restore(o); Object.keys(ults).forEach((x) => delete ults[x]); Object.assign(ults, (o && o.u) || {}); setK(o && o.k); setB(o && o.b); };
window.HSRKits = { read, cycle, cycleUlt, ults, buffs, resolve };
refresh();
})();
