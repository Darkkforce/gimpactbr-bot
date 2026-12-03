#!/usr/bin/env node
// Confere, de fora, as duas proteções que o servidor do bot precisa ter (o servidor não está neste repositório):
//   1. CORS restrito ao site do hub (não "*", não qualquer origem);
//   2. validação do initData do Telegram (sem Authorization ou com initData forjado → 401/403, nunca 200).
//
// Uso:  node tools/check-api.js <URL_DA_API> <ORIGEM_DO_SITE>
// Ex.:  node tools/check-api.js https://bot-vnic.tailbd6ffe.ts.net https://usuario.github.io
// Sai com código 1 se algo falhar. Só faz GET e OPTIONS (não cria nem apaga nada).
//
// Limite: não consegue provar que a assinatura (hash) do initData é conferida com o token do bot nem que o auth_date
// vencido é recusado — isso exige um initData real. Aqui só dá para pegar o erro grosseiro (rota aberta).

const ORIGEM_ESTRANHA = "https://site-malicioso.example";
const ROTA = "/api/timers";

async function pedir(url, opcoes) {
  try { return { r: await fetch(url, { ...opcoes, redirect: "manual", signal: AbortSignal.timeout(10000) }) }; }
  catch (e) { return { erro: e.cause && e.cause.code ? e.cause.code : e.message }; }
}

async function checar(api, origem) {
  api = api.replace(/\/+$/, ""); origem = origem.replace(/\/+$/, "");
  const url = api + ROTA, saida = [];
  const add = (nome, ok, detalhe) => saida.push({ nome, ok, detalhe });
  const pre = (o) => pedir(url, { method: "OPTIONS", headers: { Origin: o, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" } });

  let x = await pre(origem);
  if (x.erro) { add("servidor responde", false, "sem resposta: " + x.erro); return saida; }
  const acao = x.r.headers.get("access-control-allow-origin"), hdrs = (x.r.headers.get("access-control-allow-headers") || "").toLowerCase();
  add("CORS: o site do hub é aceito", acao === origem, `Access-Control-Allow-Origin = ${acao === null ? "(ausente)" : acao}; esperado ${origem}`);
  add("CORS: não é aberto para qualquer site (*)", acao !== "*", acao === "*" ? "qualquer site pode chamar a API do navegador do usuário" : "ok");
  add("CORS: libera o cabeçalho Authorization", hdrs.includes("authorization") || hdrs === "*", `Access-Control-Allow-Headers = ${hdrs || "(ausente)"}`);

  x = await pre(ORIGEM_ESTRANHA);
  const outra = x.erro ? null : x.r.headers.get("access-control-allow-origin");
  add("CORS: origem estranha é recusada", !x.erro && outra !== ORIGEM_ESTRANHA && outra !== "*", `Access-Control-Allow-Origin = ${x.erro ? x.erro : outra === null ? "(ausente)" : outra}`);

  x = await pedir(url, { headers: { Origin: origem } });
  add("sem Authorization → 401/403", !x.erro && [401, 403].includes(x.r.status), x.erro || `status ${x.r.status}`);

  const falso = "tma query_id=AAFAKE&user=%7B%22id%22%3A1%2C%22first_name%22%3A%22x%22%7D&auth_date=1700000000&hash=" + "0".repeat(64);
  x = await pedir(url, { headers: { Origin: origem, Authorization: falso } });
  add("initData forjado → 401/403", !x.erro && [401, 403].includes(x.r.status), x.erro || `status ${x.r.status}`);
  return saida;
}

module.exports = { checar, ROTA };

if (require.main === module) {
  const [api, origem] = process.argv.slice(2);
  if (!api || !origem) { console.error("Uso: node tools/check-api.js <URL_DA_API> <ORIGEM_DO_SITE>\nEx.:  node tools/check-api.js https://bot-vnic.tailbd6ffe.ts.net https://usuario.github.io"); process.exit(2); }
  checar(api, origem).then((r) => {
    for (const c of r) console.log(`${c.ok ? "✔" : "✘"} ${c.nome}${c.ok ? "" : "  →  " + c.detalhe}`);
    const falhas = r.filter((c) => !c.ok).length;
    console.log(falhas ? `\n${falhas} problema(s). Corrija no servidor do bot (CORS e validação do initData).` : "\nTudo certo nas verificações externas.");
    process.exit(falhas ? 1 : 0);
  });
}
