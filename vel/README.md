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
   (`spChange`, `skill`, `skillUse`, `ultSp`, `ult`, `afterAction`, `expose`, `basic`, `energyGain`, `units`, `act`) e ligue pelo campo do kit. O motor não muda.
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
- `share.js` — imagem do cenário para compartilhar (botão **📷 Imagem**). Sempre: setup, linha do tempo (◆ marca cada Ult) e ordem das ações (cada Ult aparece como item “U” dourado, com o AV em que saiu, logo depois da ação que a hospedou). Seções que o painel liga/desliga (a escolha fica salva): **Resultado** (ações garantidas e SPD necessária), **Resumo** (ações por unidade, AV de cada Ult, SP mín/máx), e **Detalhes das ações** (SP, Energia a cada ação, Charge, Epic, empate; 30 primeiros itens). O desenho é um SVG puro (`HSRShare.svg(view, seções)`, roda no Node); na tela ele vira PNG (2×) com Compartilhar / Baixar / Copiar. As Ults vêm de `sim.ults` do motor. `test/share.test.js` valida o SVG.
- `test/memo.test.js` — invocação no meio da luta (`join`, unidade dormente, solver) e o kit do Desbravador da Recordação (Mem): números conferidos à mão + 300 cenários aleatórios de invariantes.
- `test/ui.test.js` — abre o `index.html` real num DOM simulado (jsdom) e usa a tela; falha em qualquer erro de JavaScript. Sem `jsdom` instalado, é pulado.

## Buffs de SPD de regras: renovam e aceitam SPD base

- **Renovam:** a mesma regra com o mesmo buff (ex.: `spd20x2` disparando a cada ação) **renova** o buff em vez de somar um novo a cada disparo (antes, `spd20x2` deixava 2 buffs ativos: SPD 100 virava 140; agora fica 120). Isso mudou resultados de cenários antigos que usavam regras assim.
- **SPD base:** `spd20x2` continua aplicando o % sobre a **SPD digitada** (a tela avisa). No jogo o % de SPD incide na **SPD base** do personagem: `spd20b102x2` = +20% da base 102 = **+20,4 fixos** por 2 ações (SPD 100 → 120,4; SPD 160 → 180,4). `spdBuffs` do motor também aceitam `base` junto de `p`. Os kits já usavam `base × pct`.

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
- **Pill de buffs:** cada linha de ação mostra um pill `◈ 6` (vermelho com `N⌛` quando algum acaba no próximo turno de quem o tem). Passe o mouse (desktop) ou toque (celular) para abrir o popover com **todos** os buffs ativos depois daquela ação, agrupados por quem os tem, com ícone, dono, turnos restantes, “início” (contagem no início do turno) e “último”. Esc ou toque fora fecha. O snapshot é `ev.buffs = [{ n, ic, l, h (quem tem), o (de quem veio), t }]` e inclui SPD com duração de todas as unidades. Novos gatilhos de buff: `on: "sp"` (aliado que gasta ou recupera SP; `who: "actor"`), `on: "gain"` (time ganhou SP, com `minSp`), `who: "enemy"` (alvo = 1º inimigo da lista) e `quiet` (renovação silenciosa). Cadastrados: Rin (CRIT DMG +70% 2 turnos em quem gasta/recupera SP; a Ult que devolve SP vale para todos), Archer (CRIT DMG +120% 1 turno com SP ≥ 4; Fraqueza Quântica 2 turnos no alvo da Ult). Não modelada: Figment da Sparkle (empilha por SP gasto).
- **Marcar Ult pelo aviso:** a linha “Ult disponível” traz o botão **⚡ marcar Ult aqui**, que marca a Ult dele nesta ação logo depois daquele momento (depois do uso N, no fim da ação, etc.); depois vira “✓ Ult marcada”. O aviso leva `rdy` (slot de quem ficou com a Ult pronta).
- **Buffs com duração:** `kit.buffs` (`id, name, icon, on: "U"|"S"|"start", who: "self"|"allies"|"target"|"enemies", turns, tick: "start"|"end", needTech?, field?`). `tick: "start"` diminui no início de cada turno de quem tem o buff (Zona e Numinosity da Tribbie, por wiki); `"end"` no fim (padrão da maioria). Aplicado no turno de quem tem o buff, o turno em curso não conta (`end`). Já cadastrados: Tribbie (Zona 2, Numinosity 3 só com Técnica), Sparkle (CRIT DMG da Skill no alvo escolhido, Cipher), Rin (dano sofrido +20% nos inimigos). SPD de kit/manual/regra usa a mesma exibição. Cada linha de ação traz chips `🌀 2` (turnos restantes; vermelho = último turno; contorno = buff de campo de outro personagem) e o motor avisa **ativo / renovado / expirou**.
- **Energia nos ataques extras:** o ataque extra do Archer, o ataque conjunto (Rin +10, `energy.joint`; conferir) e o ataque extra da Tribbie mostram, na própria linha, quanto cada personagem recebeu (“Energia: Archer +5, Tribbie +4.5 (3 alvos)”). Quando um ganho de Energia deixa a Ult disponível, aparece “Ult disponível” (só no cruzamento do máximo). `note()` do motor devolve a linha para completar o texto.
- **Ordem de uma ação (definida e visível):** `antes do turno` (Ult `at −1`) → `início do turno` (duração `tick: "start"`, SP de turno) → `antes dos gastos de SP` (`at 0`) → `ação`, golpe a golpe (cada golpe: Energia própria em uma linha por ação, ataque extra do Archer e regen por alvo da Tribbie na hora; `at N` = depois do uso N) → `fim das ações` (`at 9`, depois `afterAction`: SP guardado voltando…) → `fim do turno` (SPD aplicado, expirou, avanços). O motor grava a fase em cada aviso (`ph`) e a tela abre um cabeçalho quando ela muda. Antes a energia por alvo e o ataque extra só entravam depois da Ult “no fim da ação”, por isso uma Ult que ficava disponível pelos golpes da própria ação falhava. **Skill sem SP (⚠) deixou de contar como golpe** (antes disparava o ataque extra e dava energia à Tribbie). Golden regravado: ordem de turnos (AV) idêntica nos 400 cenários; 6 mudaram de SP (todos por Skill sem SP) e 16 só na posição das linhas. A Skill aprimorada da Rin conta 1× cada inimigo (os ricochetes não somam alvos). Links `?x=` agora restauram também os kits. O campo ERR é o bônus em % (19 = +19%).
- **Tela:** faixa “Ordem das ações”, painel de Energia (barra, marca do início, “Ult pronta após a Nª ação”), chip de Energia preenchido e ícones nas linhas de aviso.
- Energia a 50% ou Tribbie fora do modelo de Energia não alteram o golden (`ev.enh` fica fora da impressão digital).

