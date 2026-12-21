import 'server-only';
import { SALA_PARAIBA } from '../boletins-sala/paraiba';

/**
 * Sumário Executivo do Rio Paraíba do Sul na área da Sala de Situação Vale do
 * Paraíba, como os sumários do Tietê–Pinheiros e do Ribeira: nada é guardado.
 * A página busca nas APIs os dados da referência (cada seção à parte, pela rota
 * api/acesso/sumario_paraiba/secao), o operador edita na tela, gera o PDF e o
 * cadastra como boletim do tipo abaixo (publicado em /boletins/paraiba-do-sul).
 */

export const SALA_SUMARIO_PARAIBA = SALA_PARAIBA;
/** Quem elabora o sumário (o mesmo dos outros sumários executivos). */
export const PERMISSAO_SUMARIO_PARAIBA = 'criar_boletim';
/** Tipo de boletim em que o PDF é cadastrado e publicado no site (/boletins/paraiba-do-sul). */
export const TIPO_SUMARIO_PARAIBA = 'sumario-paraiba';
