import { DIAGRAMA_ALTO_TIETE, ESTRUTURAS_EMAE, ehEstruturaEmae } from '@/conteudo/diagrama-alto-tiete';
import { chaveComporta, ehPostoSibh, paresDoDiagrama, pluviometrosDe, SITUACOES_POSTO, VD } from '@/conteudo/diagramas-unifilares';
import { MAPA_PLANILHA, volumeUtil } from '@/conteudo/sumario-automatico-tp';
import { lembrar } from '../integracoes/cache';
import { hojeSp } from '../integracoes/comum';
import { emaeSaisp, instanteDaPosicao, numeroPlanilha, slotsHorarios } from '../integracoes/emae-saisp';
import { cotasAlerta, ultimoEventoBarragens, type EventoBarragem } from '../integracoes/sibh-medicoes';
import { diaSp, horaSp, leiturasPostos } from './cantareira-operacao';
import { valoresDiagrama } from './painel-interativo';
import { chuvaPluviometros, type Valores } from './paraiba-do-sul';
import { classificar } from './situacao-rios';

/**
 * Painel de Segurança Hídrica — diagrama da Bacia do Alto Tietê
 * (conteudo/diagrama-alto-tiete.ts: Sistema Produtor Alto Tietê +
 * Tietê–Pinheiros). Valores no formato dos outros diagramas (chave → { valor,
 * data, hora? }):
 *   - represas, túneis, elevatórias e captações da Sabesp: <local>:<variável> do SSD;
 *   - postos do SIBH: sibh-nivel/sibh-vazao:<id>, cotas e situação (como no
 *     diagrama do Piracicaba) e, hoje, sibh-var1h:<id> e sibh-tend:<id>;
 *   - pluviômetros do SIBH: chuva24/chuva72/chuvames:sibh:<id>;
 *   - Billings e estruturas da EMAE: <código 92xx>:12 (cota IGG), :3 (vazão) e
 *     :10 (volume útil), da planilha horária no SAISP — só hoje — com a data e
 *     a hora da leitura de cada estrutura;
 *   - comportas da Penha e da Barragem Móvel: comporta:<barragem>:<comporta>
 *     (1 aberta, 0 fechada), do último evento no SIBH — só hoje — com a data e
 *     a hora da manobra.
 *
 * Tudo das consultas em lote e em cache que já existem: leituras dos postos
 * (5 min), chuva (5 min), cotas (1 dia) e a planilha da EMAE (2 min, a mesma
 * consulta do Sumário Executivo do Tietê–Pinheiros). Uma fonte fora não derruba
 * as outras.
 */

const SERVICO = 'painel-alto-tiete';
/** Tela pública: passado esse tempo, a cópia guardada em vez de esperar a fonte. */
const ESPERA_MAX_SEG = 8;
/** Valores da planilha da EMAE: a cópia vale 2 min (o mesmo tempo da planilha guardada). */
const TTL_EMAE_SEG = 120;
/** Comportas: a cópia vale 5 min (o tempo do Sumário Executivo do Tietê–Pinheiros). */
const TTL_COMPORTAS_SEG = 300;

const arred2 = (v: number) => Math.round(v * 100) / 100;

const PARES = new Set(paresDoDiagrama(DIAGRAMA_ALTO_TIETE));
const POSTOS = [...new Set(DIAGRAMA_ALTO_TIETE.nos.filter(ehPostoSibh).map((n) => n.sibh.id))].sort((a, b) => a - b);
const IDS_POSTOS = new Set(POSTOS);
const PLUVIOMETROS = new Set(pluviometrosDe(DIAGRAMA_ALTO_TIETE));

/** Só o que está no diagrama (o único que a API consulta); os códigos da EMAE não vão ao SSD. */
export const filtrarAltoTiete = (pares: string[], sibh: number[], pluvio: number[]) => ({
  pares: [...new Set(pares)]
    .filter((p) => PARES.has(p))
    .map((p) => p.split(':').map(Number) as [number, number])
    .filter(([space]) => !ehEstruturaEmae(space)),
  emae: [...new Set(pares)].some((p) => PARES.has(p) && ehEstruturaEmae(Number(p.split(':')[0]))),
  sibh: [...new Set(sibh)].filter((id) => IDS_POSTOS.has(id)),
  pluvio: [...new Set(pluvio)].filter((id) => PLUVIOMETROS.has(id)),
});

export const postoDoAltoTiete = (id: number) => IDS_POSTOS.has(id);

/** Barragens com comportas no diagrama (id no SIBH). */
const BARRAGENS = DIAGRAMA_ALTO_TIETE.nos.flatMap((n) => (n.tipo !== 'reservatorio' && n.comportas ? [n.comportas.barragem] : []));

/** Valores do SSD das represas, túneis, elevatórias e captações da Sabesp no diagrama. */
export const valoresSsdAltoTiete = (pares: [number, number][], data: string) => (pares.length ? valoresDiagrama(pares, data) : Promise.resolve({}));

