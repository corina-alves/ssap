/**
 * Diagramas unifilares dos sistemas produtores (painel interativo), desenhados
 * para o tema escuro do painel. Topologia e pontos de dados copiados dos
 * diagramas oficiais do SSD (images/diagrams/<sistema>.svg): os números são os
 * mesmos data-space-id / data-variable-id de lá.
 *
 * Coordenadas no espaço do viewBox de cada diagrama. Ligações vão sempre da
 * origem para o destino da água (a seta segue esse sentido). `ll` ([lat, lon])
 * é o ponto real do nó (represas: na barragem), da planilha
 * public/acesso/plan/lat_long_sistemas: com mapa de fundo, cada nó vai para o
 * ponto real e os rios seguem a hidrografia (painel_interativo/posicoes-mapa.ts).
 */

import type { RegraOperacao } from './operacao-emae';

/** Variáveis do SSD usadas nos diagramas. */
export const VD = { chuva: 1, vazao: 3, afluente: 4, descarregada: 5, natural: 6, captada: 8, volumePct: 10, volumeHm3: 11, nivel: 12, defluente: 13 } as const;

export type Ancora = 'start' | 'middle' | 'end';
/** Valor do SSD (local:variável) desenhado em (x, y). `semTexto`: só para a água da ligação correr (o número já está no nó). */
/** `compacto` (vazão descarregada): só "mês: …" em cima do valor, sem a palavra "descarregada" (a cor já diz) */
export type Valor = { space: number; v: number; x: number; y: number; ancora?: Ancora; rotulo?: string; semTexto?: boolean; compacto?: boolean };
/** `semMapa`: só no esquema (sem sentido sobre o mapa, como a divisa entre bacias) */
export type Texto = { texto: string; x: number; y: number; ancora?: Ancora; giro?: number; semMapa?: boolean };

export type Ligacao = {
  /** rio/canal natural, túnel ou transferência, adução para ETA */
  tipo: 'rio' | 'tunel' | 'aducao';
  pontos: [number, number][];
  /** onde vão as setas: frações do comprimento (rio: meio; demais: no fim) */
  setas?: number[];
  valor?: Valor;
  rotulo?: Texto;
  /** no mapa ([lat, lon]): ponto real da ponta solta (início ou fim) e pontos por onde a linha passa */
  mapa?: { inicio?: [number, number]; fim?: [number, number]; via?: [number, number][] };
  /**
   * Trecho que pode correr ao contrário (Rio Pinheiros, com bombeamento): com
   * algum destes valores negativo, a água corre do último ponto para o primeiro
   * (e a vazão do trecho conta pelo módulo). Sem dado, fica no sentido dos pontos.
   */
  sentido?: { space: number; v: number }[];
};

/** `municipio`: vai na dica (posto, pluviômetro). */
type Base = { nome: string; x: number; y: number; ll?: [number, number]; municipio?: string };

/**
 * Posto do SIBH: `id` é o station_prefix_id (o que a consulta de medições usa) e
 * `radar` o posto de radar da bacia dele (a chuva dos gráficos ao clicar). O
 * nível (e a vazão, quando o posto mede) vai em (dx, dy); sem eles, no lugar
 * do valor do SSD do nó. `pluvio`: o pluviômetro do SIBH no mesmo local (a
 * chuva do posto no modo Chuva e na dica).
 */
export type PostoSibh = { id: number; radar?: number; pluvio?: number; dx?: number; dy?: number; ancora?: Ancora };

/**
 * Situação de um posto pelas cotas de referência do SIBH (as do Chuva Agora), da
 * menos para a mais grave; o valor `sibh-situacao:<id>` é a posição nesta lista.
 */
export const SITUACOES_POSTO = ['normal', 'atencao', 'alerta', 'emergencia', 'extravasamento'] as const;
export type SituacaoPosto = (typeof SITUACOES_POSTO)[number];

/**
 * Estação telemétrica da ANA (RJ e MG, onde o SIBH não chega): código da
 * estação; vazão (ou nível) em (dx, dy) e a chuva dela ao lado do símbolo.
 */
export type PostoAna = { codigo: string; dx?: number; dy?: number; ancora?: Ancora };

/**
 * Estrutura da EMAE (planilha horária, pelo SAISP): `space` é o código próprio
 * dela (9201 em diante, ESTRUTURAS_EMAE em diagrama-alto-tiete.ts), com a cota
 * em `<space>:12` (m, já no referencial IGG) e a vazão em `<space>:3` (m³/s;
 * negativa = bombeamento). O valor vai em (dx, dy). `cotas`: as cotas a
 * mostrar no modo Nível, cada uma com o lado dela (padrão: só a da própria
 * estrutura); a usina elevatória tem uma de cada lado. `regra`: a situação
 * operacional pela vazão (operacao-emae.ts); `semVazao`: a planilha não traz a
 * vazão dela (Barragem Móvel); `empilhar`: uma cota por linha.
 */
export type EstruturaEmae = {
  space: number;
  dx?: number;
  dy?: number;
  ancora?: Ancora;
  cotas?: { space: number; rotulo: string }[];
  regra?: RegraOperacao;
  semVazao?: boolean;
  empilhar?: boolean;
};

/**
 * Comportas de uma barragem, pelo último evento no SIBH (API v1 /dams, id
 * `barragem`): uma marca por comporta, nos ids que o SIBH usa ("1"…; "F-1"… as
 * de fundo), em (dx, dy) a partir do símbolo. Valor em chaveComporta: 1 aberta,
 * 0 fechada; sem valor = sem informação (nunca fechada por falta de dado).
 */
export type ComportasBarragem = {
  barragem: number;
  superficie: string[];
  fundo?: string[];
  dx?: number;
  dy?: number;
};

/** Chave do valor de uma comporta (1 aberta, 0 fechada; data e hora da manobra). */
export const chaveComporta = (barragem: number, id: string) => `comporta:${barragem}:${id}`;

/** Desenho das comportas (unidades do desenho): célula, vão entre células, separação das de fundo e margem da moldura. */
export const CELULA_COMPORTA = { largura: 22, altura: 9, vao: 2.5, fundo: 7, margem: 3 } as const;

