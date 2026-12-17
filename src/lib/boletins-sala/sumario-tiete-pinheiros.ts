import 'server-only';
import { DIAGRAMA_ALTO_TIETE, ehEstruturaEmae } from '@/conteudo/diagrama-alto-tiete';
import { paresDoDiagrama } from '@/conteudo/diagramas-unifilares';
import { valoresComportasEm, valoresEmaeEm } from '../hidrologia/alto-tiete';
import { descargas, FONTE_SIBH, FONTE_SSD, reservatorios, valoresDoDiagramaEm, type RepresaSsd } from './sumario-cantareira';
import { diaSp, type Descargas, type LinhaDescarga, type Reservatorios, type ValoresDiagrama } from './sumario-cantareira-regras';
import { statusDescarga } from './sumario-cantareira-textos';

/**
 * Dados do Sumário Executivo de Cheias do Tietê–Pinheiros (área restrita, o
 * HTML de /acesso/sumario_executivo_cheias) que o próprio HTML não busca no
 * SIBH nem na EMAE, todos na Referência 2 (o horário do boletim):
 *   - represas do Sistema Produtor Alto Tietê: situação (cota, volume,
 *     afluência, defluência e variação de volume) e execução das descargas,
 *     como no Sumário Executivo do Sistema Cantareira (as mesmas funções);
 *   - valores do diagrama da Bacia do Alto Tietê (o do Painel de Segurança
 *     Hídrica) naquele instante.
 * Tudo pelos caches que já existem (SSD, SIBH, planilha da EMAE, comportas).
 */

/** Represas das tabelas de represas e de descargas (pedido da Sala em 17/12/2026: as 5 do Sistema Alto Tietê). */
export const REPRESAS_ALTO_TIETE: readonly RepresaSsd[] = [
  { nome: 'Ponte Nova', space: 26 },
  { nome: 'Paraitinga', space: 23 },
  { nome: 'Biritiba', space: 14 },
  { nome: 'Jundiaí', space: 21 },
  { nome: 'Taiaçupeba', space: 32 },
];

export type RepresasAltoTiete = {
  /** Dia da referência (AAAA-MM-DD): os valores são do último dia até ele (médias diárias). */
  data: string;
  reservatorios: Reservatorios;
  descargas: Descargas & { linhas: (LinhaDescarga & { status: string })[] };
};

/** Situação das represas do Alto Tietê e das descargas no dia da referência (o status pelas regras do Cantareira). */
export async function represasAltoTiete(ref: number): Promise<RepresasAltoTiete> {
  const t = Math.min(ref, Date.now());
  const [r, d] = await Promise.all([reservatorios(t, REPRESAS_ALTO_TIETE), descargas(t, REPRESAS_ALTO_TIETE)]);
  return { data: diaSp(t), reservatorios: r, descargas: { ...d, linhas: d.linhas.map((l) => ({ ...l, status: statusDescarga(l) })) } };
}

/** Pares do SSD do diagrama (as estruturas da EMAE, códigos 92xx, vêm da planilha). */
const PARES_SSD = paresDoDiagrama(DIAGRAMA_ALTO_TIETE)
  .map((p) => p.split(':').map(Number) as [number, number])
  .filter(([space]) => !ehEstruturaEmae(space));

export type DiagramaAltoTiete = Pick<ValoresDiagrama, 'data' | 'instante' | 'valores'> & { coletadoEm: string; mensagem?: string };

/**
 * Valores do diagrama da Bacia do Alto Tietê no instante (no máximo agora):
 * represas e túneis da Sabesp (SSD do dia), postos e chuva do SIBH até o
 * instante (como no diagrama do sumário do Cantareira), Billings e estruturas
 * da EMAE na última hora lançada até ele e as comportas que valem nele. Uma
 * fonte fora não derruba as outras: fica sem valor ("—") e entra na mensagem.
 */
export async function diagramaAltoTieteEm(instante: number): Promise<DiagramaAltoTiete> {
  const t = Math.min(instante, Date.now());
  const [base, emae, comportas] = await Promise.all([
    valoresDoDiagramaEm(DIAGRAMA_ALTO_TIETE, t, 'diagrama-alto-tiete', { pares: PARES_SSD, soComCota: true }),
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
