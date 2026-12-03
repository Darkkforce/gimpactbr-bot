// Testa o próprio tools/check-api.js contra dois servidores de mentira: um configurado direito e um frouxo.
const test = require("node:test"), assert = require("node:assert/strict");
const http = require("http");
const { checar } = require("../tools/check-api");

const ORIGEM = "https://usuario.github.io";
const sobe = (handler) => new Promise((res) => { const s = http.createServer(handler); s.listen(0, "127.0.0.1", () => res({ s, url: `http://127.0.0.1:${s.address().port}` })); });

const seguro = (req, res) => {   // CORS só para o site do hub; exige initData
  const o = req.headers.origin, cors = o === ORIGEM ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "authorization, content-type" } : {};
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  res.writeHead(401, { ...cors, "Content-Type": "application/json" }); res.end('{"error":"não autorizado"}');
};
const frouxo = (req, res) => {   // CORS aberto e rota sem autenticação
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  res.writeHead(200, { ...cors, "Content-Type": "application/json" }); res.end("{}");
};

test("servidor configurado direito: todas as verificações passam", async () => {
  const { s, url } = await sobe(seguro);
  try { const r = await checar(url, ORIGEM); assert.ok(r.length >= 6); assert.deepEqual(r.filter((c) => !c.ok), []); } finally { s.close(); }
});

test("servidor frouxo (CORS * e rota aberta): as verificações acusam", async () => {
  const { s, url } = await sobe(frouxo);
  try {
    const falhas = (await checar(url, ORIGEM)).filter((c) => !c.ok).map((c) => c.nome);
    for (const esperado of ["CORS: não é aberto para qualquer site (*)", "CORS: origem estranha é recusada", "sem Authorization → 401/403", "initData forjado → 401/403"]) assert.ok(falhas.includes(esperado), "deveria falhar: " + esperado);
  } finally { s.close(); }
});

test("servidor fora do ar: relata em vez de lançar erro", async () => {
  const r = await checar("http://127.0.0.1:1", ORIGEM);
  assert.equal(r[0].ok, false); assert.match(r[0].detalhe, /sem resposta/);
});