/**
 * Até onde vai a barra das comportas a partir do centro (no rio): as de
 * superfície centradas no rio, as de fundo embaixo delas.
 */
export function extensaoComportas(c: ComportasBarragem) {
  const { largura, altura, vao, fundo, margem } = CELULA_COMPORTA;
  const h = (n: number) => (n ? n * altura + (n - 1) * vao : 0);
  const meia = h(c.superficie.length) / 2;
  const nf = c.fundo?.length ?? 0;
  return { acima: meia + margem, abaixo: meia + (nf ? fundo + h(nf) : 0) + margem, meiaLargura: largura / 2 + margem };
}

export type No =
  | (Base & {
      tipo: 'reservatorio';
      space: number;
      num: number;
      prefixo?: string;
      rotulo?: 'acima' | 'abaixo' | 'direita' | 'esquerda';
      /** sem a chuva ao lado do nome (fonte sem chuva por reservatório, como o ONS) */
      semChuva?: boolean;
      /** barragem à direita (rio correndo da esquerda para a direita) */
      espelhar?: boolean;
      /**
       * afluência e defluência (médias do dia) escritas junto do símbolo, no modo Vazão (o do Sumário Executivo do
       * Rio Paraíba do Sul): onde fica a primeira linha em relação ao símbolo; padrão: embaixo da bacia, sob a variação do dia
       */
      vazoes?: { dx?: number; dy?: number; ancora?: Ancora };
    })
  | (Base & {
      /** `barragem`: barragem com comportas; `elevatoria`: usina elevatória (bombeia nos dois sentidos) */
      tipo: 'posto' | 'eeab' | 'eta' | 'estrutura' | 'uhe' | 'cidade' | 'pluviometro' | 'barragem' | 'elevatoria';
      prefixo?: string;
      valor?: Omit<Valor, 'x' | 'y'> & { dx: number; dy: number };
      /** posição do nome em relação ao símbolo */
      rotulo?: 'acima' | 'abaixo' | 'direita' | 'esquerda';
      sibh?: PostoSibh;
      ana?: PostoAna;
      /** pluviômetro do SIBH: station_prefix_id */
      pluvio?: number;
      emae?: EstruturaEmae;
      comportas?: ComportasBarragem;
      /** giro do símbolo (graus): barragem num rio vertical */
      giro?: number;
    });

/**
 * Posto "Precipitação Radar" do SIBH: a chuva que o radar estima para a bacia,
 * a cada 10 min (o diagrama mostra o acumulado do dia). `id` é o
 * station_prefix_id do SIBH (o que a consulta de medições usa), `prefixo` o
 * código do posto e `ll` a coordenada dele no SIBH. No esquema fica em (x, y),
 * com o texto do lado `rotulo` (padrão: à direita).
 */
export type Radar = { id: number; prefixo: string; nome: string; ll: [number, number]; x: number; y: number; rotulo?: 'acima' | 'abaixo' | 'direita' | 'esquerda' };

export type Diagrama = {
  chave: string;
  titulo: string;
  largura: number;
  altura: number;
  ligacoes: Ligacao[];
  nos: No[];
  /** valores avulsos, fora de ligação e de nó */
  valores?: Valor[];
  textos?: Texto[];
  /** chuva por radar nas bacias do sistema */
  radares?: Radar[];
  notas?: string[];
  /** APIs dos valores e dos gráficos do posto (padrão: as do painel, com os valores do SSD) */
  api?: { valores: string; posto: string };
  /** de onde vêm os valores dos nós e das ligações (dica e legenda; padrão: SSD) */
  fonte?: string;
  /** nota da legenda no lugar da padrão (vazões médias diárias do SSD) */
  nota?: string;
  /** só o esquema, sem mapa de fundo (posições reais ainda não levantadas) */
  semMapa?: boolean;
  /**
   * Sobre o mapa: zoom mínimo e faixa do zoom da vista inicial (padrão: os de um
   * sistema produtor; uma bacia inteira pede bem menos zoom) e a hidrografia
   * (padrão: a dos sistemas, hidrografia-sistemas.json; 'paraiba': hidrografia-paraiba.json);
   * `contorno`: a divisa da bacia, só a linha, no lugar da área do sistema ('paraiba': contorno-bacia-paraiba.json).
   */
  mapa?: { zoom?: { min: number; inicial: [number, number] }; hidrografia?: 'paraiba'; contorno?: 'paraiba' };
  /** botões de zoom e arrastar para mover (diagrama grande demais para a tela) */
  zoom?: boolean;
  /** postos do SIBH coloridos pela situação nas cotas de referência (atenção, alerta, emergência, extravasamento) */
  cotas?: boolean;
  /** volumes dos reservatórios num cartão por represa acima do desenho, que fica com a largura toda (sem a coluna ao lado) */
  volumesAcima?: boolean;
  /**
   * Multiplica o tamanho dos textos (e a distância dos rótulos ao símbolo), sem
   * aumentar símbolos nem linhas: para o desenho muito largo, que a tela reduz
   * muito. Sem ela, 1 (os textos do jeito de sempre).
   */
  escalaTexto?: number;
};

const { vazao, descarregada: desc, natural, captada } = VD;