## Invocações e memoespíritos no meio da luta

O motor aceita unidades que **não estão em campo desde o AV 0**. Uma unidade *dormente* (`u.dormant`) fica fora da fila (`next = Infinity`) e entra por:

- **`units[i].join = { a: slot do dono, n }`** (entrada do motor; na tela, o 4º campo da linha de Invocações: “entra após ação nº”). Entra logo depois da ação nº `n` do dono e age `10000/SPD` de AV depois. Se a invocação acompanha o SPD do dono (`own`/`pc`), usa o SPD que ele tem *naquele momento*.
- **Mecânicas** (`mechanics.js`): `units(kit, slot)` declara a unidade (slots 20+ para memoespíritos), `X.summon(u)` a coloca em campo, `X.dismiss(u)` a tira (derrotada: sai da fila e perde os buffs; pode ser invocada de novo), `X.advance(u, pct)` avança quando a ação em curso termina (use 100 para “age logo”), `act(inst, X)` define o que a unidade faz no turno dela.
- Ganchos novos: `basic` (aprimorar o Básico: `X.enh`, `X.enhName`, `X.enB`, `X.tg`), `energyGain` (toda Energia ganha por aliado com kit: `X.g` com ERR, `X.eff` o que de fato entrou).
- Campos genéricos de kit: `startAdv` (% de avanço do personagem no início; **soma** ao “Avanço no início” da tela) e `techDelay` (% de atraso dos inimigos com a Técnica marcada; vale o maior da equipe).

### Desbravador da Recordação (`tbr`)

Mecânica `memo` (`kit.memo`, ver cabeçalho de `mechanics.js`). Fonte: dataset 800801… + `tools/wiki/playergirl4.txt` (a wiki é mais nova que o dataset: cura de 60% e HP do Mem 80% + 640).

