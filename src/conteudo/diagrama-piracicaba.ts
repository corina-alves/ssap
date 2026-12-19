import { VD, type Diagrama } from './diagramas-unifilares';

/**
 * Diagrama unifilar da Bacia do Piracicaba (painel interativo, aba Diagramas
 * Hidrológicos), no desenho do diagrama "Bacia do rio Piracicaba e Sistema
 * Cantareira" do SAISP: os rios do PCJ, o Sistema Cantareira com os túneis até
 * Paiva Castro e a ETA Guaraú, e o Tietê de Pirapora a Barra Bonita.
 *
 * Postos fluviométricos do SIBH (rede SP Águas/SAISP, Sabesp e CPFL): nível e
 * vazão da leitura mais recente, com a cor da situação pelas cotas de
 * referência do SIBH (as mesmas do Chuva Agora). Cada posto tem o pluviômetro
 * do SIBH no mesmo local (`sibh.pluvio`): a chuva aparece no modo Chuva e na
 * dica. As represas do Cantareira vêm do SSD (os mesmos locais do diagrama do
 * Cantareira); as usinas e barragens fora do SSD (Barra Bonita, Americana,
 * Pirapora, Rasgão e as PCHs) ainda sem dado.
 *
 * Esquema: o Rio Jaguari (da direita) vira o Rio Piracicaba depois que recebe o
 * Atibaia e corre para a esquerda até Barra Bonita, onde chega o Tietê (de
 * baixo). Embaixo, os rios que deságuam no Tietê (Capivari, Jundiaí e Juqueri).
 * `ll`: coordenadas do cadastro do SIBH (postos e barragens), para o mapa.
 */

const { natural, descarregada: desc, vazao } = VD;

// valor do posto: embaixo da linha (nome em cima), em cima (nome embaixo), à direita ou à esquerda do símbolo
const baixo = { dy: 30 };
// postos muito próximos na mesma linha: o valor de um deles numa segunda linha, mais abaixo
const baixo2 = { dy: 48 };
const cima = { dy: -20 };
const direita = { dx: 16, dy: 5, ancora: 'start' as const };
const esquerda = { dx: -16, dy: 5, ancora: 'end' as const };