// ------------------------------------------------------------------ Alto Tietê
const altoTiete: Diagrama = {
  chave: 'alto-tiete',
  titulo: 'Sistema Alto Tietê',
  largura: 1300,
  altura: 780,
  ligacoes: [
    // Rio Tietê: entra em Ponte Nova e segue para oeste
    { tipo: 'rio', pontos: [[1290, 170], [1172, 170]], valor: { space: 26, v: natural, x: 1232, y: 158 }, rotulo: { texto: 'Rio Tietê', x: 1232, y: 192 } },
    { tipo: 'rio', pontos: [[1012, 170], [12, 170]], setas: [0.12, 0.45, 0.8], valor: { space: 26, v: desc, x: 960, y: 158 } },
    // Paraitinga
    { tipo: 'rio', pontos: [[1290, 70], [1172, 70]], valor: { space: 23, v: natural, x: 1232, y: 58 }, rotulo: { texto: 'Rio Paraitinga', x: 1232, y: 92 } },
    { tipo: 'rio', pontos: [[1012, 70], [860, 70], [860, 170]], valor: { space: 23, v: desc, x: 945, y: 58 } },
    // Rio Claro (km 76) → Ponte Nova
    { tipo: 'tunel', mapa: { inicio: [-23.635, -45.9473] }, pontos: [[1290, 240], [1150, 240], [1150, 194]], valor: { space: 308, v: vazao, x: 1232, y: 228 }, rotulo: { texto: 'Rio Claro (km 76)', x: 1232, y: 262 } },
    // Biritiba
    { tipo: 'rio', pontos: [[1290, 335], [1172, 335]], valor: { space: 14, v: natural, x: 1232, y: 323 }, rotulo: { texto: 'Rio Biritiba', x: 1232, y: 357 } },
    { tipo: 'rio', pontos: [[1012, 335], [560, 335], [560, 170]], setas: [0.3, 0.85], valor: { space: 14, v: desc, x: 960, y: 323 } },
    // EEAB Biritiba: Tietê → Dique
    { tipo: 'tunel', pontos: [[660, 170], [660, 222]] },
    { tipo: 'tunel', pontos: [[660, 254], [660, 440], [843, 440]] },
    // Biritiba → Dique, Dique → Jundiaí
    { tipo: 'tunel', pontos: [[1090, 357], [1090, 440], [877, 440]], valor: { space: 42, v: vazao, x: 985, y: 428 }, rotulo: { texto: 'Biritiba → Dique', x: 985, y: 462 } },
    { tipo: 'tunel', pontos: [[860, 457], [860, 512], [702, 512]], valor: { space: 202, v: vazao, x: 790, y: 500 }, rotulo: { texto: 'Dique → Jundiaí', x: 790, y: 534 } },
    // Jundiaí
    { tipo: 'rio', pontos: [[960, 552], [676, 552]], valor: { space: 21, v: natural, x: 890, y: 576 }, rotulo: { texto: 'Rio Jundiaí', x: 890, y: 594 } },
    { tipo: 'rio', pontos: [[540, 530], [300, 530], [300, 170]], setas: [0.3, 0.8], valor: { space: 21, v: desc, x: 425, y: 518 } },
    // Jundiaí → Taiaçupeba
    { tipo: 'tunel', mapa: { via: [[-23.6494, -46.2001]] }, pontos: [[600, 552], [600, 652], [452, 652]], valor: { space: 43, v: vazao, x: 528, y: 640 }, rotulo: { texto: 'Jundiaí → Taiaçupeba', x: 528, y: 674 } },
    // Taiaçupeba
    { tipo: 'rio', mapa: { inicio: [-23.6744, -46.3532] }, pontos: [[960, 690], [426, 690]], setas: [0.35], valor: { space: 32, v: natural, x: 900, y: 678 }, rotulo: { texto: 'Rio Taiaçupeba', x: 900, y: 712 } },
    { tipo: 'rio', pontos: [[290, 670], [130, 670], [130, 170]], setas: [0.25, 0.75], valor: { space: 32, v: desc, x: 215, y: 658 } },
    // EEABs que reforçam o Taiaçupeba
    { tipo: 'tunel', pontos: [[690, 740], [690, 692]] },
    { tipo: 'tunel', pontos: [[830, 740], [830, 692]] },
    // Captação: Taiaçupeba → ETA → RMSP
    { tipo: 'aducao', pontos: [[372, 692], [372, 752], [258, 752]], valor: { space: 56, v: captada, x: 388, y: 726, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[205, 752], [104, 752]] },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Paraitinga', space: 23, ll: [-23.527, -45.9518], num: 1, x: 1092, y: 70 },
    { tipo: 'reservatorio', nome: 'Ponte Nova', space: 26, ll: [-23.5769, -45.9724], num: 2, x: 1092, y: 170 },
    { tipo: 'reservatorio', nome: 'Biritiba', space: 14, ll: [-23.6037, -46.0868], num: 3, x: 1092, y: 335 },
    { tipo: 'reservatorio', nome: 'Jundiaí', space: 21, ll: [-23.6291, -46.2025], num: 4, x: 620, y: 530 },
    { tipo: 'reservatorio', nome: 'Taiaçupeba', space: 32, ll: [-23.57, -46.2786], num: 5, x: 372, y: 670 },
    { tipo: 'posto', prefixo: 'Posto', nome: 'AT-9', ll: [-23.5319, -46.2651], x: 72, y: 170, valor: { space: 69, v: vazao, dx: 0, dy: -60 } },
    { tipo: 'posto', prefixo: 'Captação Mogi', nome: 'SEMAE', x: 400, y: 170, valor: { space: 74, v: vazao, dx: 0, dy: -60 } },
    { tipo: 'posto', prefixo: 'Posto', nome: 'AT-7', ll: [-23.5537, -46.1101], x: 490, y: 170, valor: { space: 68, v: vazao, dx: 0, dy: -60 } },
    { tipo: 'posto', prefixo: 'Posto', nome: 'AT-18', ll: [-23.556, -46.0407], x: 770, y: 170, valor: { space: 73, v: vazao, dx: 0, dy: -60 } },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Biritiba', ll: [-23.5653, -46.0913], x: 660, y: 238, rotulo: 'direita', valor: { space: 200, v: vazao, dx: 22, dy: -22, ancora: 'start' } },
    { tipo: 'estrutura', prefixo: 'Dique', nome: 'Biritiba', ll: [-23.6101, -46.0953], x: 860, y: 440, rotulo: 'acima' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Rio Grande', ll: [-23.7399, -46.4183], x: 690, y: 756, rotulo: 'direita', valor: { space: 38, v: vazao, dx: 22, dy: -22, ancora: 'start' } },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Guaió', ll: [-23.5768, -46.3549], x: 830, y: 756, rotulo: 'direita', valor: { space: 201, v: vazao, dx: 22, dy: -22, ancora: 'start' } },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Taiaçupeba', x: 232, y: 752, rotulo: 'acima' },
    { tipo: 'cidade', nome: 'RMSP', x: 78, y: 752, rotulo: 'acima' },
  ],
  radares: [
    { id: 35844, prefixo: '1000925', nome: 'Bacia do Paraitinga', ll: [-23.519, -45.8983], x: 892, y: 28 },
    { id: 35845, prefixo: '1000923', nome: 'Bacia de Ponte Nova', ll: [-23.5731, -45.926], x: 892, y: 212 },
    { id: 35842, prefixo: '1000927', nome: 'Bacia Biritiba-Mirim', ll: [-23.6187, -46.0893], x: 1132, y: 398 },
    { id: 35843, prefixo: '1000930', nome: 'Bacia Biritiba-Mirim Jusante', ll: [-23.5831, -46.0896], x: 702, y: 298 },
    { id: 35841, prefixo: '1000931', nome: 'Bacia do Jundiaí', ll: [-23.6374, -46.1737], x: 682, y: 622 },
    { id: 35840, prefixo: '1000933', nome: 'Bacia Taiaçupeba', ll: [-23.5938, -46.2526], x: 522, y: 727 },
  ],
  textos: [{ texto: 'Rio Tietê', x: 205, y: 192 }],
  notas: ['SEMAE: captação para Mogi das Cruzes.'],
};

