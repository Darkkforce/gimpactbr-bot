// vel/kits.js — TELA dos kits (contagem de SP): escolha de kit/eidolon/técnica por personagem, buffs manuais de SPD e botões de Ult.
// Os dados ficam em kits.data.js, a lógica em kits.core.js e as mecânicas próprias em mechanics.js. Aqui só há interface.
(function () {
const Core = typeof module !== "undefined" ? require("./kits.core.js") : window.HSRKitsCore;
const { KITS, resolve, matchKit, lcOk, lcList, LC } = Core;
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
${SLOTS.map((i) => `<div class="kc c${i}"><div class="row kr"><div style="flex:2 1 150px"><label id="ki_l${i}"></label><select id="ki_k${i}"><option value="auto">Auto (pelo nome)</option><option value="none">Nenhum</option>${KO.map((k) => `<option value="${k}">${KITS[k].name}</option>`).join("")}</select></div>
<div><label>Eidolon</label><select id="ki_e${i}">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select></div>
<div><label>Técnica</label><select id="ki_t${i}"><option>Não</option><option>Sim</option></select></div>
<div id="ki_nw${i}"><label title="Energia inicial extra, somada aos 50% e ao que o kit dá">Energia extra</label><input id="ki_n${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div><div id="ki_rw${i}"><label title="Bônus de regeneração de energia (ERR) em %: 19 = +19%, todo ganho de energia × 1,19. Deixe vazio se não tem.">ERR extra %</label><input id="ki_r${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div>
<div id="ki_ww${i}" style="display:none"><label>Buff de SPD</label><select id="ki_w${i}"><option value="always">Sempre ativo</option><option value="kit">Início + Skill aprimorada</option><option value="off">Desligado</option></select></div></div>
<div class="kmore" id="ki_mo${i}" role="button" tabindex="0" aria-expanded="false" title="Mostrar/esconder o Cone de Luz, HP/DEF e as opções deste kit"><b>⚙ Cone e ajustes</b><span class="ks" id="ki_sm${i}"></span><i aria-hidden="true">▾</i></div><div class="kadv" id="ki_adv${i}">
<div class="row kr" id="ki_xr${i}" style="display:none"><div id="ki_cw${i}" style="flex:2 1 170px"><label title="Light Cone do personagem: a lista mostra os cones do Caminho dele. Novos cones entram no registro LC (kits.core.js).">Cone de Luz</label><select id="ki_lc${i}"></select></div><div id="ki_lsw${i}" style="display:none"><label>Superposição</label><select id="ki_ls${i}"></select></div><div><label title="Conjunto Eagle of Twilight Line (4 peças): depois da Ult, avança a ação de quem usou">Relíquia (Eagle)</label><select id="ki_a${i}"><option value="0">—</option><option value="${PRE.eagle}">Eagle · ${PRE.eagle}%</option></select></div><div id="ki_sw${i}" style="display:none"><label title="Aliado que a Skill avança em 50% (nela mesma não avança)">Skill avança</label><select id="ki_s${i}"></select></div><div id="ki_mw${i}" style="display:none"><label title="Aliado que o memoespírito avança em 100% (e recebe o buff de Apoio) quando a Charge dele chega a 100%. No próprio memoespírito não há avanço.">Apoio do Mem</label><select id="ki_m${i}"></select></div><div id="ki_gw${i}" style="display:none"><label id="ki_gl${i}" title="O memoespírito é derrotado depois desta ação dele (vazio = nunca). O dono avança 25% e pode invocá-lo de novo.">Mem some após a ação nº</label><input id="ki_g${i}" type="number" min="1" step="1" inputmode="numeric" placeholder="nunca"></div><div id="ki_zdw${i}" style="display:none"><label title="% do HP máximo perdido a cada golpe (já com a redução da Zona). Com HP zerado na Zona o golpe fatal dispersa a Zona e devolve 50% do HP. 0 = sem dano.">Dano por golpe (% HP)</label><input id="ki_zd${i}" type="number" min="0" step="0.5" inputmode="decimal"></div><div id="ki_zhw${i}" style="display:none"><label title="% do HP máximo que ele recupera a cada ação de OUTRO aliado (cura do time). 0 = sem cura.">Cura por ação de aliado (% HP)</label><input id="ki_zh${i}" type="number" min="0" step="0.5" inputmode="decimal"></div><div id="ki_xw${i}" style="display:none"><label title="Eidolon especial (EX1): depois que um aliado ataca um inimigo com Crimson Knot, o Acheron faz um Follow-Up (+1 ponto), 1 vez por turno dela.">Eidolon especial (EX1)</label><select id="ki_x${i}"><option value="0">Não</option><option value="1">Sim</option></select></div><div id="ki_tdw${i}" style="display:none"><label title="Hysilens, Silver Wolf E2 ou outra fonte que faz TODO ataque do time aplicar debuff. (A Zona do Mortenax Blade já entra sozinha.)">Time aplica debuff</label><select id="ki_td${i}"><option value="0">Não</option><option value="1">Sim</option></select></div><div class="hint" id="ki_lh${i}" style="flex:1 1 100%;margin:2px 0 0"></div></div>
<div class="row kr" id="ki_bw${i}" style="display:none"><div><label title="Ataques deste personagem que aplicam debuff em inimigos. Cada habilidade que aplica debuff dá +1 ponto de Slashed Dream ao Acheron (1 vez por uso; no máximo 2 pontos por ação). Ataque extra = Follow-Up (ex.: Archer); Memoespírito = ataques do memoespírito dele.">Aplica debuff (alimenta o Acheron)</label><div style="display:flex;gap:12px;flex-wrap:wrap">${[["B", "Básico"], ["S", "Skill"], ["U", "Ult"], ["F", "Ataque extra"], ["M", "Memoespírito"]].map(([L, t]) => `<label class="chk"><input type="checkbox" id="ki_b${i}_${L}"> ${t}</label>`).join("")}</div><div class="hint" id="ki_bh${i}" style="margin:2px 0 0"></div></div></div>
<div class="row kr" id="ki_dr${i}" style="display:none"><div><label title="Ataques deste personagem que aplicam redução de DEF nos inimigos. A simulação acompanha a duração do DEF− e avisa quando ele acaba; cones como o Tutorial só valem com DEF− ativo.">Aplica DEF− (para efeitos de cone)</label><div style="display:flex;gap:12px;flex-wrap:wrap">${[["B", "Básico"], ["S", "Skill"], ["U", "Ult"], ["F", "Ataque extra"], ["M", "Memoespírito"]].map(([L, t]) => `<label class="chk"><input type="checkbox" id="ki_f${i}_${L}"> ${t}</label>`).join("")}</div></div><div><label title="Quantos turnos de inimigo o DEF− dura (cada ação de inimigo desconta 1; reaplicar renova). Vazio = 2.">Duração (turnos de inimigo)</label><input id="ki_fd${i}" type="number" min="1" step="1" inputmode="numeric" placeholder="2"></div></div>
<div class="row kr" id="ki_sr${i}" style="display:none"><div><label title="HP máximo do personagem na luta (sem buffs de batalha). Usado só por mecânicas que consomem ou perdem HP (Castorice).">HP</label><input id="ki_hp${i}" type="number" min="1" step="any" inputmode="decimal" placeholder="—"></div><div><label title="DEF do personagem. O dano de cada golpe do inimigo é reduzido por DEF ÷ (DEF + 200 + 10 × nível do inimigo).">DEF</label><input id="ki_df${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div><div id="ki_hbw${i}" style="display:none"><label title="Bônus de cura (Outgoing Healing Boost) em %: 20 = +20%. Soma com os bônus condicionais do kit (+25% em alvo com ≤ 50% de HP e +1% por SPD acima de 200 da Hyacine). Vale para a Hyacine, a Little Ica e o Netherwing ao sair (bônus da Castorice).">Bônus de cura %</label><input id="ki_hb${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div></div>
<div class="row kr" id="ki_nr${i}" style="display:none"><div style="flex:2 1 170px"><label title="Como o Newbud (HP perdido pelos aliados) é calculado. Por HP: usa o HP/DEF dos aliados e o dano que você registra em cada ataque inimigo (⚔). Manual: você diz quantos % do Newbud máx. cada evento rende.">Newbud</label><select id="ki_nm${i}"><option value="hp">Por HP e dano (⚔)</option><option value="manual">Manual (% do máx.)</option></select></div><div><label title="Newbud máximo = 5,3125 × (maior nível da equipe)²; 34000 no nível 80. Vazio = valor do kit.">Newbud máx.</label><input id="ki_nx${i}" type="number" min="1" step="any" inputmode="decimal" placeholder="34000"></div><div class="nbm"><label title="Modo manual: % do Newbud máx. que a Skill rende (Boneclaw: 40%)">% por Skill</label><input id="ki_ns${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="30"></div><div class="nbm"><label title="Modo manual: % do Newbud máx. que cada golpe inimigo rende">% por golpe sofrido</label><input id="ki_nh${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="8"></div></div>
</div>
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
    out.push({ slot: i, kit: resolve(id, Number($("ki_e" + i).value), $("ki_t" + i).value === "Sim", $("ki_w" + i).value, undefined, { ex: $("ki_x" + i).value === "1", lc: $("ki_lc" + i).value || undefined, ls: Number($("ki_ls" + i).value) || 1 }) });
  });
  return out;
}
let teamEn = 0;   // Energia no início da luta para todos os aliados (cones Fine Fruit / Past Self in Mirror), soma dos portadores
function enInit(kit, i) { const en = kit.energy, p = $("ki_sp").value === "" ? 50 : Number($("ki_sp").value); return Math.round(Math.max(Math.min(en.max, Math.max(0, (en.max * p) / 100 + (en.start || 0) + teamEn + (Number($("ki_n" + i).value) || 0))), (en.floor || 0) * en.max) * 100) / 100; }
const enTxt = (u, i) => (u && u.kit.energy && $("ki_en").checked ? ` · 🔋 Energia inicial ${enInit(u.kit, i)}/${u.kit.energy.max}` : "");
function refresh() {
  const nm = App.names(), used = read(); teamEn = used.reduce((t, x) => t + (x.kit.teamEn || 0), 0);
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
    $("ki_xr" + i).style.display = u ? "" : "none";   // cone / Eagle / Skill avança: só para quem tem kit
    const hasAdv = !!(u && KITS[u.kit.id].S.adv); $("ki_sw" + i).style.display = hasAdv ? "" : "none";
    if (hasAdv) { const s = $("ki_s" + i), cur = s.value; s.innerHTML = `<option value="">— ninguém</option>` + SLOTS.filter((j) => j !== i && (j === 0 || nm[j] !== undefined)).map((j) => `<option value="${j}">${String(nm[j] || "Você").replace(/[&<>"]/g, "")}</option>`).join(""); s.value = [...s.options].some((o) => o.value === cur) ? cur : ""; }
    $("ki_nw" + i).style.display = $("ki_rw" + i).style.display = u && !u.kit.energy ? "none" : "";   // kit sem Energia (Acheron: Ult por pontos): sem campos de Energia/ERR
    { const sel = $("ki_lc" + i), cur = sel.value, ids = u ? lcList(u.kit) : [], path = u && KITS[u.kit.id].path;   // lista de cones do Caminho do personagem
      sel.disabled = !ids.length;
      sel.innerHTML = ids.length ? `<option value="">— nenhum</option>` + ids.map((id) => `<option value="${id}">${esc(LC[id].name)}</option>`).join("") : `<option value="">nenhum cone cadastrado${path ? " (" + esc(path) + ")" : ""}</option>`;
      sel.value = ids.includes(cur) ? cur : "";
      const C = LC[sel.value], ss = $("ki_ls" + i), cs = ss.value;
      $("ki_lsw" + i).style.display = C && C.sup ? "" : "none";
      ss.innerHTML = C && C.sup ? C.sup.map((v, n) => `<option value="${n + 1}">S${n + 1} · ${C.label(v)}</option>`).join("") : "";
      ss.value = C && C.sup && Number(cs) >= 1 && Number(cs) <= C.sup.length ? cs : "1";
      $("ki_lh" + i).textContent = C && C.desc ? C.desc(C.sup ? C.sup[Number(ss.value) - 1] : 0) : ""; }
    const hasZone = !!(u && KITS[u.kit.id].zone), ZK = hasZone ? KITS[u.kit.id].zone : null;
    [["zdw", "zd", "dmg"], ["zhw", "zh", "heal"]].forEach(([w, f, k]) => { $("ki_" + w + i).style.display = hasZone ? "" : "none"; if (hasZone) $("ki_" + f + i).placeholder = String(ZK[k]); });
    const hasEx = !!(u && KITS[u.kit.id].ex); $("ki_xw" + i).style.display = hasEx ? "" : "none"; if (!hasEx) $("ki_x" + i).value = "0";   // eidolon especial: só para quem tem
    $("ki_tdw" + i).style.display = u && KITS[u.kit.id].dream ? "" : "none"; if (!(u && KITS[u.kit.id].dream)) $("ki_td" + i).value = "0";
    { const D = u && u.kit.debuff, T = { B: "Básico", S: "Skill", U: "Ult", F: "Ataque extra", M: "Memoespírito" }, parts = []; if (D && D.own) parts.push("já aplica debuff em " + [...D.own].map((c) => T[c]).join(", ")); if (D && D.team) parts.push("todo ataque do time aplica debuff"); if (u && KITS[u.kit.id].zone) parts.push("na Zona todo ataque de aliado aplica debuff (automático)"); $("ki_bh" + i).textContent = parts.length ? "Do kit: " + parts.join(" · ") + "." : ""; }   // o que o kit já declara (não precisa marcar)
    const dreamSlots = used.filter((x) => KITS[x.kit.id].dream).map((x) => x.slot); $("ki_bw" + i).style.display = dreamSlots.length && !dreamSlots.includes(i) && (i === 0 || nm[i] !== undefined) ? "" : "none";   // “Aplica debuff”: só com um Acheron no time
    $("ki_dr" + i).style.display = used.some((x) => x.kit.defWatch) && (i === 0 || nm[i] !== undefined) ? "" : "none";   // “Aplica DEF−”: só com algum cone que depende de DEF− equipado
    { const nbOn = used.some((x) => KITS[x.kit.id].nb), has = i === 0 || nm[i] !== undefined; $("ki_sr" + i).style.display = nbOn && has ? "" : "none";   // HP/DEF: só com Castorice no time
      { const K = u && KITS[u.kit.id], heals = !!(K && (K.soar || (K.nb && K.nb.exitFlat !== undefined))); $("ki_hbw" + i).style.display = heals ? "" : "none"; }   // Bônus de cura: só para quem cura (Hyacine; Castorice, pela cura do Netherwing ao sair)
      const mine = !!(u && KITS[u.kit.id].nb); $("ki_nr" + i).style.display = mine ? "" : "none"; if (mine) { const nb = KITS[u.kit.id].nb, man = $("ki_nm" + i).value === "manual"; $("ki_nr" + i).querySelectorAll(".nbm").forEach((e) => { e.style.display = man ? "" : "none"; }); $("ki_nx" + i).placeholder = String(nb.max); $("ki_ns" + i).placeholder = String(nb.mSkill); $("ki_nh" + i).placeholder = String(nb.mHit); } }
    const hasMemo = !!(u && KITS[u.kit.id].memo), hasIca = !!(u && KITS[u.kit.id].soar); $("ki_mw" + i).style.display = hasMemo ? "" : "none"; $("ki_gw" + i).style.display = hasMemo || hasIca ? "" : "none";
    { const gl = $("ki_gl" + i); gl.textContent = hasIca ? "Little Ica some após a ação nº (da dona)" : "Mem some após a ação nº"; gl.title = hasIca ? "A Little Ica é derrotada depois desta ação da Hyacine (vazio = nunca). A Hyacine avança 30% e a próxima Skill/Ult a invoca de novo (+15 de Energia)." : "O memoespírito é derrotado depois desta ação dele (vazio = nunca). O dono avança 25% e pode invocá-lo de novo."; }
    if (hasMemo) { const s = $("ki_m" + i), cur = s.value; s.innerHTML = `<option value="">— ninguém</option>` + SLOTS.filter((j) => j === 0 || nm[j] !== undefined).map((j) => `<option value="${j}">${String(nm[j] || "Você").replace(/[&<>"]/g, "")}</option>`).join("") + `<option value="${20 + i}">${String(KITS[u.kit.id].memo.name).replace(/[&<>"]/g, "")} (sem avanço)</option>`; s.value = [...s.options].some((o) => o.value === cur) ? cur : ""; }
    [...$("ki_w" + i).options].forEach((o) => { o.hidden = o.value === "kit" && !(u && KITS[u.kit.id].S.enh); });   // "Início + Skill aprimorada" só existe para quem tem Skill aprimorada
    { const adv = $("ki_adv" + i), any = [...adv.children].some((r) => r.style.display !== "none"); $("ki_mo" + i).style.display = any ? "" : "none"; adv.style.display = any ? "" : "none";   // resumo do que está escondido em “⚙ Cone e ajustes”
      const C = LC[$("ki_lc" + i).value], hp = Number($("ki_hp" + i).value), df = Number($("ki_df" + i).value), sm = [];
      if (C) sm.push(`${C.name}${C.sup ? " S" + $("ki_ls" + i).value : ""}`);
      if (u && KITS[u.kit.id].nb) sm.push(`Newbud ${$("ki_nm" + i).value === "manual" ? "manual" : "por HP"}`);
      if (($("ki_sr" + i).style.display !== "none") && hp > 0) sm.push(`HP ${hp} · DEF ${df > 0 ? df : 0}`);
      if ($("ki_hbw" + i).style.display !== "none" && Number($("ki_hb" + i).value) > 0) sm.push(`Cura +${Number($("ki_hb" + i).value)}%`);
      if ($("ki_sr" + i).style.display !== "none" && !(hp > 0) && (i === 0 || nm[i] !== undefined)) sm.push("⚠ HP não informado");
      if (u && KITS[u.kit.id].soar && $("ki_g" + i).value !== "") sm.push(`Little Ica some na ação ${$("ki_g" + i).value}`);
      $("ki_sm" + i).textContent = sm.length ? sm.join(" · ") : "sem ajustes"; }
    $("ki_i" + i).textContent = u ? `Kit aplicado: ${u.kit.name} · limite de SP +${u.kit.cap}${enTxt(u, i)}${u.kit.start ? ` · SP inicial +${u.kit.start}` : ""}${sb && wm !== "off" ? ` · ${sb.label}: SPD +${Math.round(sb.base * sb.pct) / 100} (${wm === "kit" && sb.turns ? `início + Skill aprimorada, ${sb.turns} ações` : "sempre ativo"})` : ""}` : "Sem kit (Básico +1 SP, Skill −1 SP).";
  });
}
function cycle(slot) {   // rótulos disponíveis no botão da ação (Archer: S até S5)
  if (slot >= 11) { const o = read().find((x) => x.slot === slot - 11); return o && o.kit.nb ? ["", "B", "S2", "S3", "SA"] : null; }   // Netherwing (unidade i = 10 + slot do dono): Breath ×1 (padrão) → Garra → Breath ×2 → ×3 → até explodir
  const k = read().find((x) => x.slot === slot), m = k && k.kit.S.multi;
  return m ? ["", "B", "S", ...Array.from({ length: m - 1 }, (_, j) => "S" + (j + 2))] : null;   // Ult: só pelo ⚡
}
function buffs() {   // buffs manuais válidos: [{ slot, f, turns, on, n, src }]
  return MB.map((j) => ({ slot: Number($("mb_u" + j).value), f: Number($("mb_f" + j).value), turns: Number($("mb_t" + j).value) || 0, on: $("mb_w" + j).value, n: Number($("mb_n" + j).value) || 1, src: "manual " + (j + 1) }))
    .filter((b) => b.f && b.slot >= 0);
}
function ultAdv() { const o = {}; read().forEach((u) => { const all = u.kit.advAll || 0, self = Number($("ki_a" + u.slot).value) || 0; if (all || self) o[u.slot] = { all, self }; }); return o; }   // { slot: { all (DDD), self (Eagle) } }
function skillAdv() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].S.adv) { const v = $("ki_s" + u.slot).value; if (v !== "") o[u.slot] = Number(v); } }); return o; }   // { slot da Sparkle: slot do alvo }
function memoTarget() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].memo) { const v = $("ki_m" + u.slot).value; if (v !== "") o[u.slot] = Number(v); } }); return o; }   // { slot do dono: slot do aliado que o Apoio avança }
function memoGone() { const o = {}; read().forEach((u) => { if (KITS[u.kit.id].memo || KITS[u.kit.id].soar) { const v = Number($("ki_g" + u.slot).value); if (v >= 1) o[u.slot] = Math.floor(v); } }); return o; }   // { slot do dono: nº da ação do Mem depois da qual ele some }
function debuffMap() { const d = read(), dream = d.filter((u) => KITS[u.kit.id].dream).map((u) => u.slot), o = {}; if (!dream.length) return o; SLOTS.forEach((i) => { if (dream.includes(i)) return; const v = DB.filter((L) => $(`ki_b${i}_${L}`).checked).join(""); if (v) o[i] = v; }); return o; }
const DB = ["B", "S", "U", "F", "M"];   // tipos de ataque que podem aplicar debuff
function debuffAll() { return read().some((u) => KITS[u.kit.id].dream && $("ki_td" + u.slot).value === "1"); }   // o time inteiro aplica debuff (Hysilens, Silver Wolf E2…)   // { slot do aliado: "BSU" (ações que aplicam debuff) } — só com Acheron no time
function zoneCfg() { const o = {}; read().forEach((u) => { if (!KITS[u.kit.id].zone) return; const c = {}; [["dmg", "zd"], ["heal", "zh"]].forEach(([k, f]) => { const v = $("ki_" + f + u.slot).value; if (v !== "" && Number(v) >= 0) c[k] = Number(v); }); if (Object.keys(c).length) o[u.slot] = c; }); return o; }   // { slot do Mortenax Blade: { dmg, heal } } (% do HP máx.)
function defDown() { const o = {}; if (!read().some((x) => x.kit.defWatch)) return o; SLOTS.forEach((i) => { const v = DB.filter((L) => $(`ki_f${i}_${L}`).checked).join(""); if (v) o[i] = v; }); return o; }   // { slot: "BSU" }: ataques que aplicam DEF−
function defTurns() { const o = {}; if (!read().some((x) => x.kit.defWatch)) return o; SLOTS.forEach((i) => { const v = Math.floor(Number($("ki_fd" + i).value)); if (v >= 1) o[i] = v; }); return o; }   // { slot: turnos de inimigo que o DEF− dura } (vazio = 2)
const hasNb = () => read().some((x) => KITS[x.kit.id].nb);
function nbCfg() { const o = {}; read().forEach((u) => { if (!KITS[u.kit.id].nb) return; const i = u.slot, g = (f) => { const v = $(f + i).value; return v !== "" && Number(v) >= 0 ? Number(v) : undefined; }; const c = { mode: $("ki_nm" + i).value }; [["max", "ki_nx"], ["skill", "ki_ns"], ["hit", "ki_nh"]].forEach(([k, f]) => { const v = g(f); if (v !== undefined) c[k] = v; }); o[i] = c; }); return o; }   // { slot da Castorice: { mode, max, skill, hit } }
function stats() { const o = {}; if (!hasNb()) return o; SLOTS.forEach((i) => { const h = Number($("ki_hp" + i).value), d = Number($("ki_df" + i).value), b = $("ki_hbw" + i).style.display === "none" ? 0 : Number($("ki_hb" + i).value); if (h > 0 || d > 0 || b > 0) o[i] = { hp: h > 0 ? h : 0, def: d > 0 ? d : 0, heal: b > 0 ? b : 0 }; }); return o; }   // { slot: { hp, def, heal } } — só com Castorice no time; heal = Bônus de cura em % (só de quem cura)
function enemyLv() { const v = Math.floor(Number(lastLv)); return hasNb() && v >= 1 ? v : undefined; }
function setN(o) {   // Castorice (modo/Newbud máx./% manuais), HP e DEF por personagem e nível do inimigo
  lastLv = o && Number(o.el) >= 1 ? Math.floor(Number(o.el)) : 80;
  SLOTS.forEach((i) => { let c = (o && o.nbc && o.nbc[i]) || []; if (c.length === 5) c = [c[0], c[1], c[3], c[4]];   // formato antigo tinha "casts" no meio
    const h = (o && o.sh && o.sh[i]) || []; $("ki_nm" + i).value = c[0] === "manual" ? "manual" : "hp"; ["nx", "ns", "nh"].forEach((f, x) => { $("ki_" + f + i).value = c[x + 1] == null ? "" : c[x + 1]; }); $("ki_hp" + i).value = h[0] == null ? "" : h[0]; $("ki_df" + i).value = h[1] == null ? "" : h[1]; $("ki_hb" + i).value = h[2] == null ? "" : h[2]; });
  refresh();
}
function setT(v, tc) {   // DEF− por personagem: v = [["BS", turnos]…]; setups antigos (tc) traziam [nível do Tutorial, "BS"]
  SLOTS.forEach((i) => { const x = (v && v[i]) || (tc && tc[i] && [tc[i][1], ""]) || []; DB.forEach((L) => { $(`ki_f${i}_${L}`).checked = String(x[0] || "").includes(L); }); $("ki_fd" + i).value = x[1] || ""; }); refresh();
}
function setL(v, ad, dz, tc) {   // cones: v = [[id, superposição]…]; setups antigos: DDD em ad[0] (%), Shore em dz[2], Tutorial em tc[0] (nível)
  refresh();
  SLOTS.forEach((i) => {
    let id = "", n = 1;
    if (v && v[i]) { id = v[i][0] || ""; n = Number(v[i][1]) || 1; }
    else {
      const a0 = Number(ad && ad[i] && ad[i][0]) || 0, t0 = Number(tc && tc[i] && tc[i][0]) || 0, d0 = (dz && dz[i] && dz[i][2]) === "1";
      if (a0) { id = "ddd"; n = Math.max(1, LC.ddd.sup.indexOf(a0) + 1); } else if (t0) { id = "tut"; n = t0; } else if (d0) id = "shore";
    }
    $("ki_lc" + i).value = id; if ($("ki_lc" + i).value !== id) $("ki_lc" + i).value = "";   // cone de outro Caminho / sem kit: fica sem cone
    refresh(); $("ki_ls" + i).value = String(n); refresh();
  });
}
function setD(v) { refresh(); SLOTS.forEach((i) => { const x0 = (v && v[i]) || [], x = x0.length >= 8 ? [x0[0], x0[2], x0[3], x0[4], x0[6], x0[7]] : x0; DB.forEach((L) => { $(`ki_b${i}_${L}`).checked = String(x[0] || "").includes(L); }); $("ki_x" + i).value = x[1] || "0"; $("ki_td" + i).value = x[3] || "0"; $("ki_zd" + i).value = x[4] || ""; $("ki_zh" + i).value = x[5] || ""; }); refresh(); }   // setups antigos (8 campos) traziam golpes sofridos: agora são ataques registrados na linha do tempo e esses valores são ignorados
function setM(v) { refresh(); SLOTS.forEach((i) => { const x = (v && v[i]) || ["", ""]; $("ki_m" + i).value = x[0]; $("ki_g" + i).value = x[1]; }); refresh(); }
function setA(v) { refresh(); SLOTS.forEach((i) => { const x = (v && v[i]) || ["0", "0", ""]; $("ki_a" + i).value = x[1]; $("ki_s" + i).value = x[2]; }); refresh(); }   // x[0] (DDD em %) agora vem do cone em setL
function setB(b) { MB.forEach((j) => { const v = (b && b[j]) || ["0", "", "", "start", "1"]; ["u", "f", "t", "w", "n"].forEach((c, x) => { $("mb_" + c + j).value = v[x]; }); }); }
const ultCount = (key) => (ultList[key] || []).length;
function energy() { return $("ki_en").checked ? { startPct: $("ki_sp").value === "" ? 50 : Number($("ki_sp").value), cfg: Object.fromEntries(SLOTS.map((i) => [i, { start: Number($("ki_n" + i).value) || 0, err: Number($("ki_r" + i).value) || 0 }])) } : undefined; }
function setE(v) { $("ki_en").checked = !v || v[0] !== 0; SLOTS.forEach((i) => { const x = (v && v[i + 1]) || ["", ""]; $("ki_n" + i).value = x[0]; $("ki_r" + i).value = x[1]; }); $("ki_sp").value = v && v[5] != null ? v[5] : "50"; }
// ⚔ numa ação de inimigo: registra os ataques dele — tipo (Single / Blast / AoE), em quem e a Energia que cada atingido ganha (5/10/15/20/25 conforme o ataque).
// "todas as ações" vale para todas as ações daquele inimigo; "só esta ação" soma a ele. Vários ataques por ação, de tipos e Energias diferentes. Memoespírito em campo também pode ser o alvo (a Energia vai para o dono).
const EAT = { st: "Single", bl: "Blast", aoe: "AoE" }, EPRE = [0, 5, 10, 15, 20, 25];
let lastE = 10, lastD = 0, lastLv = 80;   // a Energia do último ataque registrado vira o valor inicial do próximo
function eAtk() { const o = {}; Object.keys(eatk).forEach((k) => { if (eatk[k].length) o[k] = eatk[k].map((x) => ({ ...x })); }); return o; }   // { "inimigo:ação" | "inimigo:*": [{ t, s, e }] }
function atkCount(i, n) { return (eatk[i + ":*"] || []).length + (eatk[i + ":" + n] || []).length; }
function openAtk(btn) {
  const key = btn.dataset.k, ei = key.split(":")[0], tr = btn.closest("tr"), nx = tr.nextElementSibling, sim = $("sim");
  sim.querySelectorAll("tr.ed").forEach((x) => x.remove());
  if (nx && nx.classList.contains("ed") && nx.dataset.ak === key) return;   // segundo toque fecha
  const nm = (i) => esc(App.names()[i] || (i === 0 ? "Você" : "Aliado " + i)), slots = SLOTS.filter((i) => i === 0 || App.names()[i] !== undefined);
  const memos = read().filter((x) => x.kit.memo && slots.includes(x.slot)), mn = (s) => { const m = memos.find((x) => 20 + x.slot === Number(s)); return m ? `${esc(m.kit.memo.name)} (${nm(m.slot)})` : nm(s); };
  const row = (k, lab) => (eatk[k] || []).map((q, j) => `<div class="hint" style="margin:3px 0">⚔ ${lab} · ${EAT[q.t]}${q.t === "aoe" ? " (todos)" : " em " + mn(q.s)} · ${q.e > 0 ? "+" + q.e : "sem"} Energia${q.d > 0 ? " · " + q.d + " de dano" : ""} <button class="ubt arm" type="button" data-i="${j}" data-k="${esc(k)}" data-r="${esc(key)}" title="remover este ataque">×</button></div>`).join("");
  const ed = document.createElement("tr"); ed.className = "ed"; ed.dataset.ak = key;
  ed.innerHTML = `<td colspan="3"><div style="max-width:340px">${row(ei + ":*", "todas as ações")}${row(key, "só esta ação")}<div class="hint" style="margin:3px 0">Single atinge o alvo · Blast o alvo e os vizinhos · AoE todos em campo. Cada atingido ganha a Energia abaixo (com ERR); atingir o memoespírito dá a Energia ao dono, e AoE pega dono e memoespírito (2 golpes).</div><div class="rl" style="grid-template-columns:1fr 1fr"><select class="at">${Object.keys(EAT).map((t) => `<option value="${t}">${EAT[t]}</option>`).join("")}</select><select class="as">${slots.map((i) => `<option value="${i}">${nm(i)}</option>`).join("") + memos.map((x) => `<option value="${20 + x.slot}">${mn(20 + x.slot)}</option>`).join("")}</select></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0"><label for="ae_in" style="margin:0">Energia por atingido</label><input id="ae_in" class="ae" type="number" min="0" step="any" inputmode="decimal" value="${lastE}" style="width:72px">${EPRE.map((v) => `<button class="ubt ape" type="button" data-v="${v}">${v}</button>`).join("")}</div>${hasNb() ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0"><label for="ad_in" style="margin:0" title="Dano de cada golpe deste ataque em cada atingido, antes da DEF. Alimenta o Newbud da Castorice (HP perdido pelos aliados). Vazio/0 = não conta.">Dano por golpe (antes da DEF)</label><input id="ad_in" class="ad" type="number" min="0" step="any" inputmode="decimal" value="${lastD || ""}" placeholder="0" style="width:90px"><label for="al_in" style="margin:0" title="Nível do inimigo, usado na conta de mitigação pela DEF.">Nível do inimigo</label><input id="al_in" class="alv" type="number" min="1" step="1" inputmode="numeric" value="${lastLv}" style="width:60px"></div>` : ""}<button class="ubt aadd" type="button" data-k="${esc(key)}" data-w="0">＋ só esta ação</button> <button class="ubt aadd" type="button" data-k="${esc(key)}" data-w="1">＋ todas as ações deste inimigo</button></div></td>`;
  tr.after(ed);
}
function atkEdit(e) {   // cliques no botão ⚔ e dentro do editor: registrar / remover
  const op = e.target.closest(".ea"); if (op) { openAtk(op); return; }
  const pre = e.target.closest(".ape"); if (pre) { pre.closest("tr.ed").querySelector(".ae").value = pre.dataset.v; return; }   // atalho de Energia: só preenche o campo
  const add = e.target.closest(".aadd"), rm = e.target.closest(".arm"); if (!add && !rm) return;
  const reopen = (key) => { const b = $("sim").querySelector(`.ea[data-k="${key}"]`); if (b) openAtk(b); };
  if (add) { const key = add.dataset.k, ed = add.closest("tr.ed"), k2 = add.dataset.w === "1" ? key.split(":")[0] + ":*" : key; lastE = Math.max(0, Number(ed.querySelector(".ae").value) || 0); { const dd = ed.querySelector(".ad"), lv = ed.querySelector(".alv"); if (lv) lastLv = Math.max(1, Math.floor(Number(lv.value)) || 80); const hit = { t: ed.querySelector(".at").value, s: Number(ed.querySelector(".as").value), e: lastE }; if (dd) { lastD = Math.max(0, Number(dd.value) || 0); if (lastD > 0) hit.d = lastD; } (eatk[k2] = eatk[k2] || []).push(hit); } App.rerender(); reopen(key); }
  else { const k2 = rm.dataset.k; eatk[k2].splice(Number(rm.dataset.i), 1); if (!eatk[k2].length) delete eatk[k2]; App.rerender(); reopen(rm.dataset.r); }
}
$("sim").addEventListener("click", atkEdit);
$("sim").addEventListener("change", (e) => { const lv = e.target.closest && e.target.closest(".alv"); if (!lv) return; const ed = lv.closest("tr.ed"), key = ed && ed.dataset.ak; lastLv = Math.max(1, Math.floor(Number(lv.value)) || 80); App.rerender(); const b = key && $("sim").querySelector(`.ea[data-k="${key}"]`); if (b) openAtk(b); });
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
const KOP = (() => { try { return JSON.parse(localStorage.getItem("vel_kopen") || "{}") || {}; } catch (e) { return {}; } })();   // quais cards de kit estão abertos (por posição; padrão: fechados)
const kOpen = (i, on) => { const c = card.querySelector(".kc.c" + i); if (!c) return; c.classList.toggle("open", on); $("ki_mo" + i).setAttribute("aria-expanded", on ? "true" : "false"); };
SLOTS.forEach((i) => kOpen(i, !!KOP[i]));
const kToggle = (m) => { const i = Number(m.id.replace("ki_mo", "")), on = !card.querySelector(".kc.c" + i).classList.contains("open"); kOpen(i, on); KOP[i] = on; try { localStorage.setItem("vel_kopen", JSON.stringify(KOP)); } catch (e) {} };
card.addEventListener("click", (e) => { const m = e.target.closest(".kmore"); if (m) kToggle(m); });
card.addEventListener("keydown", (e) => { const m = e.target.closest && e.target.closest(".kmore"); if (m && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); kToggle(m); } });
card.addEventListener("change", () => { refresh(); App.rerender(); });
card.addEventListener("focusin", refresh);
card.addEventListener("input", (e) => { if (/^(mb_|ki_(?:[nr]|hp|df|hb))/.test(e.target.id)) App.rerender(); });
document.addEventListener("input", (e) => { if (!card.contains(e.target)) refresh(); });
// os kits entram nos setups salvos e nos links (chave k); estados sem k voltam ao padrão
// ad[0] (DDD em %) e dz[2] (Shore) seguem gravados para setups lidos por versões antigas; o cone de verdade vai em lc
HSRApp.on("snap", (o) => { o.k = SLOTS.map((i) => [$("ki_k" + i).value, $("ki_e" + i).value, $("ki_t" + i).value, $("ki_w" + i).value]); o.ul = JSON.parse(JSON.stringify(ultList)); o.lc = SLOTS.map((i) => [$("ki_lc" + i).value, $("ki_ls" + i).value]); o.ad = SLOTS.map((i) => [$("ki_lc" + i).value === "ddd" ? String(LC.ddd.sup[Number($("ki_ls" + i).value) - 1] || 0) : "0", $("ki_a" + i).value, $("ki_s" + i).value]); o.mm = SLOTS.map((i) => [$("ki_m" + i).value, $("ki_g" + i).value]); o.dz = SLOTS.map((i) => [DB.filter((L) => $(`ki_b${i}_${L}`).checked).join(""), $("ki_x" + i).value, $("ki_lc" + i).value === "shore" ? "1" : "0", $("ki_td" + i).value, $("ki_zd" + i).value, $("ki_zh" + i).value]); o.en = [$("ki_en").checked ? 1 : 0, ...SLOTS.map((i) => [$("ki_n" + i).value, $("ki_r" + i).value]), $("ki_sp").value]; o.df = SLOTS.map((i) => [DB.filter((L) => $(`ki_f${i}_${L}`).checked).join(""), $("ki_fd" + i).value]); o.nbc = SLOTS.map((i) => [$("ki_nm" + i).value, $("ki_nx" + i).value, $("ki_ns" + i).value, $("ki_nh" + i).value]); o.sh = SLOTS.map((i) => [$("ki_hp" + i).value, $("ki_df" + i).value, $("ki_hb" + i).value]); o.el = lastLv; o.ea = JSON.parse(JSON.stringify(eatk)); o.b = MB.map((j) => ["u", "f", "t", "w", "n"].map((c) => $("mb_" + c + j).value)); });
const onRestore = (o) => {
  Object.keys(ults).forEach((x) => delete ults[x]); Object.keys(ultList).forEach((x) => delete ultList[x]);
  Object.assign(ultList, JSON.parse(JSON.stringify((o && o.ul) || {})));
  Object.keys(eatk).forEach((x) => delete eatk[x]); Object.assign(eatk, JSON.parse(JSON.stringify((o && o.ea) || {})));   // ataques inimigos registrados
  const he0 = o && o.en && Number(o.en[6]) > 0 ? Number(o.en[6]) : 0; if (he0) Object.values(eatk).forEach((l) => l.forEach((x) => { if (x.e === undefined) x.e = he0; }));   // setups antigos tinham a Energia por golpe num campo global: vira a Energia dos ataques já registrados
  setK(o && o.k); setB(o && o.b); setE(o && o.en); setA(o && o.ad); setM(o && o.mm); setD(o && o.dz); setL(o && o.lc, o && o.ad, o && o.dz, o && o.tc); setT(o && o.df, o && o.tc); setN(o);
  const bank = read().find((x) => x.kit.bank);   // links antigos: ⚡ numérico era sempre da Sparkle (kit com SP guardado)
  // links/setups antigos: rótulo "U" virou Ult pelo ⚡ (no início da ação do próprio personagem); em turno extra "U" nunca fez nada
  const lab = App.labels; if (lab) Object.keys(lab).forEach((key) => { if (lab[key] !== "U") return; delete lab[key]; const slot = Number(key.split(":")[0]); if (!/x/.test(key) && read().some((x) => x.slot === slot)) (ultList[key] = ultList[key] || []).push({ slot, at: 0 }); });
  if (bank && o && o.u) Object.keys(o.u).forEach((k) => { if (o.u[k] !== "" && o.u[k] != null) (ultList[k] = ultList[k] || []).push({ slot: bank.slot, at: Number(o.u[k]) }); });
};   // estados sem k voltam ao padrão
HSRApp.on("restore", onRestore);
window.HSRKits = { nbCfg, stats, enemyLv, ultAdv, skillAdv, memoTarget, memoGone, debuffMap, debuffAll, defDown, defTurns, zoneCfg, eAtk, atkCount, openAtk, read, cycle, openUlt, ultCount, energy, ults, ultList, buffs, resolve };
refresh();
// link ?x=… : a página restaura antes de este arquivo carregar, então os kits (kits, Ults, DDD/Eagle, Energia) ficavam de fora; restaura de novo agora
try { const X = new URLSearchParams(location.search).get("x"); if (X) { onRestore(JSON.parse(decodeURIComponent(escape(atob(X))))); HSRApp.rerender(); } } catch (e) { /* link inválido: segue com o padrão */ }
})();
