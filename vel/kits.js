// vel/kits.js — TELA dos kits (contagem de SP): escolha de kit/eidolon/técnica por personagem, buffs manuais de SPD e botões de Ult.
// Os dados ficam em kits.data.js, a lógica em kits.core.js e as mecânicas próprias em mechanics.js. Aqui só há interface.
(function () {
const Core = typeof module !== "undefined" ? require("./kits.core.js") : window.HSRKitsCore;
const { KITS, resolve, matchKit, lcOk } = Core;
if (typeof module !== "undefined") module.exports = Core;   // compatibilidade: require("./kits.js") ainda entrega { KITS, resolve }
if (typeof document === "undefined") return;

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const App = window.HSRApp, anchor = App && App.card;
if (!anchor) return;
const KO = Object.keys(KITS), SLOTS = [0, 1, 2, 3], ults = {}, ultList = {}, eatk = {}, MB = [0, 1, 2];   // ults: só links antigos (número da Sparkle) — convertidos em ultList ao restaurar
const PRE = (window.HSRModel && HSRModel.PRE) || { eagle: 25, ddd1: 16, ddd2: 18, ddd3: 20, ddd4: 22, ddd5: 24 };   // avanços prontos (mesma tabela do campo de avanço)
const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">🧩 Kits (contagem de SP e Energia)</h2>
<div class="row kr" style="align-items:flex-end"><div style="flex:3 1 190px"><label class="chk"><input type="checkbox" id="ki_en" checked> Contar Energia (liga o botão ⚡ das Ults em todas as ações)</label></div><div style="flex:1 1 96px"><label for="ki_sp">Energia inicial (%)</label><input id="ki_sp" type="number" min="0" max="100" step="any" inputmode="decimal" value="50" title="Todo personagem começa a luta com esta % da Energia máxima (padrão 50), mais o que o kit dá e o campo Energia extra"></div></div>
<div class="hint">Aplica as regras de SP de cada personagem na simulação: limite de SP, SP inicial, custo das skills, recuperações e ataques extras. <b>Auto</b> reconhece o kit pelo nome do personagem. Só muda a contagem de SP (que aparece quando você usa o botão <b>Básico / Skill</b> de cada ação; Ults pelo ⚡), nunca a ordem de turnos.</div>
<details style="margin:4px 0 8px"><summary class="hint" style="cursor:pointer">📖 O que cada kit faz</summary>
${KO.map((k) => `<div class="hint" style="margin:4px 0"><b>${esc(KITS[k].name)}</b> — ${esc(KITS[k].desc || "sem descrição")}${KITS[k].todo ? ` <i>Não modelado ainda: ${esc(KITS[k].todo)}</i>` : ""}</div>`).join("")}
<div class="hint" style="margin:4px 0"><b>⚡ Ults fora do turno</b> — cada ação tem um botão ⚡: toque nele para marcar uma Ult de qualquer personagem com kit nessa ação (escolha quem usa e quando: antes de gastar SP, depois do uso nº da Skill ou no fim da ação). Pode marcar quantas quiser, em ações diferentes ou na mesma. Com <b>Contar Energia</b> ligado, a Ult gasta a Energia máxima do personagem e avisa ⚠ se não houver o suficiente (a Ult sai mesmo assim, para você comparar cenários).</div>
<div class="hint" style="margin:4px 0"><b>🧭 Ordem dentro de uma ação</b> (cada linha de aviso mostra a fase): <b>antes do turno</b> (Ult “antes do turno”) → <b>início do turno</b> (duração de Zona/Numinosity diminui, SP de turno) → <b>antes dos gastos de SP</b> (Ult “antes de gastar SP”) → <b>a ação</b>, golpe a golpe (cada golpe já dá a Energia própria, aciona o ataque extra do Archer e o regen por alvo da Tribbie, então a Ult “depois do uso N” e a “no fim” já enxergam isso) → <b>fim das ações</b> (Ult “no fim da ação”, depois SP guardado voltando). Skill sem SP (⚠) não é golpe.</div>
<div class="hint" style="margin:4px 0"><b>⏩ Avanço da Ult e da Skill</b> — em cada personagem com kit, <b>Cone de Luz (DDD)</b> e <b>Relíquia (Eagle)</b> fazem a Ult dele avançar ações <b>na hora em que a Ult sai</b> (marcada pelo ⚡ ou no turno dele): o DDD avança todos os aliados (inclusive quem está agindo), o Eagle só quem usou, e os dois se somam nele. No <b>Skill avança</b> da Sparkle você escolhe o aliado que recebe os 50% quando ela usa a Skill (Skill marcada no botão da ação). Não precisa mais criar regra em “Avanços durante a luta” para isso.</div>
<div class="hint" style="margin:4px 0"><b>🔹 Memoespíritos no meio da luta</b> — quem invoca (Skill/Ult) coloca o memoespírito na fila de AV naquele momento: ele age 10000/SPD de AV depois, não antes. O <b>Desbravador da Recordação</b> tem o Mem (SPD 130, Charge ✚ Epic): com Charge 100% o Mem age logo depois da ação em curso e usa o Apoio no aliado de <b>Apoio do Mem</b>; <b>Mem some após a ação nº</b> simula ele ser derrotado (a dona avança 25% e a próxima Skill/Ult o invoca de novo). Qualquer invocação da lista “Invocações” também pode <b>entrar depois da ação nº N do dono</b>. A Charge só conta Energia de aliados com kit.</div>
<div class="hint" style="margin:4px 0"><b>🔋 Energia</b> — Básico e Skill dão a energia do kit (vezes a regeneração ERR); a Ult devolve 5; o que passar do máximo se perde. Todo personagem começa com <b>50%</b> da Energia máxima (campo “Energia inicial”) + o que o kit dá (Tribbie +30, Técnica da Sparkle +20) + o campo “Energia extra” de cada um; ERR também fica ali. Depois da Ult de outro aliado, a Tribbie faz o ataque extra do Talento (+5 de Energia, 1× por personagem). A Tribbie ganha 1,5 de Energia por alvo atingido nos ataques de aliados: conta os inimigos preenchidos na tela (Básico dela: até 3; ataques em área: todos; ataque conjunto e ataque extra do Archer também contam). A Energia por ser atingido vem dos ataques que você registra com o ⚔ na linha do tempo (cada golpe tem a própria Energia, 5/10/15/20/25; golpe no memoespírito dá a Energia ao dono). Não modelado: energia por inimigo derrotado, de Light Cones/relíquias (some em “Energia ini.”) e a de ataques em área da Tribbie (conta 1 alvo).</div>
</details>
${SLOTS.map((i) => `<div class="kc c${i}"><div class="row kr"><div style="flex:2 1 150px"><label id="ki_l${i}"></label><select id="ki_k${i}"><option value="auto">Auto (pelo nome)</option><option value="none">Nenhum</option>${KO.map((k) => `<option value="${k}">${KITS[k].name}</option>`).join("")}</select></div>
<div><label>Eidolon</label><select id="ki_e${i}">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select></div>
<div><label>Técnica</label><select id="ki_t${i}"><option>Não</option><option>Sim</option></select></div>
<div id="ki_nw${i}"><label title="Energia inicial extra, somada aos 50% e ao que o kit dá">Energia extra</label><input id="ki_n${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div><div id="ki_rw${i}"><label title="Bônus de regeneração de energia (ERR) em %: 19 = +19%, todo ganho de energia × 1,19. Deixe vazio se não tem.">ERR extra %</label><input id="ki_r${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div>
<div id="ki_ww${i}" style="display:none"><label>Buff de SPD</label><select id="ki_w${i}"><option value="always">Sempre ativo</option><option value="kit">Início + Skill aprimorada</option><option value="off">Desligado</option></select></div></div>
<div class="row kr" id="ki_xr${i}" style="display:none"><div id="ki_dw${i}"><label title="Light Cone Dance! Dance! Dance! (Caminho da Harmonia): quando o portador usa a Ult, avança a ação de todos os aliados. Só aparece para personagens da Harmonia.">Cone de Luz (DDD)</label><select id="ki_d${i}"><option value="0">—</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${PRE["ddd" + n]}">DDD S${n} · ${PRE["ddd" + n]}%</option>`).join("")}</select></div><div><label title="Conjunto Eagle of Twilight Line (4 peças): depois da Ult, avança a ação de quem usou">Relíquia (Eagle)</label><select id="ki_a${i}"><option value="0">—</option><option value="${PRE.eagle}">Eagle · ${PRE.eagle}%</option></select></div><div id="ki_sw${i}" style="display:none"><label title="Aliado que a Skill avança em 50% (nela mesma não avança)">Skill avança</label><select id="ki_s${i}"></select></div><div id="ki_mw${i}" style="display:none"><label title="Aliado que o memoespírito avança em 100% (e recebe o buff de Apoio) quando a Charge dele chega a 100%. No próprio memoespírito não há avanço.">Apoio do Mem</label><select id="ki_m${i}"></select></div><div id="ki_gw${i}" style="display:none"><label title="O memoespírito é derrotado depois desta ação dele (vazio = nunca). O dono avança 25% e pode invocá-lo de novo.">Mem some após a ação nº</label><input id="ki_g${i}" type="number" min="1" step="1" inputmode="numeric" placeholder="nunca"></div><div id="ki_zdw${i}" style="display:none"><label title="% do HP máximo perdido a cada golpe (já com a redução da Zona). Com HP zerado na Zona o golpe fatal dispersa a Zona e devolve 50% do HP. 0 = sem dano.">Dano por golpe (% HP)</label><input id="ki_zd${i}" type="number" min="0" step="0.5" inputmode="decimal"></div><div id="ki_zhw${i}" style="display:none"><label title="% do HP máximo que ele recupera a cada ação de OUTRO aliado (cura do time). 0 = sem cura.">Cura por ação de aliado (% HP)</label><input id="ki_zh${i}" type="number" min="0" step="0.5" inputmode="decimal"></div><div id="ki_xw${i}" style="display:none"><label title="Eidolon especial (EX1): depois que um aliado ataca um inimigo com Crimson Knot, o Acheron faz um Follow-Up (+1 ponto), 1 vez por turno dela.">Eidolon especial (EX1)</label><select id="ki_x${i}"><option value="0">Não</option><option value="1">Sim</option></select></div><div id="ki_csw${i}" style="display:none"><label title="Along the Passing Shore (Caminho da Nihility): o Básico, a Skill e o Follow-Up dela aplicam Mirage Fizzle, que conta como debuff (+1 ponto externo).">Cone: Along the Passing Shore</label><select id="ki_cs${i}"><option value="0">Não</option><option value="1">Sim</option></select></div><div id="ki_tdw${i}" style="display:none"><label title="Hysilens, Silver Wolf E2 ou outra fonte que faz TODO ataque do time aplicar debuff. (A Zona do Mortenax Blade já entra sozinha.)">Time aplica debuff</label><select id="ki_td${i}"><option value="0">Não</option><option value="1">Sim</option></select></div></div>
<div class="row kr" id="ki_bw${i}" style="display:none"><div><label title="Ataques deste personagem que aplicam debuff em inimigos. Cada habilidade que aplica debuff dá +1 ponto de Slashed Dream ao Acheron (1 vez por uso; no máximo 2 pontos por ação). Ataque extra = Follow-Up (ex.: Archer); Memoespírito = ataques do memoespírito dele.">Aplica debuff (alimenta o Acheron)</label><div style="display:flex;gap:12px;flex-wrap:wrap">${[["B", "Básico"], ["S", "Skill"], ["U", "Ult"], ["F", "Ataque extra"], ["M", "Memoespírito"]].map(([L, t]) => `<label class="chk"><input type="checkbox" id="ki_b${i}_${L}"> ${t}</label>`).join("")}</div><div class="hint" id="ki_bh${i}" style="margin:2px 0 0"></div></div></div>
<div class="hint" id="ki_i${i}"></div></div>`).join("")}
<h2>🚀 Buffs de SPD (manual)</h2>
<div class="hint">Para o que não vem do kit: relíquias, Light Cones, buffs de outros personagens. O campo SPD de cada personagem deve ser a SPD <b>sem</b> buffs de batalha; aqui você soma o buff como SPD fixo. Duração em ações do próprio personagem (vazio = sempre). <b>Início</b> vale desde o começo da luta; <b>Após a ação nº</b> liga o buff depois dessa ação e vale para as próximas. Buffs em % ou com outros gatilhos continuam nas regras (ex.: <code>spd12x1</code>).</div>
${MB.map((j) => `<div class="row"><div style="flex:2"><label>Unidade</label><select id="mb_u${j}"></select></div><div><label>+SPD</label><input id="mb_f${j}" type="number" step="any" inputmode="decimal" placeholder="0"></div><div><label>Ações</label><input id="mb_t${j}" type="number" min="1" inputmode="numeric" placeholder="sempre"></div><div><label>Quando</label><select id="mb_w${j}"><option value="start">Início da luta</option><option value="after">Após a ação nº</option></select></div><div><label>Nº</label><input id="mb_n${j}" type="number" min="1" value="1"></div></div>`).join("")}`;
(document.getElementById("simh2") || anchor.previousElementSibling).before(card);

function read() {   // kits em uso: [{ slot, kit }]
  const nm = App.names(), out = [];
  SLOTS.forEach((i) => {
    const c = $("ki_k" + i).value; if (c === "none") return;
    const id = c === "auto" ? matchKit(nm[i] || "") : c; if (!id) return;
    out.push({ slot: i, kit: resolve(id, Number($("ki_e" + i).value), $("ki_t" + i).value === "Sim", $("ki_w" + i).value, undefined, { ex: $("ki_x" + i).value === "1", lc: $("ki_cs" + i).value === "1" ? "shore" : undefined }) });
  });
  return out;
}
function enInit(kit, i) { const en = kit.energy, p = $("ki_sp").value === "" ? 50 : Number($("ki_sp").value); return Math.round(Math.max(Math.min(en.max, Math.max(0, (en.max * p) / 100 + (en.start || 0) + (Number($("ki_n" + i).value) || 0))), (en.floor || 0) * en.max) * 100) / 100; }
const enTxt = (u, i) => (u && u.kit.energy && $("ki_en").checked ? ` · 🔋 Energia inicial ${enInit(u.kit, i)}/${u.kit.energy.max}` : "");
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
    $("ki_xr" + i).style.display = u ? "" : "none";   // DDD / Eagle / Skill avança: só para quem tem kit
    const hasAdv = !!(u && KITS[u.kit.id].S.adv); $("ki_sw" + i).style.display = hasAdv ? "" : "none";
    if (hasAdv) { const s = $("ki_s" + i), cur = s.value; s.innerHTML = `<option value="">— ninguém</option>` + SLOTS.filter((j) => j !== i && (j === 0 || nm[j] !== undefined)).map((j) => `<option value="${j}">${String(nm[j] || "Você").replace(/[&<>"]/g, "")}</option>`).join(""); s.value = [...s.options].some((o) => o.value === cur) ? cur : ""; }
    $("ki_nw" + i).style.display = $("ki_rw" + i).style.display = u && !u.kit.energy ? "none" : "";   // kit sem Energia (Acheron: Ult por pontos): sem campos de Energia/ERR
    const dddOk = lcOk(u && u.kit, "ddd"); $("ki_dw" + i).style.display = dddOk ? "" : "none"; if (!dddOk) $("ki_d" + i).value = "0";   // DDD é da Harmonia: personagem de outro Caminho não o equipa
    const hasZone = !!(u && KITS[u.kit.id].zone), ZK = hasZone ? KITS[u.kit.id].zone : null;
    [["zdw", "zd", "dmg"], ["zhw", "zh", "heal"]].forEach(([w, f, k]) => { $("ki_" + w + i).style.display = hasZone ? "" : "none"; if (hasZone) $("ki_" + f + i).placeholder = String(ZK[k]); });
    const hasEx = !!(u && KITS[u.kit.id].ex); $("ki_xw" + i).style.display = hasEx ? "" : "none"; if (!hasEx) $("ki_x" + i).value = "0";   // eidolon especial: só para quem tem
    const hasLc = !!(u && KITS[u.kit.id].lcFx && KITS[u.kit.id].lcFx.shore && lcOk(u.kit, "shore")); $("ki_csw" + i).style.display = hasLc ? "" : "none"; if (!hasLc) $("ki_cs" + i).value = "0";   // cone do Caminho certo
    $("ki_tdw" + i).style.display = u && KITS[u.kit.id].dream ? "" : "none"; if (!(u && KITS[u.kit.id].dream)) $("ki_td" + i).value = "0";
    { const D = u && u.kit.debuff, T = { B: "Básico", S: "Skill", U: "Ult", F: "Ataque extra", M: "Memoespírito" }, parts = []; if (D && D.own) parts.push("já aplica debuff em " + [...D.own].map((c) => T[c]).join(", ")); if (D && D.team) parts.push("todo ataque do time aplica debuff"); if (u && KITS[u.kit.id].zone) parts.push("na Zona todo ataque de aliado aplica debuff (automático)"); $("ki_bh" + i).textContent = parts.length ? "Do kit: " + parts.join(" · ") + "." : ""; }   // o que o kit já declara (não precisa marcar)
    const dreamSlots = used.filter((x) => KITS[x.kit.id].dream).map((x) => x.slot); $("ki_bw" + i).style.display = dreamSlots.length && !dreamSlots.includes(i) && (i === 0 || nm[i] !== undefined) ? "" : "none";   // “Aplica debuff”: só com um Acheron no time
    const hasMemo = !!(u && KITS[u.kit.id].memo); $("ki_mw" + i).style.display = $("ki_gw" + i).style.display = hasMemo ? "" : "none";
    if (hasMemo) { const s = $("ki_m" + i), cur = s.value; s.innerHTML = `<option value="">— ninguém</option>` + SLOTS.filter((j) => j === 0 || nm[j] !== undefined).map((j) => `<option value="${j}">${String(nm[j] || "Você").replace(/[&<>"]/g, "")}</option>`).join("") + `<option value="${20 + i}">${String(KITS[u.kit.id].memo.name).replace(/[&<>"]/g, "")} (sem avanço)</option>`; s.value = [...s.options].some((o) => o.value === cur) ? cur : ""; }
    [...$("ki_w" + i).options].forEach((o) => { o.hidden = o.value === "kit" && !(u && KITS[u.kit.id].S.enh); });   // "Início + Skill aprimorada" só existe para quem tem Skill aprimorada
    $("ki_i" + i).textContent = u ? `Kit aplicado: ${u.kit.name} · limite de SP +${u.kit.cap}${enTxt(u, i)}${u.kit.start ? ` · SP inicial +${u.kit.start}` : ""}${sb && wm !== "off" ? ` · ${sb.label}: SPD +${Math.round(sb.base * sb.pct) / 100} (${wm === "kit" && sb.turns ? `início + Skill aprimorada, ${sb.turns} ações` : "sempre ativo"})` : ""}` : "Sem kit (Básico +1 SP, Skill −1 SP).";
  });
}
function cycle(slot) {   // rótulos disponíveis no botão da ação (Archer: S até S5)
  const k = read().find((x) => x.slot === slot), m = k && k.kit.S.multi;
  return m ? ["", "B", "S", ...Array.from({ length: m - 1 }, (_, j) => "S" + (j + 2))] : null;   // Ult: só pelo ⚡
}
function buffs() {   // buffs manuais válidos: [{ slot, f, turns, on, n, src }]
  return MB.map((j) => ({ slot: Number($("mb_u" + j).value), f: Number($("mb_f" + j).value), turns: Number($("mb_t" + j).value) || 0, on: $("mb_w" + j).value, n: Number($("mb_n" + j).value) || 1, src: "manual " + (j + 1) }))
    .filter((b) => b.f && b.slot >= 0);
}
function ultAdv() { const o = {}; read().forEach((u) => { const all = lcOk(u.kit, "ddd") ? Number($("ki_d" + u.slot).value) || 0 : 0, self = Number($("ki_a" + u.slot).value) || 0; if (all || self) o[u.slot] = { all, self }; }); return o; }   // { slot: { all (DDD), self (Eagle) } }
function skillAdv() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].S.adv) { const v = $("ki_s" + u.slot).value; if (v !== "") o[u.slot] = Number(v); } }); return o; }   // { slot da Sparkle: slot do alvo }
function memoTarget() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].memo) { const v = $("ki_m" + u.slot).value; if (v !== "") o[u.slot] = Number(v); } }); return o; }   // { slot do dono: slot do aliado que o Apoio avança }
function memoGone() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].memo) { const v = Number($("ki_g" + u.slot).value); if (v >= 1) o[u.slot] = Math.floor(v); } }); return o; }   // { slot do dono: nº da ação do Mem depois da qual ele some }
function debuffMap() { const d = read(), dream = d.filter((u) => KITS[u.kit.id].dream).map((u) => u.slot), o = {}; if (!dream.length) return o; SLOTS.forEach((i) => { if (dream.includes(i)) return; const v = DB.filter((L) => $(`ki_b${i}_${L}`).checked).join(""); if (v) o[i] = v; }); return o; }
const DB = ["B", "S", "U", "F", "M"];   // tipos de ataque que podem aplicar debuff
function debuffAll() { return read().some((u) => KITS[u.kit.id].dream && $("ki_td" + u.slot).value === "1"); }   // o time inteiro aplica debuff (Hysilens, Silver Wolf E2…)   // { slot do aliado: "BSU" (ações que aplicam debuff) } — só com Acheron no time
function zoneCfg() { const o = {}; read().forEach((u) => { if (!KITS[u.kit.id].zone) return; const c = {}; [["dmg", "zd"], ["heal", "zh"]].forEach(([k, f]) => { const v = $("ki_" + f + u.slot).value; if (v !== "" && Number(v) >= 0) c[k] = Number(v); }); if (Object.keys(c).length) o[u.slot] = c; }); return o; }   // { slot do Mortenax Blade: { dmg, heal } } (% do HP máx.)
function setD(v) { refresh(); SLOTS.forEach((i) => { const x0 = (v && v[i]) || [], x = x0.length >= 8 ? [x0[0], x0[2], x0[3], x0[4], x0[6], x0[7]] : x0; DB.forEach((L) => { $(`ki_b${i}_${L}`).checked = String(x[0] || "").includes(L); }); $("ki_x" + i).value = x[1] || "0"; $("ki_cs" + i).value = x[2] || "0"; $("ki_td" + i).value = x[3] || "0"; $("ki_zd" + i).value = x[4] || ""; $("ki_zh" + i).value = x[5] || ""; }); refresh(); }   // setups antigos (8 campos) traziam golpes sofridos: agora são ataques registrados na linha do tempo e esses valores são ignorados
function setM(v) { refresh(); SLOTS.forEach((i) => { const x = (v && v[i]) || ["", ""]; $("ki_m" + i).value = x[0]; $("ki_g" + i).value = x[1]; }); refresh(); }
function setA(v) { refresh(); SLOTS.forEach((i) => { const x = (v && v[i]) || ["0", "0", ""]; $("ki_d" + i).value = x[0]; $("ki_a" + i).value = x[1]; $("ki_s" + i).value = x[2]; }); refresh(); }
function setB(b) { MB.forEach((j) => { const v = (b && b[j]) || ["0", "", "", "start", "1"]; ["u", "f", "t", "w", "n"].forEach((c, x) => { $("mb_" + c + j).value = v[x]; }); }); }
const ultCount = (key) => (ultList[key] || []).length;
function energy() { return $("ki_en").checked ? { startPct: $("ki_sp").value === "" ? 50 : Number($("ki_sp").value), cfg: Object.fromEntries(SLOTS.map((i) => [i, { start: Number($("ki_n" + i).value) || 0, err: Number($("ki_r" + i).value) || 0 }])) } : undefined; }
function setE(v) { $("ki_en").checked = !v || v[0] !== 0; SLOTS.forEach((i) => { const x = (v && v[i + 1]) || ["", ""]; $("ki_n" + i).value = x[0]; $("ki_r" + i).value = x[1]; }); $("ki_sp").value = v && v[5] != null ? v[5] : "50"; }
// ⚔ numa ação de inimigo: registra os ataques dele — tipo (Single / Blast / AoE), em quem e a Energia que cada atingido ganha (5/10/15/20/25 conforme o ataque).
// "todas as ações" vale para todas as ações daquele inimigo; "só esta ação" soma a ele. Vários ataques por ação, de tipos e Energias diferentes. Memoespírito em campo também pode ser o alvo (a Energia vai para o dono).
const EAT = { st: "Single", bl: "Blast", aoe: "AoE" }, EPRE = [0, 5, 10, 15, 20, 25];
let lastE = 10;   // a Energia do último ataque registrado vira o valor inicial do próximo
function eAtk() { const o = {}; Object.keys(eatk).forEach((k) => { if (eatk[k].length) o[k] = eatk[k].map((x) => ({ ...x })); }); return o; }   // { "inimigo:ação" | "inimigo:*": [{ t, s, e }] }
function atkCount(i, n) { return (eatk[i + ":*"] || []).length + (eatk[i + ":" + n] || []).length; }
function openAtk(btn) {
  const key = btn.dataset.k, ei = key.split(":")[0], tr = btn.closest("tr"), nx = tr.nextElementSibling, sim = $("sim");
  sim.querySelectorAll("tr.ed").forEach((x) => x.remove());
  if (nx && nx.classList.contains("ed") && nx.dataset.ak === key) return;   // segundo toque fecha
  const nm = (i) => esc(App.names()[i] || (i === 0 ? "Você" : "Aliado " + i)), slots = SLOTS.filter((i) => i === 0 || App.names()[i] !== undefined);
  const memos = read().filter((x) => x.kit.memo && slots.includes(x.slot)), mn = (s) => { const m = memos.find((x) => 20 + x.slot === Number(s)); return m ? `${esc(m.kit.memo.name)} (${nm(m.slot)})` : nm(s); };
  const row = (k, lab) => (eatk[k] || []).map((q, j) => `<div class="hint" style="margin:3px 0">⚔ ${lab} · ${EAT[q.t]}${q.t === "aoe" ? " (todos)" : " em " + mn(q.s)} · ${q.e > 0 ? "+" + q.e : "sem"} Energia <button class="ubt arm" type="button" data-i="${j}" data-k="${esc(k)}" data-r="${esc(key)}" title="remover este ataque">×</button></div>`).join("");
  const ed = document.createElement("tr"); ed.className = "ed"; ed.dataset.ak = key;
  ed.innerHTML = `<td colspan="3"><div style="max-width:340px">${row(ei + ":*", "todas as ações")}${row(key, "só esta ação")}<div class="hint" style="margin:3px 0">Single atinge o alvo · Blast o alvo e os vizinhos · AoE todos em campo. Cada atingido ganha a Energia abaixo (com ERR); atingir o memoespírito dá a Energia ao dono, e AoE pega dono e memoespírito (2 golpes).</div><div class="rl" style="grid-template-columns:1fr 1fr"><select class="at">${Object.keys(EAT).map((t) => `<option value="${t}">${EAT[t]}</option>`).join("")}</select><select class="as">${slots.map((i) => `<option value="${i}">${nm(i)}</option>`).join("") + memos.map((x) => `<option value="${20 + x.slot}">${mn(20 + x.slot)}</option>`).join("")}</select></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0"><label for="ae_in" style="margin:0">Energia por atingido</label><input id="ae_in" class="ae" type="number" min="0" step="any" inputmode="decimal" value="${lastE}" style="width:72px">${EPRE.map((v) => `<button class="ubt ape" type="button" data-v="${v}">${v}</button>`).join("")}</div><button class="ubt aadd" type="button" data-k="${esc(key)}" data-w="0">＋ só esta ação</button> <button class="ubt aadd" type="button" data-k="${esc(key)}" data-w="1">＋ todas as ações deste inimigo</button></div></td>`;
  tr.after(ed);
}
function atkEdit(e) {   // cliques no botão ⚔ e dentro do editor: registrar / remover
  const op = e.target.closest(".ea"); if (op) { openAtk(op); return; }
  const pre = e.target.closest(".ape"); if (pre) { pre.closest("tr.ed").querySelector(".ae").value = pre.dataset.v; return; }   // atalho de Energia: só preenche o campo
  const add = e.target.closest(".aadd"), rm = e.target.closest(".arm"); if (!add && !rm) return;
  const reopen = (key) => { const b = $("sim").querySelector(`.ea[data-k="${key}"]`); if (b) openAtk(b); };
  if (add) { const key = add.dataset.k, ed = add.closest("tr.ed"), k2 = add.dataset.w === "1" ? key.split(":")[0] + ":*" : key; lastE = Math.max(0, Number(ed.querySelector(".ae").value) || 0); (eatk[k2] = eatk[k2] || []).push({ t: ed.querySelector(".at").value, s: Number(ed.querySelector(".as").value), e: lastE }); App.rerender(); reopen(key); }
  else { const k2 = rm.dataset.k; eatk[k2].splice(Number(rm.dataset.i), 1); if (!eatk[k2].length) delete eatk[k2]; App.rerender(); reopen(rm.dataset.r); }
}
$("sim").addEventListener("click", atkEdit);
// ⚡ numa ação: mini-editor com as Ults marcadas ali (quem usa + quando) — qualquer personagem com kit, quantas vezes quiser
const POSTXT = (at, nm) => (at === -1 ? "antes do turno" : at === 0 ? "depois do início do turno, antes de gastar SP" : at === 9 ? "no fim da ação" : `depois do uso ${at} da Skill`);
function openUlt(btn) {
  const key = btn.dataset.k, tr = btn.closest("tr"), nx = tr.nextElementSibling, sim = $("sim");
  sim.querySelectorAll("tr.ed").forEach((x) => x.remove());
  if (nx && nx.classList.contains("ed") && nx.dataset.uk === key) return;   // segundo toque fecha
  const ks = read(), mx = Math.max(1, ...ks.map((x) => x.kit.S.multi || 1)), nm = (i) => esc(App.names()[i] || (i === 0 ? "Você" : "Aliado " + i));
  const pos = [-1, 0, ...Array.from({ length: mx }, (_, j) => j + 1), 9];
  const ed = document.createElement("tr"); ed.className = "ed"; ed.dataset.uk = key;
  const list = (ultList[key] || []).map((q, i) => { const k = ks.find((x) => x.slot === q.slot); return `<div class="hint" style="margin:3px 0">⚡ ${esc(k ? k.kit.name : "?")} · ${POSTXT(q.at)} <button class="ubt urm" type="button" data-i="${i}" data-k="${esc(key)}" title="remover esta Ult">×</button></div>`; }).join("");
  ed.innerHTML = `<td colspan="3">${list}${ks.length ? `<div class="rl" style="grid-template-columns:1fr 1fr"><select class="uc">${ks.map((x) => `<option value="${x.slot}">${esc(x.kit.name)} (${nm(x.slot)})${x.kit.energy ? ` · ${x.kit.energy.max} energia` : ""}</option>`).join("")}</select><select class="up">${pos.map((v) => `<option value="${v}">${POSTXT(v)}</option>`).join("")}</select></div><button class="ubt uadd" type="button" data-k="${esc(key)}">＋ marcar Ult</button>` : `<div class="hint">Nenhum personagem com kit: escolha os kits no card “🧩 Kits”.</div>`}</td>`;
  tr.after(ed);
}
function ultEdit(e) {   // cliques dentro do editor: marcar / remover
  const add = e.target.closest(".uadd"), rm = e.target.closest(".urm"); if (!add && !rm) return;
  const key = (add || rm).dataset.k;
  if (add) { const ed = add.closest("tr.ed"); (ultList[key] = ultList[key] || []).push({ slot: Number(ed.querySelector(".uc").value), at: Number(ed.querySelector(".up").value) }); }
  else { ultList[key].splice(Number(rm.dataset.i), 1); if (!ultList[key].length) delete ultList[key]; }
  App.rerender(); const b = $("sim").querySelector(`.ub[data-k="${key}"]`); if (b) openUlt(b);
}
$("sim").addEventListener("click", ultEdit);
function setK(k) {
  SLOTS.forEach((i) => { const v = (k && k[i]) || ["auto", "0", "Não", "always"]; $("ki_k" + i).value = v[0]; $("ki_e" + i).value = v[1]; $("ki_t" + i).value = v[2]; $("ki_w" + i).value = v[3] || "always"; });
  refresh();
}
card.addEventListener("change", () => { refresh(); App.rerender(); });
card.addEventListener("focusin", refresh);
card.addEventListener("input", (e) => { if (/^(mb_|ki_[nr])/.test(e.target.id)) App.rerender(); });
document.addEventListener("input", (e) => { if (!card.contains(e.target)) refresh(); });
// os kits entram nos setups salvos e nos links (chave k); estados sem k voltam ao padrão
HSRApp.on("snap", (o) => { o.k = SLOTS.map((i) => [$("ki_k" + i).value, $("ki_e" + i).value, $("ki_t" + i).value, $("ki_w" + i).value]); o.ul = JSON.parse(JSON.stringify(ultList)); o.ad = SLOTS.map((i) => [$("ki_d" + i).value, $("ki_a" + i).value, $("ki_s" + i).value]); o.mm = SLOTS.map((i) => [$("ki_m" + i).value, $("ki_g" + i).value]); o.dz = SLOTS.map((i) => [DB.filter((L) => $(`ki_b${i}_${L}`).checked).join(""), $("ki_x" + i).value, $("ki_cs" + i).value, $("ki_td" + i).value, $("ki_zd" + i).value, $("ki_zh" + i).value]); o.en = [$("ki_en").checked ? 1 : 0, ...SLOTS.map((i) => [$("ki_n" + i).value, $("ki_r" + i).value]), $("ki_sp").value]; o.ea = JSON.parse(JSON.stringify(eatk)); o.b = MB.map((j) => ["u", "f", "t", "w", "n"].map((c) => $("mb_" + c + j).value)); });
const onRestore = (o) => {
  Object.keys(ults).forEach((x) => delete ults[x]); Object.keys(ultList).forEach((x) => delete ultList[x]);
  Object.assign(ultList, JSON.parse(JSON.stringify((o && o.ul) || {})));
  Object.keys(eatk).forEach((x) => delete eatk[x]); Object.assign(eatk, JSON.parse(JSON.stringify((o && o.ea) || {})));   // ataques inimigos registrados
  const he0 = o && o.en && Number(o.en[6]) > 0 ? Number(o.en[6]) : 0; if (he0) Object.values(eatk).forEach((l) => l.forEach((x) => { if (x.e === undefined) x.e = he0; }));   // setups antigos tinham a Energia por golpe num campo global: vira a Energia dos ataques já registrados
  setK(o && o.k); setB(o && o.b); setE(o && o.en); setA(o && o.ad); setM(o && o.mm); setD(o && o.dz);
  const bank = read().find((x) => x.kit.bank);   // links antigos: ⚡ numérico era sempre da Sparkle (kit com SP guardado)
  // links/setups antigos: rótulo "U" virou Ult pelo ⚡ (no início da ação do próprio personagem); em turno extra "U" nunca fez nada
  const lab = App.labels; if (lab) Object.keys(lab).forEach((key) => { if (lab[key] !== "U") return; delete lab[key]; const slot = Number(key.split(":")[0]); if (!/x/.test(key) && read().some((x) => x.slot === slot)) (ultList[key] = ultList[key] || []).push({ slot, at: 0 }); });
  if (bank && o && o.u) Object.keys(o.u).forEach((k) => { if (o.u[k] !== "" && o.u[k] != null) (ultList[k] = ultList[k] || []).push({ slot: bank.slot, at: Number(o.u[k]) }); });
};   // estados sem k voltam ao padrão
HSRApp.on("restore", onRestore);
window.HSRKits = { ultAdv, skillAdv, memoTarget, memoGone, debuffMap, debuffAll, zoneCfg, eAtk, atkCount, openAtk, read, cycle, openUlt, ultCount, energy, ults, ultList, buffs, resolve };
refresh();
// link ?x=… : a página restaura antes de este arquivo carregar, então os kits (kits, Ults, DDD/Eagle, Energia) ficavam de fora; restaura de novo agora
try { const X = new URLSearchParams(location.search).get("x"); if (X) { onRestore(JSON.parse(decodeURIComponent(escape(atob(X))))); HSRApp.rerender(); } } catch (e) { /* link inválido: segue com o padrão */ }
})();
