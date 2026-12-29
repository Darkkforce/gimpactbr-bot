// vel/kits.data.js — CATÁLOGO de personagens para a contagem de SP (piloto: Sparkle, Archer, Rin Tohsaka, Tribbie).
// É só DADO: nada aqui executa. Pensado para ser gerado/atualizado em massa e conferido por
// HSRKitsCore.validate() — rode `npm test` depois de editar: o teste valida o catálogo inteiro.
// Valores conferidos nos dados do jogo (repositório Mar-7th/StarRailRes) e nas informações do Archer passadas pelo usuário. Desbravador da Recordação: dataset 800801… + texto da wiki (tools/wiki/playergirl4.txt).
//
// COMO ADICIONAR UM PERSONAGEM
//   1. Crie uma entrada com id em minúsculas (ex.: "kafka"). Só estes campos genéricos já bastam para a maioria:
//        name      nome exibido            aliases  nomes que o "Auto" reconhece (PT/EN/apelidos; palavra inteira, sem acento/caixa)
//        cap       +limite de SP (passivas que aumentam o teto)       techStart  +SP inicial se a Técnica estiver marcada
//        turnStart +SP no início de cada turno do personagem          desc       texto de ajuda mostrado na tela
//        buffs   buffs com duração (pill de buffs na tela): [{ id, name, icon, on: "U"|"S"|"start"|"sp"|"gain" (ou lista), who: "self"|"allies"|"target"|"enemies"|"enemy"|"actor", turns, tick: "start"|"end", needTech?, minSp?, quiet? }]
//        S.adv   { pct }: a Skill avança em pct% o aliado escolhido na tela (inp.skillAdv)
//        B / S / U Básico / Skill / Ult:  { sp (variação de SP; Skill = negativo), atk (false = não ataca; padrão: ataca), tg (alvos: "st" 1 · "blast" até 3 · "aoe" todos; padrão st) }
//        S.multi   máx. de usos da Skill no mesmo turno (rótulos S, S2…)      S.e1 = { at, sp }  recupera SP no uso nº `at`
//        S.enh     { min, gem, to, per }  Skill aprimorada (ver mecânica "gem")
//        spdBuff   { label, base (SPD base), pct, turns }  buff de SPD do próprio kit (fixo = base × pct%; turns 0 = sempre)
//        e         { <eidolon>: ajuste }  vale do eidolon indicado em diante (cap/turnStart/sp somam; o resto substitui)
//        path      Caminho: Destruction · Hunt · Erudition · Harmony · Nihility · Preservation · Abundance · Remembrance · Elation (filtra os Light Cones)
//        startAdv  % de avanço do próprio personagem no início da luta (traço; soma ao “Avanço no início” da tela)     techDelay  % de atraso dos inimigos ao entrar na luta com a Técnica marcada
//        todo      o que este kit NÃO modela ainda (aparece na tela, para ninguém achar que está completo)
//   2. Regra própria que não cabe em número → campo de uma MECÂNICA registrada em mechanics.js:
//        fu    ataque extra por Cargas { c0, max, sp } (+ techCharges, U.ch)       bank   SP guardado da Ult (máx.)
//        fua   ataque extra do Talento depois da Ult de outro aliado { en, self? } (Tribbie; só mexe na Energia)
//        gem   Gem Energy { start, techStart, ult }                                joint  ataque conjunto { by, sp, atMost, uses }
//        dream  Slashed Dream da Acheron { max, start, knotStart, skill, debuff, turnStart, quad, techStacks, afterUlt, fup, fupBounces, lc }    zone  Zona e Infinite Fury do Mortenax Blade { name, spd, cap, regen, bounces, dmg, heal, skillHp, ultHp, revive, e6, delay }
//        debuff  quem aplica debuff { own: "BSUFM" (ataques deste personagem), team: 1 (todo ataque do time, ex.: Silver Wolf E2) } — alimenta o Slashed Dream da Acheron
//        ex  ajuste da eidolon especial (mesmo formato de `e`)    lcFx  efeito de Light Cone com Caminho certo { cone: ajuste de mecânica }
//        memo  memoespírito com Charge { name, spd, per, summon, first, skill, ult, baddies, joint, en, reset, epic, enhEn, adv, back, bounces } (Desbravador da Recordação — ver mechanics.js)
//      Mecânica inédita: registre uma nova em mechanics.js (não precisa mexer no motor).
(function (root) {
const KITS = {
  sparkle: { name: "Sparkle", path: "Harmony", aliases: ["sparkle"], cap: 2, techStart: 3, bank: 10, energy: { max: 110, B: 30, S: 30, U: 5, tech: 20 },   // kit atualizado (Novaflare): ids 11306xx
    B: { sp: 1, tg: "st" }, S: { sp: -1, atk: false, adv: { pct: 50 } }, U: { sp: 6, atk: false },
    buffs: [
      { id: "crit", name: "CRIT DMG da Skill", icon: "💥", on: "S", who: "target", turns: 2, tick: "end" },   // no aliado escolhido em “Skill avança”
      { id: "cipher", name: "Cipher", icon: "🔐", on: "U", who: "allies", turns: 3, tick: "end" },
    ],   // S.adv: a Skill avança o aliado escolhido na tela (nela mesma não) · tg = alvos do ataque (st 1 · blast até 3 · aoe todos): conta para a energia da Tribbie · Ult +6; o excesso fica guardado (até `bank`)
    e: { 1: { spdBuff: { label: "E1", base: 101, pct: 15, turns: 0 } },   // E1: +15% da SPD base (101) = +15,15, sempre ativo (valor do tuning)
         4: { cap: 1, U: { sp: 1 } } },                                    // E4 (nos dados): Ult +1 SP e limite +1
    desc: "(kit Novaflare) E1: SPD +15,15 (15% da base 101), sempre ativo (valor usado no tuning). Limite de SP +2 (+1 no E4). Técnica: +3 SP no início. Skill −1. Ult +6 SP (+1 no E4): o que passar do limite fica guardado (até 10) e volta quando o turno de um aliado termina com o SP abaixo do limite. Skill avança em 50% o aliado escolhido no campo “Skill avança” (nela mesma não avança). Skill e Ult não atacam, então não ativam o ataque extra do Archer." },
  archer: { name: "Archer", path: "Hunt", aliases: ["archer", "emiya"], cap: 2, techCharges: 1, energy: { max: 220, B: 20, S: 30, U: 5, fu: 5 },
    B: { sp: 1, tg: "st" }, S: { sp: -2, multi: 5, tg: "st" }, U: { sp: 0, ch: 2, tg: "st" },
    fu: { c0: 1, max: 4, sp: 1, tg: "st" },
    buffs: [
      { id: "crit", name: "CRIT DMG +120%", icon: "🏹", on: "gain", minSp: 4, who: "self", turns: 1, tick: "end", quiet: true },   // depois de o time ganhar SP, com 4 ou mais
      { id: "weak", name: "Fraqueza Quântica", icon: "🧿", on: "U", who: "enemy", turns: 2, tick: "end" },   // no alvo da Ult (1º inimigo da lista)
    ],
    e: { 1: { S: { e1: { at: 3, sp: 2 } } },      // E1: +2 SP depois do 3º uso da Skill no turno
         6: { turnStart: 1 } },                    // E6: +1 SP no início do turno
    desc: "limite de SP +2 (E6: +1 SP no início do turno). Skill custa 2 SP e pode ser usada até 5 vezes no mesmo turno: o botão de rótulo passa por S, S2, S3, S4, S5. No E1, o 3º uso recupera 2 SP. Ataque extra: cada ataque de um aliado gasta 1 Carga e dá +1 SP; começa com 1 Carga, a Ult dá +2 (máx. 4) e a Técnica dá +1." },
  rin: { name: "Rin", path: "Erudition", aliases: ["rin", "tohsaka"], cap: 2, buffs: [
      { id: "vuln", name: "Dano sofrido +20%", icon: "🎯", on: "U", who: "enemies", turns: 3, tick: "end" },
      { id: "crit", name: "CRIT DMG +70%", icon: "💢", on: "sp", who: "actor", turns: 2, tick: "end", quiet: true },   // Talento: aliado que gasta ou recupera SP (quem agiu; a Ult que devolve SP vale para todos)
    ],
    energy: { max: 160, B: 20, S: 30, U: 5, joint: 10 },
    B: { sp: 1, tg: "st" }, S: { sp: -1, tg: "st", enh: { min: 7, gem: 15, to: 2, per: 2, tg: "aoe" } }, U: { sp: 1, tg: "aoe" },   // aprimorada: todos os inimigos + 1 alvo por repetição
    gem: { start: 20, techStart: 10, ult: 12 },                // Gem Energy: começa com 20 (+10 com a Técnica), Ult +12
    joint: { by: "archer", sp: 4, atMost: 3, uses: 5, tg: "aoe" },
    e: { 6: { gem: { ult: 36 }, U: { extra: 1 } } },                  // E6: a Ult dá +24 💎 (somados aos 12 do traço = 36) e 1 turno extra (sem Ult nele)
    spdBuff: { label: "Ladylike Poise", base: 102, pct: 20, turns: 3 },   // +20% da SPD base (102) = +20,4: início da luta e depois da Skill aprimorada
    desc: "limite de SP +2. Ult +1 SP. Gem Energy 💎: começa com 20 (+10 com a Técnica); ganha +1 por SP gasto ou recuperado por qualquer aliado e +12 na Ult. Skill aprimorada com 💎 ≥ 15 ou SP ≥ 7: gasta SP até sobrar 2 (+2 💎 por SP) e depois gasta 3 💎 por repetição, sobrando 💎 mod 3. Ataque conjunto com o Archer: +4 SP quando, depois de uma Skill dele, o SP está em 3 ou menos (ou no 5º uso); uma vez por turno da Rin. O ataque conjunto conta como ataque de aliado (ativa o ataque extra do Archer).",
    todo: "E1 da Rin (Shadow Gem) e inimigos derrotados antes do ataque extra. E6: o turno extra só mexe no SP se você der um rótulo a ele (botão da linha “extra”); o buff de SPD do traço renova no turno extra com Skill aprimorada, mas a duração só conta nas ações normais." },
  tribbie: { name: "Tribbie", path: "Harmony", aliases: ["tribbie"], energy: { max: 120, B: 20, S: 30, U: 5, start: 30, ally: 1.5 },   // dados: wiki (tools/wiki/tribbie.txt) = dataset
    fua: { en: 5, tg: "aoe" },
    buffs: [   // duração diminui no início de cada turno dela (wiki)
      { id: "zone", name: "Zona", icon: "🌀", on: "U", who: "self", turns: 2, tick: "start", field: true },
      { id: "numin", name: "Numinosity", icon: "✨", on: ["S", "start"], needTech: true, who: "self", turns: 3, tick: "start", field: true },
    ],                                                  // Talento: ataque extra depois da Ult de outro aliado (1× por personagem) dá 5 de Energia
    B: { sp: 1, tg: "blast" }, S: { sp: -1, atk: false }, U: { sp: 0, tg: "aoe" },
    e: { 6: { fua: { self: true } } },                              // E6: o ataque extra também sai depois da Ult dela
    desc: "Sem limite de SP extra nem SP na Ult. Básico +1 SP; Skill −1 SP e não ataca (Numinosity: +24% de RES PEN para aliados, 3 turnos), então não ativa o ataque extra do Archer. A Ult ativa a Zona (2 turnos) e é um ataque. Talento: depois da Ult de outro aliado, ela faz um ataque extra (+5 de Energia, 1× por personagem; usar a Ult dela zera a contagem; no E6 também sai depois da própria Ult). Energia: começa com +30 do traço e ganha +1,5 por alvo atingido em ataques de aliados — conta os inimigos preenchidos na tela (Básico dela: até 3; ataques em área: todos; sem inimigos = 1).",
    todo: "Não modelados: Zona (DMG extra após ataques de aliados), Numinosity, inimigos derrotados no meio da luta (a conta usa os preenchidos) e eidolons que não mexem em SP/Energia." },
  robin_summeretto: { name: "Robin • Summeretto", path: "Remembrance", aliases: ["summeretto", "robin summeretto", "robin verao"],
    energy: { max: 140, B: 20, S: 30, U: 5 }, techAdv: 20,
    B: { sp: 1, tg: "st" }, S: { sp: -1, atk: false }, U: { sp: 0, atk: false },
    birds: { name: "Songbirds", pct: 180, cd: 140, cap: 50, techVibes: 6 },
    desc: "Marque S no turno dela para invocar a Bessie. Com 12 Vibes começa o Fever: os Songbirds (180% da SPD dela) entram na fila e uma contagem (SPD 140) tira 50% das Vibes (mín. 12). A linha 🐦 resume os turnos e os AVs.",
    todo: "Suposições: ataques dos Songbirds também dão Vibes; aliado sem kit ou sem rótulo conta 1 ataque por ação; depois do Fever ela age em 50% do ciclo. Não modelado: Vibes por cura/escudo, Special Guest (+2), avanço da Ult (use uma regra), Groove e dano." },
  tbr: { name: "Desbravador da Recordação", path: "Remembrance", aliases: ["desbravador da recordacao", "desbravadora da recordacao", "trailblazer remembrance", "remembrance trailblazer", "playergirl4"],
    energy: { max: 160, B: 20, S: 30, U: 5 },   // wiki = dataset (tools/wiki/playergirl4.txt)
    startAdv: 30, techDelay: 50,                // traço Rhapsode's Scepter: +30% de avanço no início · Técnica: inimigos −50% (Time Stop)
    B: { sp: 1, tg: "st" }, S: { sp: -1, atk: false }, U: { sp: 0, atk: false },   // Skill e Ult não atacam o time: quem ataca na Ult é o Mem (mecânica memo)
    memo: { name: "Mem", spd: 130, per: 10, summon: 50, first: 40, skill: 10, ult: 40, baddies: 5, joint: 10, en: 10, reset: 0, epic: 2, enhEn: 30, adv: 100, back: 25, bounces: 4 },
    buffs: [{ id: "sup", name: "Mem's Support", icon: "🤝", on: "support", who: "supp", turns: 3, tick: "end" }],   // no aliado escolhido em “Apoio do Mem”
    desc: "Memoespírito Mem (SPD 130). Skill −1 SP: invoca o Mem (já com 50% de Charge, +40% na 1ª vez) ou, com ele em campo, +10% de Charge. Ult (160 de Energia, +5): invoca se preciso, +40% de Charge, o Mem ataca todos e ganha 1 Epic (máx. 2). Com Epic e o Mem em campo o Básico (+1 SP) vira o ataque conjunto: gasta 1 Epic, +10% de Charge, 30 de Energia. A cada 10 de Energia que os aliados regeneram no total, +1% de Charge (Energia cheia não gera Charge); Baddies! Trouble! dá +5%. Com 100% de Charge o Mem age logo depois da ação em curso e usa Lemme! Help You!: avança em 100% o aliado escolhido em “Apoio do Mem” (nele mesmo não avança) e dá o buff Mem's Support por 3 turnos. Traço: avança 30% no início da luta. Técnica: inimigos atrasados em 50%. O Mem some se derrotado (campo “Mem some após a ação nº”): o dono avança 25%.",
    todo: "Confirmado: a Charge volta a 0% depois do Apoio (memo.reset) e a Energia das ações do Mem vai para o dono (memo.en). Limite: só conta Energia de aliados COM kit (sem kit não há Energia no modelo) — some quando o catálogo crescer. Só a Energia que de fato entra gera Charge (cheio = 0). A conferir: ataques do Mem contam como ataque de aliado (Archer, Tribbie). Não modelados: E2 (8 de Energia quando outros memoespíritos agem), E4 (+3% de Charge por aliado sem Energia), dano e True DMG do Apoio, vida do Mem (use “Mem some após a ação nº”) e Mem agindo antes de a Skill/Ult o invocar." },
  hyacine: { name: "Hyacine", path: "Remembrance", aliases: ["hyacine"],
    energy: { max: 140, B: 20, S: 30, U: 5 },   // wiki = dataset (tools/wiki/hyacine.txt)
    B: { sp: 1, tg: "st" }, S: { sp: -1, atk: false }, U: { sp: 0, atk: false },   // Skill e Ult invocam a Little Ica e curam: não atacam
    soar: { first: 30, each: 15, rain: 3, rc: 5, back: 30, sP: 8, sF: 160, uP: 10, uF: 200, iP: 2, iF: 20, low: 25, halt: 1 },   // cura (valores da wiki = Skill e Ult nv. 10, Talent do memoespírito nv. 6: o máximo sem eidolons): Skill 8% + 160 · Ult 10% + 200 · Little Ica 2% + 20 (do HP máx. da Hyacine); × (1 + Bônus de cura do card Kits + 25% em alvo ≤ 50% HP + 1% por SPD acima de 200)              // Soar, Unto the Sunlight: ao invocar a Little Ica, +15 de Energia (+30 na 1ª invocação)
    desc: "Memoespírito Little Ica (SPD 0: não aparece na ordem de ações). Básico +1 SP (+20 de Energia); Skill −1 SP (+30), invoca a Little Ica e cura; Ult (140 de Energia, +5) invoca e dá o estado After Rain (3 turnos dela, −1 no início de cada turno). Soar, Unto the Sunlight: ao invocar a Little Ica, Hyacine regenera 15 de Energia e, na 1ª invocação, mais 30 (45 no total). Em After Rain, depois de cada Básico/Skill/Ult da Hyacine a Little Ica ganha um turno extra e usa Rainclouds (ataque em todos, +5 de Energia para a Hyacine). Se você informar em “Little Ica some após a ação nº” quando ela é derrotada, a Hyacine avança 30% (Fall, Then Take Wing) e a próxima Skill/Ult invoca de novo (+15 de Energia). Cura (vira Newbud da Castorice): Skill 8% do HP máx. + 160 e Ult 10% + 200 em todos; com a Little Ica em campo ela cura 2% + 20 quem perdeu HP depois de qualquer ação (e, em After Rain, todos).",
    todo: "Suposições: a Energia do Rainclouds (5) vai para a Hyacine, como no memoespírito do Desbravador; After Rain dura 3 inícios de turno da Hyacine (a Ult dada fora do turno dela cobre só 2 turnos dela). Cura: valores de Skill e Ult no nv. 10 e do Talent do memoespírito no nv. 6 (o máximo sem eidolons; E3/E5 não aumentam os níveis aqui). Usa o HP máx. da Hyacine informado no card Kits (HP/DEF; ponha com os bônus que quiser contar) e o campo Bônus de cura dela (soma com +25% em alvo ≤ 50% de HP e +1% por SPD acima de 200); só tem efeito com a Castorice no time. Suposições: a Little Ica cura 1 vez por ação, cada aliado que perdeu HP desde a última cura; cada cura conta o HP de fato restaurado. Não modelados: Técnica e E1 (cura), HP da Little Ica e a cura que ela gasta (quando ela some é informado à mão), a tally de cura e o dano do Rainclouds, E2/E6, SPD +30% do E2 (use o buff manual de SPD), HP +20% do traço com SPD > 200 e o After Rain (+30% de HP máx.)." },
  castorice: { name: "Castorice", path: "Remembrance", aliases: ["castorice"],
    B: { sp: 1, tg: "st" }, S: { sp: 0, tg: "blast" }, U: { sp: 0, atk: false },   // wiki: a Skill não gasta SP
    e: { 2: { nb: { ardent: 2 } }, 4: { nb: { inHeal: 20 } } },   // E2: ao invocar o Netherwing (Ult ou Técnica) a Castorice avança 100% (age ANTES dele, 1× por invocação) e ganha Ardent Will ×2 (2 Breath Scorches sem custo de HP por invocação) · E4: +20% de cura recebida
    nb: { max: 34000, skill: 30, bone: 40, mSkill: 40, mHit: 8, sweep: 6, spd: 165, turns: 3, wing: 0.25, ardent: 0, ardentAdv: 0, inHeal: 0, exitPct: 6, exitFlat: 800 },   // Newbud máx. 34000 = 5,3125 × nível 80² (e fixo em 34000 com Equilíbrio 5–6); mSkill/mHit: % do máx. no modo manual; Netherwing: SPD 165, 3 turnos, Breath gasta 25% do HP (gasta HP dos aliados); Básico +1 SP; sem Energia: a Ult depende de “Newbud”
    desc: "Básico +1 SP; Skill (e a Skill aprimorada Boneclaw, com o Netherwing em campo) não gasta SP — gasta 30% / 40% do HP atual dos aliados. Sem Energia: a Ult vem do Newbud (1 por 1 de HP perdido pelos aliados), que enche por HP (informe HP/DEF dos aliados e o dano de cada golpe inimigo no ⚔) ou por % manual. A Ult invoca o Netherwing (SPD 165, avança 100%, 3 turnos).",
    todo: "Cura (A2 Contained Dark Tide): a cura recebida vira Newbud — ou HP do Netherwing se ele está em campo —, 100% do HP de fato restaurado, teto de 12% do Newbud máx. por aliado até alguém agir; E4 +20%; o Netherwing ao sair cura todos (6% do HP máx. da Castorice + 800, × o Bônus de cura dela). Só no modo HP. Não modelados: Mooncocoon (Netherwing leva 500% do dano), dano e Territory, SPD +40% com HP ≥ 50% (use o buff manual de SPD), o Newbud +30% do E2 e o Newbud 30% da Técnica quando o Netherwing não é invocado. Suposições: a Técnica invoca o Netherwing no início (HP = 50% do Newbud máx.) e gasta 40% do HP atual dos aliados; Boneclaw é Joint Attack (Skill vira AoE + ataque do Netherwing); E2: ao invocar o Netherwing (Ult ou Técnica) a Castorice avança 100% e age antes dele (1 vez por invocação, e depois de agir ela volta ao AV normal, sem ficar em 0) e ganha 2 pilhas de Ardent Will = 2 Breath Scorches sem custo de HP por invocação; o Breath com a pilha não a adianta de novo (nb.ardentAdv: 1 no kit liga esse avanço por pilha, se a sua leitura da wiki for essa)." },
  acheron: { name: "Acheron", path: "Nihility", aliases: ["acheron"],
    B: { sp: 1, tg: "st" }, S: { sp: -1, tg: "blast" }, U: { sp: 0, tg: "aoe" },   // sem Energia: a Ult custa 9 pontos de Slashed Dream (mecânica dream)
    dream: { max: 9, start: 5, knotStart: 5, skill: 1, debuff: 1, turnStart: 0, quad: 3, techStacks: 1, afterUlt: 1, fup: 0, fupBounces: 6, lc: 0 },
    e: { 2: { dream: { turnStart: 1 } } },   // E2: no início do turno +1 ponto
    ex: { dream: { fup: 1 } },               // eidolon especial (EX1): Follow-Up depois do ataque de um aliado em inimigo com Crimson Knot (1 vez por turno dela)
    lcFx: { shore: { dream: { lc: 1 } } },   // Along the Passing Shore: o Básico/Skill/Follow-Up dela aplicam Mirage Fizzle (debuff) → +1 ponto externo
    desc: "Sem Energia: a Ult (Slashed Dream Cries in Red) custa 9 pontos de Slashed Dream e remove todo Crimson Knot. Começa a luta com 5 pontos e 5 Knots (traço Red Oni). Skill −1 SP: +1 ponto. Cada habilidade que aplica debuff dá +1 ponto (1 vez por uso): marque em “Aplica debuff” os ataques de cada aliado (Básico, Skill, Ult, ataque extra, memoespírito), ligue “Time aplica debuff” para Hysilens/Silver Wolf E2 (a Zona do Mortenax Blade entra sozinha) e o cone Along the Passing Shore para o Básico/Skill dela. No máximo 2 pontos por ação: 1 própria (Skill ou Follow-Up) + 1 externa. Pontos acima de 9 viram pilhas de Quadrivalent Ascendance (até 3); a Técnica dá 1 pilha; depois de cada Ult 1 pilha vira 1 ponto. E2: +1 ponto no início do turno (fora do limite). EX1: depois que um aliado ataca um inimigo com Crimson Knot, ela faz um Follow-Up (+1 ponto), 1 vez por turno dela. O Básico dá +1 SP; a Ult não gasta SP.",
    todo: "Suposições a conferir: o cone dá debuff também no Follow-Up (e não na Ult dela); o Knot fica todo no mesmo inimigo (há Knot enquanto algum inimigo o tiver); o Follow-Up do EX1 é um ataque de aliado (dispara o ataque extra do Archer etc.). Não modelados: troca de Knot quando um inimigo morre, dano, “Ult aplica Knot”, a exigência de 2 Nihility do traço The Abyss (só dano)." },
  mortenaxblade: { name: "Mortenax Blade", path: "Nihility", aliases: ["mortenax blade", "mortenaxblade"],
    energy: { max: 160, B: 20, S: 30, U: 5, cap: 240, floor: 0.75 },   // cap: guarda até 80 de Energia acima do máximo (traço Bone, Hardened) · floor: no início da luta e quando a Zona acaba volta a pelo menos 75%
    B: { sp: 1, tg: "st" }, S: { sp: 0, tg: "aoe" }, U: { sp: 0, atk: false },   // Skill não gasta SP (só existe na Zona); a Ult cria a Zona e não ataca
    debuff: { own: "U", team: 0 },   // a Ult (Balefire Bind em todos os inimigos) aplica debuff; na Zona todo ataque de aliado também (a mecânica zone habilita o time)
    zone: { name: "Infinite Fury", spd: 70, cap: 9, regen: 25, bounces: 4, dmg: 0, heal: 0, skillHp: 10, ultHp: 20, revive: 50, e6: 0, delay: 0 },
    e: { 1: { zone: { delay: 15 } }, 2: { zone: { cap: 7 } }, 6: { zone: { e6: 1 } } },   // E1: a Skill extra atrasa a contagem em 15% · E2: Charge máx. 7 · E6: +1 Charge ao gastar HP ou sofrer dano (1 vez por ação)
    desc: "A Ult (160 de Energia, +5; gasta 20% do HP) cria a Zona e uma contagem de SPD 70 na fila de ação; quando ela age, a Zona acaba. Na Zona: o Básico vira o aprimorado (+1 SP, 20 de Energia), a Skill fica liberada (não gasta SP, 30 de Energia, gasta 10% do HP) e a Ult vira Tenax Per Ignem (mesma Energia). Fora da Zona a Skill não pode ser usada; com 1 de HP também não. Charge: +1 por ataque de aliado (Básico, Skill, Follow-Up e Ult, inclusive dele e de memoespíritos) e +1 por golpe sofrido na Zona (você registra os ataques inimigos na linha do tempo, no botão ⚔ da ação do inimigo); ela só acumula com a Zona ativa e NÃO zera quando a Zona acaba. Com 9 de Charge (e HP > 1): +25 de Energia e Skill extra (Follow-Up, +30 de Energia, 10% do HP). A Energia pode passar de 160 (até 240) e o excesso fica para depois; no início da luta e quando a Zona acaba ela volta a pelo menos 75%. Golpe fatal na Zona não derruba: a Zona é dispersa e ele recupera 50% do HP. Inimigos e a Zona dele também fazem a Acheron ganhar ponto (Balefire Bind em todo ataque de aliado). Campos na tela: dano por golpe e cura por ação de aliado, em % do HP máx. E1: a Skill extra atrasa a contagem em 15%. E2: Charge máx. 7. E6: +1 Charge ao gastar HP ou sofrer dano (1 vez por ação).",
    todo: "Confirmado: Tenax Per Ignem custa a mesma Energia; a Charge persiste; os ataques dele contam; cada golpe de ataque inimigo nele dá +1 Charge (registrado na linha do tempo). Suposições: a Skill extra sempre acontece com HP > 1 e cada uso gasta 10% do HP; o dano por golpe que você informa já tem a redução de 50% da Zona; só a cura “por ação de aliado” (sem Incoming Healing +50%). Não modelados: troca de alvo dos inimigos, E2 (Ult de aliado como Follow-Up) e dano." },
};
if (typeof module !== "undefined") module.exports = KITS; else root.HSRKitData = KITS;
})(typeof window !== "undefined" ? window : globalThis);
