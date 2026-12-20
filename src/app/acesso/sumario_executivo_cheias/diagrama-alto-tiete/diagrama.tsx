'use client';

import { useEffect, useState } from 'react';
import { DiagramaSumario } from '@/app/acesso/(app)/sumario_cantareira/diagrama';
import type { ValoresSsd } from '@/app/acesso/painel_interativo/unifilar';

type Resposta = { data: string; instante: string; valores: ValoresSsd; mensagem?: string; error?: string };

const HORA = 3_600_000;
/** O horário escolhido na caixa "Situação em", por instante da Referência 2 (o quadro é recarregado a cada atualização do sumário). */
const chaveEscolha = (ms: number) => `sumarioTPDiagramaSituacaoEm_v2:${ms}`;
const diaSp = (ms: number) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);

/**
 * Data e hora digitadas na caixa "Situação em" → instante (Brasília). Aceita "20/12/2026 16:00",
 * "20/12 16h", "20/12/2026 – 16h30" ou só a hora ("16h", "16:00", no dia de `base`). Sem hora: null.
 */
export function instanteDoTexto(texto: string, base: number): number | null {
  const t = texto.trim().toLowerCase();
  const data = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(t);
  const resto = data ? t.slice(data.index + data[0].length) : t;
  const hora = /(\d{1,2})\s*(?::|h)\s*(\d{2})?/.exec(resto) ?? /(?:^|\s)(\d{1,2})\s*$/.exec(resto);
  if (!hora) return null;
  const b = diaSp(base);
  const ano = data?.[3] ? (data[3].length === 2 ? `20${data[3]}` : data[3]) : b.slice(0, 4);
  const mes = data ? data[2]!.padStart(2, '0') : b.slice(5, 7);
  const dia = data ? data[1]!.padStart(2, '0') : b.slice(8, 10);
  const [h, m] = [Number(hora[1]), Number(hora[2] ?? 0)];
  if (h > 23 || m > 59) return null;
  const ms = Date.parse(`${ano}-${mes}-${dia}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00-03:00`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * O diagrama da Bacia do Alto Tietê do Sumário Executivo de Cheias do
 * Tietê–Pinheiros: o mesmo do sumário do Cantareira (fundo branco, "Situação
 * em" com a data e a hora), no instante da Referência 2 do sumário. O desenho
 * aparece na hora; só os valores esperam a consulta (api-diagrama, nesta pasta).
 * A data e a hora da caixa "Situação em" são editáveis (pedido da Sala em
 * 20/12/2026): digitar outro horário (ou escolher no calendário) busca o diagrama
 * nele (comportas, postos, EMAE); o resto do sumário fica. Texto que não é data e
 * hora fica só como rótulo. A escolha fica no navegador até mudar a Referência 2.
 */
export function DiagramaAltoTieteSumario({ instanteMs: inicial }: { instanteMs: number }) {
  const [instanteMs, setInstante] = useState(inicial);
  const [rotulo, setRotulo] = useState<string | null>(null);
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // a escolha guardada para esta Referência 2
  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveEscolha(inicial)) ?? 'null') as { instante?: number; rotulo?: string } | null;
      if (salvo?.instante && salvo.instante !== inicial) {
        setR(null);
        setInstante(salvo.instante);
      }
      if (salvo?.rotulo) setRotulo(salvo.rotulo);
    } catch {}
  }, [inicial]);

  const guardar = (escolha: { instante?: number; rotulo?: string }) => {
    try {
      if (escolha.instante || escolha.rotulo) localStorage.setItem(chaveEscolha(inicial), JSON.stringify(escolha));
      else localStorage.removeItem(chaveEscolha(inicial));
    } catch {}
  };

  const verEm = (ms: number) => {
    const t = Math.min(ms, Date.now()); // no futuro: agora (ainda não há dado depois)
    setRotulo(null);
    if (t !== instanteMs) {
      setR(null);
      setErro(null);
      setInstante(t);
    }
    guardar(t === inicial ? {} : { instante: t });
  };

  const editarRotulo = (texto: string) => {
    if (!texto) return verEm(inicial); // apagado: volta à Referência 2
    const ms = instanteDoTexto(texto, instanteMs);
    if (ms !== null) return verEm(ms);
    // não é data e hora: só o texto da caixa (o diagrama continua no horário consultado)
    setRotulo(texto);
    guardar({ instante: instanteMs === inicial ? undefined : instanteMs, rotulo: texto });
  };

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
      <DiagramaSumario
        chave="alto-tiete"
        data={r?.data ?? diaSp(instanteMs)}
        valores={r?.valores ?? {}}
        instanteMs={r ? Date.parse(r.instante) : instanteMs}
        aoVer={(campo) => {
          // campo datetime-local em Brasília
          const ms = Date.parse(`${campo}:00-03:00`);
          if (Number.isFinite(ms)) verEm(ms);
        }}
        ocupado={!r && !erro}
        rotuloEditado={rotulo}
        aoEditarRotulo={editarRotulo}
      />
      {!r && !erro && <p className="sat-status sem-imprimir">Carregando os valores do diagrama…</p>}
      {erro && <p className="sat-status is-erro">Valores do diagrama indisponíveis ({erro}): ficam sem valor.</p>}
      {r?.mensagem && <p className="sat-status is-aviso">{r.mensagem}</p>}
    </div>
  );
}
