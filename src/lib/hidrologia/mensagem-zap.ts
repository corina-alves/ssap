/**
 * Situações das cotas de alerta e a montagem das mensagens de WhatsApp da
 * Defesa Civil a partir das partes que o servidor prepara (situacao-rios.ts).
 * Sem nada de servidor: a tela usa este módulo para refazer a mensagem só com
 * as situações escolhidas nos filtros.
 */

/** Ordem de gravidade (maior primeiro) e rótulos. */
export const SITUACOES = {
  extravasamento: 'Extravasamento',
  emergencia: 'Emergência',
  alerta: 'Alerta',
  atencao: 'Atenção',
  normal: 'Normal',
} as const;
export type Situacao = keyof typeof SITUACOES;
/** Situações fora do normal, da mais grave para a menos grave. */
export const GRAVES = ['extravasamento', 'emergencia', 'alerta', 'atencao'] as const;
export const ORDEM = Object.keys(SITUACOES) as Situacao[];

/** "a", "a e b", "a, b e c". */
export function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** Mensagem de WhatsApp em partes, para montar com as situações escolhidas. */
export type PartesZap = {
  /** cabeçalho e resumo (ou o aviso de que não há pontos) */
  inicio: string[];
  /** um bloco por situação com pontos: título e uma ou mais linhas por ponto */
  blocos: Partial<Record<Situacao, string[]>>;
  /** pontos de cada situação (todos, escolhidos ou não) */
  contagem: Record<Situacao, number>;
  /** depois da lista, cada item precedido de uma linha em branco (chuva, situação por UGRHI, fonte) */
  fim: string[];
};

/**
 * Mensagem com os blocos das situações `escolhidas`, na ordem de gravidade.
 * O resumo continua com todas as situações. A frase "Demais pontos em condição
 * normal" só entra quando nenhuma situação fora do normal ficou de fora (senão
 * seria falsa) e os pontos normais não estão listados.
 */
export function montarZap(p: PartesZap, escolhidas: Iterable<Situacao>): string {
  const sel = new Set(escolhidas);
  const l = [...p.inicio];
  for (const k of ORDEM) if (sel.has(k) && p.blocos[k]?.length) l.push('', ...p.blocos[k]!);

  const total = ORDEM.reduce((s, k) => s + p.contagem[k], 0);
  const normal = p.contagem.normal;
  const omitidas = GRAVES.filter((k) => p.contagem[k] && !sel.has(k));
  if (total && !omitidas.length && !(sel.has('normal') && p.blocos.normal?.length)) {
    l.push('', normal === total ? '✅ Todos os pontos em condição normal.' : normal === 0 ? '❗ Nenhum ponto em condição normal.' : '✅ Demais pontos em condição normal.');
  }
  for (const f of p.fim) l.push('', f);
  return l.join('\n');
}
