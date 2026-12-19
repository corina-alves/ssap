import { VD, type Diagrama } from './diagramas-unifilares';
import { BARRAGEM_MOVEL, BARRAGEM_PENHA } from './sumario-automatico-tp';

/**
 * Diagrama unifilar da Bacia do Alto Tietê (painel interativo, aba Diagramas
 * Hidrológicos): o Sistema Produtor Alto Tietê e o Tietê–Pinheiros num desenho
 * só, com o Rio Tietê correndo da direita (Ponte Nova, Salesópolis) para a
 * esquerda (Pirapora, Rasgão e Porto Góes).
 *
 * Fontes:
 *   - represas do Alto Tietê, Rio Grande e Guarapiranga, túneis, elevatórias e
 *     captações da Sabesp: SSD (os mesmos locais dos diagramas dos sistemas);
 *   - postos fluviométricos e pluviômetros: SIBH (nível, situação pelas cotas
 *     de referência e variação na última hora);
 *   - Billings e estruturas do Tietê–Pinheiros (Retiro, Traição, Pedreira,
 *     Barragem Móvel, Edgard de Souza, Pirapora, Rasgão, Porto Góes, Henry
 *     Borden): planilha horária da EMAE lida no SAISP, a mesma do Sumário
 *     Executivo automático.
 *
 * Só ligações que existem (conferidas no diagrama do SSD, no diagrama oficial
 * Tietê/Pinheiros do SIBH e na hidrografia): a ordem das confluências no Tietê
 * (Paraitinga, Biritiba, Jundiaí, Taiaçupeba) é a da hidrografia da BC250. A
 * EEAB Rio Grande tira água do Res. Rio Grande, que recebe da Billings pela
 * EEAB Rio Pequeno e devolve pela descarga: não há ligação direta
 * Billings → Taiaçupeba. Taquacetuba e Capivari reforçam o Guarapiranga pelo
 * Rio Embu-Guaçu, como no diagrama do Sistema Guarapiranga.
 *
 * O Rio Pinheiros corre para o Tietê ou, com bombeamento, para a Billings: o
 * sentido de cada trecho segue o sinal da vazão da EMAE (`sentido`).
 *
 * Arrumação: nome e valor de cada ponto do Tietê ficam do mesmo lado da linha,
 * alternando acima e abaixo; no Pinheiros, nome à esquerda e valor à direita
 * (em Retiro e Pedreira, tudo à direita). Os textos saem 1,7 vez maiores
 * (escalaTexto), e as distâncias dos rótulos ao símbolo também: as posições
 * abaixo já contam com isso. Penha e Móvel: a barra das comportas no rio, como
 * no diagrama do SIBH.
 */

const { natural, descarregada: desc, vazao, captada } = VD;

/**
 * Estruturas da EMAE no diagrama: código próprio (`space`, 9201 em diante, para
 * não confundir com os locais do SSD nem com os do ONS do Paraíba do Sul) → nome
 * na planilha da EMAE (MAPA_PLANILHA em sumario-automatico-tp.ts). Valores:
 * `<space>:12` cota (m, IGG), `<space>:3` vazão (m³/s; negativa = bombeamento)
 * e, na Billings, `<space>:10` volume útil (%). Pinheiros Inferior e Superior
 * são os dois lados da Usina de Traição (a mesma vazão na planilha).
 */
export const ESTRUTURAS_EMAE: readonly { space: number; nome: string }[] = [
  { space: 9201, nome: 'Billings' },
  { space: 9202, nome: 'Estrutura de Retiro' },
  { space: 9203, nome: 'Pinheiros Inferior' },
  { space: 9204, nome: 'Pinheiros Superior' },
  { space: 9205, nome: 'Pedreira' },
  { space: 9206, nome: 'Edgard de Souza' },
  { space: 9207, nome: 'Pirapora' },
  { space: 9208, nome: 'Rasgão' },
  { space: 9209, nome: 'Porto Goés' },
  { space: 9210, nome: 'Barragem Móvel' },
];

const emae = (nome: string) => {
  const e = ESTRUTURAS_EMAE.find((x) => x.nome === nome);
  if (!e) throw new Error(`Estrutura da EMAE fora da lista: ${nome}`);
  return e.space;
};
const BILLINGS = emae('Billings');
const RETIRO = emae('Estrutura de Retiro');
const TRAICAO = emae('Pinheiros Inferior');
const TRAICAO_CPS = emae('Pinheiros Superior');
const PEDREIRA = emae('Pedreira');

