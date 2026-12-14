'use client';

import { useState } from 'react';
import { DesenhoUnifilar, MODOS, type Modo, type ValoresSsd } from '@/app/acesso/painel_interativo/unifilar';
import { DIAGRAMAS_UNIFILARES, ehPostoSibh, VD, type Diagrama } from '@/conteudo/diagramas-unifilares';

/**
 * Canais de descarga da Sabesp no diagrama do Cantareira (posto do SIBH com o
 * nível do canal) → represa cuja vazão descarregada vai no lugar do nível
 * (pedido da Sala em 14/12/2026). Canal Jacareí: a descarga de Jaguari/Jacareí
 * é uma só (vai no Canal Jaguari), então ali só sai o nível.
 */
const CANAIS: Record<number, { represa: number | null; dx?: number }> = {
  24: { represa: 20 },
  23: { represa: null },
  // Cachoeira: um pouco à direita, para o rótulo da descarga não encostar na vazão do posto Piracaia
  22: { represa: 15, dx: 14 },
  20: { represa: 12 },
};

/**
 * O diagrama do Cantareira do painel, ajustado para o sumário: sem o nível dos
 * canais de descarga e com a vazão descarregada de cada represa onde o nível
 * aparecia (Paiva Castro, sem canal no desenho, fica onde está).
 */
const base = DIAGRAMAS_UNIFILARES.cantareira!;
const DIAGRAMA_SUMARIO: Diagrama = {
  ...base,
  nos: base.nos.map((n) => (ehPostoSibh(n) && n.sibh.id in CANAIS ? { ...n, sibh: undefined } : n)),
  ligacoes: base.ligacoes.map((l) => {
    if (l.valor?.v !== VD.descarregada) return l;
    const canal = base.nos.find((n) => ehPostoSibh(n) && CANAIS[n.sibh.id]?.represa === l.valor!.space);
    if (!canal || !ehPostoSibh(canal)) return l;
    const ajuste = CANAIS[canal.sibh.id]?.dx ?? 0;
    return { ...l, valor: { ...l.valor, x: canal.x + (canal.sibh.dx ?? 0) + ajuste, y: canal.y + (canal.sibh.dy ?? 0), ancora: canal.sibh.ancora } };
  }),
};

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
        <DesenhoUnifilar d={DIAGRAMA_SUMARIO} valores={valores} data={data} modo={modo} classe="un-svg sc-unifilar-svg" />
      </div>
    </div>
  );
}
