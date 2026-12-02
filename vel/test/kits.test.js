// node vel/test/kits.test.js — catálogo de kits, reconhecimento por nome, validador e extensibilidade (personagem e mecânica novos sem mexer no motor)
const assert = require("assert"), { KITS, resolve, matchKit, validate } = require("../kits.core.js"), MECH = require("../mechanics.js"), { simulate } = require("../engine.js");

// 1) o catálogo de verdade passa na validação, sem erros nem avisos
const v = validate(); assert.deepStrictEqual(v.errors, [], v.errors.join("\n")); assert.deepStrictEqual(v.warnings, [], v.warnings.join("\n"));

// 2) reconhecimento por nome: palavra inteira, sem acento/caixa, apelidos
const eq = (n, id) => assert.strictEqual(matchKit(n), id, `${n} → ${matchKit(n)} (esperado ${id})`);
eq("Sparkle", "sparkle"); eq("SPARKLE", "sparkle"); eq("sparkle 2", "sparkle"); eq("Rin Tohsaka", "rin"); eq("tohsaka", "rin"); eq("Emiya", "archer"); eq("Archer (E1)", "archer");
eq("Corinne", undefined); eq("Sparkles", undefined); eq("", undefined); eq("Você", undefined);
assert.strictEqual(matchKit("Ação Éclair", { x: { aliases: ["acao eclair"] } }), "x");   // acento e caixa não importam

// 3) o validador pega erro de digitação em dado importado
const base = () => ({ name: "Fulano", aliases: ["fulano"], B: { sp: 1 }, S: { sp: -1 }, U: { sp: 0 } });
const chk = (mut) => { const d = base(); mut(d); return validate({ fulano: d }); };
assert.strictEqual(validate({ fulano: base() }).errors.length, 0);
assert(chk((d) => { d.cap = "2"; }).errors.some((e) => /cap precisa ser número/.test(e)));                      // número como texto
assert(chk((d) => { d.techStrat = 3; }).warnings.some((e) => /techStrat/.test(e)));                              // campo com typo
assert(chk((d) => { d.S.multi = 0; }).errors.some((e) => /multi/.test(e)));
assert(chk((d) => { d.S.sp = 2; }).warnings.some((e) => /positivo/.test(e)));
assert(chk((d) => { delete d.aliases; }).errors.some((e) => /aliases/.test(e)));
assert(chk((d) => { delete d.U; }).errors.some((e) => /falta U/.test(e)));
assert(chk((d) => { d.e = { 7: { cap: 1 } }; }).errors.some((e) => /eidolon deve ser 1 a 6/.test(e)));
assert(chk((d) => { d.e = { 2: { capp: 1 } }; }).warnings.some((e) => /capp/.test(e)));
assert(chk((d) => { d.joint = { by: "ninguem", sp: 1, atMost: 3, uses: 1 }; }).errors.some((e) => /não existe/.test(e)));
assert(chk((d) => { d.fu = { c0: 1 }; }).errors.some((e) => /fu precisa/.test(e)));
assert(chk((d) => { d.S.adv = { pct: "50" }; }).errors.some((e) => /S\.adv precisa/.test(e)));
assert(chk((d) => { d.buffs = [{ id: "z", name: "Z", on: "U", who: "self", turns: 0, tick: "end" }]; }).errors.some((e) => /buffs\[0\]\.turns precisa/.test(e)));
assert(chk((d) => { d.buffs = [{ id: "z", name: "Z", on: "X", who: "self", turns: 2, tick: "end" }]; }).errors.some((e) => /buffs\[0\]\.on precisa/.test(e)));
assert.strictEqual(chk((d) => { d.buffs = [{ id: "z", name: "Z", on: ["S", "start"], who: "allies", turns: 2, tick: "start", needTech: true, field: true }]; }).errors.length, 0);
assert(chk((d) => { d.B.tg = "todos"; }).errors.some((e) => /B\.tg precisa/.test(e)));
assert(chk((d) => { d.fua = { en: 5, tg: "x" }; }).errors.some((e) => /fua\.tg precisa/.test(e)));
assert(chk((d) => { d.fua = { en: "5" }; }).errors.some((e) => /fua precisa/.test(e)));
assert.strictEqual(chk((d) => { d.fua = { en: 5, self: true }; }).errors.length, 0);
assert(validate({ a: { ...base(), aliases: ["igual"] }, b: { ...base(), aliases: ["igual"] } }).warnings.some((e) => /também é de a/.test(e)));
assert(chk((d) => { d.S.enh = { min: 7, gem: 15, to: 2, per: 2 }; }).warnings.some((e) => /sem mecânica gem/.test(e)));