- Skill/Ult invocam o Mem (SPD 130 fixa). Entra com 50% de Charge (+40% na 1ª vez). Skill com o Mem em campo: +10%; Ult: +40%, o Mem ataca todos e dá 1 Epic (máx. 2).
- A cada 10 de Energia que os aliados regeneram, +1% de Charge; Baddies! Trouble! +5%. Com 100% o Mem age logo depois da ação em curso e usa o **Apoio** no aliado escolhido em “Apoio do Mem” (avança 100%, buff por 3 turnos; nele mesmo não avança).
- Com Epic e o Mem em campo, o Básico vira o ataque conjunto (gasta 1 Epic, +10% de Charge, 30 de Energia).
- “Mem some após a ação nº” simula ele ser derrotado: a dona avança 25% e a próxima Skill/Ult o invoca de novo (50% de Charge, sem o bônus da 1ª vez).
- **Confirmado:** `reset` — a Charge volta a 0% depois do Apoio; `en` — a Energia das ações do Mem vai para a dona. **Só a Energia que de fato entra gera Charge** (com a Energia cheia, ou na parte que passa do máximo, não gera).
- **Limite:** a Energia do time só conta de aliados **com kit** (sem kit não há Energia no modelo); some conforme o catálogo cresce. **A conferir:** ataques do Mem contam como ataque de aliado (Archer, Tribbie).
- **Não modelado:** E2 e E4, dano/True DMG do Apoio, vida do Mem, “Ult/Skill do Mem usada antes de ser invocado”. O “avanço de 30% no início” entra no motor, mas a análise “ações garantidas” (`model.js`) ainda não o conhece: nesse modo, some-o manualmente em “Avanço no início”.

### Acheron (`acheron`) e Mortenax Blade (`mortenaxblade`)

Fonte: dataset + texto da wiki (`tools/wiki/acheron.txt` e `mortenaxblade.txt` podem ser salvos como no Desbravador). Os dois são do Caminho da Nihility.

- **Acheron — mecânica `dream`.** Sem Energia: a Ult custa 9 pontos de Slashed Dream e remove todo Crimson Knot. Começa com 5 pontos e 5 Knots. A Skill dá +1. Pontos acima de 9 viram pilhas de **Quadrivalent** (até 3, a Técnica dá 1); depois de cada Ult, 1 pilha vira 1 ponto. E2: +1 ponto no início do turno.
  - **Limite de 2 pontos por ação:** 1 *própria* (Skill ou Follow-Up) + 1 *externa* (talento: qualquer habilidade que aplique debuff, 1 vez por uso). O ponto do E2 e o da pilha pós-Ult ficam fora do limite.
  - **O que aplica debuff.** Vem de **dados dos kits**: `debuff: { own: "BSUFM", team: 0|1 }` — `own` são os ataques *do próprio personagem* que debuffam (B Básico, S Skill, U Ult, F ataque extra/Follow-Up, M memoespírito; vale fora do turno dele); `team: 1` faz **todo ataque de aliado** debuffar enquanto ele estiver no time (o eidolon pode ligar: `e: { 2: { debuff: { team: 1 } } }`, como a Silver Wolf E2). Estados dinâmicos usam o gancho `teamDebuff` (a **Zona do Mortenax Blade** habilita o time). O Mortenax declara `own: "U"` (Fornax Ex Corpore aplica Balefire Bind). Na tela, **Aplica debuff** de cada aliado (Básico/Skill/Ult/Ataque extra/Memoespírito) serve para quem ainda não tem kit, e **Time aplica debuff** (no card dela) cobre Hysilens/Silver Wolf E2 enquanto elas não são kits; o card mostra “Do kit: …” com o que cada kit já declara. O **cone Along the Passing Shore** faz o Básico/Skill/Follow-Up dela aplicarem Mirage Fizzle. Tudo isso vale **também para o Follow-Up dela** (acúmulo externo extra, mas nunca passa de 1 externo por ação). **Silver Wolf e Hysilens** entram depois só com dados (`debuff`) e a mecânica de cada uma.
  - **EX1** (toggle **Eidolon especial** no card dela): depois que um aliado ataca um inimigo com Crimson Knot ela faz um Follow-Up (+1 ponto, +1 Knot), 1 vez por turno dela. O motor acompanha o Crimson Knot (começa em 5; +1 por ponto ganho; a Ult zera).
