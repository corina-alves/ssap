'use client';

import { useState } from 'react';
import { DesenhoUnifilar, MODOS, type Modo, type ValoresSsd } from '@/app/acesso/painel_interativo/unifilar';
import { DIAGRAMAS_UNIFILARES } from '@/conteudo/diagramas-unifilares';

/**
 * O diagrama unifilar do Sistema Cantareira do Painel de Segurança Hídrica,
 * com os valores gravados no sumário (os do dia da referência): o mesmo
 * desenho, sem nova consulta às APIs. Os botões (só na tela) trocam o que ele
 * mostra; o PDF sai como estiver na tela.
 */
export function DiagramaCantareira({ data, valores }: { data: string; valores: ValoresSsd }) {
  const [modo, setModo] = useState<Modo>('vazao');
  return (
    <div className="sc-unifilar">
      <div className="sc-unifilar-modos sem-imprimir" role="group" aria-label="O que mostrar no diagrama">
        {MODOS.map((m) => (
          <button key={m.modo} type="button" className={modo === m.modo ? 'is-ativo' : ''} aria-pressed={modo === m.modo} onClick={() => setModo(m.modo)}>
            <i className={`bi ${m.icone}`} /> {m.rotulo}
          </button>
        ))}
        <span>O PDF sai com o que estiver escolhido aqui.</span>
      </div>
      <div className="sc-unifilar-desenho">
        <DesenhoUnifilar d={DIAGRAMAS_UNIFILARES.cantareira!} valores={valores} data={data} modo={modo} classe="un-svg sc-unifilar-svg" />
      </div>
    </div>
  );
}
