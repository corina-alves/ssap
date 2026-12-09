/**
 * Fluxo de status dos boletins — só regras, sem banco (usado por lib/boletins.ts e pelos testes).
 *
 * Cada passo exige uma permissão NA SALA do boletim:
 *
 *   rascunho ──enviar_revisao──▶ em_revisao ──aprovar──▶ aprovado ──publicar──▶ publicado
 *      ▲  │                          │                     │  ▲                      │
 *      │  └──publicar (tipo sem revisão obrigatória)───────┼──┼──────────────────────┘
 *      └────────────── devolver ◀────┴─────────────────────┘  └──── despublicar ◀────┘
 *   rascunho/aprovado/publicado ──arquivar──▶ arquivado ──reabrir──▶ rascunho
 *
 * Quem tem a permissão de publicar direto do tipo (PUBLICAR_DIRETO: diários,
 * mensais, sumários) publica do rascunho, da revisão ou de aprovado, mesmo
 * quando o tipo exige revisão.
 */

export const STATUS = ['rascunho', 'em_revisao', 'aprovado', 'publicado', 'arquivado'] as const;
export type Status = (typeof STATUS)[number];
export const ROTULO_STATUS: Record<Status, string> = {
  rascunho: 'Rascunho',
  em_revisao: 'Em revisão',
  aprovado: 'Aprovado',
  publicado: 'Publicado',
  arquivado: 'Arquivado',
};
/** Situações em que o boletim ainda pode ser editado por quem tem editar_boletim. */
export const EDITAVEIS: Status[] = ['rascunho', 'em_revisao'];

export const TRANSICOES = {
  enviar_revisao: { de: ['rascunho'], para: 'em_revisao', permissao: 'editar_boletim', rotulo: 'Enviar para revisão' },
  aprovar: { de: ['em_revisao'], para: 'aprovado', permissao: 'aprovar_boletim', rotulo: 'Aprovar' },
  devolver: { de: ['em_revisao', 'aprovado'], para: 'rascunho', permissao: 'aprovar_boletim', rotulo: 'Devolver para ajustes' },
  publicar: { de: ['aprovado', 'rascunho'], para: 'publicado', permissao: 'publicar_boletim', rotulo: 'Publicar no site' },
  despublicar: { de: ['publicado'], para: 'aprovado', permissao: 'publicar_boletim', rotulo: 'Despublicar' },
  arquivar: { de: ['rascunho', 'aprovado', 'publicado'], para: 'arquivado', permissao: 'publicar_boletim', rotulo: 'Arquivar' },
  reabrir: { de: ['arquivado'], para: 'rascunho', permissao: 'editar_boletim', rotulo: 'Reabrir como rascunho' },
} as const satisfies Record<string, { de: readonly Status[]; para: Status; permissao: string; rotulo: string }>;
export type Acao = keyof typeof TRANSICOES;

/**
 * Publicar direto no site, por periodicidade do tipo (migração 0019): do rascunho,
 * da revisão ou de aprovado, mesmo quando o tipo "exige revisão". Tipo semanal
 * (nenhum cadastrado) segue só o fluxo normal.
 */
export const PUBLICAR_DIRETO: Partial<Record<string, string>> = {
  diario: 'publicar_boletim_diario',
  mensal: 'publicar_boletim_mensal',
  eventual: 'publicar_sumario',
};
const DE_PUBLICAR_DIRETO: readonly Status[] = ['rascunho', 'em_revisao', 'aprovado'];

/** O que a regra precisa saber do boletim. */
export type BoletimFluxo = { sala_id: number; status: Status; periodicidade: string; exige_revisao: boolean };
/** Permissão do usuário na sala (Acl.pode). */
export type Pode = (permissao: string, salaId?: number) => boolean;

function podePublicar(b: BoletimFluxo, pode: Pode): boolean {
  const direta = PUBLICAR_DIRETO[b.periodicidade];
  if (direta && pode(direta, b.sala_id) && DE_PUBLICAR_DIRETO.includes(b.status)) return true;
  // Fluxo normal: publicar_boletim publica o aprovado; o rascunho, só no tipo sem revisão obrigatória.
  const t = TRANSICOES.publicar;
  return (t.de as readonly Status[]).includes(b.status) && pode(t.permissao, b.sala_id) && !(b.status === 'rascunho' && b.exige_revisao);
}

/** Ações que o usuário pode fazer com o boletim agora, na ordem de TRANSICOES. */
export function acoesPermitidas(b: BoletimFluxo, pode: Pode): Acao[] {
  return (Object.entries(TRANSICOES) as [Acao, (typeof TRANSICOES)[Acao]][])
    .filter(([acao, t]) => (acao === 'publicar' ? podePublicar(b, pode) : (t.de as readonly Status[]).includes(b.status) && pode(t.permissao, b.sala_id)))
    .map(([acao]) => acao);
}