- **Mortenax Blade — mecânica `zone`.** A Ult (160 de Energia, gasta 20% do HP) cria a Zona e uma **contagem de SPD 70 na fila de ação** (unidade dormente); quando ela age a Zona acaba. Na Zona o Básico é o aprimorado, a Skill fica liberada (sem SP, gasta 10% do HP) e a Ult vira Tenax Per Ignem (mesma Energia); **fora da Zona, ou com 1 de HP, a Skill é bloqueada** (a ação não acontece, com aviso).
  - **Charge:** +1 por ataque de aliado (Básico, Skill, Follow-Up, Ult, inclusive dele e de memoespíritos, e o ataque extra do Archer) e +1 por golpe sofrido (ataques inimigos registrados na linha do tempo, ver abaixo); só acumula com a Zona ativa e **não zera quando a Zona acaba**. Com 9 (e HP > 1): +25 de Energia (regen fixo, sem ERR) e Skill extra (+30).
  - **HP (em % do máximo):** Skill (e a extra) e Ult gastam HP (nunca matam: vão a 1). Campos na tela: **dano por golpe** (% do HP) e **cura por ação de aliado**; os golpes vêm dos ataques inimigos registrados (cada golpe atinge o HP, e na Zona dá +1 Charge). **Golpe fatal na Zona** não derruba: a Zona é dispersa e ele recupera 50% do HP (fora da Zona ele cairia: o simulador avisa e o mantém com 1 de HP). Com HP de volta (cura), a Charge guardada solta a Skill extra.
  - **Energia:** vai até 240 (excesso guardado; a Ult gasta 160) e volta a pelo menos 75% no início e quando a Zona acaba. E1 atrasa a contagem em 15% na Skill extra; E2 reduz a Charge a 7; E6 dá +1 Charge ao gastar HP ou sofrer dano (1 vez por ação).
- **Tipo de ataque no motor:** `X.attack(slot, tg, ex, sink, kind)` e o hook `allyAttack` recebem `X.kind` — `B`/`S` (turno do atacante), `U` (Ult), `F` (ataque extra/Follow-Up) ou `M` (memoespírito). `X.strike(slot, tg, kind)` avisa as mecânicas de um ataque que já pagou a própria Energia (o ataque extra do Archer usa).
- **Confirmado com você:** cada Ult consome 9 pontos; Quadrivalent é overflow (até 3); 2 pontos por ação; Tenax custa a mesma Energia; a Charge persiste; os ataques dele (inclusive Follow-Up e Ult) contam; cada ataque de inimigo nele dá +1; a regen de 25 é a do nível máximo.
- **Suposições** (campos em `dream`/`zone`): a pilha de Quadrivalent é consumida 1 por Ult; o cone dá debuff também no Follow-Up e nunca na Ult dela; o Knot fica todo num inimigo (há Knot enquanto algum inimigo o tiver); o dano por golpe que você informa já tem a redução da Zona; a cura é "por ação de aliado". **Não modelado:** troca de Knot quando um inimigo morre, dano, troca de alvo dos inimigos, E2 do Mortenax (Ult de aliado como Follow-Up).
- **Motor:** ganchos `turnStart`, `skillBlock`, `enemyAct`; `X.delay`; `X.insts(chave)` (acessar outra mecânica, como a Zona); `energy.cap`, `energy.floor` e regen fixo (`X.addEnergy(slot, qtd, true)`); `resolve(id, eid, tech, spd, kits, { ex, lc })` para o EX e o efeito do cone (`ex`, `lcFx` nos dados).

### Ataques inimigos na linha do tempo

Cada ação de inimigo na linha do tempo tem um botão **⚔**: abre um editor para registrar os ataques dele. Cada ataque tem **tipo** — **Single** (atinge o alvo), **Blast** (o alvo e os vizinhos, na ordem dos aliados) ou **AoE** (todos em campo) —, **alvo** e **Energia por atingido** (atalhos 0/5/10/15/20/25; no jogo costuma ser 5/10/15/20/25 conforme o ataque, com raras exceções, então vale digitar outro valor). Dá para registrar **vários ataques na mesma ação**, de tipos e Energias diferentes. **Só esta ação** vale para aquela ação; **todas as ações deste inimigo** vale para todas (as duas somam). O contador do botão e um chip (`⚔ Blast em Pela (+10)`) mostram o que está registrado. A Energia do último ataque vira o valor inicial do próximo.

