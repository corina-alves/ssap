import type { ReactNode } from 'react';
// Mesmas folhas de estilo do painel na área restrita (app/acesso/layout.tsx), na mesma ordem.
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.min.css';
import '@/styles/acesso/acesso.css';
import '@/styles/acesso/ajustes.css';
import { montserrat } from '@/components/fonte';

/**
 * Painel de Segurança Hídrica público (menu Análises do site): tela cheia, sem
 * o menu nem o rodapé do site, como o da área restrita (app/acesso/painel_interativo,
 * de onde vêm as páginas). O logo e o link do topo voltam ao site.
 */
export default function LayoutPainelSeguranca({ children }: { children: ReactNode }) {
  return <div className={montserrat.variable}>{children}</div>;
}