// ------------------------------------------------------------------ Cantareira
const cantareira: Diagrama = {
  chave: 'cantareira',
  titulo: 'Sistema Cantareira',
  largura: 1300,
  altura: 820,
  ligacoes: [
    // Jaguari/Jacareí (Rio Jaguari e Rio Jacareí)
    { tipo: 'rio', pontos: [[1290, 80], [1062, 80]], setas: [0.3], valor: { space: 20, v: natural, x: 1095, y: 68 } },
    { tipo: 'rio', pontos: [[1290, 135], [1120, 135], [1120, 80]], setas: [0.4] },
    { tipo: 'rio', pontos: [[902, 80], [12, 80]], setas: [0.1, 0.45, 0.8], valor: { space: 20, v: desc, x: 845, y: 68 } },
    // Rio Jacareí a jusante da barragem do Jacareí (longe da do Jaguari, que é o ponto da represa): deságua no Jaguari
    { tipo: 'rio', mapa: { inicio: [-22.9548, -46.4451] }, pontos: [[950, 100], [950, 165], [835, 165], [835, 80]], setas: [0.55] },
    // Cachoeira
    { tipo: 'rio', pontos: [[1290, 280], [1062, 280]], valor: { space: 15, v: natural, x: 1220, y: 268 }, rotulo: { texto: 'Rio Cachoeira', x: 1220, y: 302 } },
    { tipo: 'rio', pontos: [[902, 280], [720, 280], [720, 430]], setas: [0.62], valor: { space: 15, v: desc, x: 732, y: 360, ancora: 'start' } },
    // Atibainha → Rio Atibaia
    { tipo: 'rio', pontos: [[1290, 430], [1062, 430]], valor: { space: 12, v: natural, x: 1220, y: 418 }, rotulo: { texto: 'Rio Atibainha', x: 1220, y: 452 } },
    { tipo: 'rio', pontos: [[902, 430], [12, 430]], setas: [0.08, 0.5, 0.85], valor: { space: 12, v: desc, x: 652, y: 418 } },
    // Túneis 7, 6 e 5
    { tipo: 'tunel', mapa: { via: [[-22.95456, -46.4438], [-22.9725, -46.3297]] }, pontos: [[1034, 100], [1060, 260]], valor: { space: 47, v: vazao, x: 1058, y: 160, ancora: 'start' }, rotulo: { texto: 'Túnel 7', x: 1058, y: 182, ancora: 'start' } },
    { tipo: 'tunel', mapa: { via: [[-23.1083, -46.2872]] }, pontos: [[1034, 300], [1060, 410]], valor: { space: 46, v: vazao, x: 1058, y: 335, ancora: 'start' }, rotulo: { texto: 'Túnel 6', x: 1058, y: 357, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[960, 452], [960, 520], [740, 520], [740, 610]], valor: { space: 45, v: vazao, x: 850, y: 508 }, rotulo: { texto: 'Túnel 5', x: 850, y: 542 } },
    // Paiva Castro (Rio Juqueri)
    { tipo: 'rio', pontos: [[1040, 630], [740, 630]], valor: { space: 22, v: natural, x: 960, y: 618 }, rotulo: { texto: 'Rio Juqueri', x: 960, y: 652 } },
    { tipo: 'rio', pontos: [[580, 630], [12, 630]], setas: [0.3, 0.8], valor: { space: 22, v: desc, x: 520, y: 618 } },
    // Paiva Castro → EEAB Santa Inês → Águas Claras → ETA Guaraú
    { tipo: 'tunel', pontos: [[660, 652], [660, 712]] },
    { tipo: 'tunel', pontos: [[644, 740], [500, 740]], valor: { space: 40, v: vazao, x: 572, y: 728 } },
    { tipo: 'rio', pontos: [[900, 790], [452, 790], [452, 762]], setas: [0.4], valor: { space: 11, v: natural, x: 800, y: 778 }, rotulo: { texto: 'Rib. Santa Inês', x: 800, y: 810 } },
    { tipo: 'aducao', pontos: [[342, 740], [162, 740]], valor: { space: 52, v: captada, x: 252, y: 710, rotulo: 'Captação' } },
    // Paraíba do Sul: UHE Jaguari → Atibainha (sem retorno: de Atibainha para o Jaguari a água não volta)
    { tipo: 'rio', pontos: [[1290, 730], [1202, 730]], rotulo: { texto: 'Rio Jaguari (PS)', x: 1250, y: 752 } },
    { tipo: 'tunel', mapa: { via: [[-23.2336, -46.1807]] }, pontos: [[1122, 660], [1122, 520], [1022, 452]], valor: { space: 44, v: vazao, x: 1134, y: 590, ancora: 'start', rotulo: 'PS → Atibainha' } },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Jaguari/Jacareí', space: 20, ll: [-22.9223, -46.4223], num: 1, x: 982, y: 80 },
    { tipo: 'reservatorio', nome: 'Cachoeira', space: 15, ll: [-23.0508, -46.3192], num: 2, x: 982, y: 280 },
    { tipo: 'reservatorio', nome: 'Atibainha', space: 12, ll: [-23.17391, -46.3927], num: 3, x: 982, y: 430 },
    { tipo: 'reservatorio', nome: 'Paiva Castro', space: 22, ll: [-23.329, -46.6784], num: 4, x: 660, y: 630 },
    { tipo: 'reservatorio', nome: 'Águas Claras', space: 11, ll: [-23.3979, -46.6586], num: 5, x: 420, y: 740, rotulo: 'acima' },
    { tipo: 'reservatorio', nome: 'UHE Jaguari', prefixo: 'Paraíba do Sul', space: 34, ll: [-23.213, -46.0791], num: 6, x: 1122, y: 730, rotulo: 'abaixo' },
    { tipo: 'posto', prefixo: 'Posto', nome: 'F-25BT', ll: [-22.8668, -46.3588], x: 1255, y: 80, valor: { space: 61, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo' },
    // postos de controle da Resolução ANA/DAEE 925/2017 (art. 5º, § 1º): vazão do SSD e, ao clicar, os gráficos do SIBH
    { tipo: 'posto', prefixo: '3D-009', nome: 'Buenópolis', ll: [-22.8497, -46.7783], x: 650, y: 80, valor: { space: 58, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo', sibh: { id: 29592, radar: 35838 } },
    { tipo: 'posto', prefixo: '3E-063', nome: 'Atibaia', ll: [-23.1061, -46.5566], x: 470, y: 430, valor: { space: 60, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo', sibh: { id: 30863, radar: 35808 } },
    { tipo: 'posto', prefixo: '3D-007', nome: 'Captação Valinhos', ll: [-22.9287, -46.9395], x: 200, y: 430, valor: { space: 59, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo', sibh: { id: 30846, radar: 35839 } },
    // postos do SIBH: canais de jusante das barragens (só nível) e postos nos rios
    { tipo: 'posto', prefixo: '3D-016', nome: 'Extrema', ll: [-22.8712, -46.3631], x: 1172, y: 80, rotulo: 'abaixo', sibh: { id: 805, radar: 35834, dx: 0, dy: -28 } },
    { tipo: 'posto', prefixo: '1000719', nome: 'Canal Jaguari', ll: [-22.9228, -46.4249], x: 885, y: 80, rotulo: 'abaixo', sibh: { id: 24, radar: 35834, dx: -40, dy: -50 } },
    { tipo: 'posto', prefixo: '1001720', nome: 'Canal Jacareí', ll: [-22.9529, -46.4472], x: 895, y: 165, rotulo: 'abaixo', sibh: { id: 23, radar: 35834, dx: 0, dy: -22 } },
    { tipo: 'posto', prefixo: '3D-015', nome: 'Guaripocaba', ll: [-22.9067, -46.4769], x: 760, y: 80, rotulo: 'abaixo', sibh: { id: 15314, radar: 35809, dx: 0, dy: -50 } },
    { tipo: 'posto', prefixo: '1000718', nome: 'Canal Cachoeira', ll: [-23.0525, -46.3205], x: 885, y: 280, rotulo: 'abaixo', sibh: { id: 22, radar: 35833, dx: -12, dy: -18 } },
    { tipo: 'posto', prefixo: '3E-145', nome: 'Piracaia', ll: [-23.05, -46.3589], x: 770, y: 280, rotulo: 'abaixo', sibh: { id: 832, radar: 35833, dx: 0, dy: -40 } },
    { tipo: 'posto', prefixo: '1000721', nome: 'Canal Atibainha', ll: [-23.1739, -46.3927], x: 885, y: 430, rotulo: 'abaixo', sibh: { id: 20, radar: 35832, dx: -12, dy: -18 } },
    { tipo: 'posto', prefixo: '3E-089', nome: 'Mascate', ll: [-23.1678, -46.4156], x: 780, y: 430, rotulo: 'abaixo', sibh: { id: 29652, radar: 35832, dx: 0, dy: -40 } },
    { tipo: 'posto', prefixo: '3D-006', nome: 'Itatiba', ll: [-22.9831, -46.8297], x: 335, y: 430, rotulo: 'abaixo', sibh: { id: 29591, radar: 35839, dx: 0, dy: -50 } },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Santa Inês', ll: [-23.36962, -46.6688], x: 660, y: 740, rotulo: 'direita' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Guaraú', ll: [-23.4358, -46.6479], x: 136, y: 740, rotulo: 'abaixo' },
  ],
  radares: [
    { id: 35834, prefixo: '1000909', nome: 'Bacia Jaguari/Jacareí', ll: [-22.9632, -46.4253], x: 1142, y: 205 },
    { id: 35833, prefixo: '1000910', nome: 'Bacia do Cachoeira', ll: [-23.0419, -46.312], x: 1162, y: 372 },
    { id: 35832, prefixo: '1000911', nome: 'Bacia do Atibainha', ll: [-23.1765, -46.3898], x: 1162, y: 497 },
    { id: 35831, prefixo: '1000912', nome: 'Bacia Paiva Castro', ll: [-23.332, -46.6468], x: 862, y: 692 },
    { id: 35809, prefixo: '1002723', nome: 'Bacia Jaguari', ll: [-22.9408, -46.4653], x: 712, y: 182 },
    { id: 35837, prefixo: '1000972', nome: 'Bacia Jaguari – CESP', ll: [-22.8657, -46.7547], x: 552, y: 150 },
    { id: 35838, prefixo: '1000970', nome: 'Bacia Buenópolis', ll: [-22.8403, -46.7927], x: 422, y: 124 },
    { id: 35808, prefixo: '1000971', nome: 'Bacia Atibaia', ll: [-23.0823, -46.5259], x: 522, y: 468 },
    { id: 35839, prefixo: '1000969', nome: 'Bacia Valinhos', ll: [-22.9167, -46.9466], x: 292, y: 505 },
  ],
  textos: [
    { texto: 'Rio Jaguari → Rio Piracicaba', x: 20, y: 102, ancora: 'start' },
    { texto: 'Rio Jacareí', x: 1220, y: 157 },
    { texto: 'Rio Atibaia → Rio Piracicaba', x: 20, y: 412, ancora: 'start' },
    { texto: 'Bacia do Piracicaba ↑   Bacia do Alto Tietê ↓', x: 20, y: 545, ancora: 'start', semMapa: true },
  ],
  notas: ['UHE Jaguari fica na bacia do Paraíba do Sul e não entra no Sistema Equivalente.'],
};

// ------------------------------------------------------------------ Guarapiranga
const guarapiranga: Diagrama = {
  chave: 'guarapiranga',
  titulo: 'Sistema Guarapiranga',
  largura: 1300,
  altura: 560,
  ligacoes: [
    { tipo: 'rio', pontos: [[1290, 300], [722, 300]], setas: [0.15, 0.6], valor: { space: 19, v: natural, x: 1210, y: 288 }, rotulo: { texto: 'Rio Embu-Guaçu', x: 1210, y: 322 } },
    { tipo: 'rio', pontos: [[562, 300], [12, 300]], setas: [0.3, 0.75], valor: { space: 19, v: desc, x: 480, y: 288 }, rotulo: { texto: 'Rio Guarapiranga → Rio Pinheiros', x: 20, y: 322, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[880, 470], [880, 302]], valor: { space: 63, v: vazao, x: 896, y: 400, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[1060, 470], [1060, 302]], valor: { space: 62, v: vazao, x: 1076, y: 400, ancora: 'start' } },
    { tipo: 'aducao', pontos: [[642, 278], [642, 130], [462, 130]], valor: { space: 48, v: captada, x: 658, y: 200, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[410, 130], [270, 130]] },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Guarapiranga', space: 19, ll: [-23.6714, -46.7273], num: 1, x: 642, y: 300, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Taquacetuba ¹', ll: [-23.8409, -46.658], x: 880, y: 486, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Capivari ²', ll: [-23.9129, -46.7266], x: 1060, y: 486, rotulo: 'abaixo' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Alto da Boa Vista', x: 436, y: 130, rotulo: 'acima' },
    { tipo: 'cidade', nome: 'RMSP', x: 244, y: 130, rotulo: 'acima' },
  ],
  radares: [
    { id: 35827, prefixo: '1000914', nome: 'Bacia do Guarapiranga', ll: [-23.7325, -46.7429], x: 742, y: 252 },
    { id: 35825, prefixo: '1000915', nome: 'Bacia do Taquacetuba', ll: [-23.8337, -46.6], x: 858, y: 432, rotulo: 'esquerda' },
    { id: 35826, prefixo: '1000913', nome: 'Bacia do Capivari', ll: [-23.9304, -46.7132], x: 1092, y: 432 },
  ],
  notas: ['¹ Reversão do Res. Billings (braço do Taquacetuba).', '² Rio Capivari, vertente litorânea (bacia do Itanhaém).'],
};

// ------------------------------------------------------------------ Cotia
const cotia: Diagrama = {
  chave: 'cotia',
  titulo: 'Sistema Cotia',
  largura: 1300,
  altura: 560,
  ligacoes: [
    { tipo: 'rio', pontos: [[12, 380], [168, 380]], valor: { space: 25, v: natural, x: 90, y: 368 }, rotulo: { texto: 'Rio Cotia', x: 90, y: 402 } },
    { tipo: 'rio', pontos: [[328, 380], [440, 380], [440, 300], [578, 300]], setas: [0.6], valor: { space: 25, v: desc, x: 375, y: 368 } },
    { tipo: 'rio', pontos: [[738, 300], [860, 300], [860, 220], [1008, 220]], setas: [0.6], valor: { space: 27, v: desc, x: 795, y: 288 } },
    { tipo: 'rio', pontos: [[1168, 220], [1290, 220]], valor: { space: 30, v: desc, x: 1225, y: 208 }, rotulo: { texto: 'Rio Cotia → Rio Tietê', x: 1225, y: 242 } },
    { tipo: 'aducao', pontos: [[658, 278], [658, 120]], valor: { space: 49, v: captada, x: 674, y: 200, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[1088, 242], [1088, 410]], valor: { space: 50, v: captada, x: 1104, y: 330, ancora: 'start', rotulo: 'Captação' } },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Pedro Beicht', space: 25, ll: [-23.7155, -46.9583], num: 1, x: 248, y: 380, rotulo: 'abaixo' },
    { tipo: 'reservatorio', nome: 'Cachoeira da Graça', space: 27, ll: [-23.6544, -46.9644], num: 2, x: 658, y: 300, rotulo: 'abaixo' },
    { tipo: 'reservatorio', nome: 'Isolina', ll: [-23.5793, -46.8856], space: 30, num: 3, x: 1088, y: 220 },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Alto Cotia', ll: [-23.6488, -46.9609], x: 658, y: 100, rotulo: 'acima' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Baixo Cotia', ll: [-23.5378, -46.8627], x: 1088, y: 430, rotulo: 'abaixo' },
  ],
  radares: [
    { id: 35835, prefixo: '1000916', nome: 'Bacia do Alto Cotia', ll: [-23.6184, -46.878], x: 472, y: 232 },
    { id: 35836, prefixo: '1000917', nome: 'Bacia do Baixo Cotia', ll: [-23.5319, -46.8704], x: 872, y: 158 },
  ],
  // vazão natural da Graça e da Isolina, no trecho que chega a cada uma
  valores: [
    { space: 27, v: natural, x: 512, y: 288 },
    { space: 30, v: natural, x: 938, y: 208 },
  ],
};

// ------------------------------------------------------------------ Rio Grande
const rioGrande: Diagrama = {
  chave: 'rio-grande',
  titulo: 'Sistema Rio Grande',
  largura: 1300,
  altura: 640,
  ligacoes: [
    { tipo: 'rio', mapa: { inicio: [-23.741, -46.3907] }, pontos: [[1290, 420], [642, 420]], setas: [0.2, 0.75], valor: { space: 31, v: natural, x: 1210, y: 408 }, rotulo: { texto: 'Rio Grande', x: 1210, y: 442 } },
    { tipo: 'rio', pontos: [[482, 420], [12, 420]], setas: [0.6], valor: { space: 31, v: desc, x: 200, y: 408 }, rotulo: { texto: 'Res. Billings', x: 60, y: 442 } },
    { tipo: 'rio', pontos: [[1290, 200], [1102, 200]], valor: { space: 28, v: natural, x: 1210, y: 188 }, rotulo: { texto: 'Rib. da Estiva', x: 1210, y: 222 } },
    { tipo: 'rio', pontos: [[942, 200], [800, 200], [800, 420]], setas: [0.35], valor: { space: 28, v: desc, x: 870, y: 188 } },
    { tipo: 'aducao', pontos: [[1022, 178], [1022, 80]], valor: { space: 53, v: captada, x: 1038, y: 130, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[562, 398], [562, 230]], valor: { space: 54, v: captada, x: 578, y: 320, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'tunel', pontos: [[300, 560], [300, 482], [530, 482], [530, 442]], valor: { space: 39, v: vazao, x: 415, y: 470 } },
    { tipo: 'tunel', pontos: [[610, 442], [610, 560], [690, 560]] },
    { tipo: 'tunel', mapa: { fim: [-23.6744, -46.3532] }, pontos: [[724, 560], [960, 560]], valor: { space: 38, v: vazao, x: 842, y: 548 }, rotulo: { texto: 'Transposição para Taiaçupeba (Alto Tietê)', x: 970, y: 564, ancora: 'start' } },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Rio Grande', space: 31, ll: [-23.7692, -46.5331], num: 1, x: 562, y: 420, rotulo: 'esquerda' },
    { tipo: 'reservatorio', nome: 'Ribeirão da Estiva', ll: [-23.7375, -46.3811], space: 28, num: 2, x: 1022, y: 200, rotulo: 'abaixo' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Rio Grande', ll: [-23.7424, -46.4179], x: 562, y: 210, rotulo: 'acima' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Ribeirão da Estiva', ll: [-23.7381, -46.3809], x: 1022, y: 60, rotulo: 'direita' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Rio Pequeno ¹', ll: [-23.7846, -46.4777], x: 300, y: 576, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Rio Grande', ll: [-23.7399, -46.4183], x: 707, y: 560, rotulo: 'abaixo' },
  ],
  radares: [{ id: 35824, prefixo: '1000918', nome: 'Bacia do Rio Grande', ll: [-23.7131, -46.3933], x: 882, y: 372 }],
  notas: ['¹ Reversão do braço do Rio Pequeno (Billings) para o Res. Rio Grande.'],
};

// ------------------------------------------------------------------ Rio Claro
const rioClaro: Diagrama = {
  chave: 'rio-claro',
  titulo: 'Sistema Rio Claro',
  largura: 1300,
  altura: 700,
  ligacoes: [
    { tipo: 'rio', pontos: [[1290, 170], [12, 170]], setas: [0.06, 0.35, 0.62, 0.9], rotulo: { texto: 'Rio Claro', x: 1250, y: 192 } },
    { tipo: 'rio', pontos: [[1130, 690], [1130, 532]], setas: [0.5], valor: { space: 29, v: natural, x: 1146, y: 620, ancora: 'start' }, rotulo: { texto: 'Ribeirão do Carmo', x: 1146, y: 642, ancora: 'start' } },
    { tipo: 'rio', pontos: [[1130, 488], [1130, 172]], setas: [0.3], valor: { space: 29, v: desc, x: 1146, y: 300, ancora: 'start' } },
    { tipo: 'aducao', pontos: [[400, 186], [400, 322]], valor: { space: 35, v: vazao, x: 416, y: 260, ancora: 'start', rotulo: 'Captação Km 76' } },
    { tipo: 'aducao', pontos: [[760, 186], [760, 340], [428, 340]], valor: { space: 36, v: vazao, x: 600, y: 312, rotulo: 'Captação Poço Preto' } },
    { tipo: 'rio', pontos: [[900, 300], [900, 690]], setas: [0.2, 0.8], rotulo: { texto: 'Rio Guaratuba', x: 916, y: 690, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[884, 560], [620, 560], [620, 172]], valor: { space: 37, v: vazao, x: 752, y: 548 } },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Ribeirão do Campo', space: 29, ll: [-23.6381, -45.8346], num: 1, x: 1130, y: 510, rotulo: 'esquerda' },
    { tipo: 'posto', prefixo: 'Posto', nome: 'Km 76 (jusante)', x: 250, y: 170, valor: { space: 308, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo' },
    { tipo: 'posto', prefixo: 'Captação', nome: 'Km 76', ll: [-23.635, -45.9473], x: 400, y: 170, rotulo: 'acima' },
    { tipo: 'posto', prefixo: 'Captação', nome: 'Poço Preto', ll: [-23.6477, -45.8715], x: 760, y: 170, rotulo: 'acima' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Casa Grande', ll: [-23.6436, -45.9469], x: 400, y: 340, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Guaratuba ¹', ll: [-23.6678, -45.897], x: 900, y: 560, rotulo: 'direita' },
  ],
  radares: [
    { id: 35823, prefixo: '1000919', nome: 'Bacia do Ribeirão do Campo', ll: [-23.5666, -45.8657], x: 1052, y: 444, rotulo: 'esquerda' },
    { id: 35828, prefixo: '1000922', nome: 'Bacia do Rio Claro', ll: [-23.6395, -45.8605], x: 1132, y: 128 },
    { id: 35830, prefixo: '1000920', nome: 'Bacia do Rio Claro – Poço Preto', ll: [-23.637, -45.8699], x: 792, y: 222 },
    { id: 35829, prefixo: '1000921', nome: 'Bacia do Guaratuba', ll: [-23.6621, -45.9052], x: 932, y: 372 },
  ],
  textos: [{ texto: 'Res. Ponte Nova (Alto Tietê) ²', x: 20, y: 192, ancora: 'start' }],
  notas: ['¹ Vertente marítima.', '² O Rio Claro segue para o Sistema Produtor Alto Tietê.'],
};

// ------------------------------------------------------------------ São Lourenço
const saoLourenco: Diagrama = {
  chave: 'sao-lourenco',
  titulo: 'Sistema São Lourenço',
  largura: 1300,
  altura: 640,
  ligacoes: [
    { tipo: 'rio', pontos: [[1290, 420], [842, 420]], setas: [0.15, 0.7], valor: { space: 16, v: natural, x: 935, y: 408 }, rotulo: { texto: 'Rio Juquiá', x: 1240, y: 442 } },
    { tipo: 'rio', pontos: [[682, 420], [12, 420]], setas: [0.2, 0.5, 0.85], valor: { space: 16, v: desc, x: 610, y: 408, rotulo: 'D1' } },
    { tipo: 'rio', pontos: [[480, 40], [480, 420]], setas: [0.15, 0.75], rotulo: { texto: 'Rio Bonito', x: 496, y: 60, ancora: 'start' } },
    // UHE França (vazão turbinada) devolve ao rio
    { tipo: 'tunel', pontos: [[700, 442], [700, 580], [614, 580]], valor: { space: 64, v: vazao, x: 716, y: 520, ancora: 'start', rotulo: 'D2 · turbinada' } },
    { tipo: 'tunel', pontos: [[574, 580], [400, 580], [400, 422]] },
    // Captação: EEAB → ETA Vargem Grande
    { tipo: 'aducao', pontos: [[762, 398], [762, 300]] },
    { tipo: 'aducao', pontos: [[762, 270], [762, 150]], valor: { space: 55, v: captada, x: 778, y: 210, ancora: 'start', rotulo: 'Captação' } },
  ],
  nos: [
    { tipo: 'reservatorio', nome: 'Cachoeira do França', space: 16, ll: [-23.9246, -47.1576], num: 1, x: 762, y: 420, rotulo: 'abaixo' },
    { tipo: 'posto', prefixo: 'Posto', nome: 'Rio Juquiá', ll: [-23.9415, -47.1008], x: 1100, y: 420, valor: { space: 65, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo' },
    { tipo: 'posto', prefixo: 'Posto', nome: 'Rio Bonito', x: 480, y: 220, valor: { space: 66, v: vazao, dx: -18, dy: 4, ancora: 'end' }, rotulo: 'direita' },
    { tipo: 'posto', prefixo: 'Posto', nome: 'UHE França Jusante', x: 220, y: 420, valor: { space: 67, v: vazao, dx: 0, dy: -50 }, rotulo: 'abaixo' },
    { tipo: 'uhe', prefixo: 'UHE', nome: 'França', x: 594, y: 580, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'São Lourenço', x: 762, y: 285, rotulo: 'direita' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Vargem Grande', x: 762, y: 130, rotulo: 'acima' },
  ],
  radares: [{ id: 35846, prefixo: '1002721', nome: 'Sistema São Lourenço', ll: [-23.9345, -47.0912], x: 902, y: 342 }],
  notas: ['Defluente total = D1 (descarregada) + D2 (turbinada na UHE França).'],
};

export const DIAGRAMAS_UNIFILARES: Record<string, Diagrama> = {
  cantareira,
  'alto-tiete': altoTiete,
  guarapiranga,
  cotia,
  'rio-grande': rioGrande,
  'rio-claro': rioClaro,
  'sao-lourenco': saoLourenco,
};

/** Postos de radar (station_prefix_id do SIBH) de todos os diagramas: os únicos que a API consulta. */
export const IDS_RADAR: ReadonlySet<number> = new Set(Object.values(DIAGRAMAS_UNIFILARES).flatMap((d) => (d.radares ?? []).map((r) => r.id)));

/** Nó de uma estação telemétrica da ANA. */
export type NoAna = Exclude<No, { tipo: 'reservatorio' }> & { tipo: 'posto'; ana: PostoAna };
export const ehPostoAna = (n: No): n is NoAna => n.tipo === 'posto' && !!n.ana;
/** Nó de um pluviômetro do SIBH. */
export type NoPluviometro = Exclude<No, { tipo: 'reservatorio' }> & { tipo: 'pluviometro'; pluvio: number };
export const ehPluviometro = (n: No): n is NoPluviometro => n.tipo === 'pluviometro' && typeof n.pluvio === 'number';

/** Nó de um posto do SIBH. */
export type NoSibh = Exclude<No, { tipo: 'reservatorio' }> & { tipo: 'posto'; sibh: PostoSibh };

/** Pluviômetros do SIBH de um diagrama: os nós de pluviômetro e os do mesmo local dos postos (`sibh.pluvio`), sem repetir. */
export const pluviometrosDe = (d: Diagrama): number[] => [
  ...new Set([...d.nos.filter(ehPluviometro).map((n) => n.pluvio), ...d.nos.filter(ehPostoSibh).flatMap((n) => (n.sibh.pluvio ? [n.sibh.pluvio] : []))]),
];
export const ehPostoSibh = (n: No): n is NoSibh => n.tipo === 'posto' && !!n.sibh;

/** Postos do SIBH de todos os diagramas, por station_prefix_id (os únicos que a API consulta), com o radar da bacia. */
export const POSTOS_SIBH: ReadonlyMap<number, { no: NoSibh; radar: Radar | undefined }> = postosSibhDe(Object.values(DIAGRAMAS_UNIFILARES));

/** Postos do SIBH de uma lista de diagramas, por station_prefix_id, com o radar da bacia (quando há). */
export function postosSibhDe(diagramas: Diagrama[]): Map<number, { no: NoSibh; radar: Radar | undefined }> {
  return new Map(diagramas.flatMap((d) => d.nos.filter(ehPostoSibh).map((n) => [n.sibh.id, { no: n, radar: d.radares?.find((r) => r.id === n.sibh.radar) }] as const)));
}

/** Pares local:variável que um diagrama precisa (valores das ligações, dos nós e dos reservatórios). */
export function paresDoDiagrama(d: Diagrama): string[] {
  const pares = new Set<string>();
  for (const l of d.ligacoes) if (l.valor) pares.add(`${l.valor.space}:${l.valor.v}`);
  for (const v of d.valores ?? []) pares.add(`${v.space}:${v.v}`);
  for (const n of d.nos) {
    if (n.tipo === 'reservatorio') for (const v of [VD.volumePct, VD.volumeHm3, VD.nivel, VD.chuva]) pares.add(`${n.space}:${v}`);
    else if (n.valor) pares.add(`${n.valor.space}:${n.valor.v}`);
  }
  return [...pares];
}
