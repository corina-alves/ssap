import { DIAGRAMA_PIRACICABA } from '@/conteudo/diagrama-piracicaba';
import { ehPostoSibh, paresDoDiagrama, pluviometrosDe, SITUACOES_POSTO } from '@/conteudo/diagramas-unifilares';
import { cotasAlerta } from '../integracoes/sibh-medicoes';
import { leiturasPostos } from './cantareira-operacao';
import { chuvaPluviometros, type Valores } from './paraiba-do-sul';
import { valoresDiagramaComSabesp } from './represas-sabesp';
import { classificar } from './situacao-rios';

/**
 * Painel de Segurança Hídrica — diagrama da Bacia do Piracicaba
 * (conteudo/diagrama-piracicaba.ts). Valores no formato dos outros diagramas
 * (chave → { valor, data, hora? }):
 *   - represas, túneis e vazões do Cantareira: <local>:<variável> do SSD;
 *   - postos do SIBH: sibh-nivel:<id> e sibh-vazao:<id> (os mesmos dos outros
 *     diagramas), sibh-cota-<atencao|alerta|emergencia|extravasamento>:<id> (m)
 *     e sibh-situacao:<id> (posição em SITUACOES_POSTO);
 *   - pluviômetros do SIBH: chuva24/chuva72/chuvames:sibh:<id>.
 *
 * Tudo das mesmas consultas em lote e em cache dos outros diagramas: leituras
 * dos postos (5 min), chuva (5 min) e cotas de referência (1 dia).
 */

const SERVICO = 'painel-piracicaba';
/** Tela pública: passado esse tempo, a cópia guardada (da última hora) em vez de esperar o SIBH. */
const ESPERA_MAX_SEG = 8;

const PARES = new Set(paresDoDiagrama(DIAGRAMA_PIRACICABA));
const POSTOS = [...new Set(DIAGRAMA_PIRACICABA.nos.filter(ehPostoSibh).map((n) => n.sibh.id))].sort((a, b) => a - b);
const IDS_POSTOS = new Set(POSTOS);
const PLUVIOMETROS = new Set(pluviometrosDe(DIAGRAMA_PIRACICABA));

/** Só o que está no diagrama (o único que a API consulta). */
export const filtrarPiracicaba = (pares: string[], sibh: number[], pluvio: number[]) => ({
  pares: [...new Set(pares)].filter((p) => PARES.has(p)).map((p) => p.split(':').map(Number) as [number, number]),
  sibh: [...new Set(sibh)].filter((id) => IDS_POSTOS.has(id)),
  pluvio: [...new Set(pluvio)].filter((id) => PLUVIOMETROS.has(id)),
});

export const postoDoPiracicaba = (id: number) => IDS_POSTOS.has(id);

/** Valores das represas e túneis do Cantareira no diagrama (API da Sabesp; o SSD de reserva). */
export const valoresSsdPiracicaba = (pares: [number, number][], data: string) => valoresDiagramaComSabesp(pares, data);

/**
 * Postos (nível, vazão, cotas e situação) e pluviômetros do SIBH. A situação vem
 * do nível mostrado (a leitura mais recente; dia que já acabou: a média do dia)
 * comparado às cotas de referência do posto. Uma fonte fora não derruba as outras.
 */
export async function valoresPostosPiracicaba(data: string, p: { sibh: number[]; pluvio: number[] }): Promise<Valores> {
  const [leituras, chuva, cotas] = await Promise.all([
    leiturasPostos(p.sibh, data, ESPERA_MAX_SEG).catch(() => ({}) as Valores),
    chuvaPluviometros(p.pluvio, data, ESPERA_MAX_SEG).catch(() => ({}) as Valores),
    // todos os postos do diagrama numa consulta só (a mesma chave de cache, peça quem pedir)
    p.sibh.length ? cotasAlerta(SERVICO, POSTOS).catch(() => null) : Promise.resolve(null),
  ]);
  const saida: Valores = { ...leituras, ...chuva };
  for (const id of p.sibh) {
    const c = cotas?.[String(id)];
    if (!c) continue;
    for (const [k, v] of Object.entries(c)) if (v !== null) saida[`sibh-cota-${k}:${id}`] = { valor: v, data };
    const n = leituras[`sibh-nivel:${id}`];
    if (n) saida[`sibh-situacao:${id}`] = { valor: SITUACOES_POSTO.indexOf(classificar(n.valor, c).situacao), data: n.data, hora: n.hora };
  }
  return saida;
}
