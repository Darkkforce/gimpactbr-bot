// vel/model.js — regras de negócio PURAS da tela de velocidade (sem DOM): modos, parsing de avanços, "ações garantidas" e leitura das regras.
// Funciona no Node (testes) e no navegador. O index.html só lê os campos da tela, chama isto e desenha o resultado.
(function (root) {
// ---- mesmas regras do /vel do bot (miscCommands.js) ----
const MODES = {
  moc: { label: "Memory of Chaos", first: 150, ideal: 5, idealLabel: "5 ciclos — ideal por time" },
  pf:  { label: "Pure Fiction", first: 150, ideal: 4, idealLabel: "4 ciclos — todo o AV de Pure Fiction" },
  aa:  { label: "Anomaly Arbitration", first: 300, ideal: 3, idealLabel: "3 ciclos — o ideal é fechar em até 2 ciclos além do 0" },
  // Apocalyptic Shadow não usa ciclos: conta o AV que você leva pra matar o boss. O campo "ciclos" vira "AV limite" (você informa).
  as:  { label: "Apocalyptic Shadow", first: 0, ideal: null, idealLabel: "" },
};
const AS_SIM_AV = 300; // só o alcance da simulação quando nenhum AV limite foi informado (não é um número oficial)
const PRE = { vonwacq: 40, eagle: 25, ddd1: 16, ddd2: 18, ddd3: 20, ddd4: 22, ddd5: 24 };
const START = { vonwacq: 40, gmoj: 40 }; // avanços de início de luta (gmoj = God's Moment of Joy)
const RE = /^(\d+)?(vonwacq|eagle|ddd[1-5])$/i, MAXF = 100;
const atom = (p) => { const m = p.match(/^(vonwacq|eagle|ddd[1-5])$/i); if (m) return PRE[m[1].toLowerCase()]; const n = Number(p); return isNaN(n) ? null : n; };
function tok(t) {
  if (t.includes("+")) return [t.split("+").reduce((a, p) => a + (atom(p) ?? 0), 0)];
  const m = t.match(RE);
  if (m) return Array(m[1] ? Math.min(parseInt(m[1], 10), MAXF + 1) : 1).fill(PRE[m[2].toLowerCase()]);
  const n = Number(t); return isNaN(n) ? [] : [n];
}
const vonCount = (ts) => ts.reduce((a, t) => a + t.split("+").reduce((b, p) => { const m = p.match(RE); return b + (m && m[2].toLowerCase() === "vonwacq" ? (m[1] ? parseInt(m[1], 10) : 1) : 0); }, 0), 0);

// avanços de um aliado: mesmas regras do campo principal
function advOf(ini, av) {
  const it = ini.trim().split(/[\s+]+/).filter(Boolean), at = av.trim().split(/\s+/).filter(Boolean);
  if (vonCount(at) > 0) return { err: "Vonwacq vai no campo “início”." };
  if (it.filter((t) => /^vonwacq$/i.test(t)).length > 1) return { err: "Cada personagem usa o Vonwacq uma vez só (2 peças): escreva “vonwacq” uma vez no campo dele." };
  let S = 0;
  for (const t of it) { const n = START[t.toLowerCase()] ?? Number(t); if (!Number.isFinite(n) || n < 0) return { err: `avanço de início inválido: ${t}` }; S += n; }
  const fw = at.flatMap(tok).slice(0, MAXF), pre = [0]; fw.forEach((f) => pre.push(pre[pre.length - 1] + f));
  return { S: Math.min(S, 100), sumF: (k) => pre[Math.min(k, pre.length - 1)], von: it.filter((t) => /^vonwacq$/i.test(t)).length };
}

// Lê as regras de avanço a partir de linhas simples { q, n, o, t, w, v } (textos dos campos). Cada regra devolvida traz `row` = índice da linha.
function buildRules(rows) {
  const out = { rules: [], selfFw: [], other: false, err: null };
  const fwArr = Array(MAXF).fill(0);
  for (let row = 0; row < rows.length; row++) {
    const R = rows[row], vtxt = String(R.v).trim();
    if (!vtxt) continue;
    if (/vonwacq/i.test(vtxt)) return { err: "Vonwacq é avanço de início de luta: use o campo “início”." };
    let pct = 0, extra = 0, spDelta = 0; const spdm = [];
    // valores: spd20x2 = +20% sobre a SPD digitada · spd20b102x2 = +20% da SPD BASE 102 (= +20,4 fixos, como no jogo)
    for (const t of vtxt.split(/[\s+]+/).filter(Boolean)) { const m = t.match(/^extra(\d+)?$/i); if (m) { extra += m[1] ? Number(m[1]) : 1; continue; } const pm = t.match(/^sp(-?\d+)$/i); if (pm) { spDelta += Number(pm[1]); continue; } const sm = t.match(/^spd(-?\d+(?:\.\d+)?)(?:b(\d+(?:\.\d+)?))?(?:x(\d+))?$/i); if (sm) { const o = { p: Number(sm[1]), n: sm[3] ? Number(sm[3]) : 0 }; if (sm[2] !== undefined) { o.b = Number(sm[2]); if (!(o.b > 0)) return { err: `SPD base inválida: ${t}` }; } spdm.push(o); continue; } const x = atom(t); if (x === null) return { err: `Avanço inválido: ${t}` }; pct += x; }
    const og = R.o === "=" ? R.q : R.o;
    if (/eagle/i.test(vtxt) && (R.t === "team" || (og !== "av" && og !== R.t))) return { err: "Eagle só avança quem o usa: origem e alvo precisam ser o mesmo personagem." };
    const T = R.t === "team" ? -3 : Number(R.t), O = R.o === "=" ? -1 : Number(R.o), W = R.w;
    const ntxt = String(R.n).trim(); let ns = null;
    if (R.q === "av") {
      const avs = ntxt.split(/[\s,;]+/).filter(Boolean).map(Number);
      if (!avs.length || avs.some((x) => !Number.isFinite(x) || x < 0)) return { err: "Informe o(s) AV da regra “No AV…” (ex.: 62.5 ou 62.5, 130)." };
      out.rules.push({ a: -2, o: O, t: T, avs, pct, extra, sp: spDelta, spd: spdm, w: W, row }); out.other = true; continue;
    }
    if (ntxt && !/^(todas?|\*)$/i.test(ntxt)) { ns = new Set(); for (const p of ntxt.split(/[\s,]+/).filter(Boolean)) { const k = Number(p); if (!Number.isInteger(k) || k < 1) return { err: `Ação inválida: ${p}` }; ns.add(k); } }
    const a = Number(R.q);
    out.rules.push({ a, o: O, t: T, ns, pct, extra, sp: spDelta, spd: spdm, w: W, row });
    if (a === 0 && (T === 0 || T === -3)) { for (let k = 1; k <= MAXF; k++) if (!ns || ns.has(k)) fwArr[k - 1] += pct; }
    if (!(a === 0 && T === 0) || spdm.length) out.other = true;
  }
  let len = MAXF; while (len > 0 && fwArr[len - 1] === 0) len--;
  out.selfFw = fwArr.slice(0, len);
  return out;
}

// "Ações garantidas" do personagem foco: f = { mode, spd (número), ciclos (texto do campo), ini (texto do campo de início), RL (de buildRules) }
function compute(f) {
  const M = MODES[f.mode]; if (!M) return { err: "Modo inválido." };
  const spd = f.spd, isAS = f.mode === "as";
  const hasC = String(f.ciclos).trim() !== "", cIn = hasC ? Number(f.ciclos) : 1;
  const RL = f.RL; if (RL.err) return { err: RL.err, rules: true };
  const itoks = String(f.ini).trim().split(/[\s+]+/).filter(Boolean);
  if (itoks.filter((t) => /^vonwacq$/i.test(t)).length > 1) return { err: "Cada personagem usa o Vonwacq uma vez só (2 peças): escreva “vonwacq” uma vez no campo dele." };
  let S = 0;
  for (const t of itoks) { const n = START[t.toLowerCase()] ?? Number(t); if (!Number.isFinite(n) || n < 0) return { err: `Avanço de início inválido: ${t}` }; S += n; }
  S = Math.min(S, 100); // não dá pra agir antes de 0 AV
  const fw = RL.selfFw;
  if (fw.length > MAXF) return { err: `Avanços demais (máx. ${MAXF}).` };
  if (!Number.isFinite(spd) || spd <= 0 || !Number.isFinite(cIn) || cIn < 0) return { err: "Valores inválidos." };
  const hasAV = isAS && hasC && cIn > 0;
  const ciclos = cIn <= 1 ? 1 : Math.floor(cIn), base = isAS ? (hasAV ? cIn : AS_SIM_AV) : M.first + 100 * (ciclos - 1);
  const pre = [0]; fw.forEach((x) => pre.push(pre[pre.length - 1] + x));
  const sumF = (k) => pre[Math.min(k, pre.length - 1)];
  // Distância (em "SPD·AV") até a n-ésima ação. O início reduz só a 1ª; cada avanço reduz a ação seguinte, mas NUNCA além do AV atual:
  // avanço acima de 100% numa única ação se perde (uma unidade não age no passado) — o motor de turnos faz o mesmo. Sem esse limite a
  // 3ª ação podia "sair antes" da 2ª (need(3) < need(2)).
  const cum = [Math.max(0, 10000 - 100 * S)]; fw.forEach((x) => cum.push(cum[cum.length - 1] + Math.max(0, 10000 - 100 * x)));
  const dist = (n) => (n < 1 ? 0 : n <= cum.length ? cum[n - 1] : cum[cum.length - 1] + (n - cum.length) * 10000);
  const need = (n, b = base) => Math.max(1, Math.ceil(dist(n) / b));
  let acts = 0; for (let n = 1; n <= 50; n++) { if (spd >= need(n)) acts = n; else break; }
  let ideal = null;
  if (!hasC && !isAS) { const ib = M.first + 100 * (M.ideal - 1); let a = 0; for (let n = 1; n <= 80; n++) { if (spd >= need(n, ib)) a = n; else break; } ideal = a; }
  return { M, spd, ciclos, cIn, base, fw, sumF, S, RL, von: itoks.filter((t) => /^vonwacq$/i.test(t)).length, dist, need, acts, ideal, isAS, hasAV };
}

const api = { MODES, AS_SIM_AV, PRE, START, MAXF, atom, tok, vonCount, advOf, buildRules, compute };
if (typeof module !== "undefined") module.exports = api; else root.HSRModel = api;
})(typeof window !== "undefined" ? window : globalThis);
