// Testes estáticos (sem navegador): padrões que as páginas precisam seguir. Rodam em segundos.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { PAGINAS, ler, contraste } = require("./helpers");
const { ROOT } = require("./serve");

const api = ler("shared/api.js");
const BOT = new URL(api.match(/const BOT_API = "([^"]+)"/)[1]).host;
const NAO_HUB = PAGINAS.filter((p) => p.nome !== "hub");
const script = (html) => (html.match(/<script>([\s\S]*?)<\/script>/g) || []).join("\n");

for (const p of PAGINAS) {
  const html = ler(p.arquivo), dir = path.dirname(path.join(ROOT, p.arquivo));
  test(`${p.nome}: metadados (idioma, viewport, título, descrição, theme-color, favicon)`, () => {
    assert.match(html, /<html lang="pt-BR">/i);
    assert.match(html, /<meta name="viewport" content="[^"]*viewport-fit=cover/);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{20,}"/);
    assert.equal((html.match(/<meta name="theme-color"/g) || []).length, 2, "theme-color claro e escuro");
    const ico = html.match(/<link rel="icon" href="([^"]+)"/);
    assert.ok(ico, "falta <link rel=icon>");
    assert.ok(fs.existsSync(path.join(dir, ico[1])), "favicon não existe: " + ico[1]);
  });

  test(`${p.nome}: todo <script src>/<link href> local existe`, () => {
    for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"#?]+)"/g)) {
      if (/^(https?:)?\/\//.test(m[1])) continue;
      assert.ok(fs.existsSync(path.join(dir, m[1])), "arquivo não existe: " + m[1]);
    }
  });
}

for (const p of NAO_HUB) {
  const html = ler(p.arquivo);
  test(`${p.nome}: usa shared/ na ordem certa (telegram → extras → api → tokens → ui → <style>)`, () => {
    const ordem = ["telegram-web-app.js", "../extras.js", "../shared/api.js", "../shared/tokens.css", "../shared/ui.css", "<style>"].map((k) => html.indexOf(k));
    assert.ok(ordem.every((i) => i >= 0), "falta algum item: " + ordem);
    assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "ordem errada");
  });

  test(`${p.nome}: não redeclara o que o shared/api.js já define`, () => {
    const js = script(html);
    const dup = js.match(/^(?:const|let|var)\s+(?:tg|\$|esc|store|BOT_API|toast|call|confirmar)\b|^(?:async\s+)?function\s+(?:toast|call|confirmar)\b/m);
    assert.equal(dup, null, "redeclaração: " + (dup && dup[0]));
  });

  test(`${p.nome}: não repete CSS que está no shared/ui.css`, () => {
    const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [, ""])[1];
    // ajustar UMA propriedade (.card{margin-bottom:8px}) é normal; copiar o componente inteiro (com background) não
    for (const sel of [/^\.btn\{[^}]*background:/m, /^\.card\{[^}]*background:/m, /^\.seg button\{[^}]*background:/m, /^#msg\{/m, /^\*\{box-sizing/m, /^:root\{/m]) assert.doesNotMatch(css, sel, "volta a definir " + sel);
  });
}

test("hub: carrega tokens.css e extras.js", () => {
  const html = ler("index.html");
  assert.match(html, /shared\/tokens\.css/);
  assert.match(html, /<script src="extras\.js" data-home>/);
});

test("a URL da API do bot existe em um só lugar (shared/api.js) fora das metas CSP", () => {
  const arquivos = [...PAGINAS.map((p) => p.arquivo), "extras.js", "shared/tokens.css", "shared/ui.css", "shared/api.js"];
  for (const a of arquivos) {
    const sem = ler(a).split("\n").filter((l) => !l.includes("Content-Security-Policy")).join("\n");
    if (a === "shared/api.js") assert.ok(sem.includes(BOT)); else assert.ok(!sem.includes(BOT), `${a} repete a URL da API; use BOT_API/call() de shared/api.js`);
  }
});

test("CSP: páginas que usam a API do bot liberam só o host de BOT_API; páginas com rede têm connect-src e img-src", () => {
  for (const p of PAGINAS) {
    const html = ler(p.arquivo), csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
    const usaBot = /\bcall\(|\bchamar\(|BOT_API/.test(script(html));
    const faz = /\bfetch\(/.test(script(html)) || usaBot;
    if (!faz) continue;   // hub e acerto não fazem requisições
    assert.ok(csp, `${p.nome} faz requisições e não tem CSP`);
    assert.match(csp, /connect-src 'self'/); assert.match(csp, /img-src 'self' data:/);
    if (usaBot) assert.ok(csp.includes(BOT), `${p.nome}: a CSP não lista ${BOT} (BOT_API mudou?)`); else assert.ok(!csp.includes(BOT));
    assert.doesNotMatch(csp, /connect-src[^;]*(\*|https:\s|http:)/, `${p.nome}: connect-src aberto demais`);
  }
});

// ---------- contraste (WCAG AA = 4,5:1) a partir dos valores de fallback do tokens.css ----------
function vars(txt) {
  const o = {};
  for (const par of txt.split(";")) { const m = par.match(/^--([\w-]+):(.+)$/); if (!m) continue; const h = [...m[2].matchAll(/#[0-9a-fA-F]{3,6}\b/g)].pop(); if (h) o[m[1]] = h[0]; }
  return o;
}
const tokens = ler("shared/tokens.css");
const escuro = vars(tokens.match(/^:root\{([^\n]*)\}$/m)[1]);
const claro = { ...escuro, ...vars(tokens.match(/prefers-color-scheme:light\)\{:root\{([^\n]*)\}\}/)[1]) };
for (const [nome, v] of [["escuro", escuro], ["claro", claro]]) {
  test(`contraste do tema ${nome} (fallback fora do Telegram) ≥ 4,5:1`, () => {
    const pares = [["tx", "bg"], ["tx", "sf"], ["hint", "bg"], ["hint", "sf"], ["act", "ac"], ["#fff", "danger-bg"], ["danger", "bg"], ["danger", "sf"], ["ac-text", "bg"], ["ac-text", "sf"]];
    for (const [a, b] of pares) {
      const ca = a.startsWith("#") ? a : v[a], cb = v[b];
      assert.ok(ca && cb, `variável ausente: ${a}/${b}`);
      const r = contraste(ca, cb);
      assert.ok(r >= 4.5, `${a} (${ca}) sobre ${b} (${cb}) = ${r.toFixed(2)}:1 — abaixo de 4,5:1`);
    }
  });
}
