// Peças comuns dos testes: páginas do site, Telegram simulado, respostas simuladas da API e cálculo de contraste.
const fs = require("fs"), path = require("path");
const { ROOT } = require("./serve");

// Páginas do hub (o vel/ tem testes próprios e fica de fora)
const PAGINAS = ["index.html", "acerto", "buffs", "timers", "contadores", "hoje", "materiais", "perfil", "hoyolab"]
  .map((p) => ({ nome: p === "index.html" ? "hub" : p, arquivo: p === "index.html" ? "index.html" : p + "/index.html", url: p === "index.html" ? "index.html" : p + "/index.html" }));
const ler = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// ---------- Telegram simulado: registra as chamadas nativas em window.__calls ----------
const TG_MOCK = (bg) => `
window.__calls = []; const log = (n, ...a) => window.__calls.push([n, ...a]);
const mb = { onClick(f) { this._f = f; log('MB.onClick'); }, offClick() {}, setParams(p) { log('MB.setParams', JSON.stringify(p)); },
  setText(t) { log('MB.setText', t); }, hide() { log('MB.hide'); }, showProgress() {}, hideProgress() {}, enable() {}, disable() {} };
window.Telegram = { WebApp: { initData: 'query_id=teste', initDataUnsafe: {}, themeParams: { bg_color: '${bg}' }, version: '8.0', isVersionAtLeast: () => true,
  ready() {}, expand() {}, onEvent() {}, setHeaderColor(c) { log('setHeaderColor', c); }, setBackgroundColor(c) { log('setBackgroundColor', c); }, setBottomBarColor() {},
  enableClosingConfirmation() { log('closeConfirm', 'on'); }, disableClosingConfirmation() { log('closeConfirm', 'off'); },
  showAlert(m) { log('showAlert', m); }, showConfirm(t, cb) { cb(true); }, openLink(u) { log('openLink', u); }, openTelegramLink() {},
  HapticFeedback: { notificationOccurred(t) { log('haptic', t); }, impactOccurred(t) { log('haptic', 'impact:' + t); } },
  BackButton: { show() {}, hide() {}, onClick() {} }, MainButton: mb } };`;

// ---------- API simulada ----------
const agora = Date.now(), iso = (ms) => new Date(ms).toISOString(), seg = Math.floor(agora / 1000);
const MOCK_BOT = {
  "/api/timers": { serverNow: iso(agora), tz: "America/Sao_Paulo", limits: { perChat: 10, perUser: 3, minIntervalMinMember: 60 },
    chats: [{ chatId: 1, title: "Grupo A", timers: [
      { id: "a", name: "Banner (mais tarde)", targetDate: iso(agora + 3 * 3600e3), canDelete: true, recurrence: "weekly", reminderMinutes: 30 },
      { id: "b", name: "Evento (termina primeiro)", targetDate: iso(agora + 3600e3), canDelete: true }] }] },
  "/api/counters": { tz: "America/Sao_Paulo", chats: [{ chatId: 1, title: "Grupo A", counters: [
    { id: "c1", name: "Primogemas", current: 1500, goal: 3200, percent: 47, saldo: 1500, spent: 200, faltando: 1700, estimativa: null, history: [], spentHistory: [], canDelete: true }], finished: [], finishedTotal: 0 }] },
  "/api/enka/genshin/618285856": { uid: "618285856", game: "genshin", player: { nickname: "Viajante", level: 60, worldLevel: 8 },
    characters: [{ name: "Furina", level: 90, constellation: 0, rarity: 5, element: "Hydro", icon: "", stats: { hp: 30000, atk: 1800, def: 900, em: 0, cr: 62.4, cd: 134.8, er: 110 }, talents: [9, 9, 9], weapon: { name: "Espada", level: 90, refine: 1, rarity: 5, atk: 600 }, artifacts: [] }] },
  "/api/hoyolab/perfil": { accounts: [{ idx: 0, label: "Conta 1", lines: [[{ t: "Nick", b: true }]], authError: true }], cachedSecondsAgo: 0 },
  "/api/hoyolab/resgatar/atual": { contas: [{ idx: 0, label: "Conta 1" }], conta: { idx: 0 }, jogos: ["genshin"], semCookiesResgate: false, job: null },
  "/api/hoyolab/codigos": { games: [{ key: "genshin", label: "Genshin", emoji: "🎮", codes: [{ code: "ABC12345", rewards: "60 Primogemas" }], redeemUrl: "https://genshin.hoyoverse.com/gift" }] },
};
const CAL = { events: [{ name: "Evento <b>Teste</b>", start_time: seg - 86400, end_time: seg + 86400 * 5 }, { name: "Próximo evento", start_time: seg + 86400, end_time: seg + 86400 * 9 }],
  banners: [{ name: "Banner X", start_time: seg - 1000, end_time: seg + 86400 * 3, characters: [{ name: "Mavuika", rarity: 5 }] }] };
