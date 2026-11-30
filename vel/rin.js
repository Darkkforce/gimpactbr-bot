// vel/rin.js — Tuning Rin × Sparkle (port do notebook rin_spd_hsr.ipynb para JS puro)
(function () {
const DDD = { "DDD S1": 1600, "DDD S2": 1800, "DDD S3": 2000, "DDD S4": 2200, "DDD S5": 2400 };
const last = (a) => a[a.length - 1];

function cfg(p) {
  const every = p.lc === "Sunday LC" ? 2 : 3;
  return { ...p, ddd: DDD[p.lc] || 0, isDDD: p.lc.startsWith("DDD"), proc: (t) => (t - 1) % every === 0,
    eagle: p.eagle ? 2500 : 0, sSpd: p.sparkleSpd + (p.e1 ? 15.15 : 0) + p.perm * 101, aSpd: p.archerSpd + p.perm * 105 };
}

// Sparkle × Archer: Sparkle avança Archer 50%; DDD/Eagle entram no PRÓXIMO turno de quem recebe
function core(c, sSpd, done) {
  let sn = (10000 - (c.vonw && sSpd >= 120 ? 4000 : 0)) / sSpd, an = 10000 / c.aSpd, sp = 0, ap = 0, st = 0, g = 0;
  const sav = [], aav = [0], dav = [];
  while (!done(aav) && g++ < 5000) {
    if (sn <= an) {
      st++; sav.push(sn);
      an = Math.max(sn, an - 5000 / c.aSpd);
      const pr = c.isDDD && c.proc(st);
      if (pr && c.archerDdd) { ap += c.ddd; dav.push(an); }
      if (pr) sp += c.ddd;
      if (c.eagle && c.proc(st)) sp += c.eagle;
      sn += (10000 - sp) / sSpd; sp = 0;
    } else { aav.push(an); an += (10000 - ap) / c.aSpd; ap = 0; }
  }
  return { sav, aav, dav };
}

// Rin (buff de +20,4 SPD sempre ativo) precisa ficar entre dois turnos do Archer
function rinSim(c, spd, target, dav, aav) {
  const v = spd + 20.4, out = []; let idx = 0, n = 0, next = 10000 / v;
  while (n < target) {
    while (idx < dav.length) { if (next < dav[idx]) break; next = Math.max(dav[idx], next - c.ddd / v); idx++; }
    n++; out.push(next);
    const f = out[0] >= aav[0], lo = f ? aav[n - 1] : aav[n], up = f ? aav[n] : aav[n + 1];
    if (n > 1 && target === aav.length - 1 && n < aav.length && (next < lo || next > up)) return null;
    next += 10000 / v;
  }
  return out.length && last(out) < last(aav) ? out : null;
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
      for (let k = 10200; k / 100 + 20.4 < 200; k++) if (rinSim(c, k / 100, target, dav, aav)) list.push(k / 100);
      if (list.length) fail = f;
    }
    if (!list.length) { r.err = "Nenhuma SPD da Rin viável nesse AV."; res.push(r); continue; }
    const off = p.perm * 102;
    r.fail = fail; r.rinTurns = target; r.opt = list[0] - off; r.max = last(list) - off; r.regions = [];
    let s0 = list[0], pv = list[0];
    for (const s of list.slice(1)) { if (Math.round((s - pv) * 100) > 1) { r.regions.push([s0, pv]); s0 = s; } pv = s; }
    r.regions.push([s0, pv]);
    const rin = rinSim(c, list[0], target, dav, aav), ev = [];
    sav.forEach((av, i) => ev.push(["Sparkle", av, i + 1]));
    aav.forEach((av, i) => ev.push(["Archer", av, i + 1]));
    rin.forEach((av, i) => ev.push(["Rin", av, i + 1]));
    ev.sort((a, b) => a[1] - b[1]);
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

if (typeof module !== "undefined") module.exports = { run, need };
if (typeof document === "undefined") return;

// ---------------- UI ----------------
const $ = (id) => document.getElementById(id);
const sel = (id, opts, v) => `<select id="${id}">${opts.map((o) => `<option${o === v ? " selected" : ""}>${o}</option>`).join("")}</select>`;
const fld = (l, h) => `<div><label>${l}</label>${h}</div>`;
const num = (id, v) => `<input id="${id}" type="number" inputmode="decimal" step="any" value="${v}">`;
const YN = ["Sim", "Não"], LCS = ["DDD S5", "DDD S4", "DDD S3", "DDD S2", "DDD S1", "Sunday LC", "Outro"];
const card = document.createElement("div"); card.className = "card";
card.innerHTML = `<h2 style="margin-top:0">⚙️ Parâmetros</h2>
<div class="hint">Mínima SPD da Rin (fora de batalha) p/ manter Archer › Rin › Archer. Premissas: Rin com +20% SPD o tempo todo; Sparkle usa ult no turno do Archer; DDD/Eagle procam a cada 3 turnos (Sunday LC: 2).</div>
<div class="row">${fld("AV (vírgula)", `<input id="rn_av" value="300, 500">`)}${fld("Archer SPD", num("rn_a", 105))}</div>
<div class="row">${fld("Sparkle SPD (fora de batalha)", num("rn_s", 177))}${fld("Light Cone", sel("rn_lc", LCS, "DDD S5"))}</div>
<div class="row">${fld("Sparkle E1", sel("rn_e1", YN, "Não"))}${fld("Eagle", sel("rn_eg", YN, "Sim"))}${fld("Vonwacq", sel("rn_vw", YN, "Não"))}</div>
<div class="row">${fld("Falhas esperadas", sel("rn_f", ["0", "1", "2"], "0"))}${fld("Buff/debuff permanente (fração, ex.: 0.1)", num("rn_p", 0))}${fld("1 flecha antes da ult", sel("rn_ar", YN, "Sim"))}</div>
<button class="add" id="rn_go" type="button">Calcular SPD da Rin</button>
<div id="rn_out"></div>
<h2>Sparkle necessária p/ N ações do Archer</h2>
<div class="row">${fld("AV", `<input id="rn_av2" type="number" value="500">`)}${fld("Ações do Archer", num("rn_t", 10))}</div>
<button class="add" id="rn_go2" type="button">Calcular SPD da Sparkle</button>
<div id="rn_out2"></div>`;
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
if (new URLSearchParams(location.search).get("m") === "rin") modo.value = "rin"; // link direto: ?m=rin
sync();

const SK = "hsrvel.rin", ids = [...card.querySelectorAll("input,select")].map((e) => e.id);
try { const s = JSON.parse(localStorage.getItem(SK) || "{}"); ids.forEach((i) => { if (s[i] != null) $(i).value = s[i]; }); } catch (e) {}
const save = () => { try { localStorage.setItem(SK, JSON.stringify(Object.fromEntries(ids.map((i) => [i, $(i).value])))); } catch (e) {} };
const n = (id) => Number(String($(id).value).replace(",", "."));
const yn = (id) => $(id).value === "Sim";
const base = () => ({ sparkleSpd: n("rn_s"), e1: yn("rn_e1"), eagle: yn("rn_eg"), lc: $("rn_lc").value === "Outro" ? "Other" : $("rn_lc").value,
  vonw: yn("rn_vw"), archerSpd: n("rn_a"), archerDdd: yn("rn_ar") });
const pre = (l) => `<details><summary class="hint">Ordem de ações</summary><pre style="font-size:11px;overflow-x:auto;margin:4px 0">${l.join("\n")}</pre></details>`;

$("rn_go").onclick = () => {
  save(); const btn = $("rn_go"); btn.textContent = "Calculando…";
  setTimeout(() => {
    const avs = $("rn_av").value.split(/[,\s]+/).map(Number).filter((x) => x > 0);
    const p = { ...base(), avs, fail: Number($("rn_f").value), perm: n("rn_p") || 0 };
    $("rn_out").innerHTML = !avs.length || !(p.sparkleSpd > 0) || !(p.archerSpd > 0) ? `<span class="err">❌ Valores inválidos.</span>` :
      run(p).map((r) => r.err ? `<div class="warn">${r.av} AV: ${r.err}</div>` :
        `<div class="big">🎯 ${r.av} AV · Rin ≥ ${r.opt.toFixed(2)} SPD <span class="pt">(máx. ${r.max.toFixed(2)})</span></div>
         <div class="hint">Archer ${r.archerTurns} ações · Rin ${r.rinTurns} ações · ${r.fail} falha(s) · faixas: ${r.regions.map((g) => g[0].toFixed(2) + "→" + g[1].toFixed(2)).join(", ")}</div>${pre(r.log)}`).join("");
    btn.textContent = "Calcular SPD da Rin";
  }, 20);
};
$("rn_go2").onclick = () => {
  save(); const r = need({ ...base(), av: n("rn_av2"), target: n("rn_t") });
  $("rn_out2").innerHTML = r.err ? `<span class="err">❌ ${r.err}</span>` :
    `<div class="big">🎯 Sparkle ≥ ${r.spd.toFixed(2)} SPD <span class="pt">(fora de batalha)</span></div><div class="hint">Archer: ${r.turns} ações em ${n("rn_av2")} AV</div>${pre(r.log)}`;
};
})();
