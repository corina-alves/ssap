'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Seção que abre e fecha pelo título (<details>). Começa fechada; se a pessoa
 * abrir, a escolha fica guardada no navegador (`chave`) e a seção continua
 * aberta nas próximas atualizações da página.
 */
export function Recolhivel({ chave, titulo, children, className = '', id }: { chave: string; titulo: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      if (localStorage.getItem(`dc-recolher:${chave}`) === '0') el.open = true; // '0' = a pessoa deixou aberta
    } catch {
      /* sem localStorage: fica fechada */
    }
    const guardar = () => {
      try {
        localStorage.setItem(`dc-recolher:${chave}`, el.open ? '0' : '1');
      } catch {
        /* ignora */
      }
    };
    // atalho do índice (#id): abre a seção
    const peloAtalho = () => {
      if (id && window.location.hash === `#${id}`) el.open = true;
    };
    peloAtalho();
    el.addEventListener('toggle', guardar);
    window.addEventListener('hashchange', peloAtalho);
    return () => {
      el.removeEventListener('toggle', guardar);
      window.removeEventListener('hashchange', peloAtalho);
    };
  }, [chave, id]);

  return (
    <details ref={ref} className={`dc-recolhivel ${className}`} id={id}>
      <summary className="acesso-card__titulo dc-recolhivel__titulo">
        <i className="bi bi-chevron-down dc-recolhivel__seta" aria-hidden />
        {titulo}
        <span className="dc-detalhes__acao" aria-hidden />
      </summary>
      {children}
    </details>
  );
}
