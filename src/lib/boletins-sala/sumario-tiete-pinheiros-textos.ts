import { VAR } from '../hidrologia/painel-interativo';
import { ALTO_TIETE_SABESP, ELEMENTO_AT, type DiaSabesp } from '../hidrologia/represas-sabesp';
import { VERTEDOR_PARAITINGA, VERTEDOR_TAIACUPEBA, type SituacaoVertimento, type Vertedor } from '../hidrologia/vertimento-taiacupeba';
import { somarDias } from '../integracoes/comum';
import { paraCampo } from './sumario-cantareira-regras';

/**
 * Frases do diagnóstico executivo do Sumário Executivo de Cheias do
 * Tietê–Pinheiros sobre Taiaçupeba (pedido da Sala em 18/12/2026), no modelo:
 *   "Às 06h10 do dia 17/12, foi constatado o início do vertimento da represa
 *    pelo vertedor livre, com vazão estimada de 0,49 m³/s. Às 07h do dia 18/12,
 *    a vazão vertida nesta represa é de 1,63 m³/s."
 *   "Os dados operacionais do dia anterior indicam vazão média afluente de
 *    26,15 m³/s e vazão de saída pela ETA de 14,13 m³/s. A transferência
 *    Jundiaí–Taiaçupeba permanece fechada."
 * Só com os dados: sem leitura, a frase diz que não há dado (nunca zero, nunca
 * "fechada" ou "sem vertimento" por falta de informação).
 */

