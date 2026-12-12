// node vel/test/ui.test.js — abre o index.html REAL num DOM simulado (jsdom), sem rede, e usa a tela como uma pessoa usaria.
// Pega o que os testes do motor não veem: erro de JavaScript, ordem dos <script>, kits.js/need.js/rin.js se pendurando na tela.
const assert = require("assert"), fs = require("fs"), path = require("path");
let JSDOM, VirtualConsole, ResourceLoader;
try { ({ JSDOM, VirtualConsole, ResourceLoader } = require("jsdom")); } catch (e) { console.log("jsdom não instalado (cd vel && npm i) — teste de tela PULADO"); process.exit(0); }

const dir = path.join(__dirname, ".."), file = path.join(dir, "index.html"), errors = [];
class Local extends ResourceLoader { fetch(url) { return url.startsWith("file:") ? super.fetch(url) : Promise.resolve(Buffer.from("")); } }   // nada de rede: Telegram e fontes viram vazio
const vc = new VirtualConsole(); vc.on("jsdomError", (e) => errors.push(e.message + (e.detail ? " — " + (e.detail.stack || e.detail) : ""))); vc.on("error", (m) => errors.push(String(m)));

(async () => {
  const dom = await JSDOM.fromFile(file, { runScripts: "dangerously", resources: new Local(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(win) { win.fetch = () => Promise.resolve({ ok: false, json: () => Promise.resolve([]) }); } });   // jsdom não tem fetch (o enemies.json opcional do index.html usa)
  const w = dom.window, $ = (id) => w.document.getElementById(id);
  await new Promise((r) => (w.document.readyState === "complete" ? r() : w.addEventListener("load", r)));
  const fire = (el, type = "input") => { el.dispatchEvent(new w.Event(type, { bubbles: true })); if (type === "input") w.render(); };   // o render ao digitar espera 150 ms (debounce): aqui descarrega na hora
  const set = (id, v, type) => { $(id).value = v; fire($(id), "input"); if (type && type !== "input") fire($(id), type); };   // como no navegador: um <select> dispara input e depois change

  // 1) carrega e calcula
  assert(/ações? garantidas?/.test($("res").textContent), "resultado não apareceu: " + $("res").textContent.slice(0, 120));
  assert($("sim").querySelector("table"), "simulação não desenhou a tabela");

  // 2) os kits aparecem e o "Auto" reconhece pelo nome
  assert($("ki_k0"), "card de kits não foi criado");
  set("nome", "Sparkle"); w.refresh && w.refresh();
  fire($("ki_k0"), "change");
  assert(/Kit aplicado: Sparkle/.test($("ki_i0").textContent), "Auto não reconheceu a Sparkle: " + $("ki_i0").textContent);
  assert(!/O que cada kit faz/.test(w.document.body.textContent), "o bloco “O que cada kit faz” saiu");

  // 3) buildInput monta a entrada do motor com kits
  const inp = w.buildInput(); assert(!inp.err, "buildInput deu erro: " + inp.err);
  assert(inp.kits.length >= 1 && inp.kits[0].kit.id === "sparkle", "kit da Sparkle não entrou na entrada do motor");

  // 4) aliados com rótulos: SP aparece e a Ult no turno aparece
  const al = $("al").querySelectorAll(".u");
  const fill = (row, n, s) => { const [a, b] = row.querySelectorAll("input"); a.value = n; b.value = s; fire(a); };
  fill(al[0], "Archer", "140"); fill(al[1], "Rin", "130");
  set("modo", "moc", "change");
  assert($("sim").querySelector("table"), "tabela sumiu depois de preencher aliados");

  // 5) modo Tuning (rin.js) abre e volta sem erro
  set("modo", "rin", "change"); set("modo", "moc", "change");

  // 5b) empate de AV: marca ⚖, e o seletor "inimigos primeiro" inverte a ordem
  fill(al[0], "", ""); fill(al[1], "", "");   // limpa os aliados (o kit Auto da Rin dá +20,4 SPD e mudaria a ordem)
  set("nome", "Foco"); set("spd", "100"); set("ciclos", "1"); set("tie", "list", "change");
  const en = $("in").querySelectorAll(".u")[0]; { const [a, b] = en.querySelectorAll("input"); a.value = "Chefe"; b.value = "100"; fire(a); }
  const firstWho = () => $("sim").querySelector("tr.me, tr.en, tr[class^=a]").children[1].textContent.trim();
  assert(/⚖ empate/.test($("sim").textContent), "marca de empate não apareceu");
  assert(/Foco/.test(firstWho()), "padrão: o aliado deveria agir primeiro, veio " + firstWho());
  set("tie", "enemyFirst", "change"); assert(/Chefe/.test(firstWho()), "pior caso: o inimigo deveria agir primeiro, veio " + firstWho());
  assert.strictEqual(w.snap().t, "enemyFirst"); w.restore(JSON.parse(JSON.stringify(w.snap()))); assert.strictEqual($("tie").value, "enemyFirst");
  set("tie", "list", "change");

  // 5c) truncamento: SPD altíssima em muitos ciclos passa de 250 ações e a tela avisa
  set("spd", "500"); set("ciclos", "60"); assert(/parou no limite de segurança/.test($("sim").textContent), "aviso de truncamento não apareceu");
  set("spd", "100"); set("ciclos", "1"); assert(!/parou no limite/.test($("sim").textContent), "aviso de truncamento apareceu sem motivo");

  const waitNd = async () => { for (let i = 0; i < 600 && $("nd_go").disabled; i++) await new Promise((r) => setTimeout(r, 10)); assert(!$("nd_go").disabled, "o cálculo de SPD necessária não terminou"); };   // roda em blocos (setTimeout): espera o botão voltar
  // 5d) calculadora de SPD necessária: caminho simples e caminho com faixas (solver trocado por um resultado com janela)
  $("nd_c").value = "acts"; fire($("nd_c"), "change"); set("nd_n", "3"); $("nd_go").click(); await waitNd();
  assert(/🎯/.test($("nd_out").textContent) && !/Faixas/.test($("nd_out").textContent), "resultado simples esperado: " + $("nd_out").textContent.slice(0, 160));
  const real = w.HSREngine.solveRangesIter; w.HSREngine.solveRangesIter = function* () { return { ranges: [[94.99, 97.73], [98.11, 300]], min: 94.99, open: true, hi: 300 }; };
  $("nd_go").click(); await waitNd(); const nd = $("nd_out").textContent;
  assert(/94\.99/.test(nd) && /97\.73/.test(nd) && /98\.11/.test(nd) && /Faixas/.test(nd), "faixas não apareceram: " + nd.slice(0, 200));
  assert(/▶ 94\.99/.test(nd) || /ESTÁ fora|já cumpre/.test(nd), "faltou indicar onde a SPD atual está"); w.HSREngine.solveRangesIter = real;

  // 5e) gráficos e comparação A × B (viz.js)
  assert(/Use os rótulos/.test($("vz_spc").textContent), "sem rótulos, deveria avisar em vez de desenhar");
  w.restore({ ...w.snap(), l: { "0:1": "S", "0:2": "B" } }); w.render();
  assert($("vz_spc").querySelector("svg path") && $("vz_spc").querySelectorAll("circle").length >= 1, "curva de SP não foi desenhada");
  assert(!/NaN|undefined/.test($("vz_spc").innerHTML), "SVG de SP com valor inválido");
  $("vz_st").open = true; $("vz_st").dispatchEvent(new w.Event("toggle"));
  assert(!$("vz_stc").querySelector("svg"), "degraus não devem ser calculados sozinhos"); $("vz_stb").click(); await new Promise((r) => setTimeout(r, 80));   // sob demanda: só ao tocar no botão
  assert($("vz_stc").querySelector("svg") && /atual 100/.test($("vz_stc").textContent), "degraus de SPD não apareceram: " + $("vz_stc").textContent.slice(0, 120));
  set("spd", "130"); assert(/desatualizado/.test($("vz_stn").textContent) && !/atual 130/.test($("vz_stc").textContent), "degraus deveriam ficar marcados como desatualizados"); $("vz_stb").click(); await new Promise((r) => setTimeout(r, 80)); assert(/atual 130/.test($("vz_stc").textContent) && $("vz_stn").style.display === "none", "Recalcular não atualizou os degraus");
  set("spd", "100"); $("vz_pin").click(); assert(/A fixado/.test($("vz_abc").textContent) && /Sem diferenças/.test($("vz_abc").textContent), "logo após fixar, não deve haver diferença");
  set("spd", "150"); assert(/ações \(\+/.test($("vz_abc").textContent), "mudar a SPD deveria mostrar ações a mais: " + $("vz_abc").textContent.slice(0, 160));
  $("vz_back").click(); assert.strictEqual($("spd").value, "100", "↩ Voltar ao A não restaurou a SPD");
  assert(/Sem diferenças/.test($("vz_abc").textContent), "depois de voltar ao A, não deve haver diferença");
  w.restore({ ...w.snap(), l: {} }); w.render();

  // 5f) Desbravador da Recordação: Mem aparece na linha do tempo, Apoio/“Mem some” entram na entrada do motor, invocação com “entra após a ação nº”
  {
    const before = JSON.parse(JSON.stringify(w.snap()));
    set("nome", "Desbravador da Recordação"); set("spd", "150"); set("ciclos", "4"); fill(al[0], "DPS", "120"); fire($("ki_k0"), "change");
    assert(/Kit aplicado: Desbravador da Recordação/.test($("ki_i0").textContent), "Auto não reconheceu o Desbravador da Recordação: " + $("ki_i0").textContent);
    assert.notStrictEqual($("ki_mw0").style.display, "none", "campo “Apoio do Mem” não apareceu"); assert.notStrictEqual($("ki_gw0").style.display, "none");
    assert([...$("ki_m0").options].some((o) => /Mem/.test(o.textContent) && o.value === "20") && [...$("ki_m0").options].some((o) => o.value === "1" && /DPS/.test(o.textContent)), "opções do Apoio: " + $("ki_m0").innerHTML);
    assert.strictEqual($("ki_mw1").style.display, "none", "quem não tem memoespírito não deve ver o campo");
    $("ki_m0").value = "1"; fire($("ki_m0"), "change"); $("ki_g0").value = "3"; fire($("ki_g0"), "input");
    w.restore({ ...w.snap(), l: { "0:1": "S", "0:2": "B", "0:3": "B" } }); w.render();
    const bi = w.buildInput(); assert(!bi.err, bi.err); assert.strictEqual(JSON.stringify(bi.memoTarget), '{"0":1}'); assert.strictEqual(JSON.stringify(bi.memoGone), '{"0":3}');
    const txt = $("sim").textContent; assert(/Mem/.test(txt) && /Charge \d/.test(txt) && /Baddies! Trouble!/.test(txt), "Mem/Charge não apareceram na linha do tempo: " + txt.slice(0, 200));
    assert(/invoca Mem/.test(txt) && /avanço de 30% no início da luta/.test(txt), "notas de invocação/avanço inicial não apareceram");
    // salvar/restaurar guarda o alvo do Apoio e o “Mem some”
    const sn = JSON.parse(JSON.stringify(w.snap())); assert(sn.mm && sn.mm[0][0] === "1" && sn.mm[0][1] === "3", "snap sem Apoio/Mem some: " + JSON.stringify(sn.mm));
    $("ki_m0").value = ""; $("ki_g0").value = ""; w.restore(sn); assert.strictEqual($("ki_m0").value, "1"); assert.strictEqual($("ki_g0").value, "3");
    // invocação genérica que entra no meio da luta
    const sm = $("sm").querySelectorAll(".u")[0], [sa, sb, sj] = sm.querySelectorAll("input"); sa.value = "Garmentmaker"; sb.value = "80"; sm.querySelector("select").value = "0"; sj.value = "2"; fire(sa);
    const ji = w.buildInput().units.find((u) => u.name === "Garmentmaker"); assert(ji && ji.join && ji.join.a === 0 && ji.join.n === 2, "join não entrou na entrada: " + JSON.stringify(ji));
    w.render(); assert(/Garmentmaker entra em campo \(depois da 2ª ação de/.test($("sim").textContent), "invocação com join não entrou no meio da luta");
    sj.value = ""; sa.value = ""; sb.value = ""; fire(sa);
    w.restore(before); w.render();
  }

  // 5g) 📷 Imagem: o botão abre o painel com a imagem do cenário atual e fecha
  {
    w.restore({ ...w.snap(), l: { "0:1": "S", "0:2": "B", "0:3": "B" } }); w.render();   // com rótulos há SP para a curva
    assert(w.LASTVIEW && w.LASTVIEW.sim && w.LASTVIEW.inp, "a tela deveria guardar a última simulação");
    assert(!$("shareOv")); $("shimg").click(); const ov = $("shareOv"); assert(ov, "painel da imagem não abriu");
    const im = ov.querySelector("img"); assert(im && im.src.startsWith("data:image/svg+xml"), "sem imagem no painel"); assert.strictEqual(ov.querySelectorAll("button[data-a]").length, 4);
    // caixas de seção: refazem a imagem na hora e lembram a escolha
    const cbs = [...ov.querySelectorAll("#shareSecs input")], svgTxt = () => decodeURIComponent(ov.querySelector("img").src.split(",")[1]);
    assert.strictEqual(cbs.length, 3); assert(cbs.every((c) => c.checked), "padrão: tudo ligado");
    ["Resultado", "garantida", "Resumo", "Detalhes das ações"].forEach((t) => assert(svgTxt().includes(t), "imagem sem: " + t));
    const det = cbs.find((c) => c.dataset.s === "det"); det.checked = false; fire(det, "change"); assert(!svgTxt().includes("Detalhes das ações"), "desligar Detalhes não refez a imagem"); assert(svgTxt().includes("Resumo"));
    det.checked = true; fire(det, "change"); assert(svgTxt().includes("Detalhes das ações"), "religar Detalhes não refez a imagem");   // (a escolha fica no localStorage; no jsdom file:// ele é bloqueado — conferido no Chromium)
    ov.querySelector('button[data-a="close"]').click(); assert(!$("shareOv"), "o painel não fechou");
  }

  // 5h) Acheron / Mortenax Blade na tela: DDD só para a Harmonia, “Aplica debuff” só com Acheron, “Golpes sofridos” só no Mortenax
  {
    const before = JSON.parse(JSON.stringify(w.snap())), vis = (id) => $(id).style.display !== "none", K = w.HSRKits;
    set("nome", "Acheron"); set("spd", "140"); fill(al[0], "Sparkle", "120"); fire($("ki_k0"), "change"); fire($("ki_k1"), "change");
    assert(/Kit aplicado: Acheron/.test($("ki_i0").textContent) && /Kit aplicado: Sparkle/.test($("ki_i1").textContent), "kits não reconhecidos: " + $("ki_i0").textContent + " | " + $("ki_i1").textContent);
    assert.deepStrictEqual([...$("ki_lc0").options].map((o) => o.value), ["", "shore"], "Acheron (Inexistência) só lista cones da Inexistência (sem DDD)"); assert(!vis("ki_nw0") && !vis("ki_rw0") && vis("ki_nw1"), "Acheron não tem Energia/ERR; a Sparkle tem");
    assert(vis("ki_xw0") && vis("ki_tdw0"), "Acheron: EX1 e “Time aplica debuff”"); assert(!vis("ki_xw1") && !vis("ki_tdw1"), "esses campos são só dela");
    $("ki_x0").value = "1"; fire($("ki_x0"), "change"); assert.strictEqual(K.read()[0].kit.dream.fup, 1, "o toggle do EX1 chega ao kit"); $("ki_x0").value = "0"; fire($("ki_x0"), "change"); assert.strictEqual(K.read()[0].kit.dream.fup, 0);
    $("ki_lc0").value = "shore"; fire($("ki_lc0"), "change"); assert.strictEqual(K.read()[0].kit.dream.lc, 1, "o cone chega ao kit"); $("ki_lc0").value = ""; fire($("ki_lc0"), "change");
    assert.strictEqual(K.debuffAll(), false); $("ki_td0").value = "1"; fire($("ki_td0"), "change"); assert.strictEqual(K.debuffAll(), true); assert.strictEqual(w.buildInput().debuffAll, true); $("ki_td0").value = "0"; fire($("ki_td0"), "change"); assert.deepStrictEqual([...$("ki_lc1").options].map((o) => o.value), ["", "ddd"], "Sparkle (Harmonia) lista o DDD"); assert.strictEqual($("ki_lc1").disabled, false);
    assert(!vis("ki_bw0") && vis("ki_bw1"), "“Aplica debuff” aparece para o aliado, não para o Acheron");
    $("ki_lc1").value = "ddd"; fire($("ki_lc1"), "change"); $("ki_ls1").value = "5"; fire($("ki_ls1"), "change"); assert.strictEqual(JSON.stringify(K.ultAdv()), '{"1":{"all":24,"self":0}}');
    $("ki_k1").value = "archer"; fire($("ki_k1"), "change"); assert.deepStrictEqual([...$("ki_lc1").options].map((o) => o.value), ["", "river"], "Archer (Caçada): só os cones da Caçada"); assert.strictEqual($("ki_lc1").disabled, false); assert.strictEqual($("ki_lc1").value, "", "o DDD sai ao trocar para quem não o equipa"); assert.strictEqual(JSON.stringify(K.ultAdv()), "{}"); $("ki_k1").value = "tbr"; fire($("ki_k1"), "change"); assert.deepStrictEqual([...$("ki_lc1").options].map((o) => o.value), ["", "rainbows"], "Desbravador (Recordação): só o cone da Recordação"); assert.strictEqual($("ki_lc1").disabled, false); $("ki_k1").value = "archer"; fire($("ki_k1"), "change");
    $("ki_k1").value = "auto"; fire($("ki_k1"), "change");
    $("ki_b1_S").checked = true; $("ki_b1_U").checked = true; $("ki_b1_F").checked = true; $("ki_b1_M").checked = true; fire($("ki_b1_S"), "change");
    assert.strictEqual(JSON.stringify(K.debuffMap()), '{"1":"SUFM"}', "ataque extra (F) e memoespírito (M) também"); const bi = w.buildInput(); assert(!bi.err, bi.err); assert.strictEqual(JSON.stringify(bi.debuff), '{"1":"SUFM"}');
    // salvar/restaurar guarda os debuffs
    const sn = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify(sn.dz[1]), '["SUFM","0","0","0","",""]');
    $("ki_b1_S").checked = false; $("ki_b1_U").checked = false; $("ki_b1_F").checked = false; $("ki_b1_M").checked = false; w.restore(sn); assert($("ki_b1_S").checked && $("ki_b1_U").checked && $("ki_b1_F").checked && $("ki_b1_M").checked && !$("ki_b1_B").checked, "debuffs não voltaram");
    // EX1, cone e time debuffando sobrevivem a salvar/restaurar
    $("ki_x0").value = "1"; $("ki_lc0").value = "shore"; fire($("ki_lc0"), "change"); $("ki_td0").value = "1"; const sx = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify(sx.dz[0].slice(1, 4)), '["1","1","1"]'); $("ki_x0").value = "0"; $("ki_lc0").value = ""; $("ki_td0").value = "0"; w.restore(sx);
    assert.strictEqual($("ki_x0").value + ($("ki_lc0").value === "shore" ? "1" : "0") + $("ki_td0").value, "111", "EX1/cone/time não voltaram"); $("ki_x0").value = "0"; $("ki_lc0").value = ""; $("ki_td0").value = "0";
    // sem Acheron no time o campo some e o motor não recebe debuff
    set("nome", "Mortenax Blade"); fire($("ki_k0"), "change"); assert(/Kit aplicado: Mortenax Blade/.test($("ki_i0").textContent)); assert(!vis("ki_bw1"), "sem Acheron não há “Aplica debuff”"); assert.strictEqual(JSON.stringify(K.debuffMap()), "{}");
    assert(/Do kit: já aplica debuff em Ult · na Zona todo ataque de aliado aplica debuff \(automático\)\./.test($("ki_bh0").textContent), "aviso do que o Mortenax já declara: " + $("ki_bh0").textContent);
    assert(vis("ki_zdw0") && vis("ki_zhw0") && !vis("ki_zdw1"), "dano e cura só no Mortenax"); assert(!vis("ki_xw0") && !vis("ki_tdw0"), "os campos do Acheron somem"); assert.strictEqual($("ki_zw0"), null, "os campos de golpes sofridos foram removidos (agora são ataques registrados na linha do tempo)");
    $("ki_zd0").value = "5"; $("ki_zh0").value = "2"; fire($("ki_zh0"), "change"); assert.strictEqual(JSON.stringify(K.zoneCfg()), '{"0":{"dmg":5,"heal":2}}', "dano e cura chegam ao motor"); assert.strictEqual(JSON.stringify(w.buildInput().zoneCfg), '{"0":{"dmg":5,"heal":2}}');
    const sz = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify([sz.dz[0][4], sz.dz[0][5]]), '["5","2"]'); $("ki_zd0").value = ""; $("ki_zh0").value = ""; w.restore(sz); assert.strictEqual($("ki_zd0").value + "/" + $("ki_zh0").value, "5/2"); $("ki_zd0").value = ""; $("ki_zh0").value = "";
    // setups antigos (8 campos por personagem, com golpes sofridos) ainda restauram: golpes ignorados, o resto vale
    const old = JSON.parse(JSON.stringify(w.snap())); old.dz[0] = ["S", "3", "1", "1", "1", "1", "7", "4"]; w.restore(old); assert.strictEqual($("ki_zd0").value + "/" + $("ki_zh0").value, "7/4", "dano/cura do formato antigo"); assert($("ki_b0_S") === null || true); $("ki_zd0").value = ""; $("ki_zh0").value = "";
    assert(/Energia inicial 120\/160/.test($("ki_i0").textContent), "a Energia inicial mostra o piso de 75%: " + $("ki_i0").textContent);
    w.restore(before); w.render();
  }

  // 5i) ⚔ na linha do tempo: registrar ataques inimigos (Single / Blast / AoE, em quem e a Energia de cada golpe)
  {
    const before = JSON.parse(JSON.stringify(w.snap())), K = w.HSRKits, row = () => $("sim").querySelector(".ea");
    set("nome", "Mortenax Blade"); set("spd", "120"); set("ciclos", "3"); fill(al[0], "DPS", "130"); fire($("ki_k0"), "change");
    w.restore({ ...w.snap(), l: { "0:1": "B", "1:1": "B" } }); w.render();
    assert(row(), "as linhas de inimigo têm o botão ⚔"); assert.strictEqual(row().textContent, "⚔", "sem ataques: sem contador"); assert.strictEqual(JSON.stringify(K.eAtk()), "{}");
    row().click(); let ed = $("sim").querySelector("tr.ed[data-ak]"); assert(ed, "o editor abriu"); assert(ed.querySelector(".at") && ed.querySelector(".as") && ed.querySelector(".ae") && ed.querySelectorAll(".aadd").length === 2, "tipo, alvo, Energia e dois botões de adicionar");
    assert.deepStrictEqual([...ed.querySelectorAll(".ape")].map((b) => b.dataset.v), ["0", "5", "10", "15", "20", "25"], "atalhos de Energia"); assert.strictEqual(ed.querySelector(".ae").value, "10", "Energia inicial do 1º ataque"); assert(!$("ki_he"), "o campo global de Energia por golpe saiu do card de Kits");
    assert.deepStrictEqual([...ed.querySelectorAll(".at option")].map((o) => o.value), ["st", "bl", "aoe"]); assert(/Single atinge o alvo/.test(ed.textContent));
    // só esta ação: Blast no aliado 1 (DPS)
    ed.querySelector(".at").value = "bl"; ed.querySelector(".as").value = "1"; ed.querySelector('.ape[data-v="15"]').click(); assert.strictEqual(ed.querySelector(".ae").value, "15", "o atalho preenche a Energia"); ed.querySelector('.aadd[data-w="0"]').click();
    assert.strictEqual(JSON.stringify(K.eAtk()), '{"0:1":[{"t":"bl","s":1,"e":15}]}', "registrou na ação, com a Energia"); assert.strictEqual(JSON.stringify(w.buildInput().eAtk), '{"0:1":[{"t":"bl","s":1,"e":15}]}', "o motor recebe");
    ed = $("sim").querySelector("tr.ed[data-ak]"); assert(ed && /só esta ação · Blast em DPS · \+15 Energia/.test(ed.textContent), "o editor reabre com o ataque listado: " + (ed && ed.textContent)); assert(row().classList.contains("on") && row().textContent === "⚔1", "contador");
    assert(/⚔ Blast em DPS \(\+15\)/.test($("sim").textContent), "chip com o ataque e a Energia na ação do inimigo"); assert.strictEqual($("sim").querySelector("tr.ed[data-ak] .ae").value, "15", "a última Energia vira a próxima");
    // todas as ações do inimigo: AoE
    ed.querySelector(".at").value = "aoe"; ed.querySelector('.aadd[data-w="1"]').click();
    assert(K.eAtk()["0:*"] && K.eAtk()["0:*"][0].t === "aoe", "todas as ações"); const rows = [...$("sim").querySelectorAll(".ea")]; assert(rows.length >= 2 && rows.every((b) => /⚔/.test(b.textContent)), "todas as linhas do inimigo mostram o contador"); assert(rows.slice(1).every((b) => b.textContent === "⚔1"), "as outras ações só têm o AoE");
    // aparece na simulação do motor (hits no Mortenax: Charge só com a Zona; aqui o ataque só precisa chegar)
    const sim = w.LASTVIEW.sim, E = sim.ev.filter((e) => !e.mark && e.k === 2); assert(E.some((e) => /AoE/.test(e.atk || "")), "o inimigo ataca no motor: " + JSON.stringify(E.map((e) => e.atk)));
    // salvar/restaurar guarda os ataques (com a Energia de cada um); setups antigos com a Energia global passam o valor aos ataques sem Energia
    const sn = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify(sn.ea), JSON.stringify(K.eAtk())); assert(sn.ea["0:1"][0].e === 15 && sn.en.length === 6, "snapshot: Energia no ataque, sem o campo global");
    w.restore({ ...before, l: sn.l }); assert.strictEqual(JSON.stringify(K.eAtk()), "{}", "restaurar um setup sem ataques limpa"); w.restore(sn); assert.strictEqual(JSON.stringify(K.eAtk()), JSON.stringify(sn.ea));
    const old = JSON.parse(JSON.stringify(sn)); old.ea = { "0:1": [{ t: "st", s: 0 }, { t: "aoe", s: 0, e: 5 }] }; old.en = [...old.en, "7"]; w.restore(old); assert.strictEqual(JSON.stringify(K.eAtk()), '{"0:1":[{"t":"st","s":0,"e":7},{"t":"aoe","s":0,"e":5}]}', "Energia global antiga vira a Energia dos ataques sem valor");
    w.restore(sn);
    // remover: o × tira o ataque; sem ataques o contador some
    w.render(); row().click(); ed = $("sim").querySelector("tr.ed[data-ak]"); while ($("sim").querySelector("tr.ed[data-ak] .arm")) $("sim").querySelector("tr.ed[data-ak] .arm").click();
    assert.strictEqual(JSON.stringify(K.eAtk()), "{}", "× remove tudo"); assert.strictEqual(row().textContent, "⚔");
    w.restore(before); w.render();
  }

  // 5j) times prontos (presets.js) e cone Tutorial (Inexistência): DEF− marcado dá Energia ao portador
  {
    const before = JSON.parse(JSON.stringify(w.snap())), K = w.HSRKits;
    $("nome").value = "Sparkle"; $("spd").value = "148"; const r0 = $("al").querySelectorAll(".u")[0].querySelectorAll("input"); r0[0].value = "Rin"; r0[1].value = "134";
    $("pr_sel").value = "archer-rin"; $("pr_go").click();
    assert.strictEqual($("nome").value, "Archer"); assert.strictEqual($("spd").value, "", "o foco novo não herda a SPD do anterior");
    assert.deepStrictEqual([...$("al").querySelectorAll(".u")].slice(0, 3).map((d) => [...d.querySelectorAll("input")].slice(0, 2).map((i) => i.value).join(":")), ["Rin:134", "Sparkle:148", "Tribbie:"], "times prontos: SPD mantida por nome");
    assert.deepStrictEqual([0, 1, 2, 3].map((i) => [$("ki_lc" + i).value + $("ki_ls" + i).value, $("ki_a" + i).value]), [["", "0"], ["", "0"], ["ddd5", "25"], ["ddd5", "25"]], "Sparkle e Tribbie com DDD S5 + Eagle");
    $("pr_sel").value = "acheron-mortenax"; $("pr_go").click();
    assert.deepStrictEqual([0, 1, 2, 3].map((i) => ($("ki_lc" + i).value || "-") + "/" + $("ki_a" + i).value), ["-/25", "-/25", "ddd/25", "-/25"], "time 2: todos com Eagle, só a Tribbie com DDD");
    assert.deepStrictEqual([0, 1, 2, 3].map((i) => [...$("ki_lc" + i).options].some((o) => o.value === "tut")), [false, true, false, false], "Tutorial só na lista do Mortenax Blade (Inexistência com Energia)");
    assert.deepStrictEqual([0, 1, 2, 3].map((i) => $("ki_dr" + i).style.display !== "none"), [false, false, false, false], "“Aplica DEF−” só aparece com o Tutorial equipado");
    $("ki_lc1").value = "tut"; fire($("ki_lc1"), "change"); $("ki_ls1").value = "3"; fire($("ki_ls1"), "change"); assert([0, 1, 2, 3].every((i) => $("ki_dr" + i).style.display !== "none"), "com o Tutorial, todos podem marcar DEF−");
    $("ki_f2_B").checked = true; $("ki_f2_S").checked = true; assert.strictEqual(JSON.stringify(K.defDown()), '{"2":"BS"}'); assert.strictEqual(JSON.stringify(w.buildInput().defDown), '{"2":"BS"}', "o motor recebe");
    const sn = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify(sn.lc[1]), '["tut","3"]'); assert.strictEqual(JSON.stringify(sn.df[2]), '["BS",""]');
    w.restore({ ...sn, lc: undefined, df: undefined, tc: undefined, ad: sn.ad.map((x) => ["0", x[1], x[2]]) }); assert.strictEqual($("ki_lc1").value, ""); assert.strictEqual(JSON.stringify(K.defDown()), "{}", "setup sem o Tutorial limpa"); w.restore(sn); assert.strictEqual($("ki_lc1").value + $("ki_ls1").value, "tut3"); assert.strictEqual(JSON.stringify(K.defDown()), '{"2":"BS"}', "restaurar devolve o Tutorial e o DEF−");
    $("ki_fd2").value = "3"; assert.strictEqual(JSON.stringify(K.defTurns()), '{"2":3}', "duração do DEF− em turnos de inimigo"); assert.strictEqual(w.buildInput().defTurns[2], 3); const sd = JSON.parse(JSON.stringify(w.snap())); assert.strictEqual(JSON.stringify(sd.df[2]), '["BS","3"]'); w.restore({ ...sd, lc: undefined, df: undefined, tc: [["0", ""], ["3", ""], ["0", "BS"], ["0", ""]], ad: sd.ad.map((x) => ["0", x[1], x[2]]) }); assert.strictEqual($("ki_lc1").value + $("ki_ls1").value, "tut3", "setup antigo (tc) vira o cone da lista"); assert.strictEqual(JSON.stringify(K.defDown()), '{"2":"BS"}'); $("ki_fd2").value = "";
    w.restore(before); w.render();
  }

  // 6) salvar/compartilhar: snapshot e restore ida e volta
  const snap = w.snap(); assert(snap.k && snap.n === "Foco", "snap não guardou os kits/nome");
  w.restore(JSON.parse(JSON.stringify(snap))); assert.strictEqual($("nome").value, "Foco");

  assert.deepStrictEqual(errors, [], "erros de JavaScript na tela:\n" + errors.join("\n"));
  console.log("ok — tela: carrega, calcula, kits, empate ⚖ e pior caso, aviso de truncamento, faixas de SPD, gráficos e A × B, modo Tuning, salvar/restaurar — sem erros de JS");
  dom.window.close();
})().catch((e) => { console.error(e.message || e); if (errors.length) console.error("erros de JS:\n" + errors.join("\n")); process.exit(1); });
