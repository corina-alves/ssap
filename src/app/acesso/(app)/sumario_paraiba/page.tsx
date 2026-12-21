import type { Metadata } from 'next';
import Link from 'next/link';
import { Cabecalho } from '@/components/acesso/pecas';
import { idTipoBoletim } from '@/lib/acesso/api';
import { listarSumarios, PERMISSAO_SUMARIO_PARAIBA, SALA_SUMARIO_PARAIBA, TIPO_SUMARIO_PARAIBA } from '@/lib/acesso/sumario-paraiba';
import { exigirSala } from '@/lib/auth/acl';
import { dataHoraBr } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { NovoSumario } from './componentes';

export const metadata: Metadata = {
  title: 'Sumário Executivo — Rio Paraíba do Sul',
};

const STATUS: Record<string, [string, string]> = {
  rascunho: ['Rascunho', 'text-bg-secondary'],
  emitido: ['Emitido', 'text-bg-info'],
  publicado: ['Publicado', 'text-bg-success'],
  arquivado: ['Arquivado', 'text-bg-light'],
};

/**
 * Sumário Executivo do Rio Paraíba do Sul (Sala de Situação Vale do Paraíba):
 * novo sumário numa data e hora de referência e o histórico dos já feitos.
 */
export default async function SumariosParaiba() {
  const sala = await exigirSala(SALA_SUMARIO_PARAIBA, PERMISSAO_SUMARIO_PARAIBA);
  const [lista, idTipo] = await Promise.all([listarSumarios(sala.id), idTipoBoletim(sala.id, TIPO_SUMARIO_PARAIBA)]);
  const hrefSala = `/acesso/salas/sala?s=${sala.slug}`;
  return (
    <>
      <Cabecalho
        titulo="Sumário Executivo — Rio Paraíba do Sul"
        subtitulo="Chuva e previsão na UGRHI 02, reservatórios e usinas da bacia e pontos acima das cotas de referência. Os dados vêm das APIs na data e hora escolhidas e ficam gravados no sumário."
        trilha={[
          ['Início', '/acesso'],
          [sala.sigla || sala.nome, hrefSala],
          ['Boletins', `/acesso/boletins?sala=${sala.id}`],
          ['Sumário Paraíba do Sul', null],
        ]}
        acoes={
          <>
            <Link className="btn btn-outline-secondary" href={hrefSala}>
              <i className="bi bi-arrow-left me-1" /> Voltar para a sala
            </Link>
            <Link className="btn btn-outline-secondary" href={`/acesso/boletins?sala=${sala.id}`}>
              <i className="bi bi-journal-text me-1" /> Boletins da sala
            </Link>
            {idTipo > 0 && (
              <Link className="btn btn-outline-secondary" href={`/acesso/boletins/novo?tipo=${idTipo}`}>
                <i className="bi bi-upload me-1" /> Cadastrar PDF como boletim
              </Link>
            )}
            <a className="btn btn-outline-secondary" href="/boletins/paraiba-do-sul" target="_blank" rel="noopener">
              <i className="bi bi-box-arrow-up-right me-1" /> Publicados no site
            </a>
          </>
        }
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
                        <Link className="btn btn-sm btn-outline-primary" href={`/acesso/sumario_paraiba/${s.id}`}>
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
