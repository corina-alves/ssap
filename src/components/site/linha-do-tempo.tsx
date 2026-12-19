import '@/styles/linha-do-tempo.css';

export type MarcoLinha = { ano: string; icone: string; titulo: string; data?: string; texto: string; fonte?: string };

/**
 * Linha do tempo de uma trajetória (homenagens do site), com a fonte de cada
 * marco embaixo, em letra menor:
 *   vertical  eixo no meio e os marcos alternando de lado (página da homenagem);
 *   grade     três por linha, compacta (resumo em outras páginas).
 * No celular, as duas viram uma coluna só, com o eixo à esquerda.
 */
export function LinhaDoTempo({ marcos, rotulo, variante = 'vertical' }: { marcos: MarcoLinha[]; rotulo: string; variante?: 'vertical' | 'grade' }) {
  if (!marcos.length) return null;
  return (
    <ol className={variante === 'grade' ? 'lt lt--grade' : 'lt'} aria-label={rotulo}>
      {marcos.map((m) => (
        <li key={`${m.ano}-${m.titulo}`} className="lt-item">
          <div className="lt-marca" aria-hidden>
            <i className={`bi ${m.icone}`} />
          </div>
          <div className="lt-cartao">
            <span className="lt-ano">{m.ano}</span>
            <h3>{m.titulo}</h3>
            {m.data && <p className="lt-data">{m.data}</p>}
            <p>{m.texto}</p>
            {m.fonte && (
              <p className="lt-fonte">
                <i className="bi bi-link-45deg" aria-hidden /> Fonte: {m.fonte}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
