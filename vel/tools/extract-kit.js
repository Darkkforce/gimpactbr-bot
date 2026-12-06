#!/usr/bin/env node
// vel/tools/extract-kit.js — gera a entrada do catálogo (kits.data.js) de personagens a partir dos dados do jogo (Mar-7th/StarRailRes)
// e, opcionalmente, de um texto colado da wiki (que traz Energy e SP Change por skill e os textos mais atuais de traços e eidolons).
//
//   node tools/extract-kit.js <nome|id|tag>[,<outro>…] [--wiki ARQUIVO | --wiki-dir PASTA] [--diff] [--entries] [--json] [--data PASTA]
//   ex.: node tools/extract-kit.js archer,tribbie,sparkle,rin --wiki-dir tools/wiki --diff
//        (--wiki-dir procura PASTA/<tag>.txt de cada personagem; sem arquivo, usa só o dataset)
//
// Só usa Node (>= 18). Os JSON (index_min/en) são baixados uma vez para tools/.cache (ou lidos de --data).
//
// ORIGEM DE CADA CAMPO (o relatório marca):
//   [dado]   direto do dataset            → name, max_sp (energia máx. = custo da Ult), tipo de efeito
//   [wiki]   direto do texto da wiki      → Energy e SP Change de cada skill
//   [texto]  número lido de uma descrição → U.sp, cap, techStart, bank, spdBuff, energia extra de traço, ajustes de eidolon
//   [padrão] regra geral do jogo (só quando nenhuma fonte informa) → B +1 / S −1 SP; energia B 20 / S 30 / U 5
//   todo     regra própria detectada nos textos (avanço de ação, turno extra, cargas…) — vira mecânica à mão em mechanics.js
// Com a wiki, o kit final sai da wiki e o relatório mostra onde dataset e wiki DISCORDAM (o dataset costuma ficar para trás nos textos).
const fs = require("fs"), path = require("path");
const BASE = "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_min/en/";
const FILES = ["characters", "character_skills", "character_ranks", "character_skill_trees", "character_promotions"];
const args = process.argv.slice(2), flag = (f) => args.includes(f), opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const query = args.find((a, i) => !a.startsWith("--") && !["--data", "--wiki", "--wiki-dir"].includes(args[i - 1]));

