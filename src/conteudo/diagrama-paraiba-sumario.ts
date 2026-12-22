import { DIAGRAMA_PARAIBA } from './diagrama-paraiba';
import { ehPostoSibh, VD, type Diagrama, type No } from './diagramas-unifilares';

/**
 * Diagrama unifilar simplificado do Sumário Executivo do Rio Paraíba do Sul
 * (pedido da Sala em 21/12/2026): o trecho paulista da bacia, com Funil e
 * Santa Cecília, compacto para o PDF. Mesma topologia do diagrama da bacia do
 * painel (DIAGRAMA_PARAIBA, que não muda): só as ligações e estruturas que lá
 * existem, sem o trecho fluminense e o Complexo de Lajes, que aqui ficam só
 * como o destino da água (texto, sem estrutura nova).
 *   - Paraibuna/Paraitinga: um reservatório só no ONS (PBPARA), com os dois rios;
 *   - transposição Jaguari → Atibainha (local 44 do SSD; o valor vem da Sabesp
 *     e, na falta dela, do SSD: sumario-paraiba.ts; sem retorno);
 *   - bombeamento de Santa Cecília para o Rio Piraí (Santana) e o Guandu;
 *   - postos do SIBH no Paraíba do Sul (os do diagrama da bacia), coloridos
 *     pelo estado nas cotas de referência.
 * Os rios correm da esquerda para a direita (setas no sentido do escoamento).
 */

const { defluente: deflu, vazao } = VD;

/** Posto do SIBH do diagrama da bacia (mesmo cadastro), em outra posição. */
function posto(id: number, x: number, y: number, rotulo: 'acima' | 'abaixo', dy: number): No {
  const n = DIAGRAMA_PARAIBA.nos.find((p) => ehPostoSibh(p) && p.sibh.id === id);
  if (!n || !ehPostoSibh(n)) throw new Error(`posto ${id} fora do diagrama do Paraíba do Sul`);
  return { ...n, x, y, rotulo, sibh: { ...n.sibh, dy } };
}

/** Reservatório do diagrama da bacia (o mesmo local do ONS), em outra posição. */
function represa(space: number, x: number, y: number, extra: Partial<Extract<No, { tipo: 'reservatorio' }>> = {}): No {
  const n = DIAGRAMA_PARAIBA.nos.find((p) => p.tipo === 'reservatorio' && p.space === space);
  if (!n || n.tipo !== 'reservatorio') throw new Error(`reservatório ${space} fora do diagrama do Paraíba do Sul`);
  return { ...n, x, y, ...extra };
}

/** Linha do Paraíba do Sul no desenho. */
const Y = 260;
/** Valor do posto (nível ou vazão) por fora do nome: acima dele (rótulo acima) ou abaixo (rótulo abaixo). */
const ACIMA = -50;
const ABAIXO = 60;

export const DIAGRAMA_PARAIBA_SUMARIO: Diagrama = {
  chave: 'paraiba-sumario',
  titulo: 'Rio Paraíba do Sul — trecho paulista, Funil e Santa Cecília',
  largura: 1960,
  altura: 470,
  // o desenho é largo e a folha o reduz: textos um pouco maiores (símbolos e linhas do tamanho de sempre)
  escalaTexto: 1.15,
  fonte: 'ONS',
  semMapa: true,
  cotas: true,
  ligacoes: [
    // formadores: Paraitinga e Paraibuna chegam ao reservatório Paraibuna/Paraitinga
    { tipo: 'rio', pontos: [[30, 110], [110, 110], [110, Y - 12], [160, Y - 12]], setas: [0.55], rotulo: { texto: 'Rio Paraitinga', x: 120, y: 158, ancora: 'start' } },
    { tipo: 'rio', pontos: [[30, 380], [110, 380], [110, Y + 12], [160, Y + 12]], setas: [0.55], rotulo: { texto: 'Rio Paraibuna', x: 120, y: 372, ancora: 'start' } },
    { tipo: 'rio', pontos: [[312, Y], [420, Y]], valor: { space: 9001, v: deflu, x: 366, y: Y - 12, semTexto: true } },
    // de Santa Branca a Funil (o Jaguari deságua nela)
    { tipo: 'rio', pontos: [[572, Y], [1420, Y]], setas: [0.22, 0.52, 0.8, 0.97], valor: { space: 9002, v: deflu, x: 624, y: Y - 12, semTexto: true }, rotulo: { texto: 'Rio Paraíba do Sul', x: 640, y: Y - 12 } },
    { tipo: 'rio', pontos: [[865, 130], [865, Y]], valor: { space: 9003, v: deflu, x: 877, y: 192, ancora: 'start', semTexto: true }, rotulo: { texto: 'Rio Jaguari', x: 877, y: 210, ancora: 'start' } },
    // transposição Jaguari → Atibainha (Sabesp; na falta, SSD; sem retorno)
    { tipo: 'tunel', pontos: [[791, 110], [607, 110]], valor: { space: 44, v: vazao, x: 699, y: 100 } },
    // Funil → Santa Cecília
    { tipo: 'rio', pontos: [[1572, Y], [1690, Y]], valor: { space: 9004, v: deflu, x: 1636, y: Y - 12, semTexto: true } },
    // bombeamento de Santa Cecília para o Rio Piraí (Santana) e o Guandu
    { tipo: 'tunel', pontos: [[1770, Y - 24], [1770, 150]], valor: { space: 9101, v: vazao, x: 1782, y: 196, ancora: 'start', rotulo: 'bombeada' } },
    // o rio segue para o trecho fluminense
    { tipo: 'rio', pontos: [[1842, Y], [1955, Y]], setas: [0.9], valor: { space: 9005, v: deflu, x: 1898, y: Y - 12, semTexto: true }, rotulo: { texto: 'segue para o RJ', x: 1898, y: Y + 30 } },
  ],
  nos: [
    // afluência e defluência de cada estrutura junto dela (o número do rio, a defluência, fica só aqui: semTexto acima)
    represa(9001, 240, Y, { nome: 'Paraibuna/Paraitinga', vazoes: {} }),
    represa(9002, 500, Y, { vazoes: {} }),
    represa(9003, 865, 110, { vazoes: { dx: 75, dy: -2, ancora: 'start' } }),
    represa(9004, 1500, Y, { vazoes: { dx: 40 } }),
    represa(9005, 1770, Y, { vazoes: { dy: 80 } }),
    { tipo: 'estrutura', prefixo: 'Sistema Cantareira', nome: 'Atibainha', x: 595, y: 111, rotulo: 'esquerda' },
    // postos do SIBH: nos formadores e ao longo do Paraíba do Sul, de lados alternados para os textos não se
    // encostarem; o valor fica do mesmo lado do nome (por fora dele), para não parecer do posto vizinho
    posto(664, 62, 110, 'acima', ACIMA),
    posto(792, 62, 380, 'abaixo', ABAIXO),
    posto(33858, 700, Y, 'abaixo', ABAIXO),
    posto(660, 810, Y, 'acima', ACIMA),
    posto(667, 920, Y, 'abaixo', ABAIXO),
    posto(671, 1030, Y, 'acima', ACIMA),
    posto(673, 1140, Y, 'abaixo', ABAIXO),
    posto(821, 1250, Y, 'acima', ACIMA),
    posto(26129, 1360, Y, 'abaixo', ABAIXO),
  ],
  textos: [
    { texto: 'para o Rio Piraí (Santana) e o Guandu', x: 1770, y: 136 },
    { texto: 'SP  │  RJ', x: 1430, y: 392 },
  ],
};
