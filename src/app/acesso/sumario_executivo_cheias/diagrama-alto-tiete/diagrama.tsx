'use client';

import { useEffect, useState } from 'react';
import { DiagramaSumario } from '@/app/acesso/(app)/sumario_cantareira/diagrama';
import type { ValoresSsd } from '@/app/acesso/painel_interativo/unifilar';

type Resposta = { data: string; instante: string; valores: ValoresSsd; mensagem?: string; error?: string };

const HORA = 3_600_000;
const diaSp = (ms: number) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);

/**
 * O diagrama da Bacia do Alto Tietê do Sumário Executivo de Cheias do
 * Tietê–Pinheiros: o mesmo do sumário do Cantareira (fundo branco, "Situação
 * em" com a data e a hora), no instante da Referência 2 do sumário. O desenho
 * aparece na hora; só os valores esperam a consulta (api-diagrama, nesta pasta).
 */
export function DiagramaAltoTieteSumario({ instanteMs }: { instanteMs: number }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    fetch(`api-diagrama?ref=${instanteMs}`, { cache: 'no-store', signal: ctl.signal })
      .then(async (resp) => {
        const j = (await resp.json().catch(() => ({ error: `resposta inválida (HTTP ${resp.status})` }))) as Resposta;
        if (!resp.ok) throw new Error(j.error ?? `HTTP ${resp.status}`);
        setR(j);
      })
      .catch((e: Error) => {
        if (!ctl.signal.aborted) setErro(e.message);
      });
    return () => ctl.abort();
  }, [instanteMs]);

  return (
    <div className="sc-area sat-quadro">
      <DiagramaSumario chave="alto-tiete" data={r?.data ?? diaSp(instanteMs)} valores={r?.valores ?? {}} instanteMs={r ? Date.parse(r.instante) : instanteMs} />
      {!r && !erro && <p className="sat-status sem-imprimir">Carregando os valores do diagrama…</p>}
      {erro && <p className="sat-status is-erro">Valores do diagrama indisponíveis ({erro}): ficam sem valor.</p>}
      {r?.mensagem && <p className="sat-status is-aviso">{r.mensagem}</p>}
    </div>
  );
}