async function load() {
  const dir = opt("--data") || path.join(__dirname, ".cache"); fs.mkdirSync(dir, { recursive: true });
  const out = {};
  for (const f of FILES) {
    const p = path.join(dir, f + ".json");
    if (!fs.existsSync(p)) { const r = await fetch(BASE + f + ".json"); if (!r.ok) throw new Error(`falha ao baixar ${f}.json (HTTP ${r.status}) — use --data com os arquivos locais`); fs.writeFileSync(p, Buffer.from(await r.arrayBuffer())); }
    out[f] = JSON.parse(fs.readFileSync(p, "utf8"));
  }
  return out;
}
const sentences = (t) => t.split(/[.\n]+/).map((x) => x.trim()).filter(Boolean);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ── fonte 1: dataset → formato interno N ──────────────────────────────────────────────────────
// N = { src, name, tag, maxEnergy, spdBase, label, sk: { B, S, U, T, M: { name, text, textLast?, effect?, energy?, sp? } }, extra: [{ name, text }], traces: [{ name, text }], ranks: [{ rank, name, text }] }
// "#2[i]" / "#3[f1]" → valor do nível `lvl`; "#4[i]%" → ×100 (o dataset guarda 0.5 para "50%")
const textAt = (d, lvl = 0) => String(d.desc || "").replace(/#(\d+)\[(?:i|f\d)\](%?)/g, (_, n, pc) => { const row = d.params && (d.params[lvl] || d.params[0]), v = row && row[n - 1]; return v === undefined ? "?" : String(pc ? Math.round(v * 1e4) / 100 : v) + pc; });
function fromDataset(D, c) {
  const skills = c.skills.map((id) => ({ id, ...D.character_skills[id] })).filter((s) => s.type);
  // o dataset guarda o kit antigo e o novo (ids 11xxxxx) lado a lado: usa o grupo mais novo
  const newest = skills.some((s) => Number(s.id) >= 1e6) ? (s) => Number(s.id) >= 1e6 : (s) => Number(s.id) < 1e6;
  const grp = skills.filter(newest), first = (t) => grp.find((s) => s.type === t);
  const conv = (s) => s && { name: s.name, text: textAt(s, 0), textLast: textAt(s, s.params ? s.params.length - 1 : 0), effect: s.effect };
  const sk = { B: first("Normal"), S: first("BPSkill"), U: first("Ultra"), T: first("Talent"), M: first("Maze") };
  const used = Object.values(sk).filter(Boolean), tids = new Set(c.skill_trees);   // traço do kit novo = id com "1" na frente (1306101 → 11306101)
  const trees = c.skill_trees.filter((id) => !tids.has("1" + id)).map((id) => ({ id, ...D.character_skill_trees[id] })).filter((t) => t.desc);
  const pv = (D.character_promotions[c.id] || { values: [] }).values.slice(-1)[0];
  const N = { src: "dataset", name: c.name, tag: c.tag, path: PATHNAME[c.path] || c.path, maxEnergy: Number(c.max_sp), spdBase: pv && pv.spd && pv.spd.base, sk: {}, label: `dataset ${grp[0].id}…${Number(grp[0].id) >= 1e6 ? " (kit novo)" : ""}`,
    extra: grp.filter((s) => !used.includes(s) && !/^Maze/.test(s.type)).map((s) => ({ name: `${s.name} [${s.type}]`, text: textAt(s, 0) })),
    traces: trees.map((t) => ({ name: t.name, text: textAt(t, 0).replace(/\s+/g, " ") })),
    ranks: c.ranks.map((rid) => D.character_ranks[rid]).filter(Boolean).map((r) => ({ rank: r.rank, name: r.name, text: r.desc.replace(/\s+/g, " ") })) };
  for (const k in sk) if (sk[k]) N.sk[k] = conv(sk[k]);
  N.oldRankText = grp[0] && Number(grp[0].id) >= 1e6;
  return N;
}

// ── fonte 2: texto colado da wiki → formato interno N (nome, energia máx. e SPD base vêm do dataset) ──
// Formato esperado: "Combat Skills" (blocos Tipo / Nome / Efeito / descrição / Energy / Toughness / SP Change / "Show Skill Table"), "Bonus Ability", "Eidolons".
const HEAD = { "Basic ATK": "B", Skill: "S", Ultimate: "U", Talent: "T", Technique: "M" };
function fromWiki(txt, N0) {
  const L = txt.replace(/\r/g, "").split("\n").map((s) => s.trim()).filter(Boolean), at = (re, from = 0) => { for (let i = from; i < L.length; i++) if (re.test(L[i])) return i; return -1; };
  const iSk = at(/^Combat Skills$/i), iBon = at(/^Bonus Ability$/i), iEid = at(/^Eidolons$/i);
  const N = { ...N0, src: "wiki", label: "wiki (texto colado)", sk: {}, extra: [], traces: [], ranks: [], oldRankText: false };
  const end1 = [iBon, iEid].filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? L.length;
  // skills
  let cur = []; const blocks = [];
  for (const ln of L.slice(iSk >= 0 ? iSk + 1 : 0, end1)) { if (/^Simple Description$/i.test(ln)) continue; if (/^Show Skill Table$/i.test(ln)) { if (cur.length) blocks.push(cur); cur = []; } else cur.push(ln); }
  if (cur.length) blocks.push(cur);
  blocks.forEach((b) => {
    const kE = b.lastIndexOf("Energy"), kS = b.lastIndexOf("SP Change"); if (b.length < 4 || kE < 0) return;
    const val = (k) => (k >= 0 ? b[k + 1] : undefined), nv = (s) => (s && /^[+-]?\d+$/.test(s) ? Number(s) : undefined);
    const key = HEAD[b[0]], d = key ? 0 : -1;   // skill secundária (End, Second Magic Experiment…) não tem linha de tipo: o nome é b[0]
    const o = { name: b[1 + d], effect: b[2 + d], text: b.slice(3 + d, kE).join(" "), energy: nv(val(kE)), sp: nv(val(kS)) };
    if (key && !N.sk[key]) N.sk[key] = o; else N.extra.push({ name: key ? `${b[1]} [${b[0]}]` : `${b[0]} [${b[1]}]`, text: o.text });
  });
  // traços (Bonus Ability) e eidolons: "Nome" seguido de "Bonus Ability n" / "En"
  const section = (from, to, hdr) => { const out = []; const S = L.slice(from, to); for (let i = 0; i < S.length; i++) { if (i + 1 < S.length && hdr.test(S[i + 1])) { const e = { name: S[i], head: S[i + 1], text: [] }; i += 2; while (i < S.length && !(i + 1 < S.length && hdr.test(S[i + 1])) && !/^(RES PEN|Total Stat Bonus)$/.test(S[i])) e.text.push(S[i++]); i--; out.push(e); } } return out; };
  if (iBon >= 0) N.traces = section(iBon + 1, iEid >= 0 && iEid > iBon ? iEid : L.length, /^Bonus Ability \d+$/).map((e) => ({ name: e.name, text: e.text.join(" ") }));
  if (iEid >= 0) N.ranks = section(iEid + 1, L.length, /^E[1-6]$/).map((e) => ({ rank: Number(e.head.slice(1)), name: e.name, text: e.text.join(" ") }));
  return N;
}

// ── N → kit ──────────────────────────────────────────────────────────────────────────────────
const ATKLESS = /^(Support|Defen[cs]e|Restore|Enhance)$/;
const PATHNAME = { Warrior: "Destruction", Rogue: "Hunt", Mage: "Erudition", Shaman: "Harmony", Warlock: "Nihility", Knight: "Preservation", Priest: "Abundance", Memory: "Remembrance", Elation: "Elation" };   // Caminho do dataset → nome no jogo (filtra os Light Cones)
const POINTS_ULT = 30;   // max_sp abaixo disso não é Energia: é custo em PONTOS (Acheron: 9 de Slashed Dream)
function build(N) {
  const rep = [], warn = [], P = (src, field, val, note) => rep.push({ src, field, val, note }), wiki = N.src === "wiki";
  const kit = { name: N.name, aliases: [...new Set([N.name.toLowerCase(), N.tag])].filter((a) => /^[\p{L}\d' .•-]+$/u.test(a)), B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 } };
  const energy = { max: N.maxEnergy, B: 20, S: 30, U: 5 }, sk = N.sk, T = (k) => (sk[k] ? sk[k].text : "");
  P("dado", "name", N.name); P("dado", "path", N.path, "Caminho: define quais Light Cones o personagem equipa"); P("dado", "fonte dos textos", N.label); P("dado", "energy.max", N.maxEnergy, "max_sp = custo da Ult");
  const pts = N.maxEnergy > 0 && N.maxEnergy < POINTS_ULT;   // Ult por pontos: não há barra de Energia
  if (pts) warn.push(`max_sp = ${N.maxEnergy}: parece custo da Ult em PONTOS, não Energia — o kit sai SEM energy; modele os pontos numa mecânica própria (como dream em mechanics.js)`);
  kit.path = N.path;
  // SP e energia por ação: a wiki informa; sem ela, regra geral do jogo
  const gotE = [], gotSp = [];
  for (const L of ["B", "S", "U"]) if (sk[L]) {
    if (sk[L].energy !== undefined) { energy[L] = sk[L].energy; gotE.push(L); }
    if (L !== "U" && sk[L].sp !== undefined) { kit[L].sp = sk[L].sp; gotSp.push(L); }
  }
  if (gotE.length) P("wiki", "energy base " + gotE.join("/"), gotE.map((L) => energy[L]).join(" / ")); if (gotE.length < 3) P("padrão", "energy " + ["B", "S", "U"].filter((L) => !gotE.includes(L)).join("/"), ["B", "S", "U"].filter((L) => !gotE.includes(L)).map((L) => energy[L]).join(" / "), "regra geral do jogo (não está no dataset)");
  if (gotSp.length) P("wiki", "SP Change " + gotSp.join("/"), gotSp.map((L) => kit[L].sp).join(" / ")); if (gotSp.length < 2) P("padrão", "B.sp / S.sp", "+1 / −1", "regra geral (conferir com a wiki)");
  // atk: só marca quando o efeito é claramente sem dano
  for (const L of ["S", "U"]) if (sk[L] && sk[L].effect && ATKLESS.test(sk[L].effect)) { kit[L].atk = false; P(wiki ? "wiki" : "dado", L + ".atk", false, "efeito " + sk[L].effect); }
  if (sk.S && sk.S.effect === "Impair") warn.push("Skill com efeito Impair: conferir se ataca (atk)");
  // lê o 1º número capturado por `re`; avisa se muda entre o nível 1 e o último (só dataset)
  const num = (re, k) => { const s = sk[k], m = s && s.text.match(re); if (!m) return null; const m2 = s.textLast && s.textLast.match(re); if (m2 && m2[1] !== m[1]) warn.push(`valor varia por nível em ${s.name}: ${m[1]} → ${m2[1]}`); return Number(m[1]); };
  let v;
  if ((v = num(/[Rr]ecovers?\s+(\d+)\s+Skill Points?/, "U")) != null) { kit.U.sp = v; P("texto", "U.sp", v, sk.U.name); }
  if ((v = num(/excess[^.]*recorded[^.]*max of (\d+)/i, "U")) != null) { kit.bank = v; P("texto", "bank", v, "SP guardado da Ult (mecânica bank)"); }
  if ((v = num(/increases? the max(?:imum)? number of Skill Points by (\d+)/i, "T")) != null) { kit.cap = v; P("texto", "cap", v, sk.T.name); }
  if ((v = num(/recovers?\s+(\d+)\s+Skill Points?/i, "M")) != null) { kit.techStart = v; P("texto", "techStart", v, sk.M.name); }
  if ((v = num(/regenerates?\s+(\d+)\s+Energy/i, "M")) != null) { energy.tech = v; P("texto", "energy.tech", v, "Técnica — conferir de quem é a energia"); }
  if (/does not (?:consume|use) Skill Points/i.test(T("S"))) { kit.S.sp = 0; P("texto", "S.sp", 0, "Skill não gasta SP"); }
  if ((v = num(/consumes?\s+(\d+)\s+Skill Points?/i, "S")) != null) { kit.S.sp = -v; P("texto", "S.sp", -v, "Skill gasta mais de 1 SP"); }
  if (/does not regenerate Energy/i.test(T("S"))) { energy.S = 0; P("texto", "energy.S", 0, "Skill não regenera energia"); }
  if (/cannot (?:recover|regenerate) Skill Points/i.test(T("B"))) warn.push("Básico diz não recuperar SP: pode ser só a versão aprimorada — conferir B.sp");
  // frases que apontam regra própria (vão para `todo`)
  const TAGS = [[/Advances? Forward|Action Advance|advances? [^.]*action by \d+%|action by \d+%/i, "avanço de ação"], [/extra turn|immediately takes action|takes action immediately/i, "turno extra"], [/Follow-Up/i, "ataque extra"], [/Delays?\b/i, "atraso"], [/not consume Skill Points|without consuming Skill Points/i, "Skill sem custo de SP (condicional)"], [/\bSPD\b/, "SPD"], [/Energy/, "energia"], [/Charge|Stack|stack/, "contador/cargas"]];
  const found = {}, scan = (who, t) => sentences(t).forEach((s) => TAGS.forEach(([re, tag]) => { if (re.test(s)) (found[tag] = found[tag] || []).push(`${who}: ${s}`); }));
  const spdRe = new RegExp(esc(N.name) + "'s SPD by (\\d+(?:\\.\\d+)?)%,? lasting for (\\d+) turn", "i"), spdOf = (t, label) => { const m = t.match(spdRe); return m && N.spdBase ? { label, base: N.spdBase, pct: Number(m[1]), turns: Number(m[2]) } : null; };
  // traços: limite de SP, energia extra por ação, buff de SPD próprio
  N.traces.forEach((t) => {
    let m = t.text.match(/increases? the (?:upper limit of Skill Points|maximum Skill Point limit|max(?:imum)? number of Skill Points) by (\d+)/i);
    if (m) { kit.cap = (kit.cap || 0) + Number(m[1]); P("texto", "cap", "+" + m[1], "traço " + t.name); }
    m = t.text.match(/[Uu]s(?:ing|es) (Basic ATK|Skill|Ultimate),? additionally regenerates (\d+) Energy/);
    if (m) { const L = { "Basic ATK": "B", Skill: "S", Ultimate: "U" }[m[1]]; energy[L] += Number(m[2]); P("texto", "energy." + L, "+" + m[2], `traço ${t.name} → ${energy[L]}`); }
    sentences(t.text).forEach((x) => { const ms = /(?:start of (?:the )?battle|battle starts|entering combat)/i.test(x) && x.match(/regenerates? (\d+) Energy/i); if (ms) { energy.start = (energy.start || 0) + Number(ms[1]); P("texto", "energy.start", ms[1], `traço ${t.name} — energia ao iniciar a batalha`); } });
    const sb = spdOf(t.text, t.name); if (sb) { kit.spdBuff = sb; P("texto", "spdBuff", `${sb.pct}% de ${sb.base} por ${sb.turns} ações`, `traço ${t.name} — conferir turns/modo (início e/ou após Skill aprimorada)`); }
    scan("Traço " + t.name, t.text);
  });
  // eidolons
  const e = {};
  N.ranks.forEach((r) => { const adj = {}; let m = r.text.match(/recovers? (\d+) more Skill Points?/i);
    if (m) { adj.U = { sp: Number(m[1]) }; P("texto", `e${r.rank}.U.sp`, "+" + m[1], r.name); }
    m = r.text.match(/Max(?:imum)? Skill Points by (\d+)/i); if (m) { adj.cap = Number(m[1]); P("texto", `e${r.rank}.cap`, "+" + m[1], r.name); }
    const sb = spdOf(r.text, "E" + r.rank); if (sb) { adj.spdBuff = sb; P("texto", `e${r.rank}.spdBuff`, `${sb.pct}% de ${sb.base} por ${sb.turns} ações`, `${r.name} — o catálogo costuma usar “sempre ativo” (turns 0) no tuning`); }
    else if (/\bSPD\b/.test(r.text)) warn.push(`E${r.rank} menciona SPD (não extraído): ${sentences(r.text).find((x) => /SPD/.test(x))}`);
    if (Object.keys(adj).length) e[r.rank] = adj; });
  if (Object.keys(e).length) kit.e = e;
  if (N.oldRankText) warn.push("textos de eidolon do dataset podem ser do kit antigo: confira com a wiki (--wiki)");
  [["Básico", T("B")], ["Skill", T("S")], ["Ult", T("U")], ["Talento", T("T")], ["Técnica", T("M")]].forEach(([w, t]) => t && scan(w, t));
  N.extra.forEach((s) => scan(s.name, s.text));
  const tags = Object.keys(found).filter((k) => k !== "energia");
  kit.todo = (tags.length ? "Revisar (detectado nos textos): " + tags.join(", ") + ". " : "") + (N.extra.length ? "Skills secundárias não modeladas: " + N.extra.map((s) => s.name.replace(/ \[.*$/, "")).join(", ") + ". " : "") + (wiki ? "" : "Custos de SP fora do padrão e energia por ação precisam de conferência (sem wiki).");
  kit.desc = `Gerado de ${N.label}. Só o que as fontes informam; regras próprias em todo.`;
  if (pts) kit.todo = "⚠ Ult por PONTOS (" + N.maxEnergy + "), sem Energia: criar mecânica própria. " + kit.todo; else kit.energy = energy;
  return { kit, rep, warn, found };
}

// ── saída ────────────────────────────────────────────────────────────────────────────────────
const js = (v) => Array.isArray(v) ? "[" + v.map(js).join(", ") + "]" : v && typeof v === "object" ? "{ " + Object.entries(v).map(([k, x]) => `${/^[a-z_]\w*$/i.test(k) ? k : JSON.stringify(k)}: ${js(x)}`).join(", ") + " }" : JSON.stringify(v);
const ORDER = ["name", "path", "aliases", "cap", "techStart", "turnStart", "bank", "B", "S", "U", "spdBuff", "energy", "e", "desc", "todo"];
const entry = (id, k) => `  ${id}: {\n${ORDER.filter((f) => k[f] !== undefined).map((f) => `    ${f}: ${js(k[f])},`).join("\n")}\n  },`;
function flat(k) {
  const o = {}, sb = (p, b) => b && ["base", "pct", "turns"].forEach((f) => { o[p + ".spdBuff." + f] = b[f]; });
  ["cap", "techStart", "turnStart", "bank"].forEach((f) => { if (k[f] !== undefined) o[f] = k[f]; }); sb("", k.spdBuff);
  if (k.energy) ["max", "B", "S", "U", "tech", "start"].forEach((f) => { if (k.energy[f] !== undefined) o["energy." + f] = k.energy[f]; });
  ["B", "S", "U"].forEach((L) => ["sp", "atk"].forEach((f) => { if (k[L] && k[L][f] !== undefined) o[`${L}.${f}`] = k[L][f]; }));
  Object.entries(k.e || {}).forEach(([n, a]) => { if (a.cap !== undefined) o[`e${n}.cap`] = a.cap; if (a.U && a.U.sp !== undefined) o[`e${n}.U.sp`] = a.U.sp; sb("e" + n, a.spdBuff); });
  return o;
}
function compare(title, na, a, nb, b, only) {   // a, b: kits; imprime igual/difere
  const fa = flat(a), fb = flat(b), keys = [...new Set([...Object.keys(fa), ...Object.keys(fb)])].filter((f) => !only || fa[f] === undefined || fb[f] === undefined || fa[f] !== fb[f] || !only);
  console.log(`\n── ${title} ──`);
  keys.forEach((f) => console.log(`  ${fa[f] === undefined ? `＋ só ${nb}   ` : fb[f] === undefined ? `✎ só ${na}   ` : fa[f] === fb[f] ? "✔ igual        " : "✖ DIFERE       "} ${f}: ${na}=${fa[f] ?? "—"} ${nb}=${fb[f] ?? "—"}`));
}

async function one(D, q) {
  const ql = q.trim().toLowerCase(), hits = Object.values(D.characters).filter((c) => c.id === ql || c.tag.toLowerCase() === ql || c.name.toLowerCase() === ql || c.name.toLowerCase().startsWith(ql));
  if (!hits.length) throw new Error("personagem não encontrado: " + q);
  if (hits.length > 1 && !hits.some((c) => c.id === ql)) throw new Error("vários personagens para “" + q + "” — use o id:\n" + hits.map((c) => `  ${c.id}  ${c.name}  (${c.tag})`).join("\n"));
  const c = hits.find((x) => x.id === ql) || hits[0], core0 = require("../kits.core.js"), known = core0.matchKit(c.name), id = known || c.tag.replace(/[^a-z0-9_]/gi, "").toLowerCase();
  const ND = fromDataset(D, c), KD = build(ND);
  const names = [...new Set([c.tag, id, c.name.split(/\s+/)[0], c.name].map((x) => x.toLowerCase()))], wf = opt("--wiki") || (opt("--wiki-dir") && names.map((n) => path.join(opt("--wiki-dir"), n + ".txt")).find((p) => fs.existsSync(p)));
  const hasWiki = wf && fs.existsSync(wf), NW = hasWiki ? fromWiki(fs.readFileSync(wf, "utf8"), ND) : null, KW = NW ? build(NW) : null, R = KW || KD;
  if (flag("--json")) return console.log(JSON.stringify({ id, kit: R.kit }, null, 2));
  const core = require("../kits.core.js"), v = core.validate({ [id]: R.kit });
  if (flag("--entries")) { console.log(entry(id, R.kit)); v.errors.forEach((x) => console.error("✖ " + x)); return; }
  console.log(`\n${"═".repeat(70)}\n// ${c.name} (${c.id}) — ${c.path} / ${c.element} — fonte: ${R === KW ? "WIKI + dataset (" + wf + ")" : "só dataset" + (opt("--wiki-dir") ? " (sem " + names[0] + ".txt na pasta da wiki)" : "")}\n${entry(id, R.kit)}\n`);
  console.log("── de onde veio cada campo ──"); R.rep.forEach((x) => console.log(`  [${x.src}] ${x.field} = ${x.val}${x.note ? "   · " + x.note : ""}`));
  if (R.warn.length) { console.log("\n── conferir ──"); R.warn.forEach((w) => console.log("  ⚠ " + w)); }
  const tags = Object.keys(R.found); if (tags.length) { console.log("\n── frases que apontam regra própria (para revisar) ──"); tags.forEach((t) => { console.log("  " + t + ":"); R.found[t].slice(0, 4).forEach((s) => console.log("    · " + s.slice(0, 170))); }); }
  console.log("\n── validate() ──", v.errors.length || v.warnings.length ? "" : "ok"); v.errors.forEach((x) => console.log("  ✖ " + x)); v.warnings.forEach((x) => console.log("  ⚠ " + x));
  if (KW) compare("dataset × wiki (onde as fontes discordam)", "dataset", KD.kit, "wiki", KW.kit);
  if (flag("--diff")) { const hand = core.KITS[core.matchKit(c.name)] || core.KITS[id]; if (!hand) console.log("\n── diff ── (não há kit manual de " + c.name + " no catálogo)"); else compare("gerado × kit manual", "manual", hand, "gerado", R.kit); }
}
(async () => {
  if (!query) { console.error("uso: node tools/extract-kit.js <nome|id|tag>[,outro…] [--wiki ARQUIVO | --wiki-dir PASTA] [--diff] [--entries] [--json] [--data PASTA]"); process.exit(1); }
  const D = await load(); let bad = 0;
  for (const q of query.split(",").filter(Boolean)) { try { await one(D, q); } catch (e) { console.error(e.message); bad = 1; } }
  process.exit(bad);
})().catch((e) => { console.error(e.message); process.exit(1); });