/** Rio Tietê no esquema. */
const Y = 380;
/** Rio Pinheiros no esquema. */
const XP = 1035;
/** Coluna das represas Paraitinga, Ponte Nova e Biritiba. */
const R = 3540;
/** Billings (e o que sai dela) e a linha dos túneis de baixo. */
const YB = 1390;
const YT = 1560;

// Pontos no Tietê: nome e valor do mesmo lado, acima (A) ou abaixo (B) da linha
const postoA = { rotulo: 'acima' as const, dy: -56 };
const postoB = { rotulo: 'abaixo' as const, dy: 66 };
// estruturas da EMAE no Tietê (símbolo maior; sem situação operacional)
const emaeA = { dy: -62 };
const emaeB = { dy: 72 };
// no Pinheiros e nos afluentes: valor à direita do símbolo (embaixo do nome, nos afluentes)
const direita = { dx: 16, dy: 5, ancora: 'start' as const };
const afluente = { dx: 16, dy: 34, ancora: 'start' as const };
const emaeDireita = { dx: 22, dy: 5, ancora: 'start' as const };
// estrutura da EMAE com o nome à direita: valores embaixo do nome
const emaeAbaixo = { dx: 24, dy: 34, ancora: 'start' as const };

/** Ids das comportas no SIBH ("1"… de superfície). */
const comportas = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

/** Frações do comprimento de uma linha horizontal (de → ate) onde ficam as setas, pelas posições x. */
const setasEm = (de: number, ate: number, xs: number[]) => xs.map((x) => Math.round(((de - x) / (de - ate)) * 1000) / 1000);

