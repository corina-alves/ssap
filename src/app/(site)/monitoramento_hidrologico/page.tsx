import type { Metadata } from 'next';
import '@/styles/homenagem-rede-hidrologica.css';
import '@/styles/monitoramento-hidrologico.css';
import { HomenagemFim } from './homenagem';
import { Cobertura, ComoMonitoramos, DadosEPublicacoes, DoDadoADecisao, Entidades } from './secoes';
import { TopoMonitoramento } from './topo';

export const metadata: Metadata = {
  title: 'Monitoramento Hidrológico',
  description: 'Rede de chuvas, rios, níveis e vazões do Estado de São Paulo.',
};

/**
 * Monitoramento Hidrológico, refeito em Next em 15/12/2026 (antes era o texto
 * capturado do PHP, conteudo/legado/monitoramento_hidrologico.ts, que segue lá
 * só como registro). Mesmo conteúdo, em outra ordem: abertura com a homenagem a
 * Gré de Araújo Lobo (só o cartão: a homenagem e a linha do tempo ficam na
 * página dele); a rede e o que ela mede; os mapas; o fluxo e o SIBH; dados e
 * publicações; entidades; e, no fim, Alfredo Pisani. Textos em conteudo/monitoramento-hidrologico.ts.
 */
export default function Pagina() {
  return (
    <>
      <TopoMonitoramento />
      <main className="sssp-main">
        <div className="container">
          <ComoMonitoramos />
          <Cobertura />
          <DoDadoADecisao />
          <DadosEPublicacoes />
          <Entidades />
          <HomenagemFim />
        </div>
      </main>
    </>
  );
}
