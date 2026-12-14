import type { Metadata } from 'next';
import Link from 'next/link';
import { Cabecalho } from '@/components/acesso/pecas';
import { listarSumarios, PERMISSAO_SUMARIO_CANTAREIRA, SALA_SUMARIO_CANTAREIRA } from '@/lib/acesso/sumario-cantareira';
import { exigirSala } from '@/lib/auth/acl';
import { dataHoraBr } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { NovoSumario } from './componentes';

export const metadata: Metadata = {
  title: 'Sumário Executivo — Sistema Cantareira',
};

const STATUS: Record<string, [string, string]> = {
  rascunho: ['Rascunho', 'text-bg-secondary'],
  emitido: ['Emitido', 'text-bg-info'],
  publicado: ['Publicado', 'text-bg-success'],
  arquivado: ['Arquivado', 'text-bg-light'],
};

/**
 * Sumário Executivo do Sistema Cantareira (operação de controle de cheias):
 * novo sumário numa data e hora de referência e o histórico dos já feitos.
 */
export default async function SumariosCantareira() {
  const sala = await exigirSala(SALA_SUMARIO_CANTAREIRA, PERMISSAO_SUMARIO_CANTAREIRA);
  const lista = await listarSumarios(sala.id);
  return (
    <>
      <Cabecalho
        titulo="Sumário Executivo — Sistema Cantareira"
        subtitulo="Operação de controle de cheias: reservatórios, descargas e postos a jusante. Os dados vêm das APIs na data e hora escolhidas e ficam gravados no sumário."
        trilha={[
          ['Início', '/acesso'],
          [sala.sigla || sala.nome, `/acesso/salas/sala?s=${sala.slug}`],
          ['Sumário Cantareira', null],
        ]}
      />
      <div className="acesso-card mb-3">
        <NovoSumario />
      </div>
      <div className="acesso-card">
        <h2 className="h6 mb-3">Histórico</h2>
        {lista.length === 0 ? (
          <p className="text-secondary small mb-0">Nenhum sumário ainda.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead>
                <tr>
                  <th>Referência</th>
                  <th>Situação</th>
                  <th>Elaborado por</th>
                  <th>Última alteração</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lista.map((s) => {
                  const [rotulo, cor] = STATUS[s.status] ?? [s.status, 'text-bg-secondary'];
                  return (
                    <tr key={s.id}>
                      <td>{dataHoraBr(s.referencia.getTime())}</td>
                      <td>
                        <span className={`badge ${cor}`}>{rotulo}</span>
                      </td>
                      <td>{s.criadoPor ?? '—'}</td>
                      <td>
                        {dataHoraBr(s.atualizadoEm.getTime())}
                        {s.atualizadoPor ? ` · ${s.atualizadoPor}` : ''}
                      </td>
                      <td className="text-end">
                        <Link className="btn btn-sm btn-outline-primary" href={`/acesso/sumario_cantareira/${s.id}`}>
                          {s.status === 'rascunho' ? 'Abrir' : 'Ver'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
