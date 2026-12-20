import 'server-only';
import { DIAGRAMA_ALTO_TIETE, ehEstruturaEmae } from '@/conteudo/diagrama-alto-tiete';
import { paresDoDiagrama } from '@/conteudo/diagramas-unifilares';
import { valoresComportasEm, valoresEmaeEm } from '../hidrologia/alto-tiete';
import { ALTO_TIETE_SABESP, valoresDiagramaComSabesp } from '../hidrologia/represas-sabesp';
import { leiturasCota, POSTO_PARAITINGA, POSTO_TAIACUPEBA, situacaoVertimento, VERTEDOR_PARAITINGA, type SituacaoVertimento } from '../hidrologia/vertimento-taiacupeba';
import { medicoes } from '../integracoes/sibh-medicoes';
import { erroSeguro, log } from '../log';
import { descargas, FONTE_SIBH, FONTE_SSD, reservatorios, valoresDoDiagramaEm, type RepresaSsd } from './sumario-cantareira';
import { diaSp, type Descargas, type LinhaDescarga, type Reservatorios, type ValoresDiagrama } from './sumario-cantareira-regras';
import { statusDescarga } from './sumario-cantareira-textos';
import { operacionaisDe, textoOperacionais, textoVazaoVertida, textoVertimento, textoVertimentoParaitinga, type OperacionaisTaiacupeba } from './sumario-tiete-pinheiros-textos';

/**
 * Dados do Sumário Executivo de Cheias do Tietê–Pinheiros (área restrita, o
 * HTML de /acesso/sumario_executivo_cheias) que o próprio HTML não busca no
 * SIBH nem na EMAE, todos na Referência 2 (o horário do boletim):
 *   - represas do Sistema Produtor Alto Tietê: situação (cota, volume,
 *     afluência, defluência e variação de volume) e execução das descargas,
 *     como no Sumário Executivo do Sistema Cantareira (as mesmas funções), pela
 *     API da Sabesp nos dados das 07h (pedido da Sala em 18/12/2026; o SSD, com
 *     os mesmos números, só depois das 09h, fica de reserva: entra no valor que a
 *     Sabesp não tiver, não publicar ou quando ela estiver fora);
 *   - Taiaçupeba no diagnóstico executivo: vertimento pelo vertedor livre (cota
 *     do posto 1000019 do SIBH e a fórmula da planilha Vazoes_Vertimento_SPAT_OAR)
 *     e os dados operacionais da Sabesp (afluência, ETA e transferência
 *     Jundiaí–Taiaçupeba);
 *   - valores do diagrama da Bacia do Alto Tietê (o do Painel de Segurança
 *     Hídrica) naquele instante.
 * Tudo pelos caches que já existem (Sabesp, SSD, SIBH, planilha da EMAE, comportas).
 */

const SERVICO = 'sumario_tiete_pinheiros';
const HORA = 3_600_000;
/** O dia D da Sabesp é o período de 07h de D−1 às 07h de D: antes das 07h, os dados são os do dia anterior. */
const FECHA_SABESP_MS = 7 * HORA;
/** Histórico de cotas de Taiaçupeba lido para achar o início do vertimento. */
const JANELA_VERTIMENTO_MS = 72 * HORA;
/** Referência recente (o dado ainda pode chegar): cache curto; referência passada: o período já fechou. */
const ttl = (ref: number) => (Date.now() - ref < 2 * HORA ? 300 : 86_400);

/** Represas das tabelas de represas e de descargas (pedido da Sala em 17/12/2026: as 5 do Sistema Alto Tietê). */
export const REPRESAS_ALTO_TIETE: readonly RepresaSsd[] = [
  { nome: 'Ponte Nova', space: 26 },
  { nome: 'Paraitinga', space: 23 },
  { nome: 'Biritiba', space: 14 },
  { nome: 'Jundiaí', space: 21 },
  { nome: 'Taiaçupeba', space: 32 },
];

export type Taiacupeba = {
  /** Vertimento pelo vertedor livre na referência (cotas do posto 1000019). */
  situacao: SituacaoVertimento;
  /** Dados operacionais da Sabesp (null: a Sabesp não respondeu). */
  operacionais: OperacionaisTaiacupeba | null;
  /**
   * As frases do diagnóstico executivo. vazaoVertida: só a vazão vertida na referência (null sem vertimento),
   * para a página juntá-la ao início constatado pela equipe de campo, quando a Sala o informa.
   */
  textos: { vertimento: string; vazaoVertida: string | null; operacionais: string };
};

export type RepresasAltoTiete = {
  /**
   * Dia da Sabesp da referência (AAAA-MM-DD): o período de 07h do dia anterior às
   * 07h dele (cota e volume das 07h; vazões, médias do período). Os valores são do
   * último dia publicado até ele.
   */
  data: string;
  reservatorios: Reservatorios;
  descargas: Descargas & { linhas: (LinhaDescarga & { status: string })[] };
  taiacupeba: Taiacupeba;
  /**
   * Vertimento de Paraitinga pelo vertedor livre (cotas do posto 1000281 e a fórmula da planilha). textos.vertimento:
   * a frase do diagnóstico (null: sem vertimento a citar); vazaoVertida: só a vazão vertida na referência, para a
   * página juntá-la ao início constatado pela equipe de campo.
   */
  paraitinga: { situacao: SituacaoVertimento; textos: { vertimento: string | null; vazaoVertida: string | null } };
};

