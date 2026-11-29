'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Seção que abre e fecha pelo título (<details>). A escolha fica guardada no
 * navegador (`chave`), para não reabrir a cada atualização da página.
 */
export function Recolhivel({ chave, titulo, children, className = '', id }: { chave: string; titulo: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      if (localStorage.getItem(`dc-recolher:${chave}`) === '1') el.open = false;
    } catch {
      /* sem localStorage: fica aberta */
    }
    const guardar = () => {
      try {
        localStorage.setItem(`dc-recolher:${chave}`, el.open ? '0' : '1');
      } catch {
        /* ignora */
      }
    };
    el.addEventListener('toggle', guardar);
    return () => el.removeEventListener('toggle', guardar);
  }, [chave]);

  return (
    <details ref={ref} className={`dc-recolhivel ${className}`} id={id} open>
      <summary className="acesso-card__titulo dc-recolhivel__titulo">
        <i className="bi bi-chevron-down dc-recolhivel__seta" aria-hidden />
        {titulo}
      </summary>
      {children}
    </details>
  );
}
