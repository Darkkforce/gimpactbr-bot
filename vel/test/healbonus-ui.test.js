// node vel/test/healbonus-ui.test.js — campo "Bônus de cura %" do card Kits (jsdom): aparece só para quem cura, entra em HSRKits.stats() e na cura da simulação, 
const assert = require("assert"), path = require("path");
let JSDOM, ResourceLoader, VirtualConsole;
try { ({ JSDOM, VirtualConsole, ResourceLoader } = require("jsdom")); } catch (e) { console.log("jsdom não instalado (cd vel && npm i) — teste de tela PULADO"); process.exit(0); }
const file = path.join(__dirname, "..", "index.html"), errors = [];
class Local extends ResourceLoader { fetch(url) { return url.startsWith("file:") ? super.fetch(url) : Promise.resolve(Buffer.from("")); } }
const vc = new VirtualConsole(); vc.on("jsdomError", (e) => errors.push(e.message)); vc.on("error", (m) => errors.push(String(m)));
(async () => {
  const dom = await JSDOM.fromFile(file, { runScripts: "dangerously", resources: new Local(), pretendToBeVisual: true, virtualConsole: vc, beforeParse(win) { win.fetch = () => Promise.resolve({ ok: false, json: () => Promise.resolve([]) }); } });
  const w = dom.window, $ = (id) => w.document.getElementById(id);
  await new Promise((r) => (w.document.readyState === "complete" ? r() : w.addEventListener("load", r)));
  const fire = (el, type = "input") => { el.dispatchEvent(new w.Event(type, { bubbles: true })); if (type === "input") w.render(); };
  const set = (id, v, type) => { $(id).value = v; fire($(id), "input"); if (type && type !== "input") fire($(id), type); };
  const fill = (row, n, s) => { const [a, b] = row.querySelectorAll("input"); a.value = n; b.value = s; fire(a); };
  set("nome", "Castorice"); fire($("ki_k0"), "change");
  const al = $("al").querySelectorAll(".u"); fill(al[0], "Hyacine", "120"); fill(al[1], "Archer", "140");
  ["ki_k1", "ki_k2"].forEach((id) => fire($(id), "change")); w.HSRKits.read();
  assert(/Castorice/.test($("ki_i0").textContent) && /Hyacine/.test($("ki_i1").textContent) && /Archer/.test($("ki_i2").textContent), "kits reconhecidos: " + [0, 1, 2].map((i) => $("ki_i" + i).textContent).join(" | "));
  const vis = (i) => $("ki_hbw" + i).style.display !== "none";
  assert(vis(0) && vis(1), "Castorice (cura do Netherwing) e Hyacine mostram o campo"); assert(!vis(2), "Archer não cura: sem campo");
  // digitar o bônus entra em stats() (só de quem cura) e re-simula
  set("ki_hp0", "10000"); set("ki_hp1", "5000"); set("ki_hb1", "20"); set("ki_hb2", "50");
  const st = w.HSRKits.stats(); assert.strictEqual(st[1].heal, 20, "bônus da Hyacine: " + JSON.stringify(st)); assert(!st[2] || !st[2].heal, "quem não cura ignora o campo");
  assert.strictEqual(w.buildInput().stats[1].heal, 20, "buildInput leva o bônus para o motor");
  fire($("ki_hb1"), "change");   // ao sair do campo o card atualiza o resumo (como o HP/DEF)
  assert(/Cura \+20%/.test($("ki_sm1").textContent), "resumo do ⚙: " + $("ki_sm1").textContent);
  // snapshot: salva e restaura
  // snapshot (links, setups salvos): o bônus vai junto e volta
  const sn = w.HSRApp.snap(); assert.strictEqual(sn.sh[1][2], "20", "snap guarda o bônus: " + JSON.stringify(sn.sh)); $("ki_hb1").value = ""; w.HSRApp.restore(JSON.parse(JSON.stringify(sn))); assert.strictEqual($("ki_hb1").value, "20", "restore devolve o bônus");
  assert.strictEqual(w.HSRKits.stats()[1].heal, 20, "e stats() volta a ler 20");
  assert.deepStrictEqual(errors, [], "erros de JS: " + errors.join(" | "));
  console.log("ok — campo Bônus de cura: só para quem cura, entra em stats()/buildInput, no resumo e no snapshot");
})().catch((e) => { console.error(e); process.exit(1); });
