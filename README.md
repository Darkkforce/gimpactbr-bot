# gimpactbr-bot — Mini Apps do Telegram

Ferramentas de Genshin Impact, Honkai: Star Rail e Zenless Zone Zero, abertas pelo bot do Telegram.
**Site estático, sem build**: cada pasta é uma página; o navegador carrega os arquivos como estão. Só os testes usam Node.

## Estrutura

```
index.html        hub (menu) + roteamento do link do bot (startapp)
extras.js         botão "Voltar", tag do canal e window.GX (recursos nativos do Telegram) — usado por todas as páginas, inclusive o vel/
favicon.svg
shared/
  tokens.css      cores (tema do Telegram + fallback), fonte, reset e base de página
  ui.css          componentes: .btn .card .seg .acc .bar .err .warn #msg (toast) …
  api.js          BOT_API, tg, $, esc, store, call(), toast(), confirmar()
acerto/           taxa de acerto de efeito necessária          (HSR)
materiais/        planejador de materiais de ascensão/talentos (Genshin)
hoje/             eventos, banners, farm e códigos             (Genshin, HSR, ZZZ)
perfil/           vitrine de personagens por UID               (Genshin, HSR)
contadores/       metas de farm, como no bot                   (usa a API do bot)
timers/           contagens regressivas do bot                 (usa a API do bot)
hoyolab/          diário, endgame e resgate de códigos         (usa a API do bot)
vel/              calculadora de velocidade — projeto à parte, com README, package.json e testes próprios
tests/ tools/     testes (Playwright) e o verificador do servidor
```

Não há dependência entre páginas além de `extras.js` e `shared/`. O `vel/` não usa o `shared/` (tem CSS próprio).

## Rodar localmente

```bash
npm install                      # só para os testes
npm run serve                    # http://127.0.0.1:8080/
```

Fora do Telegram as telas que falam com o bot (contadores, timers, perfil, hoyolab) mostram "Abra esta miniapp pelo Telegram":
a API exige o `initData` que só o Telegram fornece. As outras (acerto, materiais, hoje) funcionam no navegador normal.

## Links do bot (`startapp`)

Abra `https://t.me/gimpactbr_bot/hsr_calc?startapp=<valor>`. O `index.html` lê o valor **antes de desenhar o menu** (sem flash) e redireciona:

| `startapp` | Abre | Observação |
|---|---|---|
| *(vazio)* | hub | |
| `hoyolab` · `timers` · `contadores` | a página de mesmo nome | |
| `perfil_<jogo>_<uid>` | `perfil/?g=&u=` | jogo: `genshin` ou `hsr` |
| `hoje_<aba>_<jogo>` | `hoje/?t=&g=` | aba: `eventos`, `banners`, `farm`, `codigos` · jogo: `genshin`, `hsr`, `zzz` |
| `acerto_<chance>` | `acerto/?c=` | chance base em % |
| `mat_<idPersonagem>_<idArma>` | `materiais/?c=&w=` | `0` = não preencher |
| `moc_` `pf_` `aa_` `as_` + `<s>_<c>_<f>_<i>` | `vel/?m=&s=&c=&f=&i=` | formato do `/vel` (ver `vel/README.md`); em `f`, `p` vira `+` e `-` separa itens |

Para criar uma rota nova: adicione o prefixo em `ROTAS` e um `else if` no script do `<head>` do `index.html`.

## `shared/` e como criar uma página nova

1. Copie uma página simples (ex.: `acerto/index.html`) para `minha-pagina/index.html`.
2. Mantenha esta ordem no `<head>` (o teste confere): `telegram-web-app.js` → `../extras.js` → `../shared/api.js` → fontes → `../shared/tokens.css` → `../shared/ui.css` → `<style>` da página.
3. No `<style>` da página ficam **só as diferenças** (ex.: `main{max-width:520px}`, `.card{margin-bottom:8px}`). Não copie `.btn`, `.card`, `.seg`… de volta: o teste acusa.
4. No JS, `tg`, `$`, `esc`, `store`, `call`, `toast` e `confirmar` já existem (não redeclare). `call("/api/…")` devolve o JSON ou lança `Error` com mensagem pronta para mostrar.
5. Recursos nativos do Telegram são opcionais, via `GX`: `GX.haptic("ok"|"erro")`, `GX.main("Texto", fn)` (MainButton; marque o botão equivalente da página com `class="gx-inline"` e ele some quando o nativo aparece), `GX.confirmClose(true)`, `GX.alert(msg)`, `GX.copy(texto)`.
6. Adicione `<meta name="description">`, `theme-color` (claro e escuro), o `<link rel="icon">` e, se a página faz requisições, a CSP (abaixo). Registre a página em `tests/helpers.js` (`PAGINAS`) e no hub.