/**
 * Planilha horária da EMAE (dia operacional `aba`, dd/mm/aaaa) → valores do
 * diagrama (código 92xx): de cada estrutura, a última hora já lançada com valor
 * naquela coluna (a linha mais recente às vezes vem com uma célula vazia), com
 * a data e a hora dela. Cotas no referencial IGG e volume útil pela curva, como
 * no Sumário Executivo (MAPA_PLANILHA). Célula vazia o dia todo: sem valor.
 */
export function valoresPlanilhaEmae(aba: string, linhas: string[][]): Valores {
  const slots = slotsHorarios(linhas);
  const ultima = (col: number | null) => {
    if (col === null) return null;
    for (let i = slots.length - 1; i >= 0; i--) {
      const v = numeroPlanilha(slots[i]?.[col]);
      const t = instanteDaPosicao(aba, i);
      if (v !== null && Number.isFinite(t)) return { v, quando: { data: diaSp(t), hora: horaSp(t) } };
    }
    return null;
  };
  const saida: Valores = {};
  for (const { space, nome } of ESTRUTURAS_EMAE) {
    const m = MAPA_PLANILHA.find((x) => x.nome === nome);
    if (!m) continue;
    const c = ultima(m.cota);
    if (c) {
      saida[`${space}:${VD.nivel}`] = { valor: arred2(c.v + m.igg), ...c.quando };
      const p = m.volumeUtil ? volumeUtil(m.volumeUtil, c.v) : null;
      if (p !== null) saida[`${space}:${VD.volumePct}`] = { valor: p, ...c.quando };
    }
    const q = ultima(m.vazao);
    if (q) saida[`${space}:${VD.vazao}`] = { valor: q.v, ...q.quando };
  }
  return saida;
}

/**
 * Billings e estruturas da EMAE: só no dia de hoje (o dia operacional atual da
 * planilha; antes de a EMAE lançar as 07h, o anterior, com "*"). A planilha vem
 * da mesma consulta guardada do Sumário Executivo; sem banco. Passados 8 s, a
 * cópia guardada em vez de esperar o SAISP.
 */
export async function valoresEmaeHoje(data: string): Promise<Valores> {
  if (data !== hojeSp()) return {};
  const l = await lembrar(
    SERVICO,
    'emae',
    TTL_EMAE_SEG,
    async () => {
      const p = await emaeSaisp('', Date.now());
      if (!p.ok) throw new Error(p.erro);
      return valoresPlanilhaEmae(p.aba, p.linhas);
    },
    { esperaMaxSeg: ESPERA_MAX_SEG, validadeMaxSeg: 6 * 3600 },
  );
  return l?.valor ?? {};
}

/**
 * Último evento de comportas de cada barragem → valores do diagrama: 1 aberta
 * ("true"), 0 fechada ("false"), com a data e a hora da manobra. Outro status, ou
 * comporta fora do evento: sem valor (o diagrama mostra "sem informação").
 */
export function valoresComportas(eventos: EventoBarragem[]): Valores {
  const saida: Valores = {};
  for (const e of eventos) {
    if (typeof e.id !== 'number') continue;
    const t = e.inicio ? Date.parse(e.inicio) : NaN;
    for (const c of e.comportas) {
      if (c.status !== 'true' && c.status !== 'false') continue;
      saida[chaveComporta(e.id, c.id)] = { valor: c.status === 'true' ? 1 : 0, data: Number.isFinite(t) ? diaSp(t) : '', ...(Number.isFinite(t) ? { hora: horaSp(t) } : {}) };
    }
  }
  return saida;
}

/**
 * Comportas das barragens do diagrama: só no dia de hoje (o SIBH não publica o
 * histórico de manobras). Uma consulta para todas, guardada 5 min; passados 8 s,
 * a cópia guardada em vez de esperar o SIBH.
 */
export async function valoresComportasHoje(data: string): Promise<Valores> {
  if (data !== hojeSp() || !BARRAGENS.length) return {};
  const l = await lembrar(SERVICO, 'comportas', TTL_COMPORTAS_SEG, async () => valoresComportas(await ultimoEventoBarragens(BARRAGENS)), {
    esperaMaxSeg: ESPERA_MAX_SEG,
    validadeMaxSeg: 6 * 3600,
  });
  return l?.valor ?? {};
}

/**
 * Postos (nível, vazão, cotas, situação e, hoje, a tendência em ~1 h) e
 * pluviômetros do SIBH. A situação vem do nível mostrado comparado às cotas de
 * referência do posto; sem nível ou sem cotas, nenhuma situação (nunca
 * "normal" por falta de dado).
 */
export async function valoresPostosAltoTiete(data: string, p: { sibh: number[]; pluvio: number[] }): Promise<Valores> {
  const [leituras, chuva, cotas] = await Promise.all([
    leiturasPostos(p.sibh, data, ESPERA_MAX_SEG, true).catch(() => ({}) as Valores),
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
    if (n && Object.values(c).some((v) => v !== null)) saida[`sibh-situacao:${id}`] = { valor: SITUACOES_POSTO.indexOf(classificar(n.valor, c).situacao), data: n.data, hora: n.hora };
  }
  return saida;
}