const num = (v: number, casas: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Instante → "07h" ou "06h10" (Brasília). */
export function horaTexto(ms: number): string {
  const c = paraCampo(ms);
  const [h, m] = [c.slice(11, 13), c.slice(14, 16)];
  return m === '00' ? `${h}h` : `${h}h${m}`;
}

/** Instante ou "AAAA-MM-DD" → "17/12". */
export function diaTexto(d: number | string): string {
  const c = typeof d === 'number' ? paraCampo(d) : d;
  return `${c.slice(8, 10)}/${c.slice(5, 7)}`;
}

const quando = (ms: number) => `${horaTexto(ms)} do dia ${diaTexto(ms)}`;

/** "de 1,63 m³/s"; vertimento abaixo de 0,005 m³/s: "inferior a 0,01 m³/s" (não sai "0,00" para vertimento que existe). */
function vazaoTexto(q: number): string {
  return q > 0 && q < 0.005 ? 'inferior a 0,01 m³/s' : `de ${num(q, 2)} m³/s`;
}

/** A represa nas frases do vertimento: nome, posto do SIBH (prefixo) e vertedor. */
export type RepresaVertimento = { nome: string; prefixo: string; vertedor: Vertedor };
export const REPRESA_TAIACUPEBA: RepresaVertimento = { nome: 'Taiaçupeba', prefixo: '1000019', vertedor: VERTEDOR_TAIACUPEBA };
export const REPRESA_PARAITINGA: RepresaVertimento = { nome: 'Paraitinga', prefixo: '1000281', vertedor: VERTEDOR_PARAITINGA };

/**
 * Só a vazão vertida na referência ("Às 07h do dia 18/12, a vazão vertida nesta represa é de 1,63 m³/s."), quando
 * a represa está vertendo: a página a junta ao início constatado pela equipe de campo, quando a Sala o informa.
 */
export function textoVazaoVertida(s: SituacaoVertimento): string | null {
  return s.estado === 'vertendo' ? `Às ${quando(s.atual.t)}, a vazão vertida nesta represa é ${vazaoTexto(s.atual.vazao)}.` : null;
}

/** Vertimento da represa (padrão: Taiaçupeba) na referência: início (ou desde quando), vazão vertida agora, ou encerramento. */
export function textoVertimento(s: SituacaoVertimento, ref: number, r: RepresaVertimento = REPRESA_TAIACUPEBA): string {
  const SOLEIRA = `${num(r.vertedor.soleira, 2)} m`;
  switch (s.estado) {
    case 'sem-dado':
      return `Sem leitura da cota da represa ${r.nome} (posto ${r.prefixo} do SIBH) até as ${quando(ref)}: não é possível confirmar se há vertimento.`;
    case 'vertendo': {
      const agora = textoVazaoVertida(s);
      if (s.desde === 'inicio')
        return `Às ${quando(s.inicio.t)}, foi constatado o início do vertimento da represa ${r.nome} pelo vertedor livre, com vazão estimada ${vazaoTexto(s.inicio.vazao)}. ${agora}`;
      if (s.desde === 'lacuna')
        return `A represa ${r.nome} verte pelo vertedor livre desde pelo menos as ${quando(s.inicio.t)} (sem leituras do posto ${r.prefixo} imediatamente antes). ${agora}`;
      return `A represa ${r.nome} verte pelo vertedor livre desde antes das ${quando(s.inicio.t)} (início anterior ao período consultado). ${agora}`;
    }
    case 'sem-vertimento':
      return s.fim
        ? `Às ${quando(s.fim.t)}, a cota da represa ${r.nome} voltou à soleira do vertedor livre (${SOLEIRA}) ou abaixo dela, encerrando o vertimento. Às ${quando(s.atual.t)}, a cota é de ${num(s.atual.cota, 2)} m, sem vertimento.`
        : `Às ${quando(s.atual.t)}, a represa ${r.nome} registra cota de ${num(s.atual.cota, 2)} m, sem vertimento pelo vertedor livre (soleira em ${SOLEIRA}).`;
  }
}

/**
 * Dados operacionais de Taiaçupeba na Sabesp: o dia (AAAA-MM-DD, período de 07h
 * do dia anterior às 07h dele), a vazão afluente, a captada pela ETA Taiaçupeba e
 * a vazão da estação da transferência Jundiaí–Taiaçupeba nele e no dia anterior.
 */
export type OperacionaisTaiacupeba = {
  data: string;
  afluente: number | null;
  eta: number | null;
  transferencia: number | null;
  transferenciaAntes: number | null;
};

/** Local de Taiaçupeba no SSD (o das tabelas). */
const TAIACUPEBA = 32;

/**
 * Afluência de Taiaçupeba, vazão captada pela ETA Taiaçupeba e vazão da estação da
 * transferência Jundiaí–Taiaçupeba no último dia publicado até `data` (e a da
 * transferência no dia anterior a ele, para o "permanece"). A estação mede o canal:
 * desde 16/12/2026 marca 0 enquanto o Túnel 3 (dado operacional da Sabesp, o da
 * defluência de Jundiaí no SSD) seguiu com 1 a 2,4 m³/s; a Sala deu a transferência
 * como fechada nesses dias, como a estação.
 */
export function operacionaisDe(ds: DiaSabesp[], data: string): OperacionaisTaiacupeba | null {
  const v = (dia: DiaSabesp | undefined, chave: string) => dia?.valores[chave] ?? null;
  const afluente = (dia: DiaSabesp) => ALTO_TIETE_SABESP.valor(dia.valores, TAIACUPEBA, VAR.afluente);
  const eta = `${ELEMENTO_AT.etaTaiacupeba}:687`; // Vazão Captada
  const transf = `${ELEMENTO_AT.transferenciaJundiaiTaiacupeba}:3`; // Vazão
  const dia = ds.filter((x) => x.data <= data && (afluente(x) !== null || v(x, eta) !== null || v(x, transf) !== null)).at(-1);
  if (!dia) return null;
  const antes = ds.find((x) => x.data === somarDias(dia.data, -1));
  return { data: dia.data, afluente: afluente(dia), eta: v(dia, eta), transferencia: v(dia, transf), transferenciaAntes: v(antes, transf) };
}

/** "Os dados operacionais do dia anterior indicam …" e a situação da transferência Jundiaí–Taiaçupeba. `dataRef`: o dia da Sabesp da referência. */
export function textoOperacionais(op: OperacionaisTaiacupeba | null, dataRef: string): string {
  if (!op) return 'Sem dados operacionais de Taiaçupeba na Sabesp.';
  const partes = [
    op.afluente !== null ? `vazão média afluente de ${num(op.afluente, 2)} m³/s` : null,
    op.eta !== null ? `vazão de saída pela ETA de ${num(op.eta, 2)} m³/s` : null,
  ].filter((p): p is string => p !== null);
  const abertura = op.data === dataRef ? 'Os dados operacionais do dia anterior indicam' : `Os dados operacionais mais recentes da Sabesp (até as 07h do dia ${diaTexto(op.data)}) indicam`;
  const vazoes = partes.length ? `${abertura} ${partes.join(' e ')}.` : 'Sem dados de vazão afluente e de saída pela ETA de Taiaçupeba na Sabesp.';
  const transferencia = textoTransferencia(op);
  return transferencia ? `${vazoes} ${transferencia}` : vazoes;
}

/**
 * Só a situação da transferência Jundiaí–Taiaçupeba (o diagnóstico do sumário, desde 21/12/2026, sem as vazões
 * afluente e da ETA). Sem o dado da transferência, não há frase (pedido da Sala em 20/12/2026): null.
 */
export function textoTransferencia(op: OperacionaisTaiacupeba | null): string | null {
  const t = op?.transferencia ?? null;
  if (t === null) return null;
  return t > 0
    ? `A transferência Jundiaí–Taiaçupeba registrou vazão média de ${num(t, 2)} m³/s.`
    : op?.transferenciaAntes === 0
      ? 'A transferência Jundiaí–Taiaçupeba permanece fechada.'
      : 'A transferência Jundiaí–Taiaçupeba está fechada.';
}

/**
 * Vertimento de Paraitinga no diagnóstico (pedido da Sala em 20/12/2026), pela cota instantânea do posto 1000281
 * e a fórmula da planilha. Diferente de Taiaçupeba, sem vertimento (e sem encerramento recente) não há frase: null.
 */
export function textoVertimentoParaitinga(s: SituacaoVertimento, ref: number): string | null {
  if (s.estado === 'sem-vertimento' && !s.fim) return null;
  return textoVertimento(s, ref, REPRESA_PARAITINGA);
}
