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
  if (tech && d.techAdv) k.startAdv = (k.startAdv || 0) + d.techAdv;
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
  const C = opts && opts.lc && LC[opts.lc];   // Light Cone escolhido na lista do personagem: só vale se o Caminho dele pode equipar e se o kit tem o que o cone usa
  if (C && lcOk(k, opts.lc) && (!C.ok || C.ok(d, k))) {
    const n = C.sup ? Math.min(C.sup.length, Math.max(1, Math.floor(Number(opts.ls)) || 1)) : 0;   // n = sobreposição (1 a 5), só para cones que têm valores por sobreposição
    k.lc = { id: opts.lc, ...(n ? { s: n } : {}) };
    if (d.lcFx && d.lcFx[opts.lc]) mech(d.lcFx[opts.lc]);   // ajuste de mecânica do kit (lcFx)
    if (C.needs && C.needs.includes("def")) k.defWatch = true;   // o cone reage ao DEF− dos inimigos: a tela pede quais ataques aplicam DEF− e por quantos turnos
    if (C.apply) C.apply(k, n ? C.sup[n - 1] : 0);
  }
  return k;
}

// ── validação do catálogo ──────────────────────────────────────────────────────────────────────
// Devolve { errors, warnings } (listas de texto). `errors` = o kit vai quebrar/errar a conta; `warnings` = provável erro de digitação.
// Existe para dados importados em massa: um campo escrito errado vira número silenciosamente errado na simulação, e aqui vira aviso.
const GENERIC = new Set(["name", "aliases", "path", "ex", "lcFx", "cap", "techStart", "turnStart", "techCharges", "startAdv", "techAdv", "techDelay", "B", "S", "U", "e", "spdBuff", "energy", "buffs", "desc", "todo"]);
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
        Object.keys(d.energy).forEach((f) => { if (!["max", "B", "S", "U", "tech", "start", "ally", "fu", "joint", "cap", "floor"].includes(f)) warn(id, `campo desconhecido em energy: \"${f}\"`); });
        checkNums(id, "energy", d.energy, ["max", "B", "S", "U", "tech", "start", "ally", "fu", "joint", "cap", "floor"]);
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
// Light Cones por Caminho. Cada personagem escolhe UM numa lista (a lista do Caminho dele); Caminho sem cone cadastrado fica com a lista vazia.
// Para acrescentar um cone: um item aqui (name, path; sup = valor de cada sobreposição S1–S5 e label = como mostrar; ok = o kit tem o que o cone usa; apply = efeito no kit; needs: ["def"] = usa o DEF− dos inimigos).
// Efeito em mecânica do kit: lcFx no kits.data.js ({ cone: ajuste }). Efeito novo que não cabe em nenhum campo: mecânica própria em mechanics.js que lê kit.lc.
const LC = {
  // Cada item: name · path · sup (valor por sobreposição; número ou objeto) · label(v) (texto no seletor) · desc(v) (explicação na tela) · ok(dados, kit) (o kit tem o que o cone usa?) · needs · apply(kit, v) (o que o cone muda no kit).
  // As mecânicas que reagem ficam em mechanics.js (lcAtk, lcEcho, lcQpq, tut) e no motor (teamEn, startSpd, lcSpd, energy.err/start). S2–S4: interpolação linear quando a fonte só trazia S1 e S5.
  // ── Harmonia ──
  // ddd: depois da Ult do portador, avança a ação de todos os aliados (sup = % de avanço)
  ddd: { name: "Dance! Dance! Dance!", path: "Harmony", sup: [16, 18, 20, 22, 24], label: (v) => `${v}% de avanço`, desc: (v) => `Quando o portador usa a Ult, avança a ação de todos os aliados em ${v}%.`, apply: (k, v) => { k.advAll = v; } },
  // mop: quando o portador ataca, regenera Energia (fixa, sem ERR), 1× por turno
  mop: { name: "Memories of the Past", path: "Harmony", sup: [4, 5, 6, 7, 8], label: (v) => `+${v} de Energia`, desc: (v) => `Quando o portador ataca, regenera +${v} de Energia (fixa, sem ERR), 1 vez por turno.`, ok: (d) => !!d.energy, apply: (k, v) => { k.lcAtk = { en: v, name: "Memories of the Past" }; } },
  // cogs: igual, mas também ao ser atingido
  cogs: { name: "Meshing Cogs", path: "Harmony", sup: [4, 5, 6, 7, 8], label: (v) => `+${v} de Energia`, desc: (v) => `Depois que o portador ataca ou é atingido, regenera +${v} de Energia (fixa, sem ERR), 1 vez por turno (atingido: use o ⚔ nas ações dos inimigos).`, ok: (d) => !!d.energy, apply: (k, v) => { k.lcAtk = { en: v, name: "Meshing Cogs", hit: true }; } },
  // mediation: no início da luta, +SPD fixo em todos os aliados por 1 turno (a 1ª ação de cada um)
  mediation: { name: "Mediation", path: "Harmony", sup: [12, 14, 16, 18, 20], label: (v) => `+${v} de SPD`, desc: (v) => `No início da luta, todos os aliados ganham +${v} de SPD por 1 turno (a primeira ação de cada um).`, apply: (k, v) => { k.startSpd = { f: v, src: "Mediation" }; } },
  // pastself: Energia inicial para todos os aliados (só o início da luta; o resto do cone não entra)
  pastself: { name: "Past Self in Mirror", path: "Harmony", sup: [10, 12.5, 15, 17.5, 20], label: (v) => `+${v} de Energia`, desc: (v) => `No início da luta, todos os aliados regeneram +${v} de Energia. (O PS por Efeito de Quebra ≥ 150% não é modelado.)`, apply: (k, v) => { k.teamEn = v; } },
  // bbio: só o ERR do portador; a Skill Point da Ult em aliado não entra (texto ambíguo nas fontes)
  bbio: { name: "But the Battle Isn't Over", path: "Harmony", sup: [10, 12, 14, 16, 18], label: (v) => `+${v}% ERR`, desc: (v) => `Aumenta o ERR do portador em ${v}%. (O SP da Ult em aliado e o bônus de dano não são modelados.)`, ok: (d) => !!d.energy, apply: (k, v) => { k.energy = { ...k.energy, err: (k.energy.err || 0) + v }; } },
  // ── Inexistência ──
  // shore: o Básico/Skill de quem o usa aplicam Mirage Fizzle (debuff → Slashed Dream da Acheron); o ajuste vem do lcFx do kit
  shore: { name: "Along the Passing Shore", path: "Nihility", desc: () => "O Básico, a Skill e o Follow-Up do portador aplicam Mirage Fizzle, que conta como debuff (+1 ponto externo da Acheron).", ok: (d) => !!(d.lcFx && d.lcFx.shore) },
  // tut ("Tutorial"): cada ataque do portador com DEF− ativo nos inimigos regenera Energia a ele (fixa, sem ERR); vem DEPOIS das aplicações de DEF− do mesmo ataque, então o 1º ataque já conta
  tut: { name: "Before the Tutorial Mission Starts", path: "Nihility", sup: [4, 5, 6, 7, 8], label: (v) => `+${v} de Energia`, desc: (v) => `O portador regenera +${v} de Energia (fixa, sem ERR) quando ataca com DEF− ativo nos inimigos. Marque abaixo quem aplica DEF− e por quantos turnos de inimigo.`, needs: ["def"], ok: (d) => !!d.energy, apply: (k, v) => { k.tut = { en: v }; } },
  // ── Erudição ──
  // mwc: Energia na entrada da luta (some à Energia inicial do portador)
  mwc: { name: "Make the World Clamor", path: "Erudition", sup: [20, 23, 26, 29, 32], label: (v) => `+${v} de Energia`, desc: (v) => `O portador entra na luta com +${v} de Energia. (O bônus de dano da Ult não é modelado.)`, ok: (d) => !!d.energy, apply: (k, v) => { k.energy = { ...k.energy, start: (k.energy.start || 0) + v }; } },
  // passkey: depois da Skill do portador, Energia, 1× por turno
  passkey: { name: "Passkey", path: "Erudition", sup: [8, 9, 10, 11, 12], label: (v) => `+${v} de Energia`, desc: (v) => `Depois que o portador usa a Skill, regenera +${v} de Energia (fixa, sem ERR), 1 vez por turno.`, ok: (d) => !!d.energy, apply: (k, v) => { k.lcAtk = { en: v, name: "Passkey", skill: true }; } },
  // ── Caçada ──
  // river: +SPD% do portador na luta toda (o cone perde o efeito ao tomar dano e volta no turno seguinte; aqui fica sempre ativo)
  river: { name: "River Flows in Spring", path: "Hunt", sup: [8, 9, 10, 11, 12], label: (v) => `+${v}% de SPD`, desc: (v) => `Depois de entrar na luta, o portador ganha +${v}% de SPD. (Simplificação: o cone perde o efeito ao tomar dano e volta depois do turno seguinte; aqui fica sempre ativo.)`, apply: (k, v) => { k.lcSpd = { p: v, src: "River Flows in Spring" }; } },
  // ── Abundância ──
  // echoes: Energia por inimigo atingido (até 3 por ataque) + SPD do time por 1 turno depois da Ult
  echoes: { name: "Echoes of the Coffin", path: "Abundance", sup: [{ en: 3, spd: 12 }, { en: 3.5, spd: 14 }, { en: 4, spd: 16 }, { en: 4.5, spd: 18 }, { en: 5, spd: 20 }], label: (v) => `${v.en} Energia/alvo · +${v.spd} SPD`, desc: (v) => `Depois de cada ataque do portador, +${v.en} de Energia (fixa) por inimigo atingido, até 3 por ataque; depois da Ult dele, todos os aliados ganham +${v.spd} de SPD por 1 turno.`, ok: (d) => !!d.energy, apply: (k, v) => { k.lcEcho = { en: v.en, spd: v.spd }; } },
  // qpq: no início do turno do portador, Energia para um aliado com menos de 50% de Energia
  qpq: { name: "Quid Pro Quo", path: "Abundance", sup: [8, 10, 12, 14, 16], label: (v) => `+${v} de Energia`, desc: (v) => `No início do turno do portador, +${v} de Energia (fixa) para um aliado com menos de 50% de Energia (o cone sorteia; aqui entra o de menor Energia).`, apply: (k, v) => { k.lcQpq = { en: v }; } },
  // finefruit: Energia inicial para todos os aliados
  finefruit: { name: "Fine Fruit", path: "Abundance", sup: [6, 7, 9, 10, 12], label: (v) => `+${v} de Energia`, desc: (v) => `No início da luta, todos os aliados regeneram +${v} de Energia.`, apply: (k, v) => { k.teamEn = v; } },
  // postop: só o ERR
  postop: { name: "Post-Op Conversation", path: "Abundance", sup: [8, 10, 12, 14, 16], label: (v) => `+${v}% ERR`, desc: (v) => `Aumenta o ERR do portador em ${v}%. (O bônus de cura da Ult não é modelado.)`, ok: (d) => !!d.energy, apply: (k, v) => { k.energy = { ...k.energy, err: (k.energy.err || 0) + v }; } },
  // ── Recordação ──
  // rainbows (Hyacine): o +SPD% do cone (18–30%) é INCONDICIONAL — já está no campo de SPD total do simulador, então NÃO é somado aqui; ao usar Básico/Skill/Ult consome use% do HP ATUAL de todos os aliados (acumula) e, depois do próximo ataque do memoespírito dele, Dano Adicional de add% do total consumido (o acúmulo zera);
  // quando o memoespírito usa a Memosprite Skill, os inimigos recebem +vuln% de dano por 2 turnos. S2–S5: consumo 1/1,25/1,5/1,75/2% (a fonte arredonda para 1,3 e 1,7; o dano 312,5 e 437,5% confirma 1,25 e 1,75).
  rainbows: { name: "Long May Rainbows Adorn the Sky", path: "Remembrance", sup: [{ use: 1, add: 250, vuln: 18 }, { use: 1.25, add: 312.5, vuln: 22.5 }, { use: 1.5, add: 375, vuln: 27 }, { use: 1.75, add: 437.5, vuln: 31.5 }, { use: 2, add: 500, vuln: 36 }], label: (v) => `−${v.use}% HP · +${v.vuln}% dano`, desc: (v) => `O +SPD fixo do cone não entra aqui: ele já está no SPD total informado. Ao usar Básico, Skill ou Ult o portador consome ${v.use}% do HP atual de todos os aliados (vira Newbud da Castorice, se houver, e conta como HP perdido para a Little Ica) e, depois do próximo ataque do memoespírito, ele causa Dano Adicional de ${v.add}% do HP consumido. Quando o memoespírito usa a Memosprite Skill, os inimigos recebem +${v.vuln}% de dano por 2 turnos. (O consumo de HP só é calculado com o HP dos aliados informado no card Kits; o dano e a vulnerabilidade aparecem nas notas, não entram em conta de dano.)`, apply: (k, v) => { k.lcDrain = { use: v.use, add: v.add, vuln: v.vuln, name: "Long May Rainbows Adorn the Sky" }; } },
};
const lcList = (kit) => Object.keys(LC).filter((id) => lcOk(kit, id) && (!LC[id].ok || LC[id].ok(KITS[kit.id] || kit, kit)));   // cones que este personagem pode equipar, na ordem do registro
const lcOk = (kit, lc) => !kit || !kit.path || !LC[lc] || kit.path === LC[lc].path;   // o personagem pode equipar este Light Cone? (sem path no kit: não dá para saber, então sim)
const api = { KITS, resolve, matchKit, validate, words, PATHS, LC, lcOk, lcList };
if (node) module.exports = api; else root.HSRKitsCore = api;
})(typeof window !== "undefined" ? window : globalThis);
