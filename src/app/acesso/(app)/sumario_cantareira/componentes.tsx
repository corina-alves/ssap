'use client';

import { useActionState, useState } from 'react';
import { ROTULO_PERIODO_CHEIA, type PeriodoCheia, type PostoJusante, type ReferenciaPae } from '@/conteudo/sumario-cantareira';
import { ESTADO_INICIAL, type EstadoAdmin } from '@/lib/admin/estado';
import { novoSumarioAcao, paeAcao, postosAcao } from './actions';

function Retorno({ estado }: { estado: EstadoAdmin }) {
  if (estado.erros.length) return <span className="small text-danger">{estado.erros.join(' ')}</span>;
  return estado.mensagem ? <span className="small text-success">{estado.mensagem}</span> : null;
}

/** Hora cheia de agora em Brasília, no formato do campo (padrão do novo sumário). */
function agoraCampo(): string {
  const t = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3 * 3_600_000;
  return new Date(t).toISOString().slice(0, 16);
}

export function NovoSumario() {
  const [estado, enviar, enviando] = useActionState(novoSumarioAcao, ESTADO_INICIAL);
  const [ref] = useState(agoraCampo);
  return (
    <form action={enviar} className="d-flex flex-wrap align-items-end gap-2">
      <div>
        <label className="form-label small mb-1" htmlFor="sc-ref">
          Data e hora de referência
        </label>
        <input id="sc-ref" type="datetime-local" name="referencia" defaultValue={ref} className="form-control form-control-sm" required />
      </div>
      <button type="submit" className="btn btn-sm btn-primary" disabled={enviando}>
        <i className="bi bi-plus-lg" /> {enviando ? 'Buscando os dados…' : 'Novo sumário'}
      </button>
      <Retorno estado={estado} />
    </form>
  );
}

type Linha = { chave: number; rio: string; posto: number; local: string };

/** Lista de postos a jusante (rio, posto do SIBH e o local como aparece no documento), com incluir, tirar e mudar a ordem. */
export function ConfigurarPostos({ id, atuais, disponiveis }: { id: number; atuais: PostoJusante[]; disponiveis: PostoJusante[] }) {
  const [estado, enviar, enviando] = useActionState(postosAcao, ESTADO_INICIAL);
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    atuais.map((p, i) => ({
      chave: i,
      rio: p.rio,
      posto: p.id,
      local: p.nome,
    })),
  );
  // trocar o posto traz o nome dele como local (o operador ajusta depois)
  const nomeDe = (posto: number) => disponiveis.find((p) => p.id === posto)?.nome ?? '';
  const mudar = (i: number, m: Partial<Linha>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...m } : l)));
  const mover = (i: number, d: -1 | 1) =>
    setLinhas((ls) => {
      const j = i + d;
      if (j < 0 || j >= ls.length) return ls;
      const n = [...ls];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });
  return (
    <form action={enviar} className="sc-postos-config">
      <input type="hidden" name="id" value={id} />
      <p className="small text-secondary mb-2">A lista vale para os próximos sumários e para o botão Atualizar. Salvar já atualiza a tabela deste rascunho.</p>
      {linhas.map((l, i) => (
        <div key={l.chave} className="d-flex gap-2 mb-2 align-items-center">
          <input
            name={`rio_${i}`}
            value={l.rio}
            onChange={(e) => mudar(i, { rio: e.target.value })}
            className="form-control form-control-sm"
            style={{ maxWidth: 180 }}
            placeholder="Rio"
            required
          />
          <select
            name={`posto_${i}`}
            value={l.posto}
            onChange={(e) =>
              mudar(i, {
                posto: Number(e.target.value),
                local: nomeDe(Number(e.target.value)),
              })
            }
            className="form-select form-select-sm"
            style={{ maxWidth: 260 }}
          >
            {disponiveis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.prefixo} — {p.nome}
              </option>
            ))}
          </select>
          <input
            name={`local_${i}`}
            value={l.local}
            onChange={(e) => mudar(i, { local: e.target.value })}
            className="form-control form-control-sm"
            maxLength={80}
            placeholder="Local (como aparece no documento)"
            title="Local como aparece no documento"
          />
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">
            <i className="bi bi-arrow-up" />
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => mover(i, 1)} disabled={i === linhas.length - 1} aria-label="Descer">
            <i className="bi bi-arrow-down" />
          </button>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setLinhas((ls) => ls.filter((_, k) => k !== i))} aria-label="Tirar">
            <i className="bi bi-x-lg" />
          </button>
        </div>
      ))}
      <div className="d-flex gap-2 align-items-center">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() =>
            setLinhas((ls) => [
              ...ls,
              {
                chave: Date.now(),
                rio: '',
                posto: disponiveis[0]!.id,
                local: disponiveis[0]!.nome,
              },
            ])
          }
        >
          <i className="bi bi-plus-lg" /> Incluir posto
        </button>
        <button type="submit" className="btn btn-sm btn-primary" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar postos'}
        </button>
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

const campoNumero = (n: number | null, casas: number, casasMax = casas) =>
  n === null
    ? ''
    : n.toLocaleString('pt-BR', {
        minimumFractionDigits: casas,
        maximumFractionDigits: casasMax,
        useGrouping: false,
      });

/**
 * Meta de armazenamento máximo (volume de espera) e cota de cheia de cada barragem no período da referência do
 * sumário (dez–mai ou jun–nov): os valores da Sala, que o operador pode mudar para os próximos sumários do período.
 */
export function ConfigurarPae({ id, atuais, periodo }: { id: number; atuais: ReferenciaPae[]; periodo: PeriodoCheia }) {
  const [estado, enviar, enviando] = useActionState(paeAcao, ESTADO_INICIAL);
  return (
    <form action={enviar}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="periodo" value={periodo} />
      <p className="small text-secondary mb-2">
        Referências de <b>{ROTULO_PERIODO_CHEIA[periodo]}</b> (o período da referência deste sumário). Valem para os próximos sumários do período e para o botão Atualizar. Salvar
        já atualiza a tabela deste rascunho; cada sumário guarda os valores do momento. Situação: Normal com a cota atual até a cota de cheia; Atenção acima dela e até o nível
        máximo normal (NMN, 100%); Emergência acima do NMN.
      </p>
      <table className="table table-sm align-middle mb-2" style={{ maxWidth: 620 }}>
        <thead>
          <tr>
            <th>Barragem</th>
            <th>Meta de armazenamento máximo (%)</th>
            <th>Cota de cheia (m)</th>
          </tr>
        </thead>
        <tbody>
          {atuais.map((p) => (
            <tr key={p.space}>
              <td>{p.nome}</td>
              <td>
                <input name={`meta_${p.space}`} defaultValue={campoNumero(p.meta, 1)} inputMode="decimal" className="form-control form-control-sm" style={{ maxWidth: 110 }} />
              </td>
              <td>
                <input name={`alvo_${p.space}`} defaultValue={campoNumero(p.cotaAlvo, 2, 3)} inputMode="decimal" className="form-control form-control-sm" style={{ maxWidth: 120 }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="d-flex gap-2 align-items-center">
        <button type="submit" className="btn btn-sm btn-primary" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar referências'}
        </button>
        <Retorno estado={estado} />
      </div>
    </form>
  );
}