const promote = Array.from({ length: 6 }, (_, k) => ({ promoteLevel: k + 1, unlockMaxLevel: 30 + k * 10, costItems: { 101: (k + 1) * 3, 103: k + 1 }, coinCost: (k + 1) * 10000 }));
const talent = Object.fromEntries([1, 2, 3].map((i) => [i, { promote: Object.fromEntries(Array.from({ length: 9 }, (_, k) => [k + 2, { costItems: { 102: k + 2, 104: 1 }, coinCost: (k + 2) * 1000 }])) }]));
const lista = (n) => ({ data: { items: n } });
const MOCK_YATTA = {
  "/api/v2/pt/avatar": lista({ 1: { id: 1, name: "Furina" } }), "/api/v2/en/avatar": lista({ 1: { id: 1, name: "Furina" } }),
  "/api/v2/pt/weapon": lista({ 10: { id: 10, name: "Espada Teste" } }), "/api/v2/en/weapon": lista({ 10: { id: 10, name: "Test Sword" } }),
  "/api/v2/pt/avatar/1": { data: { name: "Furina", upgrade: { promote }, talent } }, "/api/v2/pt/weapon/10": { data: { name: "Espada Teste", upgrade: { promote } } },
  ...Object.fromEntries([[101, "Gema de Hydro", []], [102, "Ensinamentos de Justiça", ["monday", "thursday"]], [103, "Chefe X", []], [104, "Máscara", []]]
    .map(([id, n, d]) => ["/api/v2/pt/material/" + id, { data: { name: n, icon: "UI_ItemIcon_" + id, source: [{ days: d }] } }])),
};

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
/** Intercepta tudo que não é do servidor local: responde as APIs conhecidas e bloqueia o resto (fontes, telegram.org…). */
function rotear(ctx, base, extra = {}) {
  return ctx.route("**/*", (route) => {
    const req = route.request(), u = new URL(req.url());
    if (req.url().startsWith(base)) return route.continue();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const json = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
    if (u.host.includes("bot-vnic")) return extra[u.pathname] ? json(extra[u.pathname]) : MOCK_BOT[u.pathname] ? json(MOCK_BOT[u.pathname]) : route.fulfill({ status: 404, headers: CORS, contentType: "application/json", body: '{"error":"não simulado"}' });
    if (u.host === "gi.yatta.moe" && MOCK_YATTA[u.pathname]) return json(MOCK_YATTA[u.pathname]);
    if (u.host === "api.ennead.cc" && u.pathname.endsWith("/calendar")) return json(CAL);
    if (u.host === "hoyo-codes.seria.moe") return json({ codes: [{ code: "GENSHINGIFT", status: "OK", rewards: ["60 Primogemas"] }] });
    return route.abort();
  });
}

// ---------- contraste WCAG ----------
const hex = (h) => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = (h) => { const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

module.exports = { PAGINAS, ler, TG_MOCK, MOCK_BOT, rotear, contraste };
