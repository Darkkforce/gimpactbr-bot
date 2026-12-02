# Simulador de velocidade (`/vel`)

Mini App do Telegram, **site estático** (sem build): cada `<script>` do `index.html` é um arquivo daqui. Os testes usam Node, o site não.

## Mapa dos arquivos

| Arquivo | Papel |
|---|---|
| `engine.js` | Motor de turnos: fila de AV, regras de avanço/atraso, buffs de SPD, contagem de SP, solver de SPD. Sem DOM. |
| `mechanics.js` | **Mecânicas próprias** de personagens (Gem, SP guardado, Cargas, ataque conjunto) como módulos com ganchos. |
| `kits.data.js` | **Catálogo** de personagens — só dados. É o arquivo que cresce. |
| `kits.core.js` | `resolve` (eidolon/técnica → kit do motor), `matchKit` (nome → personagem), `validate` (confere o catálogo). |
| `kits.js` | Tela dos kits (escolha de kit/eidolon/técnica, buffs manuais, botões de Ult). |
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

## Próximos passos já previstos

- **Ult fora do turno e Energia:** toda Ult passa por uma função só (`castUlt`, em `engine.js`), que chama os ganchos `ultSp`/`ult`. Falta o modelo de Energia e um jeito geral de disparar a Ult entre ações (hoje só a Sparkle tem esse botão, via `ults`).
- **Dados em massa:** gerar `kits.data.js` por script a partir de uma fonte de dados do jogo, passando por `validate()`. Campos como `S.enh`, `bank`, `fu`, `gem`, `joint` só existem para os 3 personagens atuais.
- **`rin.js`** ainda usa globais (`restore`, `render`, `syncMode`); migrar para `HSRApp`.
- A lista “📖 O que cada kit faz” mostra todos os kits de uma vez; com centenas de personagens vira busca/filtro.
