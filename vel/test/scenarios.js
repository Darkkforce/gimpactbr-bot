// vel/test/scenarios.js — gerador de cenários aleatórios (determinístico por semente) para os testes de regressão.
// Cobre: SPD, avanços/atrasos, turnos extras, buffs de SPD, SP por regra, rótulos B/S/U, kits (Sparkle/Archer/Rin),
// Ult da Sparkle no turno, invocações e sobrescrita de SPD (como o solver faz).
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function makeScenario(seed, resolve) {
  const r = mulberry(seed), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (l) => l[ri(0, l.length - 1)], chance = (p) => r() < p;
  const nAl = ri(1, 4), nEn = ri(1, 3), names = ["Sparkle", "Archer", "Rin", "Aliado"].slice(0, nAl);
  const rnd = [0, 1, 2, 3].sort(() => r() - 0.5).slice(0, nAl).map((i) => ["Sparkle", "Archer", "Rin", "Fulano"][i]);
  const units = [];
  for (let s = 0; s < nAl; s++) units.push({ name: rnd[s], spd: Math.round((70 + r() * 130) * 100) / 100, k: s === 0 ? 0 : 1, i: s === 0 ? 0 : s - 1, slot: s, S: chance(0.25) ? pick([40, 20, 100]) : 0 });
  for (let e = 0; e < nEn; e++) units.push({ name: "Inimigo" + (e + 1), spd: ri(60, 170), k: 2, i: e, slot: 10 + e, S: 0 });
  if (chance(0.4)) { const o = ri(0, nAl - 1), pc = pick([50, 80, 100]); units.push({ name: "Invocação", spd: (units[o].spd * pc) / 100, k: 3, i: 0, slot: 4, S: 0, own: o, pc }); }
  const slots = units.map((u) => u.slot), allies = units.filter((u) => u.k < 2).map((u) => u.slot);
  const rules = [];
  for (let n = ri(0, 4); n > 0; n--) {
    const av = chance(0.2), a = av ? -2 : pick(allies), t = chance(0.15) ? -3 : pick(slots), kind = ri(0, 4);
    rules.push({ a, o: chance(0.5) ? -1 : pick(allies), t, ns: !av && chance(0.5) ? new Set([ri(1, 3), ri(2, 5)]) : null, pct: kind === 0 ? pick([10, 24, 40, -20]) : 0, extra: kind === 1 ? ri(1, 2) : 0,
      spd: kind === 2 ? [{ p: pick([12, 20, -10]), n: ri(0, 3) }] : [], sp: kind === 3 ? pick([4, -1, 2]) : 0, w: pick(["a", "d"]), avs: av ? [pick([30, 62.5, 130])] : undefined, ri: n });
  }
  const labels = {}, ults = {};
  allies.forEach((s) => { for (let n = 1; n <= 8; n++) if (chance(0.6)) { const k = (s === 0 ? 0 : s) + ":" + n; labels[k] = pick(["B", "S", "S", "U", "S2", "S3", "S4", "S5"]); if (chance(0.15)) ults[k] = pick([0, 1, 2, 3]); } });
  const kits = [];
  if (chance(0.85)) units.filter((u) => u.k < 2).forEach((u) => { const id = { Sparkle: "sparkle", Archer: "archer", Rin: "rin" }[u.name]; if (id && chance(0.9)) kits.push({ slot: u.slot, kit: resolve(id, ri(0, 6), chance(0.4), pick(["always", "kit", "off"])) }); });
  const spdBuffs = chance(0.3) ? [{ slot: pick(allies), f: pick([10, 20.4]), turns: ri(0, 3), on: pick(["start", "after"]), n: ri(1, 3), src: "manual" }] : [];
  const inp = { units, rules, base: pick([150, 250, 350, 450]), names, labels, kits, ults, spdBuffs };
  if (chance(0.2)) inp.sp = { start: ri(0, 5), max: ri(3, 7) };
  const opt = chance(0.25) ? { spd: { slot: pick(allies), value: Math.round((60 + r() * 150) * 100) / 100 } } : undefined;
  return { inp, opt };
}
module.exports = { makeScenario, mulberry };