/** Situação das represas do Alto Tietê, das descargas (o status pelas regras do Cantareira) e de Taiaçupeba na referência. */
export async function represasAltoTiete(ref: number): Promise<RepresasAltoTiete> {
  const t = Math.min(ref, Date.now());
  const tSabesp = t - FECHA_SABESP_MS;
  const pontos = ALTO_TIETE_SABESP.pontos;
  const [r, d, taiacupeba, paraitinga] = await Promise.all([
    reservatorios(tSabesp, REPRESAS_ALTO_TIETE, pontos),
    descargas(tSabesp, REPRESAS_ALTO_TIETE, pontos),
    taiacupebaEm(t),
    paraitingaEm(t),
  ]);
  return { data: diaSp(tSabesp), reservatorios: r, descargas: { ...d, linhas: d.linhas.map((l) => ({ ...l, status: statusDescarga(l) })) }, taiacupeba, paraitinga };
}

/**
 * Taiaçupeba na referência: as cotas do posto 1000019 nas 72 h até ela (o início
 * do vertimento) e os dados operacionais da Sabesp do dia (os mesmos das tabelas).
 */
async function taiacupebaEm(t: number): Promise<Taiacupeba> {
  const data = diaSp(t - FECHA_SABESP_MS);
  const chave = `taiacupeba72h:${Math.floor(t / 600_000)}`;
  const [med, ds] = await Promise.all([
    medicoes(SERVICO, { [chave]: { ids: [POSTO_TAIACUPEBA], ini: t - JANELA_VERTIMENTO_MS, fim: t, grupo: 'minute', ttlSeg: ttl(t), timeoutMs: 40_000 } })
      .then((r) => r[chave] ?? null)
      .catch((e) => {
        log.warn('sumario_tp_taiacupeba', { fonte: FONTE_SIBH, erro: erroSeguro(e) });
        return null;
      }),
    ALTO_TIETE_SABESP.dias(data).catch(() => null),
  ]);
  const situacao: SituacaoVertimento = med === null ? { estado: 'sem-dado' } : situacaoVertimento(leiturasCota(med), t);
  const operacionais = ds === null ? null : operacionaisDe(ds, data);
  return {
    situacao,
    operacionais,
    textos: {
      vertimento: textoVertimento(situacao, t),
      vazaoVertida: textoVazaoVertida(situacao),
      operacionais: textoOperacionais(operacionais, data),
    },
  };
}

/**
 * Paraitinga na referência: as cotas do posto 1000281 nas 72 h até ela (o início do vertimento), na fórmula
 * do vertedor de Paraitinga da planilha. Pedido da Sala em 20/12/2026.
 */
async function paraitingaEm(t: number): Promise<RepresasAltoTiete['paraitinga']> {
  const chave = `paraitinga72h:${Math.floor(t / 600_000)}`;
  const med = await medicoes(SERVICO, { [chave]: { ids: [POSTO_PARAITINGA], ini: t - JANELA_VERTIMENTO_MS, fim: t, grupo: 'minute', ttlSeg: ttl(t), timeoutMs: 40_000 } })
    .then((r) => r[chave] ?? null)
    .catch((e) => {
      log.warn('sumario_tp_paraitinga', { fonte: FONTE_SIBH, erro: erroSeguro(e) });
      return null;
    });
  const situacao: SituacaoVertimento =
    med === null ? { estado: 'sem-dado' } : situacaoVertimento(leiturasCota(med, POSTO_PARAITINGA), t, { vertedor: VERTEDOR_PARAITINGA });
  return { situacao, textos: { vertimento: textoVertimentoParaitinga(situacao, t), vazaoVertida: textoVazaoVertida(situacao) } };
}

/** Pares (local e variável, nos códigos do SSD) do diagrama; as estruturas da EMAE, códigos 92xx, vêm da planilha. */
const PARES_SSD = paresDoDiagrama(DIAGRAMA_ALTO_TIETE)
  .map((p) => p.split(':').map(Number) as [number, number])
  .filter(([space]) => !ehEstruturaEmae(space));

export type DiagramaAltoTiete = Pick<ValoresDiagrama, 'data' | 'instante' | 'valores'> & { coletadoEm: string; mensagem?: string };

/**
 * Valores do diagrama da Bacia do Alto Tietê no instante (no máximo agora):
 * represas e túneis pela API da Sabesp (dado das 07h; o que ela não tiver ou não
 * publicar vem do SSD, par a par), postos e chuva do SIBH até o
 * instante (como no diagrama do sumário do Cantareira), Billings e estruturas
 * da EMAE na última hora lançada até ele e as comportas que valem nele. Uma
 * fonte fora não derruba as outras: fica sem valor ("—") e entra na mensagem.
 */
export async function diagramaAltoTieteEm(instante: number): Promise<DiagramaAltoTiete> {
  const t = Math.min(instante, Date.now());
  const [base, emae, comportas] = await Promise.all([
    valoresDoDiagramaEm(DIAGRAMA_ALTO_TIETE, t, 'diagrama-alto-tiete', { pares: PARES_SSD, soComCota: true, represas: valoresDiagramaComSabesp }),
    valoresEmaeEm(t).catch(() => ({})),
    valoresComportasEm(t).catch(() => ({})),
  ]);
  const falhas = [
    base.ssdVazio && `${FONTE_SSD} sem dados`,
    base.semPostos && `${FONTE_SIBH} indisponível (postos sem valor)`,
    base.semChuva && `${FONTE_SIBH} (chuva) indisponível`,
    !Object.keys(emae).length && 'EMAE (SAISP) sem dados para o instante',
  ].filter(Boolean);
  return {
    data: diaSp(t),
    instante: new Date(t).toISOString(),
    coletadoEm: new Date().toISOString(),
    valores: { ...base.valores, ...emae, ...comportas },
    ...(falhas.length ? { mensagem: `${falhas.join('; ')}.` } : {}),
  };
}