### Cores e contraste

Mude cores só em `shared/tokens.css`. Dentro do Telegram valem as cores do tema do usuário; os valores de fallback (navegador comum) são conferidos por `tests/static.test.js` (WCAG AA, 4,5:1). Use `--ac` para **fundo** de botão, `--ac-text` para **texto** em destaque, `--danger` para texto de erro e `--danger-bg` (com texto branco) para fundo de erro.

## CSP (`<meta http-equiv="Content-Security-Policy">`)

Cada página que faz requisições limita **`connect-src`** (para onde pode enviar dados) e **`img-src`**. Não limita scripts, porque as páginas têm `<script>` inline (limite de uma meta CSP). Se uma página passar a buscar dados de um host novo, **adicione o host na CSP dela**, senão o navegador bloqueia em silêncio; `npm test` acusa ("Refused to connect") se faltar. A URL da API do bot aparece em `shared/api.js` e na CSP de timers, contadores, perfil e hoyolab; o teste confere que as duas coincidem.

## API do bot

Base: `BOT_API` (`shared/api.js`). Toda chamada leva `Authorization: tma <initData>`.

| Página | Rotas |
|---|---|
| timers | `GET /api/timers[?debug=1]` · `POST /api/timers/<chat>/new` · `POST /api/timers/<chat>/<id>/delete` |
| contadores | `GET /api/counters[?debug=1]` · `POST /api/counters/<chat>/new` · `POST /api/counters/<chat>/<id>/<op>` com `op` = `add` `use` `set` `correct` `undo` `finish` `reopen` `deletefinished` `delete` |
| perfil | `GET /api/enka/<jogo>/<uid>` |
| hoyolab | `GET /api/hoyolab/<perfil\|diario\|endgame>` · `GET /api/hoyolab/codigos` · `GET /api/hoyolab/resgatar/atual` · `POST /api/hoyolab/resgatar` · `GET /api/hoyolab/resgatar/<id>` |

Erros voltam como `{"error": "mensagem"}` com status ≠ 2xx; `401` = `initData` inválido ou vencido.
Os formatos de resposta estão nos `render*` de cada página e nas respostas simuladas de `tests/helpers.js`.

`materiais/` usa a API pública do Ambr/Yatta (`gi.yatta.moe`) e `hoje/` usa fontes públicas (ennead, hoyo-codes) e o `hoje.json` que o bot publica na branch `dados`.

### Segurança do servidor (fora deste repositório)

O navegador do usuário chama a API do bot diretamente, então o servidor precisa:

1. aceitar CORS **só** do site do hub (nunca `*`);
2. validar a assinatura (`hash`) e a validade (`auth_date`) do `initData` com o token do bot em **toda** rota.

Verificação externa (só `GET`/`OPTIONS`, não altera nada):

```bash
node tools/check-api.js https://bot-vnic.tailbd6ffe.ts.net https://SEU-USUARIO.github.io
```

Ela pega CORS aberto e rota sem autenticação. **Não** prova que o hash é conferido nem que o `auth_date` vencido é recusado — isso se confirma lendo o código do servidor ou testando com um `initData` real.

## Testes

```bash
npm install
npx playwright install chromium   # uma vez
npm test                          # estáticos + smoke + verificador (≈30 s)
npm run test:static               # sem navegador, em segundos
```

- `tests/static.test.js`: metadados, ordem dos scripts, nada redeclarado, CSS não duplicado, URL da API em um só lugar, CSP, contraste.
- `tests/smoke.test.js`: cada página em 390 px, tema claro e escuro, com `Telegram.WebApp` e API simulados; falha em erro de JS, violação de CSP ou rolagem horizontal; confere os comportamentos principais de cada tela.
- `tests/check-api.test.js`: testa o `tools/check-api.js`.

O GitHub Actions (`.github/workflows/test.yml`) roda tudo a cada push (menos na branch `dados`) e em pull requests.
O `vel/` tem testes próprios: `cd vel && npm install && npm test`.

## Publicar

É só copiar os arquivos para uma hospedagem estática com HTTPS (o Telegram exige). O `hoje/` presume **GitHub Pages**: descobre `usuário` e `repositório` pelo endereço `usuario.github.io/repositorio` para ler o `hoje.json` da branch `dados`; em outra hospedagem, preencha `DADOS_URL` em `hoje/index.html` (e adicione o host na CSP dela).
Ao mudar o endereço do site, atualize o domínio no BotFather (Mini App) e a origem permitida no CORS do servidor.
