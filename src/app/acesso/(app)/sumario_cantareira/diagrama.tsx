'use client';

import { useEffect, useRef, useState } from 'react';
import { DesenhoUnifilar, MODOS, type Modo, type ValoresSsd } from '@/app/acesso/painel_interativo/unifilar';
import { DIAGRAMA_ALTO_TIETE } from '@/conteudo/diagrama-alto-tiete';
import { DIAGRAMA_PIRACICABA } from '@/conteudo/diagrama-piracicaba';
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

const HORA = 3_600_000;
/** Instante → "2026-12-14T13:00" (Brasília), para o campo de data e hora. */
const paraCampo = (ms: number) => new Date(ms - 3 * HORA).toISOString().slice(0, 16);
/** Instante → "14/12/2026 13:00" (Brasília). */
const dataHora = (ms: number) => {
  const c = paraCampo(ms);
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)} ${c.slice(11, 16)}`;
};

/**
 * Data e hora da situação mostrada no diagrama (sai no PDF) e, no rascunho, o
 * "Ver situação em" dos diagramas do SIBH: escolher outra data e hora busca o
 * diagrama de novo nela (o resto do sumário fica).
 */
function SituacaoEm({ instanteMs, rotulo, aoVer, ocupado }: { instanteMs: number | null; rotulo: string; aoVer?: (campo: string) => void; ocupado?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [campo, setCampo] = useState(() => paraCampo(instanteMs ?? Date.now()));
  const caixa = useRef<HTMLDivElement>(null);
  // fecha ao clicar fora
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);
  const selo = (
    <>
      <span>Situação em {rotulo}</span>
      <i className="bi bi-calendar3 sem-imprimir" aria-hidden />
    </>
  );
  return (
    <div className="sc-sit-em" ref={caixa}>
      {aoVer ? (
        <button type="button" className="sc-sit-em-selo" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} disabled={ocupado} title="Ver o diagrama em outra data e hora">
          {selo}
        </button>
      ) : (
        <span className="sc-sit-em-selo">{selo}</span>
      )}
      {aberto && aoVer && (
        <div className="sc-sit-em-janela sem-imprimir" role="dialog" aria-label="Ver situação em">
          <label htmlFor="sc-sit-em-campo">Ver situação em:</label>
          <input id="sc-sit-em-campo" type="datetime-local" value={campo} max={paraCampo(Date.now())} onChange={(e) => setCampo(e.target.value)} />
          <div className="sc-sit-em-botoes">
            <button type="button" className="sc-sit-em-agora" onClick={() => setCampo(paraCampo(Date.now()))}>
              Agora
            </button>
            <button
              type="button"
              className="sc-sit-em-aplicar"
              disabled={!campo || ocupado}
              onClick={() => {
                setAberto(false);
                aoVer(campo);
              }}
            >
              Aplicar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * O diagrama unifilar do sumário, o mesmo do Painel de Segurança Hídrica, com
 * os valores gravados no sumário (os do instante da situação), sem nova
 * consulta às APIs: o da Bacia do Piracicaba desde 15/12/2026; os sumários
 * gravados antes seguem com o do Sistema Cantareira. Os botões de modo (só na
 * tela) trocam o que ele mostra; o PDF sai como estiver na tela. O da Bacia do
 * Alto Tietê é o do Sumário Executivo de Cheias do Tietê–Pinheiros (desde
 * 17/12/2026, no lugar do diagrama do SIBH).
 */
export function DiagramaSumario({
  chave,
  data,
  valores,
  instanteMs,
  aoVer,
  ocupado,
}: {
  chave: 'cantareira' | 'piracicaba' | 'alto-tiete';
  data: string;
  valores: ValoresSsd;
  /** instante da situação (null: sumário antigo, só o dia) */
  instanteMs: number | null;
  aoVer?: (campo: string) => void;
  ocupado?: boolean;
}) {
  const [modo, setModo] = useState<Modo>('vazao');
  const rotulo = instanteMs !== null ? dataHora(instanteMs) : data.split('-').reverse().join('/');
  return (
    <div className="sc-unifilar">
      <div className="sc-unifilar-topo">
        <div className="sc-unifilar-modos sem-imprimir" role="group" aria-label="O que mostrar no diagrama">
          {MODOS.map((m) => (
            <button key={m.modo} type="button" className={modo === m.modo ? 'is-ativo' : ''} aria-pressed={modo === m.modo} onClick={() => setModo(m.modo)}>
              <i className={`bi ${m.icone}`} /> {m.rotulo}
            </button>
          ))}
        </div>
        <SituacaoEm key={instanteMs ?? data} instanteMs={instanteMs} rotulo={rotulo} aoVer={aoVer} ocupado={ocupado} />
      </div>
      <div className="sc-unifilar-desenho">
        <DesenhoUnifilar
          d={chave === 'piracicaba' ? DIAGRAMA_PIRACICABA : chave === 'alto-tiete' ? DIAGRAMA_ALTO_TIETE : DIAGRAMA_SUMARIO}
          valores={valores}
          data={data}
          modo={modo}
          classe="un-svg sc-unifilar-svg"
        />
      </div>
    </div>
  );
}
