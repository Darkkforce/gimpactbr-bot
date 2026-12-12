// Smoke test: abre cada página no Chromium (390px, tema claro e escuro) com Telegram.WebApp e API simulados.
// Falha em erro de JavaScript, violação de CSP, rolagem horizontal ou se a tela principal não aparecer.
// Requer: npm install && npx playwright install chromium
const test = require("node:test"), assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { criar } = require("./serve");
const { PAGINAS, TG_MOCK, rotear } = require("./helpers");

let server, base, browser;
test.before(async () => {
  server = criar(); await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { if (browser) await browser.close(); if (server) server.close(); });

/** Abre uma página; `erros` junta pageerror e console.error (menos recursos externos bloqueados de propósito). */
async function abrir(arquivo, { esquema = "dark", telegram = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: esquema, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  if (telegram) await ctx.addInitScript(TG_MOCK(esquema === "dark" ? "#14131f" : "#ffffff"));
  await rotear(ctx, base);
  const page = await ctx.newPage(), erros = [];
  page.on("pageerror", (e) => erros.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erros.push("console: " + m.text()); });
  await page.goto(base + arquivo);
  return { ctx, page, erros, calls: () => page.evaluate("window.__calls || []") };
}

// Seletor que indica "a tela principal apareceu", por página
const PRONTA = { hub: ".app", acerto: "#base", buffs: "#out .card", timers: ".card", contadores: ".card", hoje: ".card", materiais: "#qc", perfil: "#uid", hoyolab: ".card" };
const URLS = { perfil: "perfil/index.html?g=genshin&u=618285856" };

for (const esquema of ["dark", "light"]) {
  for (const p of PAGINAS) {
    test(`${p.nome} (${esquema}): abre sem erros e sem rolagem horizontal`, async () => {
      const { ctx, page, erros } = await abrir(URLS[p.nome] || p.url, { esquema });
      try {
        await page.waitForSelector(PRONTA[p.nome], { timeout: 5000 });
        await page.waitForTimeout(400);
        const largura = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(largura[0] <= largura[1], `rolagem horizontal: ${largura}`);
        assert.deepEqual(erros, []);
      } finally { await ctx.close(); }
    });
  }
}

test("navegador comum (sem Telegram): nenhuma página quebra", async () => {
  for (const p of PAGINAS) {
    const { ctx, page, erros } = await abrir(p.url, { telegram: false });
    try { await page.waitForTimeout(500); assert.deepEqual(erros, [], p.nome); } finally { await ctx.close(); }
  }
});

test("hub: 4 grupos, 10 ferramentas, descrições em 1 linha, recentes e link externo", async () => {
  const { ctx, page, calls } = await abrir("index.html");
  try {
    assert.equal(await page.locator(".grupo").count(), 4);
    assert.equal(await page.locator(".app").count(), 10);
    const cortadas = await page.$$eval(".desc", (els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    assert.deepEqual(cortadas, [], "descrição cortada: " + cortadas);
    assert.ok(await page.locator("#recentes").isHidden());
    await page.click('a[data-id="timers"]'); await page.goto(base + "index.html");
    assert.deepEqual(await page.$$eval("#chips .chip", (e) => e.map((x) => x.textContent.trim())), ["Timers"]);
    await page.click('a[data-id="relic"]');
    assert.ok((await calls()).some((c) => c[0] === "openLink" && /RelicRecon/.test(c[1])), "RelicRecon deve abrir pelo Telegram");
    assert.ok((await calls()).some((c) => c[0] === "setHeaderColor"), "cabeçalho deve acompanhar o tema");
  } finally { await ctx.close(); }
});

test("acerto: atalhos 100/120/150% preenchem e marcam o botão", async () => {
  const { ctx, page } = await abrir("acerto/index.html");
  try {
    await page.click('#atalhos [data-v="120"]');
    assert.equal(await page.inputValue("#base"), "120");
    assert.equal(await page.getAttribute('#atalhos [data-v="120"]', "aria-pressed"), "true");
    assert.match(await page.textContent("#need"), /38,89%/);
  } finally { await ctx.close(); }
});

test("buffs: nível das habilidades sobe com a eidolon, eidolons aparecem e Astra Yao avisa sem Nv. 12", async () => {
  const { ctx, page } = await abrir("buffs/index.html");
  try {
    await page.waitForSelector("#out .card");
    await page.selectOption("#eid", "0");
    assert.match(await page.textContent("#lvl"), /Skill 10 · Ult 10 · Talento 10/);
    assert.equal(await page.locator(".fx b.e").count(), 0, "sem eidolons não mostra efeitos de eidolon");
    await page.selectOption("#eid", "3");   // Tingyun: E3 sobe a Ult
    assert.match(await page.textContent("#lvl"), /Skill 10 · Ult 12 · Talento 10/);
    await page.selectOption("#eid", "6");
    assert.match(await page.textContent("#lvl"), /Skill 12 · Ult 12 · Talento 12/);
    assert.ok(await page.locator(".fx b.e").count() > 0, "com E6 aparecem efeitos de eidolon");
    assert.ok(!/[{}]/.test(await page.textContent("#out")), "sem marcador {n} solto no texto");
    await page.click('.chars button[data-id="astrayao"]');
    assert.match(await page.textContent("#lvl"), /sem dados do Nv\. 12/);
  } finally { await ctx.close(); }
});

test("buffs: botões de caminho mostram só os personagens do caminho e lembram o último aberto", async () => {
  const { ctx, page } = await abrir("buffs/index.html");
  try {
    await page.waitForSelector("#out .card");
    const dados = await page.evaluate(() => ({ total: window.BUFFS.length, ids: window.BUFFS.map((b) => b.id), caminhos: window.CAMINHOS.map((c) => c.id), usados: [...new Set(window.BUFFS.map((b) => b.p))] }));
    assert.equal(new Set(dados.ids).size, dados.total, "ids de personagem repetidos");
    assert.ok(dados.usados.every((p) => dados.caminhos.includes(p)), "personagem com caminho que não está em CAMINHOS");
    assert.equal(await page.locator("#paths button").count(), dados.usados.length, "um botão por caminho com personagem");
    const nHarmonia = await page.locator("#chars button").count();
    assert.equal(await page.getAttribute('#paths [data-p="harmonia"]', "aria-pressed"), "true");
    assert.equal(await page.locator('.chars button[data-id="acheron"]').count(), 0, "personagem de outro caminho não aparece");
    await page.click('.chars button[data-id="sunday"]');
    await page.click('#paths [data-p="inexistencia"]');
    assert.notEqual(await page.locator("#chars button").count(), nHarmonia);
    assert.equal(await page.locator('.chars button[data-id="sunday"]').count(), 0);
    assert.equal(await page.locator("#chars button[aria-pressed=true]").count(), 1, "um personagem selecionado ao trocar de caminho");
    await page.click('.chars button[data-id="acheron"]');
    await page.click('#paths [data-p="harmonia"]');
    assert.equal(await page.getAttribute('.chars button[data-id="sunday"]', "aria-pressed"), "true", "volta ao último personagem do caminho");
    await page.goto(base + "buffs/index.html?c=kafka");   // link direto abre no caminho do personagem
    await page.waitForSelector("#out .card");
    assert.equal(await page.getAttribute('#paths [data-p="inexistencia"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('.chars button[data-id="kafka"]', "aria-pressed"), "true");
  } finally { await ctx.close(); }
});

test("buffs: caminho Euforia lista os personagens e os botões de Ode filtram a Cyrene", async () => {
  const { ctx, page } = await abrir("buffs/index.html?c=aha");
  try {
    await page.waitForSelector("#out .card");
    assert.equal(await page.getAttribute('#paths [data-p="euforia"]', "aria-pressed"), "true");
    assert.equal(await page.locator('.chars button[data-id="pearl"]').count(), 1);
    assert.ok(!/[{}]/.test(await page.textContent("#out")), "sem marcador {n} solto no texto");
    // Aha: efeito base (E0) e reforço (E2) de Euforia ascendida, um botão por personagem
    assert.equal(await page.locator("#sel button").count(), 9, "Todas + 8 personagens");
    await page.selectOption("#eid", "0");
    await page.click('#sel [data-o="Sparxie"]');
    assert.match(await page.textContent("#out"), /ignoram 15% da DEF/, "efeito base aparece sem eidolon");
    assert.doesNotMatch(await page.textContent("#out"), /\+120% do original/, "reforço do E2 só com E2");
    assert.doesNotMatch(await page.textContent("#out"), /Pearl/);
    await page.selectOption("#eid", "2");
    assert.match(await page.textContent("#out"), /\+120% do original/);
    assert.match(await page.textContent("#out"), /ignoram 15% da DEF/);
    // cada personagem tem seu próprio card, com o nome no título (nada misturado no "Time")
    assert.deepEqual(await page.$$eval("#out h2 b", (e) => e.map((x) => x.textContent)), ["Sparxie"]);
    assert.equal(await page.locator("#out h2", { hasText: "Euforia ascendida de" }).count(), 1);
    await page.click('#sel [data-o=""]');
    assert.equal(await page.locator("#out h2", { hasText: "Euforia ascendida de" }).count(), 8, "Todas: um card por personagem");
    assert.doesNotMatch(await page.textContent("#out .grp:first-of-type"), /Hidden MMR/, "o grupo Time não mistura os efeitos de cada personagem");
    await page.goto(base + "buffs/index.html?c=cyrene");
    await page.waitForSelector("#sel button");
    const todas = await page.locator(".fx").count();
    await page.click('#sel [data-o="Aglaea"]');
    assert.ok(await page.locator(".fx").count() < todas, "escolher uma Ode esconde as outras");
    assert.match(await page.textContent("#out"), /Ode to Romance/);
    assert.doesNotMatch(await page.textContent("#out"), /Ode to Passage/);
    assert.equal(await page.getAttribute('#sel [data-o="Aglaea"]', "aria-pressed"), "true");
    await page.click('.chars button[data-id="evernight"]');
    assert.equal(await page.locator("#selbox button").count(), 0, "trocar de personagem limpa a Ode");
  } finally { await ctx.close(); }
});

test("timers: ordenados por término, data/hora padrão, atalhos e MainButton nativo", async () => {
  const { ctx, page, calls } = await abrir("timers/index.html");
  try {
    await page.waitForSelector(".card b");
    assert.deepEqual(await page.$$eval(".card b", (e) => e.map((x) => x.textContent)), ["Evento (termina primeiro)", "Banner (mais tarde)"]);
    await page.click("summary");
    const d0 = [await page.inputValue("#f-date"), await page.inputValue("#f-time")];
    assert.ok(d0[0] && d0[1], "data e hora devem vir preenchidas");
    await page.click('[data-atalho="7d"]');
    assert.notEqual(await page.inputValue("#f-date"), d0[0]);
    assert.ok(await page.locator("#f-intbox").isHidden(), "o campo de intervalo só aparece em 'Repetir a cada…'");
    await page.selectOption("#f-rep", "int");
    assert.ok(await page.locator("#f-intbox").isVisible());
    await page.selectOption("#f-rep", "");
    assert.ok((await calls()).some((c) => c[0] === "MB.setParams" && /Criar timer/.test(c[1])), "MainButton 'Criar timer'");
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("criar")).display), "none", "botão da página some com o MainButton");
    await page.fill("#f-name", "x");
    assert.ok((await calls()).some((c) => c[0] === "closeConfirm" && c[1] === "on"), "confirmação ao fechar com formulário preenchido");
    // falha da API (criar não é simulado): alerta nativo + vibração de erro
    await page.evaluate("Telegram.WebApp.MainButton._f()"); await page.waitForTimeout(500);
    const c = await calls();
    assert.ok(c.some((x) => x[0] === "haptic" && x[1] === "error") && c.some((x) => x[0] === "showAlert"));
  } finally { await ctx.close(); }
});

test("contadores: campo rápido de saldo, progressbar acessível e último chat salvo", async () => {
  const { ctx, page } = await abrir("contadores/index.html");
  try {
    await page.waitForSelector(".card");
    assert.ok(await page.locator(".quick input").isVisible(), "campo rápido no card");
    assert.equal(await page.getAttribute(".bar", "role"), "progressbar");
    assert.equal(await page.getAttribute(".bar", "aria-valuenow"), "47");
    await page.click("[data-chat]");
    assert.equal(await page.evaluate(() => localStorage.getItem("contadores_chat")), "1");
  } finally { await ctx.close(); }
});

test("hoje: abas só onde há conteúdo, aba/jogo lembrados", async () => {
  const { ctx, page } = await abrir("hoje/index.html");
  try {
    await page.waitForSelector(".card");
    const abas = () => page.$$eval("#tabs button", (e) => e.map((x) => x.textContent));
    assert.deepEqual(await abas(), ["Eventos", "Banners", "Farm", "Códigos"]);
    await page.click('[data-g="zzz"]');
    assert.deepEqual(await abas(), ["Eventos", "Códigos"]);
    await page.click('[data-t="codigos"]');
    await page.reload(); await page.waitForSelector(".card");
    assert.equal(await page.textContent('#tabs [aria-pressed="true"]'), "Códigos");
    assert.equal(await page.textContent('#games [aria-pressed="true"]'), "Zenless");
  } finally { await ctx.close(); }
});

test("materiais: labels ligados aos selects, total agrupado e botão de copiar", async () => {
  const { ctx, page } = await abrir("materiais/index.html?c=1&w=10");
  try {
    await page.waitForSelector("#s-lt");
    const soltos = await page.$$eval("select", (s) => s.filter((e) => !e.id || !document.querySelector(`label[for="${e.id}"]`)).map((e) => e.dataset.k));
    assert.deepEqual(soltos, [], "select sem label: " + soltos);
    await page.selectOption("#s-lt", { index: 5 }); await page.selectOption("#s-wt", { index: 3 });
    await page.waitForSelector("#copiar");
    assert.deepEqual(await page.$$eval("#out h3", (e) => e.map((x) => x.textContent)),
      ["Ascensão do personagem", "Arma", "Mora"]);   // talentos 1→1 não custam nada, então a etapa não aparece
    const cache = await page.evaluate(() => localStorage.getItem("materiais:idx:v1"));
    assert.ok(cache && JSON.parse(cache).idx.c.length === 1, "lista salva em cache");
  } finally { await ctx.close(); }
});

test("perfil: Taxa e Dano Crít. no resumo do personagem", async () => {
  const { ctx, page } = await abrir(URLS.perfil);
  try {
    await page.waitForSelector("details.ch summary");
    assert.match(await page.textContent("details.ch summary"), /Taxa Crít\. 62\.4% · Dano Crít\. 134\.8%/);
  } finally { await ctx.close(); }
});

test("hoyolab: aba Códigos usa o MainButton 'Resgatar'", async () => {
  const { ctx, page, calls } = await abrir("hoyolab/index.html?t=resgatar");
  try {
    await page.waitForSelector("#resgCodes");
    assert.ok((await calls()).some((c) => c[0] === "MB.setParams" && /Resgatar/.test(c[1])));
    await page.fill("#resgCodes", "abc12345");
    assert.ok((await calls()).some((c) => c[0] === "closeConfirm" && c[1] === "on"));
  } finally { await ctx.close(); }
});
