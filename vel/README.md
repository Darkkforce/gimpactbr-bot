# Simulador de velocidade (`/vel`)

Mini App do Telegram, **site estático** (sem build): cada `<script>` do `index.html` é um arquivo daqui. Os testes usam Node, o site não.

## Mapa dos arquivos

| Arquivo | Papel |
|---|---|
| `engine.js` | Motor de turnos: fila de AV, regras de avanço/atraso, buffs de SPD, contagem de SP, solver de SPD. Sem DOM. |
| `mechanics.js` | **Mecânicas próprias** de personagens (Gem, SP guardado, Cargas, ataque conjunto) como módulos com ganchos. |
| `kits.data.js` | **Catálogo** de personagens — só dados. É o arquivo que cresce. |
| `kits.core.js` | `resolve` (eidolon/técnica → kit do motor), `matchKit` (nome → personagem), `validate` (confere o catálogo). |
| `kits.js` | Tela dos kits (escolha de kit/eidolon/técnica, Energia inicial, buffs manuais, botões de Ult). |
| `model.js` | Regras puras da tela: modos, parsing de avanços, “ações garantidas”, leitura das regras. |
| `viz.js` | Curva de SP, degraus de SPD, comparação A × B. Dados/SVG puros + card plugado na tela. |
| `need.js` | Calculadora “SPD necessária” (faixas de SPD que cumprem uma condição). |
| `rin.js` | Modo Tuning Rin × Sparkle (ferramenta à parte; ainda usa globais do `index.html`). |
| `index.html` | Só lê os campos, chama `model.js`/`engine.js` e desenha. Expõe `HSRApp` aos módulos. |

Módulos **não** mexem em funções globais: usam `HSRApp.on("render" | "snap" | "restore", …)`, `HSRApp.input()`, `HSRApp.card` (ver o comentário em `index.html`).

## Adicionar um personagem

1. Em `kits.data.js`, crie a entrada (o cabeçalho do arquivo explica cada campo). A maioria só precisa de campos genéricos:
   `name`, `aliases`, `cap`, `techStart`, `turnStart`, `B/S/U` (`sp`, `atk`, `multi`, `e1`), `spdBuff`, `e` (eidolons), `desc`, `todo`.
2. Rode `npm test`. O `validate()` pega campo com erro de digitação, número escrito como texto, eidolon inválido, alias repetido, `joint.by` inexistente.
3. Regra que não cabe em número (ex.: um contador próprio)? Registre uma **mecânica** em `mechanics.js` com os ganchos que precisar
   (`spChange`, `skill`, `skillUse`, `ultSp`, `ult`, `afterAction`, `expose`) e ligue pelo campo do kit. O motor não muda.
   Há um exemplo completo de mecânica nova em `test/kits.test.js`.
4. Preencha `todo` com o que o kit **não** modela — aparece na tela.

## Testes

```
cd vel && npm install && npm test
```

- `engine.test.js`, `rin.test.js` — motor, SP, solver, kits e Tuning (testes originais).
- `test/golden.test.js` — 400 cenários aleatórios (kits, Ults, buffs, regras) com a “impressão digital” do motor. **Qualquer mudança de comportamento do motor acusa aqui.**
  Se a mudança é intencional: `node test/golden.test.js --update`. Para achar a 1ª divergência contra outro motor: `GOLDEN_ENGINE=/caminho/engine.js node test/golden.test.js --compare`.
- `test/solver.test.js` — empates de AV, truncamento, faixas do solver.
- `test/model.test.js` — parsing/validações e **checagem cruzada** “ações garantidas” × motor de turnos.
- `test/viz.test.js` — dados e SVG dos gráficos, comparação A × B.
- `test/kits.test.js` — catálogo, nomes, validador, personagem novo só com dados, mecânica nova.
- `test/ui.test.js` — abre o `index.html` real num DOM simulado (jsdom) e usa a tela; falha em qualquer erro de JavaScript. Sem `jsdom` instalado, é pulado.

## Comportamentos que mudaram nesta refatoração

- **Duas unidades com o kit da Rin** agora têm uma Gem cada (antes dividiam uma só).
- **“Ações garantidas”**: avanço acima de 100% numa única ação passa a se perder (como no motor de turnos); antes o modelo podia dizer que a 3ª ação saía antes da 2ª.
- **“Auto” dos kits** reconhece o nome por palavra inteira (“Rin Tohsaka” ✓, “Corinne” ✗); antes era por trecho de texto.
- **Novo:** empates de AV são marcados (⚖) e podem ser resolvidos contra você; a simulação avisa quando é cortada no limite de 250 ações; a calculadora de SPD mostra todas as faixas válidas.

## Mudanças da versão com Energia a 50% e ataque extra da Tribbie

