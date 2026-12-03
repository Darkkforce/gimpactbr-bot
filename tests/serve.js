// Servidor estático mínimo (sem dependências) para abrir o site localmente: `npm run serve` → http://127.0.0.1:8080/
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".md": "text/plain; charset=utf-8" };

function criar() {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("não encontrado"); }
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
}
module.exports = { criar, ROOT };
if (require.main === module) {
  const porta = Number(process.env.PORT) || 8080;
  criar().listen(porta, "127.0.0.1", () => console.log(`http://127.0.0.1:${porta}/  (Ctrl+C para parar)`));
}