export const DIAGRAMA_PIRACICABA: Diagrama = {
  chave: 'piracicaba',
  titulo: 'Bacia do Piracicaba',
  largura: 2200,
  altura: 1130,
  api: { valores: '/api/acesso/painel_interativo/piracicaba/valores', posto: '/api/acesso/painel_interativo/piracicaba/posto' },
  nota: 'Represas do Cantareira: SSD SP Águas (médias diárias) · postos e pluviômetros: SIBH',
  semMapa: true,
  zoom: true,
  cotas: true,
  ligacoes: [
    // ---- Rio Jaguari → Rio Piracicaba (uma ligação só: o Atibaia, o Quilombo, o Corumbataí e o Camanducaia chegam no meio dela)
    { tipo: 'rio', pontos: [[2190, 280], [1878, 280]], valor: { space: 20, v: natural, x: 1925, y: 264 } },
    { tipo: 'rio', pontos: [[1728, 280], [88, 280]], setas: [0.03, 0.17, 0.4, 0.62, 0.86, 0.97], valor: { space: 20, v: desc, x: 1716, y: 318, ancora: 'end' } },
    // Barra Bonita → Tietê abaixo
    { tipo: 'rio', pontos: [[52, 280], [12, 280]], setas: [0.6] },
    // Rio Jacareí (deságua no Jaguari abaixo da represa) e a ligação entre as represas Jaguari e Jacareí
    { tipo: 'rio', pontos: [[2190, 420], [1680, 420], [1680, 280]], setas: [0.15, 0.62] },
    { tipo: 'tunel', pontos: [[1800, 404], [1800, 302]], setas: [] },
    // Corumbataí e Camanducaia (de cima)
    { tipo: 'rio', pontos: [[500, 110], [240, 110], [240, 280]], setas: [0.2, 0.75] },
    { tipo: 'rio', pontos: [[1350, 110], [1030, 110], [1030, 280]], setas: [0.25, 0.75] },
    // Ribeirão Quilombo (de baixo)
    { tipo: 'rio', pontos: [[590, 470], [590, 280]], setas: [0.62] },
    // ---- Cachoeira e Atibainha → Rio Atibaia → Rio Piracicaba
    { tipo: 'rio', pontos: [[2190, 600], [1878, 600]], valor: { space: 15, v: natural, x: 1940, y: 632 } },
    { tipo: 'rio', pontos: [[1728, 600], [1460, 600], [1460, 800]], setas: [0.45, 0.88], valor: { space: 15, v: desc, x: 1716, y: 638, ancora: 'end' } },
    { tipo: 'rio', pontos: [[2190, 800], [1878, 800]], valor: { space: 12, v: natural, x: 1940, y: 832 } },
    { tipo: 'rio', pontos: [[1728, 800], [1140, 800], [690, 280]], setas: [0.18, 0.4, 0.62, 0.8, 0.97], valor: { space: 12, v: desc, x: 1716, y: 838, ancora: 'end' } },
    // Ribeirão Anhumas (deságua no Atibaia)
    { tipo: 'rio', pontos: [[760, 571], [942, 571]], setas: [0.3] },
    // ---- túneis do Cantareira: 7 (Jacareí → Cachoeira), 6 (Cachoeira → Atibainha) e 5 (Atibainha → Juqueri)
    { tipo: 'tunel', pontos: [[1830, 436], [1830, 578]], valor: { space: 47, v: vazao, x: 1842, y: 504, ancora: 'start' }, rotulo: { texto: 'Túnel 7', x: 1842, y: 522, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[1830, 622], [1830, 778]], valor: { space: 46, v: vazao, x: 1842, y: 700, ancora: 'start' }, rotulo: { texto: 'Túnel 6', x: 1842, y: 718, ancora: 'start' } },
    { tipo: 'tunel', pontos: [[1830, 822], [1830, 1030]], valor: { space: 45, v: vazao, x: 1842, y: 930, ancora: 'start' }, rotulo: { texto: 'Túnel 5', x: 1842, y: 948, ancora: 'start' } },
    // ---- Tietê: de Pirapora (embaixo) a Barra Bonita, recebendo Juqueri, Jundiaí e Capivari
    { tipo: 'rio', pontos: [[480, 1085], [70, 700], [70, 298]], setas: [0.08, 0.32, 0.6, 0.85] },
    { tipo: 'rio', pontos: [[640, 650], [70, 650]], setas: [0.2, 0.62, 0.95] },
    { tipo: 'rio', pontos: [[290, 780], [290, 650]], setas: [0.35] },
    { tipo: 'rio', pontos: [[800, 850], [230, 850]], setas: [0.2, 0.5, 0.88] },
    { tipo: 'rio', pontos: [[540, 960], [540, 850]], setas: [0.3] },
    // Juqueri: Paiva Castro, Ribeirão dos Cristais e a ETA Guaraú
    { tipo: 'rio', pontos: [[2190, 1030], [1548, 1030]], setas: [0.12, 0.85], valor: { space: 22, v: natural, x: 2000, y: 1062 } },
    { tipo: 'rio', pontos: [[1398, 1030], [421, 1030]], setas: [0.42, 0.72, 0.95], valor: { space: 22, v: desc, x: 1300, y: 1068 } },
    { tipo: 'rio', pontos: [[960, 910], [960, 1030]], setas: [0.4] },
    { tipo: 'aducao', pontos: [[1470, 1052], [1470, 1100], [1652, 1100]], valor: { space: 40, v: vazao, x: 1560, y: 1088 } },
  ],
  nos: [
    // ---- represas do Cantareira (SSD)
    { tipo: 'reservatorio', nome: 'Jaguari/Jacareí', space: 20, num: 1, ll: [-22.9223, -46.4223], x: 1800, y: 280 },
    { tipo: 'reservatorio', nome: 'Cachoeira', space: 15, num: 2, ll: [-23.0508, -46.3192], x: 1800, y: 600 },
    { tipo: 'reservatorio', nome: 'Atibainha', space: 12, num: 3, ll: [-23.17391, -46.3927], x: 1800, y: 800 },
    { tipo: 'reservatorio', nome: 'Paiva Castro', space: 22, num: 4, ll: [-23.329, -46.6784], x: 1470, y: 1030 },
    { tipo: 'estrutura', prefixo: 'Represa', nome: 'Jacareí', ll: [-22.9548, -46.4451], x: 1800, y: 420, rotulo: 'abaixo' },
    { tipo: 'eta', prefixo: 'ETA', nome: 'Guaraú', ll: [-23.4358, -46.6479], x: 1680, y: 1100, rotulo: 'direita' },

    // ---- usinas e barragens (ainda sem dado)
    { tipo: 'uhe', prefixo: 'UHE', nome: 'Barra Bonita', ll: [-22.5194, -48.5344], x: 70, y: 280, rotulo: 'acima' },
    { tipo: 'uhe', prefixo: 'Usina', nome: 'Jaguari', ll: [-22.8196, -46.8781], x: 1390, y: 280, rotulo: 'abaixo' },
    { tipo: 'uhe', prefixo: 'Usina', nome: 'Bragantina', x: 1290, y: 800, rotulo: 'abaixo' },
    { tipo: 'uhe', prefixo: 'Usina', nome: 'Salto Grande', ll: [-22.9341, -46.8961], x: 1104, y: 758, rotulo: 'esquerda' },
    { tipo: 'uhe', prefixo: 'Res.', nome: 'Americana', ll: [-22.6989, -47.284], x: 802, y: 410, rotulo: 'direita' },
    { tipo: 'uhe', prefixo: 'Res.', nome: 'Pirapora', ll: [-23.3911, -46.995], x: 377, y: 989, rotulo: 'direita' },
    { tipo: 'uhe', prefixo: 'Barragem', nome: 'Rasgão', ll: [-23.3828, -47.0286], x: 316, y: 931, rotulo: 'direita' },

    // ---- Rio Piracicaba (de Barra Bonita para cima)
    { tipo: 'posto', prefixo: '4D-007', nome: 'Artemis', municipio: 'Piracicaba', ll: [-22.6783, -47.7147], x: 165, y: 280, sibh: { id: 26242, pluvio: 28721, ...baixo } },
    { tipo: 'posto', prefixo: '4D-015', nome: 'Piracicaba', municipio: 'Piracicaba', ll: [-22.7244, -47.6583], x: 320, y: 280, sibh: { id: 30181, pluvio: 33272, ...baixo } },
    { tipo: 'posto', prefixo: '4D-047', nome: 'Sta. Bárbara', municipio: "Santa Bárbara d'Oeste", ll: [-22.7357, -47.483], x: 430, y: 280, sibh: { id: 814, pluvio: 839, ...baixo2 } },
    { tipo: 'posto', prefixo: '4D-043', nome: 'Aimaratá', municipio: 'Americana', ll: [-22.6914, -47.3839], x: 530, y: 280, sibh: { id: 638, pluvio: 602, ...baixo } },
    { tipo: 'posto', prefixo: '4D-010', nome: 'Carioba', municipio: 'Americana', ll: [-22.7111, -47.3236], x: 640, y: 280, sibh: { id: 29695, pluvio: 33273, ...baixo } },
    // ---- Rio Jaguari
    { tipo: 'pluviometro', prefixo: 'D4-070', nome: 'Cap. Limeira', municipio: 'Cosmópolis', ll: [-22.6628, -47.2783], x: 780, y: 280, rotulo: 'abaixo', pluvio: 599 },
    { tipo: 'posto', prefixo: '4D-001', nome: 'Us. Ester', municipio: 'Cosmópolis', ll: [-22.6583, -47.2147], x: 880, y: 280, sibh: { id: 29692, pluvio: 28715, ...baixo } },
    { tipo: 'posto', prefixo: '4D-044', nome: 'Cap. Paulínia', municipio: 'Paulínia', ll: [-22.6998, -47.1545], x: 970, y: 280, sibh: { id: 35643, pluvio: 35642, ...baixo2 } },
    { tipo: 'posto', prefixo: '3D-008', nome: 'Jaguariúna', municipio: 'Jaguariúna', ll: [-22.7031, -47.0], x: 1100, y: 280, sibh: { id: 30864, pluvio: 33269, ...baixo } },
    { tipo: 'posto', prefixo: '741 · jusante', nome: 'B. Figueiredo', municipio: 'Pedreira', ll: [-22.7395, -46.9429], x: 1200, y: 280, sibh: { id: 881, pluvio: 35752, ...baixo2 } },
    { tipo: 'posto', prefixo: '740 · montante', nome: 'B. Figueiredo', municipio: 'Pedreira', ll: [-22.7457, -46.9154], x: 1310, y: 280, sibh: { id: 882, pluvio: 883, ...baixo } },
    { tipo: 'posto', prefixo: '3D-009', nome: 'Buenópolis', municipio: 'Morungaba', ll: [-22.8506, -46.7792], x: 1465, y: 280, sibh: { id: 29592, pluvio: 33267, ...baixo } },
    { tipo: 'posto', prefixo: '3D-015', nome: 'Guaripocaba', municipio: 'Bragança Paulista', ll: [-22.9067, -46.4769], x: 1555, y: 280, sibh: { id: 15314, pluvio: 33270, ...baixo2 } },
    { tipo: 'posto', prefixo: '3D-016', nome: 'Pires', municipio: 'Extrema (MG)', ll: [-22.8712, -46.3631], x: 2010, y: 280, sibh: { id: 805, pluvio: 806, ...baixo } },
    { tipo: 'posto', prefixo: '193', nome: 'F-25B', municipio: 'Extrema (MG)', ll: [-22.8668, -46.3588], x: 2120, y: 280, sibh: { id: 8, pluvio: 9, ...baixo } },
    // ---- Rio Camanducaia
    { tipo: 'posto', prefixo: '3D-028', nome: 'Amparo', municipio: 'Amparo', ll: [-22.7115, -46.7808], x: 1220, y: 110, sibh: { id: 793, pluvio: 836, ...baixo } },
    { tipo: 'posto', prefixo: '3D-001', nome: 'Dal Bó', municipio: 'Jaguariúna', ll: [-22.6756, -46.9678], x: 1030, y: 195, rotulo: 'esquerda', sibh: { id: 29588, pluvio: 33268, ...direita } },
    // ---- Rio Corumbataí
    { tipo: 'posto', prefixo: '4D-048', nome: 'Rio Claro', municipio: 'Rio Claro', ll: [-22.2946, -47.5704], x: 440, y: 110, sibh: { id: 812, pluvio: 813, ...baixo } },
    { tipo: 'posto', prefixo: '4D-042', nome: 'Batovi', municipio: 'Rio Claro', ll: [-22.4303, -47.5914], x: 340, y: 110, sibh: { id: 30917, pluvio: 33096, ...baixo } },
    { tipo: 'posto', prefixo: '4D-049', nome: 'Captação SEMAE', municipio: 'Piracicaba', ll: [-22.6327, -47.6776], x: 240, y: 195, rotulo: 'esquerda', sibh: { id: 841, pluvio: 840, ...direita } },
    // ---- Ribeirão Quilombo
    { tipo: 'posto', prefixo: '4D-046', nome: 'Americana', municipio: 'Americana', ll: [-22.7347, -47.3277], x: 590, y: 340, rotulo: 'esquerda', sibh: { id: 838, pluvio: 837, ...direita } },
    { tipo: 'posto', prefixo: '4D-045', nome: 'Sumaré', municipio: 'Sumaré', ll: [-22.819, -47.1984], x: 590, y: 420, rotulo: 'esquerda', sibh: { id: 834, pluvio: 833, ...direita } },
    // ---- Rio Cachoeira e Rio Atibainha (acima das represas e até o Atibaia)
    { tipo: 'posto', prefixo: '3E-122', nome: 'Cachoeira Mon.', municipio: 'Piracaia', ll: [-23.0064, -46.2395], x: 2050, y: 600, sibh: { id: 1430, pluvio: 1431, ...baixo } },
    { tipo: 'posto', prefixo: '3E-116', nome: 'Cap. Piracaia', municipio: 'Piracaia', ll: [-23.0475, -46.3272], x: 1505, y: 600, sibh: { id: 30862, pluvio: 33277, ...baixo } },
    { tipo: 'posto', prefixo: '3E-145', nome: 'Piracaia Centro', municipio: 'Piracaia', ll: [-23.05, -46.3589], x: 1460, y: 700, rotulo: 'esquerda', sibh: { id: 832, pluvio: 831, ...direita } },
    { tipo: 'posto', prefixo: '3E-121', nome: 'Atibainha Mon.', municipio: 'Nazaré Paulista', ll: [-23.0952, -46.2646], x: 2050, y: 800, sibh: { id: 1397, pluvio: 1398, ...baixo } },
    { tipo: 'posto', prefixo: '3E-089', nome: 'Mascate', municipio: 'Nazaré Paulista', ll: [-23.1678, -46.4156], x: 1510, y: 800, sibh: { id: 29652, pluvio: 33279, ...baixo } },
    // ---- Rio Atibaia
    { tipo: 'posto', prefixo: '3E-063', nome: 'Atibaia', municipio: 'Atibaia', ll: [-23.1061, -46.5564], x: 1380, y: 800, sibh: { id: 30863, pluvio: 33278, ...baixo } },
    { tipo: 'posto', prefixo: '3D-006', nome: 'B. Ponte', municipio: 'Itatiba', ll: [-22.9831, -46.8297], x: 1200, y: 800, sibh: { id: 29591, pluvio: 33271, ...baixo } },
    { tipo: 'posto', prefixo: '3D-007', nome: 'Cap. Valinhos', municipio: 'Valinhos', ll: [-22.9289, -46.9394], x: 1050, y: 696, rotulo: 'direita', sibh: { id: 30846, pluvio: 28665, ...esquerda } },
    { tipo: 'posto', prefixo: '3D-003', nome: 'Des. Furtado', municipio: 'Campinas', ll: [-22.7758, -46.9936], x: 996, y: 634, rotulo: 'direita', sibh: { id: 29590, pluvio: 28667, ...esquerda } },
    { tipo: 'posto', prefixo: '4D-041', nome: 'Anhumas Foz', municipio: 'Campinas', ll: [-22.7697, -47.0946], x: 850, y: 571, rotulo: 'abaixo', sibh: { id: 30918, pluvio: 33321, ...cima } },
    { tipo: 'posto', prefixo: '4D-009', nome: 'Ac. Paulínia', municipio: 'Paulínia', ll: [-22.7444, -47.1361], x: 888, y: 509, rotulo: 'direita', sibh: { id: 29694, pluvio: 33274, ...esquerda } },
    // ---- Rio Capivari
    { tipo: 'posto', prefixo: '4E-027', nome: 'Reforma Agrária', municipio: 'Campinas', ll: [-23.0164, -47.0772], x: 470, y: 650, sibh: { id: 30913, pluvio: 33090, ...baixo } },
    { tipo: 'posto', prefixo: '4D-051', nome: 'Capivari Mirim', municipio: 'Monte Mor', ll: [-22.9685, -47.2887], x: 290, y: 725, rotulo: 'esquerda', sibh: { id: 843, pluvio: 842, ...direita } },
    { tipo: 'posto', prefixo: '4D-050', nome: 'Monte Mor', municipio: 'Monte Mor', ll: [-22.9547, -47.3213], x: 180, y: 650, sibh: { id: 845, pluvio: 844, ...baixo } },
    // ---- Rio Jundiaí e Rio Piraí
    { tipo: 'posto', prefixo: '3E-146', nome: 'Campo Limpo', municipio: 'Campo Limpo Paulista', ll: [-23.2087, -46.7602], x: 740, y: 850, sibh: { id: 816, pluvio: 846, ...baixo } },
    { tipo: 'posto', prefixo: '4E-017', nome: 'Itaici', municipio: 'Indaiatuba', ll: [-23.1079, -47.1803], x: 630, y: 850, sibh: { id: 29709, pluvio: 847, ...baixo } },
    { tipo: 'posto', prefixo: '4E-035', nome: 'Salto', municipio: 'Salto', ll: [-23.1954, -47.2686], x: 440, y: 850, sibh: { id: 850, pluvio: 849, ...baixo } },
    { tipo: 'posto', prefixo: '4E-034', nome: 'Cap. DAE Salto', municipio: 'Salto', ll: [-23.1906, -47.2343], x: 540, y: 910, rotulo: 'direita', sibh: { id: 815, pluvio: 848, ...esquerda } },
    // ---- Rio Juqueri
    { tipo: 'posto', prefixo: '309', nome: 'Desemb. Túnel 5', municipio: 'Nazaré Paulista', ll: [-23.2648, -46.4807], x: 1760, y: 1030, sibh: { id: 18, pluvio: 19, ...baixo } },
    { tipo: 'posto', prefixo: '290', nome: 'Caieiras', municipio: 'Caieiras', ll: [-23.3673, -46.755], x: 1150, y: 1030, sibh: { id: 26, pluvio: 27, ...baixo } },
  ],
  textos: [
    { texto: 'Rio Piracicaba', x: 380, y: 348 },
    { texto: 'Rio Jaguari', x: 1250, y: 348 },
    { texto: 'Rio Jaguari', x: 2150, y: 348 },
    { texto: 'Rio Jacareí', x: 2150, y: 445 },
    { texto: 'Rio Corumbataí', x: 390, y: 166 },
    { texto: 'Rio Camanducaia', x: 1220, y: 166 },
    { texto: 'Rib. Quilombo', x: 606, y: 466, ancora: 'start' },
    { texto: 'Rio Cachoeira', x: 2150, y: 628 },
    { texto: 'Rio Atibainha', x: 2150, y: 828 },
    { texto: 'Rio Atibaia', x: 1300, y: 872 },
    { texto: 'Rib. Anhumas', x: 750, y: 575, ancora: 'end' },
    { texto: 'Rio Capivari', x: 580, y: 692 },
    { texto: 'Rio Capivari Mirim', x: 290, y: 800 },
    { texto: 'Rio Jundiaí', x: 690, y: 906 },
    { texto: 'Rio Piraí', x: 540, y: 980 },
    { texto: 'Rio Juqueri', x: 2150, y: 1062 },
    { texto: 'Rio Juqueri', x: 800, y: 1072 },
    { texto: 'Rib. dos Cristais', x: 972, y: 950, ancora: 'start' },
    { texto: 'Rio Tietê', x: 54, y: 480, giro: -90 },
  ],
  notas: [
    'Nível e vazão: leitura mais recente de cada posto no SIBH (dia que já acabou: média do dia). A cor do posto mostra a situação pelas cotas de referência do SIBH, as mesmas do Chuva Agora.',
    'Chuva: pluviômetro do SIBH no mesmo local do posto (24 h no modo Chuva; 72 h e no mês na dica).',
    'Usinas e barragens fora do Sistema Cantareira (Barra Bonita, Americana, Pirapora, Rasgão e as PCHs) ainda sem dado.',
  ],
};