export const DIAGRAMA_ALTO_TIETE: Diagrama = {
  chave: 'alto-tiete-tp',
  titulo: 'Alto Tietê e Tietê–Pinheiros',
  largura: 3830,
  altura: 1660,
  api: { valores: '/api/acesso/painel_interativo/alto-tiete/valores', posto: '/api/acesso/painel_interativo/alto-tiete/posto' },
  fonte: 'SSD',
  nota: 'Represas da Sabesp: SSD SP Águas (médias diárias) · Billings e estruturas da EMAE: planilha horária no SAISP (cotas no referencial IGG) · Comportas da Penha e da Barragem Móvel: último evento no SIBH',
  semMapa: true,
  zoom: true,
  cotas: true,
  volumesAcima: true,
  escalaTexto: 1.7,
  ligacoes: [
    // ---------------------------------------------------------------- Sistema Produtor Alto Tietê
    // Rio Tietê → Ponte Nova; Rio Claro (captação km 76) → Ponte Nova
    { tipo: 'rio', pontos: [[3820, Y], [3620, Y]], valor: { space: 26, v: natural, x: 3750, y: Y - 12 }, rotulo: { texto: 'Rio Tietê', x: 3770, y: Y + 22 } },
    { tipo: 'tunel', pontos: [[3820, Y + 80], [3650, Y + 80], [3650, Y + 2]], valor: { space: 308, v: vazao, x: 3662, y: Y + 52, ancora: 'start' }, rotulo: { texto: 'Rio Claro (km 76)', x: 3725, y: Y + 104 } },
    // Paraitinga → Rio Tietê
    { tipo: 'rio', pontos: [[3820, 170], [3620, 170]], valor: { space: 23, v: natural, x: 3720, y: 158 }, rotulo: { texto: 'Rio Paraitinga', x: 3720, y: 192 } },
    { tipo: 'rio', pontos: [[R - 72, 170], [3190, 170], [3190, Y]], setas: [0.25, 0.85], valor: { space: 23, v: desc, x: 3330, y: 232, compacto: true } },
    // Rio Tietê: Ponte Nova → confluência do Paraitinga (a vazão descarregada de Ponte Nova)
    { tipo: 'rio', pontos: [[R - 72, Y], [3190, Y]], setas: setasEm(R - 72, 3190, [3380, 3230]), valor: { space: 26, v: desc, x: 3330, y: Y + 176, compacto: true } },
    // Biritiba → Rio Tietê; EEAB Biritiba (Tietê → Dique); Biritiba → Dique; Dique → Jundiaí
    { tipo: 'rio', pontos: [[3820, 600], [3620, 600]], valor: { space: 14, v: natural, x: 3720, y: 588 }, rotulo: { texto: 'Rio Biritiba', x: 3720, y: 622 } },
    { tipo: 'rio', pontos: [[R - 72, 600], [2900, 600], [2900, Y]], setas: [0.3, 0.75, 0.95], valor: { space: 14, v: desc, x: 3370, y: 652, compacto: true } },
    { tipo: 'tunel', pontos: [[2960, Y], [2960, 512]] },
    { tipo: 'tunel', pontos: [[2960, 548], [2960, 720], [3123, 720]], valor: { space: 200, v: vazao, x: 2972, y: 645, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[R - 62, 622], [R - 62, 720], [3157, 720]], valor: { space: 42, v: vazao, x: 3350, y: 708 }, rotulo: { texto: 'Biritiba → Dique', x: 3350, y: 742 } },
    { tipo: 'tunel', pontos: [[3140, 737], [3140, 833]], valor: { space: 202, v: vazao, x: 3152, y: 780, ancora: 'start' }, rotulo: { texto: 'Dique → Jundiaí', x: 3152, y: 805, ancora: 'start' } },
    // Jundiaí → Rio Tietê; Jundiaí → Taiaçupeba (chega pelo Rio Taiaçupeba, junto da represa)
    { tipo: 'rio', pontos: [[3320, 835], [2974, 835]], setas: [0.2, 0.75], valor: { space: 21, v: natural, x: 3240, y: 872 }, rotulo: { texto: 'Rio Jundiaí', x: 3240, y: 898 } },
    { tipo: 'rio', pontos: [[2828, 840], [2570, 840], [2570, Y]], setas: [0.25, 0.8], valor: { space: 21, v: desc, x: 2582, y: 740, ancora: 'start', compacto: true } },
    { tipo: 'tunel', pontos: [[2961, 855], [2990, 855], [2990, 998]], valor: { space: 43, v: vazao, x: 3002, y: 930, ancora: 'start' }, rotulo: { texto: 'Jundiaí → Taiaçupeba', x: 3002, y: 956, ancora: 'start' } },
    // Taiaçupeba → Rio Tietê; EEABs Guaió e Rio Grande reforçam o Taiaçupeba; captação → ETA → RMSP
    { tipo: 'rio', pontos: [[3600, 1000], [2742, 1000]], setas: [0.3], valor: { space: 32, v: natural, x: 3520, y: 1034 }, rotulo: { texto: 'Rio Taiaçupeba', x: 3520, y: 1060 } },
    { tipo: 'rio', pontos: [[2582, 1000], [2510, 1000], [2510, Y]], setas: [0.5], valor: { space: 32, v: desc, x: 2498, y: 900, ancora: 'end', compacto: true } },
    { tipo: 'tunel', pontos: [[3140, 1080], [3140, 1002]], valor: { space: 201, v: vazao, x: 3152, y: 1050, ancora: 'start' } },
    { tipo: 'aducao', pontos: [[2718, 1014], [2760, 1014], [2760, 1106]], valor: { space: 56, v: captada, x: 2772, y: 1050, ancora: 'start', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[2784, 1130], [2876, 1130]] },
    // Res. Rio Grande (braço da Billings separado pela Barragem Anchieta) → EEAB Rio Grande → Taiaçupeba
    { tipo: 'tunel', pontos: [[1556, 1495], [1600, 1495], [1600, YT], [1622, YT]] },
    { tipo: 'tunel', pontos: [[1658, YT], [3060, YT], [3060, 1002]], valor: { space: 38, v: vazao, x: 2300, y: YT - 12 }, rotulo: { texto: 'Rio Grande → Taiaçupeba', x: 2300, y: YT + 22 } },

    // ---------------------------------------------------------------- Rio Tietê, da confluência do Paraitinga até Porto Góes
    {
      tipo: 'rio',
      pontos: [[3190, Y], [20, Y]],
      setas: setasEm(3190, 20, [3155, 2930, 2695, 2540, 2390, 2290, 2075, 1990, 1745, 1570, 1340, 1180, 990, 905, 810, 720, 530, 425, 335, 240, 140, 45]),
    },
    // afluentes na capital (os do diagrama oficial do SIBH): com posto quando o SIBH tem
    { tipo: 'rio', pontos: [[2226, Y + 150], [2226, Y]], setas: [0.5] },
    { tipo: 'rio', pontos: [[1865, Y + 150], [1865, Y]], setas: [0.5] },
    { tipo: 'rio', pontos: [[1815, Y + 190], [1815, Y]], setas: [0.15] },
    { tipo: 'rio', pontos: [[1775, Y - 180], [1775, Y]], setas: [0.85] },
    { tipo: 'rio', pontos: [[1440, Y + 175], [1440, Y]], setas: [0.5] },
    { tipo: 'rio', pontos: [[1405, Y + 175], [1405, Y]], setas: [0.5] },
    { tipo: 'rio', pontos: [[1310, Y + 200], [1310, Y]], setas: [0.12] },

    // ---------------------------------------------------------------- Rio Pinheiros (sentido pelo bombeamento) e reservatórios
    // Retiro → Tietê e Traição → Retiro (Pinheiros Inferior): ao contrário com Traição bombeando
    { tipo: 'rio', pontos: [[XP, 482], [XP, Y]], setas: [0.5], valor: { space: RETIRO, v: vazao, x: XP, y: 0, semTexto: true }, sentido: [{ space: TRAICAO, v: vazao }] },
    { tipo: 'rio', pontos: [[XP, 782], [XP, 508]], setas: [0.22, 0.5, 0.82], sentido: [{ space: TRAICAO, v: vazao }] },
    // Pedreira → Traição (Pinheiros Superior; ao contrário com Pedreira ou Traição bombeando) e Billings → Pedreira
    { tipo: 'rio', pontos: [[XP, 1242], [XP, 818]], setas: [0.1, 0.5, 0.75, 0.94], sentido: [{ space: PEDREIRA, v: vazao }, { space: TRAICAO, v: vazao }] },
    { tipo: 'rio', pontos: [[XP, YB - 22], [XP, 1278]], setas: [0.5], valor: { space: PEDREIRA, v: vazao, x: XP, y: 0, semTexto: true }, sentido: [{ space: PEDREIRA, v: vazao }] },
    // Guarapiranga → Rio Pinheiros; Rio Embu-Guaçu (com Capivari e Taquacetuba) → Guarapiranga; captação → ETA Alto da Boa Vista
    { tipo: 'rio', pontos: [[680, 1080], [XP, 1080]], setas: [0.85], valor: { space: 19, v: desc, x: 830, y: 1138, compacto: true }, rotulo: { texto: 'Rio Guarapiranga', x: 900, y: 1066 } },
    { tipo: 'rio', pontos: [[260, 1080], [520, 1080]], setas: [0.12, 0.9], valor: { space: 19, v: natural, x: 400, y: 1040 }, rotulo: { texto: 'Rio Embu-Guaçu', x: 400, y: 1064 } },
    { tipo: 'tunel', pontos: [[330, 1172], [330, 1082]], valor: { space: 62, v: vazao, x: 342, y: 1140, ancora: 'start' } },
    { tipo: 'aducao', pontos: [[645, 1102], [645, 1190], [700, 1190]], valor: { space: 48, v: captada, x: 633, y: 1150, ancora: 'end', rotulo: 'Captação' } },
    { tipo: 'aducao', pontos: [[740, 1190], [796, 1190]] },
    // Billings → UHE Henry Borden (pelo Res. Rio das Pedras, vertente marítima)
    { tipo: 'tunel', pontos: [[983, YB + 12], [758, YB + 12]], valor: { space: BILLINGS, v: vazao, x: 860, y: YB + 36 }, rotulo: { texto: 'pelo Res. Rio das Pedras', x: 860, y: YB + 64 } },
    // Billings → EEAB Taquacetuba → Rio Embu-Guaçu (Guarapiranga)
    { tipo: 'tunel', pontos: [[1000, YB + 22], [1000, YB + 120], [488, YB + 120]] },
    { tipo: 'tunel', pontos: [[470, YB + 102], [470, 1082]], valor: { space: 63, v: vazao, x: 482, y: 1300, ancora: 'start' } },
    // Res. Rio Grande → Billings (descarga, pela lateral) e Billings → EEAB Rio Pequeno → Res. Rio Grande
    { tipo: 'rio', pontos: [[1760, 1470], [1572, 1470]], valor: { space: 31, v: natural, x: 1690, y: 1502 }, rotulo: { texto: 'Rio Grande', x: 1690, y: 1528 } },
    { tipo: 'rio', pontos: [[1420, 1480], [1200, 1480], [1200, YB - 10], [1131, YB - 10]], setas: [0.35, 0.75], valor: { space: 31, v: desc, x: 1310, y: 1532, compacto: true } },
    { tipo: 'tunel', pontos: [[1117, YB + 8], [1160, YB + 8], [1160, YT], [1222, YT]] },
    { tipo: 'tunel', pontos: [[1258, YT], [1440, YT], [1440, 1502]], valor: { space: 39, v: vazao, x: 1350, y: YT + 32 } },
  ],
  nos: [
    // ---------------------------------------------------------------- represas (SSD; Billings pela EMAE)
    { tipo: 'reservatorio', nome: 'Paraitinga', space: 23, num: 1, ll: [-23.527, -45.9518], x: R, y: 170 },
    { tipo: 'reservatorio', nome: 'Ponte Nova', space: 26, num: 2, ll: [-23.5769, -45.9724], x: R, y: Y },
    { tipo: 'reservatorio', nome: 'Biritiba', space: 14, num: 3, ll: [-23.6037, -46.0868], x: R, y: 600 },
    { tipo: 'reservatorio', nome: 'Jundiaí', space: 21, num: 4, ll: [-23.6291, -46.2025], x: 2900, y: 840 },
    { tipo: 'reservatorio', nome: 'Taiaçupeba', space: 32, num: 5, ll: [-23.57, -46.2786], x: 2662, y: 1000 },
    { tipo: 'reservatorio', nome: 'Rio Grande', space: 31, num: 6, ll: [-23.7692, -46.5331], x: 1500, y: 1480 },
    { tipo: 'reservatorio', nome: 'Billings', prefixo: 'Represa (EMAE)', space: BILLINGS, num: 7, ll: [-23.7027, -46.6731], x: XP + 20, y: YB, rotulo: 'esquerda', semChuva: true },
    { tipo: 'reservatorio', nome: 'Guarapiranga', space: 19, num: 8, ll: [-23.6714, -46.7273], x: 600, y: 1080, espelhar: true },

    // ---------------------------------------------------------------- Alto Tietê: elevatórias, dique, ETA
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Biritiba', ll: [-23.5653, -46.0913], x: 2960, y: 530, rotulo: 'direita' },
    { tipo: 'estrutura', prefixo: 'Dique', nome: 'Biritiba', ll: [-23.6101, -46.0953], x: 3140, y: 720, rotulo: 'acima' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Guaió', ll: [-23.5768, -46.3549], x: 3140, y: 1098, rotulo: 'direita' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Rio Grande', ll: [-23.7399, -46.4183], x: 1640, y: YT, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Rio Pequeno', ll: [-23.7846, -46.4777], x: 1240, y: YT, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Taquacetuba', ll: [-23.8409, -46.658], x: 470, y: YB + 120, rotulo: 'abaixo' },
    { tipo: 'eeab', prefixo: 'EEAB', nome: 'Capivari', ll: [-23.9129, -46.7266], x: 330, y: 1190, rotulo: 'abaixo' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Taiaçupeba', x: 2760, y: 1130, rotulo: 'abaixo' },
    { tipo: 'cidade', nome: 'RMSP', x: 2900, y: 1130, rotulo: 'abaixo' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Alto da Boa Vista', x: 720, y: 1190, rotulo: 'abaixo' },
    { tipo: 'cidade', nome: 'RMSP', x: 822, y: 1190, rotulo: 'direita' },

    // ---------------------------------------------------------------- postos do SIBH no Alto Tietê
    { tipo: 'posto', prefixo: 'AT-01', nome: 'Rio Paraitinga', municipio: 'Salesópolis', ll: [-23.5288, -45.9575], x: 3240, y: 170, rotulo: postoA.rotulo, sibh: { id: 35378, pluvio: 35377, dy: postoA.dy } },
    { tipo: 'posto', prefixo: 'AT-22', nome: 'Jus. Ponte Nova', municipio: 'Biritiba-Mirim', ll: [-23.5765, -45.9742], x: 3330, y: Y, rotulo: postoB.rotulo, sibh: { id: 44, pluvio: 45, dy: postoB.dy } },
    { tipo: 'posto', prefixo: 'AT-21', nome: 'Casa Grande', municipio: 'Biritiba-Mirim', ll: [-23.5652, -46.0166], x: 3280, y: Y, rotulo: postoA.rotulo, sibh: { id: 42, pluvio: 43, dy: postoA.dy } },
    { tipo: 'posto', prefixo: 'AT-18', nome: 'Santa Catarina', municipio: 'Biritiba-Mirim', ll: [-23.5561, -46.0406], x: 3120, y: Y, rotulo: postoB.rotulo, valor: { space: 73, v: vazao, dx: 0, dy: postoB.dy }, sibh: { id: 40, pluvio: 41, dy: postoB.dy } },
    { tipo: 'posto', prefixo: 'AT-33', nome: 'Estr. dos Paiva', municipio: 'Biritiba-Mirim', ll: [-23.5515, -46.0713], x: 3040, y: Y, rotulo: postoA.rotulo, sibh: { id: 54, pluvio: 55, dy: postoA.dy } },
    { tipo: 'posto', prefixo: 'AT-7', nome: 'Rio Tietê', municipio: 'Biritiba-Mirim', ll: [-23.5538, -46.1101], x: 2815, y: Y, rotulo: postoB.rotulo, valor: { space: 68, v: vazao, dx: 0, dy: postoB.dy }, sibh: { id: 56, pluvio: 57, dy: postoB.dy } },
    { tipo: 'posto', prefixo: 'Captação Mogi', nome: 'SEMAE', x: 2740, y: Y, rotulo: postoA.rotulo, valor: { space: 74, v: vazao, dx: 0, dy: postoA.dy } },
    { tipo: 'posto', prefixo: '2', nome: 'Estaleiro', municipio: 'Mogi das Cruzes', ll: [-23.5158, -46.2031], x: 2650, y: Y, rotulo: postoB.rotulo, sibh: { id: 33209, pluvio: 33214, dy: postoB.dy } },
    { tipo: 'posto', prefixo: 'AT-9', nome: 'Cia. Suzano', municipio: 'Suzano', ll: [-23.5301, -46.2694], x: 2440, y: Y, rotulo: postoA.rotulo, valor: { space: 69, v: vazao, dx: 0, dy: postoA.dy }, sibh: { id: 60, pluvio: 61, dy: postoA.dy } },
    { tipo: 'posto', prefixo: 'AT-27', nome: 'Taiaçupeba-Mirim', municipio: 'Ribeirão Pires', ll: [-23.6745, -46.3532], x: 3360, y: 1000, sibh: { id: 48, pluvio: 49, dy: 30 } },

    // ---------------------------------------------------------------- Rio Tietê na capital (postos do SIBH e barragens)
    { tipo: 'posto', prefixo: '3E-193', nome: 'Itaquaquecetuba', municipio: 'Itaquaquecetuba', ll: [-23.4736, -46.348], x: 2345, y: Y, rotulo: postoB.rotulo, sibh: { id: 35423, pluvio: 35422, dy: postoB.dy } },
    { tipo: 'posto', prefixo: '3E-189', nome: 'Jd. Romano', municipio: 'São Paulo', ll: [-23.4794, -46.3859], x: 2250, y: Y, rotulo: postoA.rotulo, sibh: { id: 33212, pluvio: 33217, dy: postoA.dy } },
    { tipo: 'posto', prefixo: '1000035', nome: 'Itaim Biacica', municipio: 'São Paulo', ll: [-23.4888, -46.4027], x: 2120, y: Y, rotulo: postoB.rotulo, sibh: { id: 35320, dy: postoB.dy } },
    { tipo: 'posto', prefixo: '3E-135', nome: 'Jd. Helena', municipio: 'São Paulo', ll: [-23.4758, -46.4158], x: 2030, y: Y, rotulo: postoA.rotulo, sibh: { id: 35335, pluvio: 35334, dy: postoA.dy } },
    { tipo: 'posto', prefixo: '3E-190', nome: 'São Miguel', municipio: 'São Paulo', ll: [-23.4732, -46.4231], x: 1950, y: Y, rotulo: postoB.rotulo, sibh: { id: 33771, pluvio: 33772, dy: postoB.dy } },
    { tipo: 'posto', prefixo: '1000861', nome: 'Córr. Jacu', municipio: 'São Paulo', ll: [-23.5464, -46.4461], x: 1815, y: Y + 150, rotulo: 'esquerda', sibh: { id: 33722, pluvio: 33721, dx: -16, dy: 34, ancora: 'end' } },
    { tipo: 'posto', prefixo: '3E-154', nome: 'Baquirivu', municipio: 'Guarulhos', ll: [-23.4347, -46.4945], x: 1775, y: Y - 150, rotulo: 'direita', sibh: { id: 35285, pluvio: 35284, ...afluente } },
    { tipo: 'posto', prefixo: '729', nome: 'Penha Mont.', municipio: 'Guarulhos', ll: [-23.5016, -46.5421], x: 1710, y: Y, rotulo: postoB.rotulo, sibh: { id: 33675, dy: postoB.dy } },
    {
      tipo: 'barragem',
      prefixo: 'Barragem',
      nome: 'Penha',
      ll: [-23.5022, -46.5422],
      x: 1610,
      y: Y,
      rotulo: 'acima',
      comportas: { barragem: BARRAGEM_PENHA, superficie: comportas(6) },
    },
    { tipo: 'posto', prefixo: '3E-134', nome: 'Penha Jus.', municipio: 'São Paulo', ll: [-23.5029, -46.5423], x: 1520, y: Y, rotulo: postoB.rotulo, sibh: { id: 33762, pluvio: 33761, dy: postoB.dy } },
    { tipo: 'posto', prefixo: '3E-130', nome: 'Ponte Dutra', municipio: 'São Paulo', ll: [-23.5298, -46.5916], x: 1375, y: Y, rotulo: postoA.rotulo, sibh: { id: 33741, dy: postoA.dy } },
    { tipo: 'posto', prefixo: '413', nome: 'Tamanduateí', municipio: 'São Paulo', ll: [-23.5424, -46.6297], x: 1310, y: Y + 200, rotulo: 'direita', sibh: { id: 33767, pluvio: 33768, ...afluente } },
    { tipo: 'posto', prefixo: '3E-129', nome: 'Piqueri', municipio: 'São Paulo', ll: [-23.5095, -46.7056], x: 1120, y: Y, rotulo: postoA.rotulo, sibh: { id: 33758, dy: postoA.dy } },
    { tipo: 'posto', prefixo: '3E-131', nome: 'Móvel Mont.', municipio: 'São Paulo', ll: [-23.5256, -46.7508], x: 950, y: Y, rotulo: postoA.rotulo, sibh: { id: 33720, pluvio: 33719, dy: postoA.dy } },
    {
      tipo: 'barragem',
      prefixo: 'Barragem',
      nome: 'Móvel',
      ll: [-23.5257, -46.7517],
      x: 855,
      y: Y,
      rotulo: 'abaixo',
      // cota da EMAE embaixo do nome
      emae: { space: emae('Barragem Móvel'), dy: 98, semVazao: true },
      comportas: { barragem: BARRAGEM_MOVEL, superficie: comportas(9), fundo: ['F-1', 'F-2'] },
    },
    { tipo: 'posto', prefixo: '3E-132', nome: 'Cebolão', municipio: 'São Paulo', ll: [-23.5258, -46.7527], x: 760, y: Y, rotulo: postoA.rotulo, sibh: { id: 33698, dy: postoA.dy } },

    // ---------------------------------------------------------------- Rio Tietê a jusante (EMAE e SIBH)
    { tipo: 'posto', prefixo: '1000881', nome: 'Edgard Mont.', municipio: 'Santana de Parnaíba', ll: [-23.4545, -46.9102], x: 680, y: Y, rotulo: postoB.rotulo, sibh: { id: 929, dy: postoB.dy } },
    { tipo: 'barragem', prefixo: 'Barragem', nome: 'Edgard de Souza', ll: [-23.4555, -46.9115], x: 585, y: Y, rotulo: 'acima', emae: { space: emae('Edgard de Souza'), ...emaeA } },
    { tipo: 'posto', prefixo: '1000236', nome: 'Sant. Parnaíba', municipio: 'Santana de Parnaíba', ll: [-23.4379, -46.9095], x: 470, y: Y, rotulo: postoB.rotulo, sibh: { id: 33673, dy: postoB.dy } },
    { tipo: 'posto', prefixo: '1000225', nome: 'Pirapora Mont.', municipio: 'Pirapora do Bom Jesus', ll: [-23.3911, -46.995], x: 380, y: Y, rotulo: postoA.rotulo, sibh: { id: 33671, dy: postoA.dy } },
    { tipo: 'barragem', prefixo: 'Barragem', nome: 'Pirapora', ll: [-23.3925, -46.997], x: 290, y: Y, rotulo: 'abaixo', emae: { space: emae('Pirapora'), ...emaeB } },
    { tipo: 'uhe', prefixo: 'PCH', nome: 'Rasgão', ll: [-23.3828, -47.0286], x: 190, y: Y, rotulo: 'acima', emae: { space: emae('Rasgão'), ...emaeA } },
    { tipo: 'uhe', prefixo: 'PCH', nome: 'Porto Góes', x: 90, y: Y, rotulo: 'abaixo', emae: { space: emae('Porto Goés'), ...emaeB } },

    // ---------------------------------------------------------------- Rio Pinheiros
    { tipo: 'barragem', prefixo: 'Estrutura', nome: 'Retiro', ll: [-23.5318, -46.7483], x: XP, y: 490, rotulo: 'direita', giro: 90, emae: { space: RETIRO, ...emaeAbaixo, regra: 'retiro' } },
    { tipo: 'posto', prefixo: '1000517', nome: 'Retiro', municipio: 'São Paulo', ll: [-23.5318, -46.7483], x: XP, y: 630, rotulo: 'esquerda', sibh: { id: 92, ...direita } },
    { tipo: 'posto', prefixo: '518', nome: 'Pinheiros Inferior', municipio: 'São Paulo', ll: [-23.5944, -46.6943], x: XP, y: 710, rotulo: 'esquerda', sibh: { id: 109, ...direita } },
    {
      tipo: 'elevatoria',
      prefixo: 'Usina Elevatória',
      nome: 'Traição (São Paulo)',
      ll: [-23.595, -46.6946],
      x: XP,
      y: 800,
      rotulo: 'esquerda',
      emae: { space: TRAICAO, ...emaeDireita, regra: 'usinaSp', empilhar: true, cotas: [{ space: TRAICAO, rotulo: 'Inferior' }, { space: TRAICAO_CPS, rotulo: 'Superior' }] },
    },
    { tipo: 'posto', prefixo: '519', nome: 'Pinheiros Superior', municipio: 'São Paulo', ll: [-23.5958, -46.6949], x: XP, y: 900, rotulo: 'esquerda', sibh: { id: 114, ...direita } },
    { tipo: 'posto', prefixo: '397', nome: 'Ponte João Dias', municipio: 'São Paulo', ll: [-23.6443, -46.7261], x: XP, y: 980, rotulo: 'esquerda', sibh: { id: 868, pluvio: 867, ...direita } },
    { tipo: 'posto', prefixo: '618', nome: 'Pedreira', municipio: 'São Paulo', ll: [-23.7019, -46.6755], x: XP, y: 1160, rotulo: 'direita', sibh: { id: 117, ...afluente } },
    {
      tipo: 'elevatoria',
      prefixo: 'Usina Elevatória',
      nome: 'Pedreira',
      ll: [-23.7019, -46.6755],
      x: XP,
      y: 1260,
      rotulo: 'direita',
      emae: { space: PEDREIRA, ...emaeAbaixo, regra: 'bomba', cotas: [{ space: PEDREIRA, rotulo: 'Canal' }, { space: BILLINGS, rotulo: 'Billings' }] },
    },
    { tipo: 'uhe', prefixo: 'UHE', nome: 'Henry Borden', ll: [-23.8697, -46.3854], x: 740, y: YB + 12, rotulo: 'esquerda' },
  ],
  textos: [
    { texto: 'Rio Tietê', x: 2875, y: Y - 14 },
    { texto: 'Rio Tietê', x: 1220, y: Y + 26 },
    { texto: 'Médio Tietê', x: 10, y: Y - 44, ancora: 'start' },
    { texto: 'Córr. Tujuco Preto', x: 2218, y: Y + 155, ancora: 'end', giro: -90 },
    { texto: 'Rio Itaquera', x: 1857, y: Y + 155, ancora: 'end', giro: -90 },
    // ao lado do afluente (o Tamanduateí entra embaixo deles)
    { texto: 'Rib. Tiquatira', x: 1430, y: Y + 172, ancora: 'start', giro: -90 },
    { texto: 'Rio Aricanduva', x: 1395, y: Y + 172, ancora: 'start', giro: -90 },
    { texto: 'Rio Baquirivu', x: 1767, y: Y - 185, ancora: 'end' },
    { texto: 'Rio Pinheiros', x: XP + 16, y: 1046, ancora: 'start' },
  ],
  notas: [
    'Nível: leitura mais recente de cada posto no SIBH (dia que já acabou: média do dia). A cor do posto mostra a situação pelas cotas de referência do SIBH, as mesmas do Chuva Agora; ▲ ▼ ▬: variação na última hora.',
    'Rio Pinheiros: o sentido da água segue o sinal da vazão da EMAE em Traição e em Pedreira (negativa = bombeamento para a Billings).',
    'Estruturas da EMAE e Billings: última hora lançada na planilha da EMAE, de cada estrutura (só no dia de hoje). Res. Rio Grande: braço da Billings separado pela Barragem Anchieta.',
    'Comportas da Penha (6) e da Barragem Móvel (9 de superfície e 2 de fundo): último evento registrado no SIBH (só no dia de hoje; o SIBH não publica o histórico). Comporta sem informação fica cinza, nunca como fechada.',
  ],
};

/** O local é uma estrutura da EMAE (código próprio, não do SSD)? */
export const ehEstruturaEmae = (space: number) => ESTRUTURAS_EMAE.some((e) => e.space === space);
