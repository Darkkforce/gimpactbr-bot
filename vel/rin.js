// vel/rin.js — Tuning Rin × Sparkle (port do notebook rin_spd_hsr.ipynb para JS puro)
(function () {
const DDD = { "DDD S1": 1600, "DDD S2": 1800, "DDD S3": 2000, "DDD S4": 2200, "DDD S5": 2400 };
const last = (a) => a[a.length - 1];

function cfg(p) {
  const every = p.every || (p.lc === "Sunday LC" ? 2 : 3);
  return { ...p, rinBuff: p.rinBuff ?? 20.4, aa: p.aa ?? 50, ddd: DDD[p.lc] || 0, isDDD: p.lc.startsWith("DDD"), proc: (t) => (t - 1) % every === 0,
    eagle: p.eagle ? 2500 : 0, sSpd: p.sparkleSpd + (p.e1 ? 15.15 : 0) + p.perm * 101, aSpd: p.archerSpd + p.perm * 105 };
}

// Sparkle × Archer: Sparkle avança Archer 50%; DDD/Eagle entram no PRÓXIMO turno de quem recebe
function core(c, sSpd, done) {
  let sn = (10000 - (c.vonw && sSpd >= 120 ? 4000 : 0)) / sSpd, an = 10000 / c.aSpd, sp = 0, ap = 0, st = 0, g = 0;
  const sav = [], aav = [0], dav = [], dn = [], dst = [];
  while (!done(aav) && g++ < 5000) {
    if (sn <= an) {
      st++; sav.push(sn);
      an = Math.max(sn, an - (c.aa * 100) / c.aSpd);
      const pr = c.isDDD && c.proc(st);
      if (pr && c.archerDdd) { ap += c.ddd; dav.push(an); dn.push(aav.length); dst.push(st); }
      if (pr) sp += c.ddd;
      if (c.eagle && c.proc(st)) sp += c.eagle;
      sn += (10000 - sp) / sSpd; sp = 0;
    } else { aav.push(an); an += (10000 - ap) / c.aSpd; ap = 0; }
  }
  return { sav, aav, dav, dn, dst };
}

// Rin (buff de +20,4 SPD sempre ativo) precisa ficar entre dois turnos do Archer
function rinSim(c, spd, target, dav, aav) {
  const v = spd + c.rinBuff, out = []; let idx = 0, n = 0, next = 10000 / v;
  while (n < target) {
    while (idx < dav.length) { if (next < dav[idx]) break; next = Math.max(dav[idx], next - c.ddd / v); idx++; }
    n++; out.push(next);
    const f = out[0] >= aav[0], lo = f ? aav[n - 1] : aav[n], up = f ? aav[n] : aav[n + 1];
    if (n > 1 && target === aav.length - 1 && n < aav.length && (next < lo || next > up)) return null;
    next += 10000 / v;
  }
  return out.length && last(out) < last(aav) ? out : null;
}

// cenário equivalente no simulador de turnos (formato de snap()/restore()), só com regras que ele já tem
function toSim(c, av, nSav, k, rinSpd) {
  const lv = c.isDDD ? "ddd" + c.lc.slice(-1) : "", fmt = (x) => String(Math.round(x * 100) / 100);
  const R = [["0", "", "=", "1", "a", String(c.aa)]], grp = {};            // Sparkle age → avança Archer
  for (let t = 1; t <= nSav; t++) {                                        // DDD/Eagle: avanço da própria Sparkle
    const v = [c.eagle && c.proc(t) ? "eagle" : "", c.isDDD && c.proc(t) ? lv : ""].filter(Boolean).join("+");
    if (v) (grp[v] = grp[v] || []).push(t);
  }
  for (const v in grp) R.push(["0", grp[v].join(","), "=", "0", "a", v]);
  k.dst.forEach((st, i) => { if (st <= nSav) for (const t of ["1", "2"]) R.push(["1", String(k.dn[i]), "=", t, "d", lv]); }); // DDD no turno do Archer → Archer e Rin
  const L = {}, Uu = {};   // rótulos de SP: a Sparkle usa a Skill (avança o Archer) em todo turno; nos turnos do Archer com DDD: 1 flecha, Ult da Sparkle, resto do turno
  for (let t = 1; t <= nSav; t++) L["0:" + t] = "S";
  k.dst.forEach((st, i) => { if (st <= nSav) { L["1:" + k.dn[i]] = "S"; Uu["1:" + k.dn[i]] = 1; } });
  return { m: "as", c: String(av), n: "Sparkle", s: fmt(c.sSpd - (c.e1 ? 15.15 : 0)), i: c.vonw && c.sSpd >= 120 ? "vonwacq" : "",
    a: [["Archer", fmt(c.aSpd), ""], ["Rin", fmt(rinSpd), ""], ["", "", ""]], e: [], r: R, z: [], l: L, u: Uu, k: [["auto", c.e1 ? "1" : "0", "Não", "always"], ["auto", "0", "Não", "always"], ["auto", "0", "Não", c.rinBuff === 20.4 ? "always" : "off"], ["auto", "0", "Não", "always"]],
    b: [c.rinBuff === 20.4 ? ["0", "", "", "start", "1"] : ["2", fmt(c.rinBuff), "", "start", "1"], ["0", "", "", "start", "1"], ["0", "", "", "start", "1"]] };   // SPDs base; E1 da Sparkle e buff da Rin entram pelos kits (ou pelo buff manual, se a premissa não for 20,4)
}

function run(p) {
  const c = cfg(p), res = [];
  for (const AV of p.avs) {
    const k0 = core(c, c.sSpd, (a) => last(a) >= AV), dav = k0.dav;
    const sav = k0.sav.filter((x) => x <= AV), aav = k0.aav.filter((x) => x <= AV); aav.shift();
    const r = { av: AV, archerTurns: aav.length };
    let list = [], fail = 0, target = 0;
    for (let f = p.fail; f <= aav.length - 1 && !list.length; f++) {
      target = aav.length - 1 - f; if (target < 1) break;
      for (let k = 10200; k / 100 + c.rinBuff < 200; k++) if (rinSim(c, k / 100, target, dav, aav)) list.push(k / 100);
      if (list.length) fail = f;
    }
    if (!list.length) { r.err = "Nenhuma SPD da Rin viável nesse AV."; res.push(r); continue; }
    const off = p.perm * 102;
    r.fail = fail; r.rinTurns = target; r.opt = list[0] - off; r.max = last(list) - off; r.regions = [];
    let s0 = list[0], pv = list[0];
    for (const s of list.slice(1)) { if (Math.round((s - pv) * 100) > 1) { r.regions.push([s0, pv]); s0 = s; } pv = s; }
    r.regions.push([s0, pv]);
    const rin = rinSim(c, list[0], target, dav, aav), ev = [];
    r.state = toSim(c, AV, sav.length, k0, list[0]);
    sav.forEach((av, i) => ev.push(["Sparkle", av, i + 1]));
    aav.forEach((av, i) => ev.push(["Archer", av, i + 1]));
    rin.forEach((av, i) => ev.push(["Rin", av, i + 1]));
    ev.sort((a, b) => a[1] - b[1]); r.events = ev;
    let pd = 0, pe = 0, ja = true; r.log = [];
    for (const [kind, av, t] of ev) {
      r.log.push(`${av.toFixed(3)} AV — ${kind} #${t}`);
      if (kind === "Sparkle") { if (c.isDDD && c.proc(t)) pd++; if (c.eagle && c.proc(t)) pe++; }
      else if (kind === "Archer") {
        for (let i = 0; i < pd; i++) r.log.push("  └ DDD");
        for (let i = 0; i < pe; i++) r.log.push("  └ Eagle");
        r.log.push(ja ? "  └ Ataque conjunto OK" : "  └ [ ataque conjunto FALHOU ]"); ja = false;
      } else { ja = true; pd = 0; pe = 0; }
    }
    res.push(r);
  }
  return res;
}

// mapa: para cada SPD da Sparkle (linhas) × SPD da Rin (colunas) -> menor nº de falhas (0..2) ou -1
function grid(p, o) {
  const cols = [], rows = [];
  for (let r = o.rMin; r <= o.rMax + 1e-9; r += o.rStep) cols.push(Math.round(r * 100) / 100);
  for (let s = p.sparkleSpd - o.sr; s <= p.sparkleSpd + o.sr + 1e-9; s++) {
    const c = cfg({ ...p, sparkleSpd: s }), k = core(c, c.sSpd, (a) => last(a) >= o.av), dav = k.dav;
    const aav = k.aav.filter((x) => x <= o.av); aav.shift();
    const cells = cols.map((r) => { for (let f = 0; f <= 2; f++) { const t = aav.length - 1 - f; if (t < 1) break; if (rinSim(c, r + p.perm * 102, t, dav, aav)) return f; } return -1; });
    rows.push({ s, turns: aav.length, cells });
  }
  return { cols, rows };
}

// SPD mínima da Sparkle para o Archer ter N ações em X AV
function need(p) {
  const c = cfg({ ...p, perm: 0 });
  for (let k = 10100; k < 100000; k++) {
    const s = k / 100, r = core(c, s, (a) => a.length - 1 >= p.target);
    if (last(r.aav) <= p.av) {
      const log = []; let i = 0, j = 1, pend = [];
      while (i < r.sav.length || j < r.aav.length) {
        if (j >= r.aav.length || (i < r.sav.length && r.sav[i] <= r.aav[j])) {
          log.push(`Sparkle #${i + 1}: ${r.sav[i].toFixed(3)} AV`);
          if (c.isDDD && c.proc(i + 1)) pend.push("DDD");
          if (c.eagle && c.proc(i + 1)) pend.push("Eagle");
          i++;
        } else { log.push(`Archer #${j}: ${r.aav[j].toFixed(3)} AV`); pend.forEach((x) => log.push("  └ " + x)); pend = []; j++; }
      }
      return { spd: Math.max(101, s - (p.e1 ? 15.15 : 0)), turns: r.aav.length - 1, log };
    }
  }
  return { err: "Nenhuma SPD da Sparkle encontrada (< 1000)." };
}

if (typeof module !== "undefined") module.exports = { run, need, grid };
if (typeof document === "undefined") return;

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const sel = (id, opts, v) => `<select id="${id}">${opts.map((o) => `<option${o === v ? " selected" : ""}>${o}</option>`).join("")}</select>`;
const fld = (l, h) => `<div><label>${l}</label>${h}</div>`;
const num = (id, v) => `<input id="${id}" type="number" inputmode="decimal" step="any" value="${v}">`;
const YN = ["Sim", "Não"], LCS = ["DDD S5", "DDD S4", "DDD S3", "DDD S2", "DDD S1", "Sunday LC", "Outro"];
const help = (t, items) => `<details style="margin:4px 0 8px"><summary class="hint" style="cursor:pointer">${t}</summary>${items.map((i) => `<div class="hint" style="margin:4px 0"><b>${i[0]}</b> — ${i[1]}</div>`).join("")}</details>`;
const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">⚙️ Parâmetros</h2>
<div class="hint"><b>O que este modo responde:</b> qual a menor SPD (fora de batalha) que a Rin precisa ter para agir <i>entre</i> as ações do Archer (Archer › Rin › Archer), dado o quanto a Sparkle consegue avançá-lo. Ele simula só esses três personagens, turno a turno, e testa as SPDs da Rin de 0,01 em 0,01.</div>
${help("📖 O que significa cada campo", [
["AV (vírgula)", "até quantos AV simular. Cada valor gera um resultado (ex.: 300 e 500 testam duas durações de luta)."],
["Archer SPD", "SPD do Archer em batalha."],
["Sparkle SPD (fora de batalha)", "SPD da Sparkle no menu, sem buffs de batalha. O E1 soma +15,15 de SPD em batalha por cima disso."],
["Light Cone", "define quanto e com que frequência a Sparkle se avança. DDD S1–S5: avança 16–24% a cada 3 turnos dela. Sunday LC: a cadência passa a ser a cada 2 turnos, sem avanço de DDD. Outro: sem LC de avanço."],
["Sparkle E1", "se a Sparkle tem o Eidolon 1 (+15,15 de SPD em batalha)."],
["Eagle", "se a Sparkle usa o Eagle: +25% de avanço nela mesma nos turnos em que o efeito dispara (mesma cadência do LC)."],
["Vonwacq", "se a Sparkle o usa: avanço de 40% no início da luta (só conta com SPD de batalha ≥ 120)."],
["Falhas esperadas", "quantas ações da Rin você aceita perder. 0 = a Rin age em todas as janelas entre as ações do Archer. Aumentar dá mais folga e baixa a SPD mínima necessária."],
["Buff/debuff permanente", "fração da SPD base somada ou tirada em batalha (0.1 = +10%; 0 = nenhum). Aplicado a Sparkle, Archer e Rin. O resultado da Rin já vem descontando isso."],
["1 flecha antes da ult", "Sim: o Archer faz uma ação antes da ult da Sparkle, então o DDD avança o Archer e a Rin. Não: o DDD só afeta a própria Sparkle."],
["Buff SPD da Rin (+SPD)", "SPD extra que a Rin tem em batalha o tempo todo (20,4 ≈ 20% da SPD base)."],
["Avanço Sparkle→Archer %", "quanto a Sparkle avança o Archer quando age (padrão 50%)."],
["Proc DDD/Eagle a cada N", "de quantos em quantos turnos da Sparkle o DDD/Eagle dispara. 0 = automático (3, ou 2 com Sunday LC)."]])}

<div class="row">${fld("AV (vírgula)", `<input id="rn_av" value="300, 500">`)}${fld("Archer SPD", num("rn_a", 105))}</div>
<div class="row">${fld("Sparkle SPD (fora de batalha)", num("rn_s", 177))}${fld("Light Cone", sel("rn_lc", LCS, "DDD S5"))}</div>
<div class="row">${fld("Sparkle E1", sel("rn_e1", YN, "Não"))}${fld("Eagle", sel("rn_eg", YN, "Sim"))}${fld("Vonwacq", sel("rn_vw", YN, "Não"))}</div>
<div class="row">${fld("Falhas esperadas", sel("rn_f", ["0", "1", "2"], "0"))}${fld("Buff/debuff permanente (fração, ex.: 0.1)", num("rn_p", 0))}${fld("1 flecha antes da ult", sel("rn_ar", YN, "Sim"))}</div>
<div class="row">${fld("Buff SPD da Rin (+SPD)", num("rn_rb", 20.4))}${fld("Avanço Sparkle→Archer %", num("rn_aa", 50))}${fld("Proc DDD/Eagle a cada N (0 = auto)", num("rn_ev", 0))}</div>
<button class="add" id="rn_go" type="button">Calcular SPD da Rin</button>
<div id="rn_out"></div>
${help("📊 Como ler o resultado", [
["Rin ≥ X SPD (máx. Y)", "X é a menor SPD fora de batalha da Rin que mantém a ordem; Y é a maior. Fora desse intervalo a Rin age antes ou depois da hora."],
["Faixas", "o intervalo viável pode ter buracos (por causa de quando o DDD cai). Cada faixa é um trecho contínuo de SPD que funciona."],
["Archer N · Rin M · F falha(s)", "no AV pedido o Archer age N vezes e a Rin M. Falhas = quantas ações a Rin deixa de fazer em relação ao máximo possível (0 = nenhuma)."],
["Ordem de ações", "linha do tempo com AV de cada ação de Sparkle, Archer e Rin. “DDD” e “Eagle” mostram os avanços aplicados; “Ataque conjunto OK” significa que a Rin agiu desde a última ação do Archer."],
["▶ Reproduzir no simulador", "monta esse cenário no simulador de turnos (modo Apocalyptic Shadow) para você ajustar inimigos e regras. Substitui o cenário atual, por isso pede confirmação."]])}
<h2>Sparkle necessária p/ N ações do Archer</h2>
<div class="hint"><b>O que responde:</b> qual a menor SPD (fora de batalha) da Sparkle para o Archer completar o número de ações pedido até o AV escolhido. Usa Archer SPD, E1, LC, Eagle, Vonwacq e as premissas do card acima. Não considera a Rin nem o buff permanente.</div>
${help("📖 Campos", [["AV", "limite de AV da luta."], ["Ações do Archer", "quantas ações o Archer precisa ter feito até esse AV. O resultado traz também a ordem de ações da Sparkle e do Archer."]])}
<div class="row">${fld("AV", `<input id="rn_av2" type="number" value="500">`)}${fld("Ações do Archer", num("rn_t", 10))}</div>
<button class="add" id="rn_go2" type="button">Calcular SPD da Sparkle</button>
<div id="rn_out2"></div>
<h2>Mapa Sparkle × Rin</h2>
<div class="hint">Linhas: SPD da Sparkle (A = ações do Archer). Colunas: SPD da Rin, 1 por coluna. Verde = sem falhas · âmbar = 1 · laranja = 2 · cinza = inviável. Toque numa célula para ver os valores.</div>
${help("📖 Campos", [["AV do mapa", "AV simulado em cada célula."], ["Sparkle ±", "quantos pontos de SPD acima e abaixo da Sparkle (campo do primeiro card) entram nas linhas. Máx. 40."], ["Rin mín / Rin máx", "faixa de SPD fora de batalha da Rin nas colunas, 1 SPD por coluna (máx. 200 colunas)."], ["Cores", "cada célula mostra o menor nº de falhas possível com aquela dupla de SPDs: verde 0, âmbar 1, laranja 2, cinza inviável. Serve para ver quanta folga de substat você tem antes de a ordem quebrar."]])}
<div class="row">${fld("AV do mapa", num("rn_av3", 500))}${fld("Sparkle ± ", num("rn_sr", 12))}${fld("Rin mín", num("rn_r0", 110))}${fld("Rin máx", num("rn_r1", 180))}</div>
<button class="add" id="rn_go3" type="button">Gerar mapa</button>
<div id="rn_cell" class="hint"></div><div class="wrap" id="rn_out3"></div>
<div class="row" style="margin-top:8px"><button class="add" id="rn_sh" type="button">🔗 Copiar link</button><button class="add" id="rn_sc" type="button">📋 Copiar código</button></div>`;
// vira um "modo": escolher "Tuning Rin × Sparkle" no seletor esconde a calculadora normal
const modo = $("modo"), h1 = document.querySelector("h1"), h1txt = h1.textContent, cic = $("ciclos").parentElement;
const keep = new Set([card, h1, modo.closest(".card"), $("vg")]);
const others = [...document.body.children].filter((e) => e.tagName !== "SCRIPT" && !keep.has(e));
modo.closest(".card").after(card);
function sync() {
  const on = modo.value === "rin";
  others.forEach((e) => { e.style.display = on ? "none" : ""; });
  cic.style.display = on ? "none" : "";
  card.style.display = on ? "" : "none";
  h1.textContent = on ? "🔧 Tuning Rin × Sparkle — HSR" : h1txt;
  if (!on && typeof render === "function") render();
}
modo.addEventListener("change", sync);
const _q = new URLSearchParams(location.search), _tg = window.Telegram && Telegram.WebApp, _sp = (_tg && _tg.initDataUnsafe && _tg.initDataUnsafe.start_param) || "";
if (_q.get("m") === "rin" || _q.get("r") || /^rin-/.test(_sp)) modo.value = "rin"; // link direto: ?m=rin  ou  ?r=<código>
sync();

const SK = "hsrvel.rin", ids = [...card.querySelectorAll("input,select")].map((e) => e.id);
try { const s = JSON.parse(localStorage.getItem(SK) || "{}"); ids.forEach((i) => { if (s[i] != null) $(i).value = s[i]; }); } catch (e) {}
const save = () => { try { localStorage.setItem(SK, JSON.stringify(Object.fromEntries(ids.map((i) => [i, $(i).value])))); } catch (e) {} };
const n = (id) => Number(String($(id).value).replace(",", "."));
const yn = (id) => $(id).value === "Sim";
const base = () => ({ sparkleSpd: n("rn_s"), e1: yn("rn_e1"), eagle: yn("rn_eg"), lc: $("rn_lc").value === "Outro" ? "Other" : $("rn_lc").value,
  vonw: yn("rn_vw"), archerSpd: n("rn_a"), archerDdd: yn("rn_ar"), rinBuff: n("rn_rb") || 20.4, aa: n("rn_aa") || 50, every: n("rn_ev") || 0 });
const pre = (l) => `<details><summary class="hint">Ordem de ações</summary><pre style="font-size:11px;overflow-x:auto;margin:4px 0">${l.join("\n")}</pre></details>`;

let lastRes = [];
$("rn_out").onclick = (e) => {   // tuning → simulador (só preenche; os dois motores seguem independentes)
  const b = e.target.closest("button[data-i]"), r = b && lastRes[+b.dataset.i]; if (!r || !r.state) return;
  if (!confirm("Isto substitui o cenário atual do simulador pelo cenário deste resultado. Continuar?")) return;
  restore(r.state); modo.value = r.state.m; syncMode(); sync(); window.scrollTo(0, 0);
};
$("rn_go").onclick = () => {
  save(); const btn = $("rn_go"); btn.textContent = "Calculando…";
  setTimeout(() => {
    const avs = $("rn_av").value.split(/[,\s]+/).map(Number).filter((x) => x > 0);
    const p = { ...base(), avs, fail: Number($("rn_f").value), perm: n("rn_p") || 0 };
    $("rn_out").innerHTML = !avs.length || !(p.sparkleSpd > 0) || !(p.archerSpd > 0) ? `<span class="err">❌ Valores inválidos.</span>` :
      (lastRes = run(p)).map((r, i) => r.err ? `<div class="warn">${r.av} AV: ${r.err}</div>` :
        `<div class="big">🎯 ${r.av} AV · Rin ≥ ${r.opt.toFixed(2)} SPD <span class="pt">(máx. ${r.max.toFixed(2)})</span></div>
         <div class="hint">Archer ${r.archerTurns} ações · Rin ${r.rinTurns} ações · ${r.fail} falha(s) · faixas: ${r.regions.map((g) => g[0].toFixed(2) + "→" + g[1].toFixed(2)).join(", ")}</div>${pre(r.log)}<button class="add" type="button" data-i="${i}">▶ Reproduzir no simulador</button>`).join("");
    btn.textContent = "Calcular SPD da Rin";
  }, 20);
};
$("rn_go2").onclick = () => {
  save(); const r = need({ ...base(), av: n("rn_av2"), target: n("rn_t") });
  $("rn_out2").innerHTML = r.err ? `<span class="err">❌ ${r.err}</span>` :
    `<div class="big">🎯 Sparkle ≥ ${r.spd.toFixed(2)} SPD <span class="pt">(fora de batalha${yn("rn_e1") ? ", já com E1 −15,15" : ""})</span></div><div class="hint">Archer: ${r.turns} ações em ${n("rn_av2")} AV · E1 ${yn("rn_e1") ? "sim" : "não"} · ${$("rn_lc").value} · Eagle ${yn("rn_eg") ? "sim" : "não"} · Vonwacq ${yn("rn_vw") ? "sim" : "não"} · Archer ${n("rn_a")} SPD</div>${pre(r.log)}`;
};
// aplica código vindo do link / start_param (sobrescreve o salvo no aparelho)
const enc = (t) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (t) => decodeURIComponent(escape(atob(t.replace(/-/g, "+").replace(/_/g, "/"))));
const state = () => enc(JSON.stringify(ids.map((i) => $(i).value)));
const lk = _q.get("r") || (/^rin-/.test(_sp) ? _sp.slice(4) : "");
if (lk) { try { JSON.parse(dec(lk)).forEach((v, i) => { if (ids[i] && v != null) $(ids[i]).value = v; }); } catch (e) {} }
const copy = (t, b) => { const o = b.textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = "✅ Copiado"; }).catch(() => { prompt("Copie:", t); }).finally(() => setTimeout(() => { b.textContent = o; }, 2000)); };
$("rn_sh").onclick = () => copy(location.origin + location.pathname + "?m=rin&r=" + state(), $("rn_sh"));
$("rn_sc").onclick = () => copy("rin-" + state(), $("rn_sc"));

// mapa de calor
const COL = ["#16a34a", "#f59e0b", "#ea580c"];
$("rn_go3").onclick = () => {
  save(); const r0 = n("rn_r0"), r1 = Math.min(n("rn_r1"), r0 + 200), sr = Math.min(Math.max(n("rn_sr"), 0), 40);
  if (!(r1 >= r0) || !(n("rn_av3") > 0) || !(n("rn_s") > 0)) { $("rn_out3").innerHTML = `<span class="err">❌ Valores inválidos.</span>`; return; }
  const g = grid({ ...base(), perm: n("rn_p") || 0 }, { av: n("rn_av3"), sr, rMin: r0, rMax: r1, rStep: 1 }), cur = n("rn_s");
  $("rn_out3").innerHTML = `<table style="width:auto;border-collapse:collapse;font-size:10px">${g.rows.map((r) =>
    `<tr><td style="padding:0 6px 0 0;${r.s === cur ? "font-weight:700;color:var(--btn)" : ""}">${r.s}<span class="pt">A${r.turns}</span></td>${r.cells.map((f, i) =>
      `<td data-s="${r.s}" data-r="${g.cols[i]}" data-f="${f}" style="padding:0;min-width:7px;height:10px;background:${f < 0 ? "var(--line)" : COL[f]};border:1px solid var(--bg)"></td>`).join("")}</tr>`).join("")}</table>
    <div class="hint">Rin ${g.cols[0]} → ${last(g.cols)}</div>`;
};
$("rn_out3").onclick = (e) => { const t = e.target.closest("td[data-f]"); if (t) $("rn_cell").textContent = `Sparkle ${t.dataset.s} · Rin ${t.dataset.r} → ${t.dataset.f < 0 ? "inviável" : t.dataset.f + " falha(s)"}`; };
})();
