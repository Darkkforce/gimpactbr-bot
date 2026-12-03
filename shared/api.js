// shared/api.js — o que várias páginas precisam em JavaScript (sem build: é um <script> comum).
// Carregue no <head>, depois do telegram-web-app.js e do ../extras.js:
//   <script src="../shared/api.js"></script>
// Define, no escopo global:
//   BOT_API      endereço da API do bot. É o ÚNICO lugar com a URL (e a meta CSP de cada página precisa listar o mesmo host).
//   tg           Telegram.WebApp (ou undefined fora do Telegram). Já chama ready(), expand() e GX.theme().
//   $            document.getElementById
//   esc          escapa & < > " para usar em innerHTML (aceita null/undefined)
//   store        localStorage que nunca lança erro: store.get(chave) → "" se não existir; store.set(chave, valor)
//   call         call(caminho, método?, corpo?) → JSON da API do bot, com Authorization "tma <initData>". Lança Error com
//                mensagem pronta para mostrar ao usuário (sem Telegram, sem rede, 401 "sessão expirada", erro do servidor)
//   toast        toast(texto, erro?) — precisa de <div id="msg"> na página (CSS em ui.css)
//   confirmar    confirmar(texto) → Promise<boolean>; diálogo nativo do Telegram, ou window.confirm no navegador
const BOT_API = "https://bot-vnic.tailbd6ffe.ts.net";      // Tailscale Funnel do bot

const tg = window.Telegram && Telegram.WebApp;
if (tg) { tg.ready(); tg.expand(); if (window.GX) GX.theme(); }

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k) || ""; } catch (_) { return ""; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
};

function toast(t, erro) {
  const d = document.createElement("div"); if (erro) d.className = "e"; d.textContent = t; $("msg").appendChild(d);
  setTimeout(() => d.remove(), erro ? 6000 : 4000);
}

async function call(path, method, body) {
  if (!tg || !tg.initData) throw new Error("Abra esta miniapp pelo Telegram (pelo bot), não pelo navegador.");
  let r;
  try { r = await fetch(BOT_API + path, { method: method || "GET", headers: { Authorization: "tma " + tg.initData, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch (_) { throw new Error("Não consegui falar com o servidor do bot. Tente de novo em instantes."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    const m = "Sessão expirada. Feche e abra a miniapp de novo pelo Telegram.";
    if (window.GX) GX.alert(m);
    throw new Error(m);
  }
  if (!r.ok) throw new Error(j.error || "Erro " + r.status);
  return j;
}

const confirmar = (t) => new Promise((res) => (tg && tg.showConfirm ? tg.showConfirm(t, res) : res(window.confirm(t))));