- **Memoespírito:** quando um personagem tem memoespírito em campo (Mem do Desbravador da Recordação), ele aparece como alvo (`Mem (dono)`) e fica **logo depois do dono** na ordem dos vizinhos do Blast. Golpe no memoespírito dá a Energia ao **dono** (com o ERR dele); AoE e Blast que pegam dono e memoespírito contam **2 golpes** de Energia para o dono. Memoespírito que ainda não entrou (ou já saiu) não é alvo: o ataque é ignorado com aviso.
- **Motor:** `inp.eAtk = { "<inimigo>:<ação>" ou "<inimigo>:*": [{ t: "st"|"bl"|"aoe", s: slot do alvo (aliado 0–3 ou memoespírito 20+dono), e: Energia por atingido }] }`. Cada atingido recebe: Energia `e` (com ERR; só quem tem Energia no modelo), o gancho `hit` do kit dele (`X.target`, `X.etype`, `X.a` = o inimigo; só para aliados, não para o memoespírito) e o `anyHit` de todas as mecânicas (`X.memo` = foi o memoespírito). Sem `e` o golpe não dá Energia. Alvo que não está em campo é ignorado com aviso. A mecânica que declara um memoespírito marca `memosprite: true` para o ⚔ oferecê-lo como alvo.
- **Quem usa os golpes:** o Mortenax Blade (Charge, HP e golpe fatal) e a Energia de qualquer kit com Energia.
- Setups antigos: o campo global "Energia por golpe sofrido" saiu; ao restaurar, o valor dele vira a Energia dos ataques registrados que ainda não têm uma. Os "golpes sofridos" do Mortenax de antes continuam ignorados (registre os ataques).

### Light Cones e Caminho

Cada kit tem `path` (Destruction, Hunt, Erudition, Harmony, Nihility, Preservation, Abundance, Remembrance, Elation). Cones modelados (`LC` em `kits.core.js`): **DDD** (Harmonia) e **Along the Passing Shore** (Nihility, efeito no Acheron). O **DDD** é um Light Cone da Harmonia: o campo **Cone de Luz (DDD)** só aparece para kits de Harmonia (Sparkle, Tribbie) e, ao trocar o kit para outro Caminho, o valor é zerado (e `HSRKits.ultAdv()` o ignora). Sem kit não há como saber o Caminho, então o campo continua oculto (os campos de Ult só existem para quem tem kit). O **Eagle** é um conjunto de relíquias e vale para qualquer personagem. Novos Light Cones: acrescente em `LC` (`kits.core.js`). O `extract-kit` já imprime o `path` e avisa quando `max_sp` é custo em pontos (como no Acheron).

## Próximos passos já previstos

- ~~Ult fora do turno e Energia~~ **feito.** `inp.energy` liga o modelo de Energia (`kit.energy = { max, B, S, U, start?, tech?, ally?, fu? }`: Básico/Skill dão energia × ERR, a Ult gasta `max` e devolve `U`, o excesso se perde) e `inp.ultList` (`{ "slot:n": [{ slot, at }] }`) marca Ults de qualquer personagem em qualquer ação, inclusive turno extra (`"slot:nxJ"`). Sem energia suficiente a Ult sai mesmo assim e a linha ganha ⚠ (para comparar cenários). O botão ⚡ de cada ação abre o editor (`kits.js`). Energia ao ser atingido: pelos ataques registrados no ⚔ (cada golpe com a própria Energia). Não modelado: energia por inimigo derrotado, de Light Cones/relíquias (use “Energia ini.”) e Ult durante a ação de um inimigo (marque “antes de gastar SP” na ação seguinte).
- **Dados em massa:** gerar `kits.data.js` por script a partir de uma fonte de dados do jogo, passando por `validate()`. Campos como `S.enh`, `bank`, `fu`, `gem`, `joint` só existem para os 3 personagens atuais.
- **`rin.js`** ainda usa globais (`restore`, `render`, `syncMode`); migrar para `HSRApp`.
- A lista “📖 O que cada kit faz” mostra todos os kits de uma vez; com centenas de personagens vira busca/filtro.
