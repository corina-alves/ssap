'use client';

import { useActionState, useState } from 'react';
import { ESTADO_INICIAL } from '@/lib/admin/estado';
import { novoSumarioAcao } from './actions';

/** Hora cheia de agora em Brasília, no formato do campo (padrão do novo sumário). */
function agoraCampo(): string {
  const t = Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3 * 3_600_000;
  return new Date(t).toISOString().slice(0, 16);
}

/** Novo sumário numa data e hora de referência (coleta tudo e abre o rascunho). */
export function NovoSumario() {
  const [estado, enviar, enviando] = useActionState(novoSumarioAcao, ESTADO_INICIAL);
  const [ref] = useState(agoraCampo);
  return (
    <form action={enviar} className="d-flex flex-wrap align-items-end gap-2">
      <div>
        <label className="form-label small mb-1" htmlFor="sp-ref">
          Data e hora de referência
        </label>
        <input id="sp-ref" type="datetime-local" name="referencia" defaultValue={ref} className="form-control form-control-sm" required />
      </div>
      <button type="submit" className="btn btn-sm btn-primary" disabled={enviando}>
        <i className="bi bi-plus-lg" /> {enviando ? 'Buscando os dados…' : 'Novo sumário'}
      </button>
      {estado.erros.length ? <span className="small text-danger">{estado.erros.join(' ')}</span> : null}
    </form>
  );
}
