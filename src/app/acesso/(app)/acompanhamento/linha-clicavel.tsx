'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Linha de tabela que abre `href` ao ser clicada (o nome na primeira célula é
 * também um link, para o teclado e para abrir em outra aba). Sem rolar a
 * página: o gráfico abre logo abaixo da linha (LinhaGrafico).
 */
export function LinhaClicavel({ href, ativa, children }: { href: string; ativa: boolean; children: ReactNode }) {
  const router = useRouter();
  return (
    <tr
      className={`acp-linha-clicavel${ativa ? ' acp-linha-clicavel--ativa' : ''}`}
      aria-selected={ativa}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a')) return;
        router.push(href, { scroll: false });
      }}
    >
      {children}
    </tr>
  );
}

/**
 * Linha da tabela, ocupando todas as colunas, com o gráfico do reservatório
 * clicado. Ao abrir, rola só o necessário para mostrar a linha clicada e o
 * gráfico (o scroll-margin do CSS inclui a linha de cima e a barra do topo):
 * fechar o gráfico de uma linha acima faz a tabela subir.
 */
export function LinhaGrafico({ colunas, children }: { colunas: number; children: ReactNode }) {
  const ref = useRef<HTMLTableCellElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);
  return (
    <tr className="acp-grafico-linha">
      <td ref={ref} colSpan={colunas}>
        <div className="acp-grafico-linha__corpo">{children}</div>
      </td>
    </tr>
  );
}
