/**
 * Situação operacional das estruturas da EMAE pela vazão da planilha horária
 * (as regras do sumário tradicional do Tietê–Pinheiros). Puras: servem ao
 * Sumário Executivo automático (lib/boletins-sala/sumario-automatico-tp.ts) e
 * ao diagrama da Bacia do Alto Tietê (no navegador). Sem vazão: null, nunca
 * "desligado" ou "fechada".
 */

/** Usina Elevatória de Pedreira: negativa → ligado; zero → desligado; positiva (fora da regra) → sem situação. */
export const statusBomba = (q: number | null) => (q === null || q > 0 ? null : q < 0 ? 'Bombeamento ligado' : 'Bombeamento desligado');
/** Usina São Paulo (Traição, vazão de Pinheiros Inferior/Superior): negativa → ligado; zero ou positiva → desligado. */
export const statusUsinaSaoPaulo = (q: number | null) => (q === null ? null : q < 0 ? 'Bombeamento ligado' : 'Bombeamento desligado');
/** Estrutura de Retiro: com vazão → parcialmente aberta; zero → totalmente fechada. */
export const statusRetiro = (q: number | null) => (q === null ? null : q !== 0 ? 'Parcialmente aberta' : 'Totalmente fechada');

export const REGRAS_OPERACAO = { bomba: statusBomba, usinaSp: statusUsinaSaoPaulo, retiro: statusRetiro } as const;
export type RegraOperacao = keyof typeof REGRAS_OPERACAO;