// 4) PERSONAGEM NOVO só com dados: nenhuma linha de código do motor. (limite +1, Skill custa 2 e pode repetir 3×, E2: +1 limite, E3: Skill custa 1)
const CAT = { ...KITS, fulano: { ...base(), cap: 1, techStart: 2, S: { sp: -2, multi: 3 }, e: { 2: { cap: 1 }, 3: { S: { sp: 1 } } } } };   // sp soma: -2 + 1 = -1
assert.deepStrictEqual(validate(CAT).errors, []);
const K0 = resolve("fulano", 0, false, undefined, CAT), K3 = resolve("fulano", 3, true, undefined, CAT);
assert.strictEqual(K0.cap, 1); assert.strictEqual(K3.cap, 2); assert.strictEqual(K3.start, 2); assert.strictEqual(K3.S.sp, -1); assert.strictEqual(K0.S.sp, -2);
const U1 = [{ name: "Fulano", spd: 100, k: 0, i: 0, slot: 0, S: 0 }];
const run = (kit, labels) => simulate({ units: U1, rules: [], base: 100, names: ["Fulano"], labels, kits: [{ slot: 0, kit }] });
let s = run(K0, { "0:1": "S3" });   // SP 3 → 3 usos de 2 SP: 3→1, depois 1 < 2 (⚠)
assert.strictEqual(s.spMax, 6); assert.strictEqual(s.ev.find((e) => !e.mark).sp, 1); assert(s.ev.find((e) => !e.mark).short);
s = run(K3, { "0:1": "S3" });       // E3: custo 1, técnica +2 SP: 5 → 2
assert.strictEqual(s.spStart, 5); assert.strictEqual(s.ev.find((e) => !e.mark).sp, 2); assert(!s.ev.find((e) => !e.mark).short);

// 5) MECÂNICA NOVA sem tocar no motor: "Foco" — a cada Básico do dono, +1 SP extra, e mostra 🎯 no evento (usa ganchos afterAction/expose/ult)
MECH.register({
  key: "foco_teste", create: () => ({ n: 0 }),
  afterAction: (i, X) => { if (X.a.slot === i.slot && X.L === "B") { i.n++; X.gain(i.kit.foco_teste.sp); X.note(X.e, "↳ foco +" + i.kit.foco_teste.sp); } },
  ult: (i) => { i.n += 10; }, expose: (i, X) => { X.e.foco = i.n; },
});
const CAT2 = { ...CAT, focado: { ...base(), name: "Focado", aliases: ["focado"], foco_teste: { sp: 2 } } };
assert.deepStrictEqual(validate(CAT2).errors, []);
const KF = resolve("focado", 0, false, undefined, CAT2); assert.deepStrictEqual(KF.foco_teste, { sp: 2 });   // campo copiado dos dados
s = simulate({ units: U1, rules: [], base: 350, names: ["Focado"], labels: { "0:1": "B", "0:2": "U", "0:3": "B" }, kits: [{ slot: 0, kit: KF }] });
const evs = s.ev.filter((e) => !e.mark);
assert.deepStrictEqual(evs.map((e) => e.sp), [5, 5, 5]);   // B: +1 +2 (cap 5) · U: +0 · B: idem
assert.deepStrictEqual(evs.map((e) => e.foco), [1, 11, 12]);
assert(s.ev.some((e) => e.mark && /foco \+2/.test(e.text)));
assert.throws(() => MECH.register({ key: "foco_teste" }), /repetida/);
console.log("ok — catálogo válido · reconhecimento por nome · validador · personagem novo só com dados · mecânica nova por ganchos");
