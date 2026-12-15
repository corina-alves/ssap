import { Fragment, type ReactNode } from 'react';

/** Itálico: trechos entre * (o negrito, entre **, já foi separado antes). */
const italico = (t: string): ReactNode[] => t.split('*').map((p, j) => (j % 2 ? <em key={j}>{p}</em> : <Fragment key={j}>{p}</Fragment>));

/** Texto de conteúdo com ** em negrito e * em itálico (textos aprovados das homenagens). */
export function TextoRico({ texto }: { texto: string }) {
  return <>{texto.split('**').map((parte, i) => (i % 2 ? <strong key={i}>{italico(parte)}</strong> : <Fragment key={i}>{italico(parte)}</Fragment>))}</>;
}
