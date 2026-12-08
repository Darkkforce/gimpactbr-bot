// vel/kits.core.js — lógica pura dos kits (sem tela): transforma uma entrada do catálogo (kits.data.js) no kit que o motor usa,
// reconhece o personagem pelo nome e valida o catálogo. Funciona no Node (testes) e no navegador (<script>).
(function (root) {
const node = typeof module !== "undefined";
const MECH = node ? require("./mechanics.js") : root.HSRMech;
const KITS = node ? require("./kits.data.js") : root.HSRKitData;

// ── reconhecer personagem pelo nome ────────────────────────────────────────────────────────────
// Compara por PALAVRA inteira, sem acento e sem diferença de maiúsculas: "Rin Tohsaka" e "rin" batem em Rin; "Corinne" não.
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const words = (s) => norm(s).split(/[^\p{L}]+/u).filter(Boolean);
function matchKit(name, kits) {
  const w = words(name); if (!w.length) return undefined;
  const K = kits || KITS;
  return Object.keys(K).find((id) => (K[id].aliases || []).some((al) => {
    const a = words(al); if (!a.length) return false;
    for (let i = 0; i + a.length <= w.length; i++) if (a.every((x, j) => x === w[i + j])) return true;
    return false;
  }));
}

// ── kit pronto para o motor: eidolon e técnica aplicados ───────────────────────────────────────
// Campos genéricos são copiados; cada mecânica registrada (mechanics.js) monta o seu campo a partir dos dados.
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function resolve(id, eid, tech, spdMode, kits, opts) {   // opts: { ex: true (eidolon especial), lc: id do Light Cone com efeito no kit (ex.: "shore") }
  const d = (kits || KITS)[id]; if (!d) throw new Error("kit desconhecido: " + id);
  const mech = (p) => MECH.list.forEach((m) => { if (p[m.key] !== undefined && k[m.key] !== undefined) k[m.key] = isObj(p[m.key]) ? { ...k[m.key], ...p[m.key] } : p[m.key]; });
  const k = { id, name: d.name, cap: d.cap || 0, start: tech ? d.techStart || 0 : 0, tech: !!tech, B: { ...d.B }, S: { ...d.S }, U: { ...d.U } };
  if (d.turnStart) k.turnStart = d.turnStart;
  if (d.startAdv) k.startAdv = d.startAdv;
  if (d.path) k.path = d.path;   // Caminho do personagem: decide quais Light Cones ele pode usar (LC)
  if (tech && d.techDelay) k.techDelay = d.techDelay;   // atraso dos inimigos: só com a Técnica marcada
  if (d.buffs) k.buffs = d.buffs.map((b) => ({ ...b }));
  if (d.energy) k.energy = { ...d.energy, start: (d.energy.start || 0) + (tech ? d.energy.tech || 0 : 0) };   // Energia inicial já com a Técnica
  MECH.list.forEach((m) => { if (d[m.key]) k[m.key] = m.resolve ? m.resolve(d, { eid, tech }) : isObj(d[m.key]) ? { ...d[m.key] } : d[m.key]; });
  if (d.spdBuff && spdMode !== "off") k.spdBuff = { ...d.spdBuff, mode: spdMode || "always" };
  Object.keys(d.e || {}).filter((n) => Number(n) <= eid).forEach((n) => {
    const p = d.e[n]; if (p.cap) k.cap += p.cap;
    if (p.turnStart) k.turnStart = (k.turnStart || 0) + p.turnStart;
    if (p.spdBuff && spdMode !== "off") k.spdBuff = { ...p.spdBuff, mode: spdMode || "always" };
    for (const L of ["B", "S", "U"]) for (const f in p[L] || {}) k[L][f] = f === "sp" ? (k[L].sp || 0) + p[L][f] : p[L][f];
    mech(p);   // ajuste de eidolon numa mecânica
  });
  if (opts && opts.ex && d.ex) mech(d.ex);   // eidolon especial (EX): ajuste do mesmo formato
  if (opts && opts.lc && d.lcFx && d.lcFx[opts.lc] && lcOk(k, opts.lc)) mech(d.lcFx[opts.lc]);   // efeito do Light Cone, só se o Caminho do personagem puder usá-lo
  return k;
}

// ── validação do catálogo ──────────────────────────────────────────────────────────────────────
// Devolve { errors, warnings } (listas de texto). `errors` = o kit vai quebrar/errar a conta; `warnings` = provável erro de digitação.
// Existe para dados importados em massa: um campo escrito errado vira número silenciosamente errado na simulação, e aqui vira aviso.
const GENERIC = new Set(["name", "aliases", "path", "ex", "lcFx", "cap", "techStart", "turnStart", "techCharges", "startAdv", "techDelay", "B", "S", "U", "e", "spdBuff", "energy", "buffs", "desc", "todo"]);
const ACTION = { B: new Set(["sp", "atk", "tg"]), S: new Set(["sp", "atk", "tg", "multi", "e1", "enh", "adv"]), U: new Set(["sp", "atk", "tg", "ch", "extra"]) }, TG = new Set(["st", "blast", "aoe"]);
const num = (v) => typeof v === "number" && Number.isFinite(v);
function validate(kits) {
  const errors = [], warnings = [], K = kits || KITS, mkeys = new Set(MECH.keys()), seen = {};
  const bad = (id, msg) => errors.push(`${id}: ${msg}`), warn = (id, msg) => warnings.push(`${id}: ${msg}`);
  const checkNums = (id, where, o, fields) => fields.forEach((f) => { if (o[f] !== undefined && !num(o[f])) bad(id, `${where}.${f} precisa ser número (veio ${JSON.stringify(o[f])})`); });
  for (const id of Object.keys(K)) {
    const d = K[id];
    if (!/^[a-z0-9_]+$/.test(id)) bad(id, "id deve ter só minúsculas, números e _");
    if (typeof d.name !== "string" || !d.name.trim()) bad(id, "falta name");
    if (!Array.isArray(d.aliases) || !d.aliases.length || d.aliases.some((a) => typeof a !== "string" || !words(a).length)) bad(id, "aliases precisa ser uma lista de textos (ao menos 1)");
    else d.aliases.forEach((a) => { const w = words(a).join(" "); if (seen[w] && seen[w] !== id) warn(id, `alias "${a}" também é de ${seen[w]} — o "Auto" escolhe o primeiro do catálogo`); seen[w] = seen[w] || id; });
    for (const L of ["B", "S", "U"]) {
      const a = d[L]; if (!isObj(a)) { bad(id, `falta ${L} (objeto { sp })`); continue; }
      Object.keys(a).forEach((f) => { if (!ACTION[L].has(f)) warn(id, `campo desconhecido em ${L}: "${f}"`); });
      checkNums(id, L, a, ["sp", "multi", "ch", "extra"]);
      if (a.adv !== undefined && (!isObj(a.adv) || !num(a.adv.pct))) bad(id, `${L}.adv precisa de { pct } numérico`);
      if (a.tg !== undefined && !TG.has(a.tg)) bad(id, `${L}.tg precisa ser "st", "blast" ou "aoe"`);
      if (L === "S" && num(a.sp) && a.sp > 0) warn(id, "S.sp positivo (Skill costuma gastar SP: valor negativo)");
      if (L === "S" && a.multi !== undefined && !(Number.isInteger(a.multi) && a.multi >= 1)) bad(id, "S.multi precisa ser inteiro ≥ 1");
      if (a.e1) { if (!isObj(a.e1) || !num(a.e1.at) || !num(a.e1.sp)) bad(id, `${L}.e1 precisa ser { at, sp }`); }
      if (a.enh) { if (!isObj(a.enh)) bad(id, "S.enh precisa ser objeto"); else { checkNums(id, "S.enh", a.enh, ["min", "gem", "to", "per"]); if (!mkeys.has("gem") || !d.gem) warn(id, "S.enh sem mecânica gem: vale só a condição de SP (min)"); } }
    }
    checkNums(id, "kit", d, ["cap", "techStart", "turnStart", "techCharges", "startAdv", "techDelay"]);
    Object.keys(d).forEach((f) => { if (!GENERIC.has(f) && !mkeys.has(f)) warn(id, `campo desconhecido: "${f}" (typo? mecânicas existentes: ${[...mkeys].join(", ")})`); });
    if (d.energy !== undefined) {   // Energia: { max (custo da Ult), B, S, U (energia ganha por ação), tech? (Técnica), start? (ao iniciar a batalha) } — ainda não usada pelo motor
      if (!isObj(d.energy)) bad(id, "energy precisa ser objeto { max, B, S, U }");
      else {
        Object.keys(d.energy).forEach((f) => { if (!["max", "B", "S", "U", "tech", "start", "ally", "fu", "joint", "cap", "floor", "hit"].includes(f)) warn(id, `campo desconhecido em energy: \"${f}\"`); });
        checkNums(id, "energy", d.energy, ["max", "B", "S", "U", "tech", "start", "ally", "fu", "joint", "cap", "floor", "hit"]);
        if (d.energy.cap !== undefined && num(d.energy.cap) && d.energy.cap < d.energy.max) bad(id, "energy.cap precisa ser ≥ energy.max"); if (d.energy.floor !== undefined && num(d.energy.floor) && !(d.energy.floor >= 0 && d.energy.floor <= 1)) bad(id, "energy.floor precisa estar entre 0 e 1");
        if (!(num(d.energy.max) && d.energy.max > 0)) bad(id, "energy.max precisa ser número > 0");
      }
    }
    if (d.spdBuff) { if (!isObj(d.spdBuff) || !num(d.spdBuff.base) || !num(d.spdBuff.pct)) bad(id, "spdBuff precisa de base e pct numéricos"); else if (d.spdBuff.turns !== undefined && !num(d.spdBuff.turns)) bad(id, "spdBuff.turns precisa ser número"); }
    if (d.fu) { if (!isObj(d.fu) || !["c0", "max", "sp"].every((f) => num(d.fu[f]))) bad(id, "fu precisa de { c0, max, sp } numéricos"); }
    if (d.buffs !== undefined) {   // buffs com duração: { id, name, icon?, on ("U" | "S" | "start" ou lista), who ("self" | "allies" | "target" | "enemies"), turns, tick ("start" | "end"), needTech?, field? }
      if (!Array.isArray(d.buffs)) bad(id, "buffs precisa ser uma lista");
      else d.buffs.forEach((b, x) => { const w = `buffs[${x}]`;
        if (!isObj(b) || typeof b.id !== "string" || typeof b.name !== "string") return bad(id, `${w} precisa de { id, name } (texto)`);
        if (![].concat(b.on).every((o) => ["U", "S", "start", "sp", "gain", "support"].includes(o))) bad(id, `${w}.on precisa ser "U", "S", "start", "sp", "gain" ou "support" (ou lista)`);
        if (!["self", "allies", "target", "enemies", "enemy", "actor", "supp"].includes(b.who)) bad(id, `${w}.who precisa ser self, allies, target, enemies, enemy, actor ou supp`);
        if (b.minSp !== undefined && !num(b.minSp)) bad(id, `${w}.minSp precisa ser número`);
        if (!(num(b.turns) && b.turns > 0)) bad(id, `${w}.turns precisa ser número > 0`);
        if (!["start", "end"].includes(b.tick)) bad(id, `${w}.tick precisa ser "start" ou "end"`); });
    }
    if (d.path !== undefined && !PATHS.includes(d.path)) bad(id, `path "${d.path}" desconhecido (use ${PATHS.join(", ")})`);
    const numObj = (key, fields, pos) => {   // mecânica com objeto de números: todos obrigatórios, os de `pos` > 0, desconhecidos avisam
      const o = d[key]; if (o === undefined) return;
      if (!isObj(o)) { bad(id, `${key} precisa ser objeto`); return; }
      Object.keys(o).forEach((f) => { if (f !== "name" && !fields.includes(f)) warn(id, `campo desconhecido em ${key}: "${f}"`); });
      fields.forEach((f) => { if (!num(o[f])) bad(id, `${key}.${f} precisa ser número (veio ${JSON.stringify(o[f])})`); else if (pos.includes(f) && !(o[f] > 0)) bad(id, `${key}.${f} precisa ser > 0`); });
    };
    numObj("dream", ["max", "start", "knotStart", "skill", "debuff", "turnStart", "quad", "techStacks", "afterUlt", "fup", "fupBounces", "lc"], ["max"]);
    numObj("zone", ["spd", "cap", "regen", "bounces", "dmg", "heal", "skillHp", "ultHp", "revive", "e6", "delay"], ["spd", "cap"]);
    const patchOk = (key, o) => { if (o === undefined) return; if (!isObj(o)) { bad(id, `${key} precisa ser objeto`); return; } Object.keys(o).forEach((f) => { if (!mkeys.has(f)) warn(id, `${key}: campo desconhecido "${f}"`); }); };
    if (d.debuff !== undefined) {   // { own: "BSUFM", team: 0|1 }
      if (!isObj(d.debuff)) bad(id, "debuff precisa ser objeto { own, team }");
      else {
        Object.keys(d.debuff).forEach((f) => { if (f !== "own" && f !== "team") warn(id, `campo desconhecido em debuff: "${f}"`); });
        if (d.debuff.own !== undefined && !(typeof d.debuff.own === "string" && /^[BSUFM]*$/.test(d.debuff.own))) bad(id, `debuff.own precisa ser letras B S U F M (veio ${JSON.stringify(d.debuff.own)})`);
        if (d.debuff.team !== undefined && !num(d.debuff.team)) bad(id, `debuff.team precisa ser número (veio ${JSON.stringify(d.debuff.team)})`);
      }
    }
    patchOk("ex", d.ex);
    if (d.lcFx !== undefined) { if (!isObj(d.lcFx)) bad(id, "lcFx precisa ser objeto { cone: ajuste }"); else Object.keys(d.lcFx).forEach((c) => { if (!LC[c]) bad(id, `lcFx: Light Cone "${c}" não existe em LC`); else if (d.path && LC[c].path !== d.path) bad(id, `lcFx.${c}: o Light Cone é do Caminho ${LC[c].path}, o personagem é ${d.path}`); patchOk(`lcFx.${c}`, d.lcFx[c]); }); }
    if (d.zone && (typeof d.zone.name !== "string" || !d.zone.name.trim())) bad(id, "zone precisa de name");
    if (d.zone && !d.energy) bad(id, "zone precisa de energy (a Zona usa Energia: regen, cap e floor)");
    if (d.memo) {   // memoespírito com Charge: { name, spd, per, … }; spd e per > 0, o resto número
      const MF = ["spd", "per", "summon", "first", "skill", "ult", "baddies", "joint", "en", "reset", "epic", "enhEn", "adv", "back", "bounces"];
      if (!isObj(d.memo) || typeof d.memo.name !== "string" || !d.memo.name.trim()) bad(id, "memo precisa de { name, spd, per, … }");
      else {
        Object.keys(d.memo).forEach((f) => { if (f !== "name" && !MF.includes(f)) warn(id, `campo desconhecido em memo: "${f}"`); });
        MF.forEach((f) => { if (!num(d.memo[f])) bad(id, `memo.${f} precisa ser número (veio ${JSON.stringify(d.memo[f])})`); });
        if (num(d.memo.spd) && !(d.memo.spd > 0)) bad(id, "memo.spd precisa ser > 0"); if (num(d.memo.per) && !(d.memo.per > 0)) bad(id, "memo.per precisa ser > 0");
      }
    }
    if (d.fua) { if (!isObj(d.fua) || !num(d.fua.en) || (d.fua.self !== undefined && typeof d.fua.self !== "boolean")) bad(id, "fua precisa de { en } numérico (self opcional, true/false)"); }
    [["fu", d.fu], ["fua", d.fua], ["joint", d.joint], ["S.enh", d.S && d.S.enh]].forEach(([w, o]) => { if (isObj(o) && o.tg !== undefined && !TG.has(o.tg)) bad(id, `${w}.tg precisa ser "st", "blast" ou "aoe"`); });
    if (d.bank !== undefined && !(num(d.bank) && d.bank > 0)) bad(id, "bank precisa ser número > 0");
    if (d.gem) { if (!isObj(d.gem) || !["start", "techStart", "ult"].every((f) => num(d.gem[f]))) bad(id, "gem precisa de { start, techStart, ult } numéricos"); }
    if (d.joint) { if (!isObj(d.joint) || !["sp", "atMost", "uses"].every((f) => num(d.joint[f])) || typeof d.joint.by !== "string") bad(id, "joint precisa de { by, sp, atMost, uses }"); else if (!K[d.joint.by]) bad(id, `joint.by "${d.joint.by}" não existe no catálogo`); }
    if (d.e !== undefined) {
      if (!isObj(d.e)) bad(id, "e precisa ser objeto { eidolon: ajuste }");
      else Object.keys(d.e).forEach((n) => {
        const p = d.e[n]; if (!/^[1-6]$/.test(n)) bad(id, `e.${n}: eidolon deve ser 1 a 6`);
        if (!isObj(p)) { bad(id, `e.${n} precisa ser objeto`); return; }
        Object.keys(p).forEach((f) => { if (!["cap", "turnStart", "spdBuff", "B", "S", "U"].includes(f) && !mkeys.has(f)) warn(id, `e.${n}: campo desconhecido "${f}"`); });
        checkNums(id, `e.${n}`, p, ["cap", "turnStart"]);
      });
    }
    if (d.desc !== undefined && typeof d.desc !== "string") bad(id, "desc precisa ser texto");
  }
  return { errors, warnings };
}

// Caminhos (paths) e Light Cones modelados: só o DDD (Harmony) muda a Ult de quem o usa; o Eagle é conjunto de relíquias (qualquer personagem).
const PATHS = ["Destruction", "Hunt", "Erudition", "Harmony", "Nihility", "Preservation", "Abundance", "Remembrance", "Elation"];
const LC = { ddd: { name: "Dance! Dance! Dance!", path: "Harmony" }, shore: { name: "Along the Passing Shore", path: "Nihility" } };   // shore: o Básico/Skill de quem o usa aplicam Mirage Fizzle (debuff → Slashed Dream do Acheron)
const lcOk = (kit, lc) => !kit || !kit.path || !LC[lc] || kit.path === LC[lc].path;   // o personagem pode equipar este Light Cone? (sem path no kit: não dá para saber, então sim)
const api = { KITS, resolve, matchKit, validate, words, PATHS, LC, lcOk };
if (node) module.exports = api; else root.HSRKitsCore = api;
})(typeof window !== "undefined" ? window : globalThis);