- **Energia inicial:** todo personagem começa com **50%** da Energia máxima (campo “Energia inicial (%)” no card Kits; `energy.startPct` no motor) **+** o que o kit dá (`energy.start`: Tribbie +30; Técnica da Sparkle +20) **+** o campo “Energia extra”. Links/setups antigos com Energia ligada passam a começar em 50%.
- **Tribbie, Talento:** mecânica `fua` (`kit.fua = { en, self? }`) usa o novo gancho `anyUlt` (reage à Ult de qualquer aliado). Depois da Ult de outro aliado ela ganha `en` (5, vezes o ERR), 1× por personagem; a Ult dela zera a contagem; no E6 (`self`) também dispara depois da própria Ult. Só mexe na Energia.
- **Botão da ação** agora alterna só Básico → Skill (→ Skill ×2…×5 para quem repete). **Ults só pelo ⚡.** Links/setups antigos com rótulo `U` são convertidos em Ult pelo ⚡ “antes de gastar SP” (no turno extra o `U` antigo nunca fez nada e é descartado). O motor ainda aceita `U` em `labels`.
- A Skill aprimorada (Rin) é decidida pelo kit (Gem/SP); a linha passa a mostrar “Skill aprimorada” (`ev.enh`).
- **Interface:** SP / 💎 / 🔋 como chips, rótulos por extenso, faixa colorida por unidade, cards por personagem no card Kits, foco visível e alvos de toque maiores no celular.
- **Ataques e alvos:** cada ação do kit tem `tg` (`st` 1 alvo · `blast` até 3 · `aoe` todos). A Energia da Tribbie (`energy.ally`, 1,5 por alvo atingido) conta os inimigos preenchidos na tela (sem inimigo = 1); Skill ×N conta cada uso; a Skill aprimorada da Rin conta todos os inimigos + 1 por repetição (Gem).
- **Ataque extra do Archer:** qualquer ataque de outro aliado o ativa: Básico/Skill/Ult do turno, **ataque conjunto Rin + Archer**, Ult marcada pelo ⚡ e o ataque extra da Tribbie. Ganchos novos: `allyAttack` (mecânicas reagem a ataques de aliado) e `X.attack(slot, tg)`. Efeito: o conjunto passa a dar +1 SP extra (golden regravado: só as 32 mudanças esperadas, comprovado desligando essa linha).
- **DDD / Eagle na Ult:** por personagem (card Kits) há “Cone de Luz (DDD)” (S1–S5: 16–24%, avança **todos** os aliados) e “Relíquia (Eagle)” (25%, avança só quem usou); somam-se em quem usou. O motor recebe `inp.ultAdv = { slot: { all, self } }` e aplica o avanço **na hora da Ult** (⚡ ou turno próprio). Os avanços ficam numa fila e valem quando a ação em curso termina — assim quem está agindo (ex.: o Archer, com a Ult da Sparkle depois da 1ª flecha) também avança. Não precisa mais de regra manual.
- **Skill da Sparkle:** `S.adv: { pct: 50 }` no kit + campo “Skill avança” (aliado alvo; nela mesma não avança) → `inp.skillAdv = { slot: alvo }`.
- **Layout:** a partir de 980 px de largura a tela vira duas colunas: entradas à esquerda e a simulação (ordem das ações, energia, tabela) num card fixo à direita, com rolagem própria até o fim da tela. Abaixo disso nada muda.
- **Tela:** faixa “Ordem das ações”, painel de Energia (barra, marca do início, “Ult pronta após a Nª ação”), chip de Energia preenchido e ícones nas linhas de aviso.
- Energia a 50% ou Tribbie fora do modelo de Energia não alteram o golden (`ev.enh` fica fora da impressão digital).

## Próximos passos já previstos

- ~~Ult fora do turno e Energia~~ **feito.** `inp.energy` liga o modelo de Energia (`kit.energy = { max, B, S, U, start?, tech?, ally?, fu? }`: Básico/Skill dão energia × ERR, a Ult gasta `max` e devolve `U`, o excesso se perde) e `inp.ultList` (`{ "slot:n": [{ slot, at }] }`) marca Ults de qualquer personagem em qualquer ação, inclusive turno extra (`"slot:nxJ"`). Sem energia suficiente a Ult sai mesmo assim e a linha ganha ⚠ (para comparar cenários). O botão ⚡ de cada ação abre o editor (`kits.js`). Não modelado: energia ao ser atingido, por inimigo derrotado, de Light Cones/relíquias (use “Energia ini.”) e Ult durante a ação de um inimigo (marque “antes de gastar SP” na ação seguinte).
- **Dados em massa:** gerar `kits.data.js` por script a partir de uma fonte de dados do jogo, passando por `validate()`. Campos como `S.enh`, `bank`, `fu`, `gem`, `joint` só existem para os 3 personagens atuais.
- **`rin.js`** ainda usa globais (`restore`, `render`, `syncMode`); migrar para `HSRApp`.
- A lista “📖 O que cada kit faz” mostra todos os kits de uma vez; com centenas de personagens vira busca/filtro.
