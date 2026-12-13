import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Cabecalho, EstadoVazio, PaginacaoAcesso } from '@/components/acesso/pecas';
import { inteiro } from '@/components/paginacao';
import { acl } from '@/lib/auth/acl';
import { dataHora } from '@/lib/formato';
import { m, SITUACOES, UGRHIS } from '@/lib/hidrologia/situacao-rios';
import { lerFiltros, listarTransicoes, opcoesFiltroTransicoes } from '@/lib/hidrologia/transicoes-registro';
import { mensagemTransicao, TIPOS_TRANSICAO } from '@/lib/hidrologia/transicoes';
import { marcarLidaAcao } from '../actions';
import { BotaoLida, BotaoZapNotificacao, IndicadorTipo, SelosTransicao, ZapNotificacoes } from '../notificacoes';

export const metadata: Metadata = { title: 'Notificações de Mudanças de Estado Hidrológico' };

const POR_PAGINA = 50;
const BASE = '/acesso/defesa_civil/notificacoes';

/**
 * Histórico completo das mudanças de estado dos postos fluviométricos, com
 * filtros por período, município, UGRHI, posto, estado hidrológico e tipo de
 * transição. Leitura por usuário. Aberto a quem vê a página da Defesa Civil.
 */
export default async function HistoricoNotificacoes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await acl();
  if (!a.podeEmAlguma('visualizar_dashboard')) redirect('/acesso/sem-acesso');

  const sp = await searchParams;
  const f = lerFiltros(sp);
  const pagina = Math.max(1, inteiro(sp.p));
  const [{ itens, total }, opcoes] = await Promise.all([listarTransicoes(a.usuario.id, f, pagina, POR_PAGINA), opcoesFiltroTransicoes()]);
  const filtrado = Object.values(f).some(Boolean);
  const naoLidasPagina = itens.filter((t) => !t.lida).map((t) => t.id);
  const agora = new Date();
  // abrangência no título da mensagem de WhatsApp, conforme os filtros
  const localZap = f.municipio
    ? `Município de ${f.municipio}`
    : f.ugrhi
      ? `UGRHI ${f.ugrhi} — ${UGRHIS[f.ugrhi]}`
      : undefined;

  const params: Record<string, string | undefined> = {
    de: f.de || undefined,
    ate: f.ate || undefined,
    municipio: f.municipio || undefined,
    ugrhi: f.ugrhi ? String(f.ugrhi) : undefined,
    posto: f.posto || undefined,
    estado: f.estado || undefined,
    tipo: f.tipo || undefined,
    nao_lidas: f.naoLidas ? '1' : undefined,
  };

  return (
    <>
      <Cabecalho
        titulo="Notificações de Mudanças de Estado Hidrológico"
        subtitulo="Histórico das transições de criticidade dos postos fluviométricos (Normal, Atenção, Alerta, Emergência e Extravasamento), pela data e hora da medição."
        trilha={[
          ['Início', '/acesso'],
          ['Defesa Civil/Eventos Críticos', '/acesso/defesa_civil'],
          ['Notificações', null],
        ]}
        acoes={
          <a className="btn btn-outline-primary" href="/acesso/defesa_civil#notificacoes">
            <i className="bi bi-arrow-left me-1" /> Voltar à Defesa Civil
          </a>
        }
      />

      <form className="acesso-card mb-3 row g-2 align-items-end mx-0" method="get">
        <div className="col-6 col-md-3 col-xl-2">
          <label className="form-label small" htmlFor="de">
            De
          </label>
          <input className="form-control" type="date" id="de" name="de" defaultValue={f.de} />
        </div>
        <div className="col-6 col-md-3 col-xl-2">
          <label className="form-label small" htmlFor="ate">
            Até
          </label>
          <input className="form-control" type="date" id="ate" name="ate" defaultValue={f.ate} />
        </div>
        <div className="col-md-6 col-xl-4">
          <label className="form-label small" htmlFor="ugrhi">
            UGRHI
          </label>
          <select className="form-select" id="ugrhi" name="ugrhi" defaultValue={f.ugrhi ? String(f.ugrhi) : ''}>
            <option value="">Todas as UGRHIs</option>
            {Object.entries(UGRHIS).map(([u, nome]) => (
              <option key={u} value={u}>
                UGRHI {u} — {nome}
              </option>
            ))}
          </select>
        </div>
        <div className="col-md-6 col-xl-4">
          <label className="form-label small" htmlFor="municipio">
            Município
          </label>
          <select className="form-select" id="municipio" name="municipio" defaultValue={f.municipio}>
            <option value="">Todos os municípios</option>
            {opcoes.municipios.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="col-md-6 col-xl-4">
          <label className="form-label small" htmlFor="posto">
            Posto (prefixo ou nome)
          </label>
          <input className="form-control" id="posto" name="posto" list="postos-transicao" defaultValue={f.posto} autoComplete="off" />
          <datalist id="postos-transicao">
            {opcoes.postos.map((p) => (
              <option key={p.prefixo} value={p.prefixo}>
                {p.nome}
              </option>
            ))}
          </datalist>
        </div>
        <div className="col-6 col-md-3 col-xl-2">
          <label className="form-label small" htmlFor="estado">
            Estado hidrológico
          </label>
          <select className="form-select" id="estado" name="estado" defaultValue={f.estado} title="Estado anterior ou atual">
            <option value="">Todos</option>
            {Object.entries(SITUACOES).map(([k, rot]) => (
              <option key={k} value={k}>
                {rot}
              </option>
            ))}
          </select>
        </div>
        <div className="col-6 col-md-3 col-xl-2">
          <label className="form-label small" htmlFor="tipo">
            Tipo de transição
          </label>
          <select className="form-select" id="tipo" name="tipo" defaultValue={f.tipo}>
            <option value="">Todos</option>
            {Object.entries(TIPOS_TRANSICAO).map(([k, rot]) => (
              <option key={k} value={k}>
                {rot}
              </option>
            ))}
          </select>
        </div>
        <div className="col-auto">
          <div className="form-check mb-2">
            <input className="form-check-input" type="checkbox" id="nao_lidas" name="nao_lidas" value="1" defaultChecked={f.naoLidas} />
            <label className="form-check-label small" htmlFor="nao_lidas">
              Somente não lidas
            </label>
          </div>
        </div>
        <div className="col-auto ms-auto">
          <button type="submit" className="btn btn-primary">
            <i className="bi bi-funnel" /> Filtrar
          </button>{' '}
          {filtrado && (
            <a className="btn btn-outline-secondary" href={BASE}>
              Limpar
            </a>
          )}
        </div>
        <div className="col-12 small text-secondary">
          O filtro de estado considera o estado anterior e o atual. Período pela data da medição (horário de Brasília).
        </div>
      </form>

      <section className="acesso-card mb-4 dc-notif">
        {itens.length === 0 ? (
          filtrado ? (
            <EstadoVazio icone="bi-funnel" titulo="Nenhuma notificação com esses filtros." acao={{ rotulo: 'Limpar filtros', href: BASE, icone: 'bi-x-lg', secundaria: true }} />
          ) : (
            <EstadoVazio icone="bi-bell" titulo="Nenhuma mudança de estado registrada ainda." />
          )
        ) : (
          <>
            {naoLidasPagina.length > 0 && (
              <form action={marcarLidaAcao} className="mb-2 text-end">
                {naoLidasPagina.map((id) => (
                  <input key={id} type="hidden" name="id" value={id} />
                ))}
                <button type="submit" className="btn btn-sm btn-outline-secondary">
                  <i className="bi bi-check2-all" /> Marcar as {naoLidasPagina.length} não lidas desta página como lidas
                </button>
              </form>
            )}
            <div className="mb-3">
              <ZapNotificacoes
                id="zap-historico"
                itens={itens}
                hoje={agora}
                local={localZap}
                rotulo={`Mensagem para WhatsApp com ${itens.length === 1 ? 'a notificação' : `as ${itens.length} notificações`} desta página${filtrado ? ' (com os filtros aplicados)' : ''}`}
              />
            </div>
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 dc-tabela">
                <thead>
                  <tr>
                    <th>Medição</th>
                    <th>Tipo</th>
                    <th>Ocorrência</th>
                    <th>Transição</th>
                    <th className="text-end">Nível anterior</th>
                    <th className="text-end">Nível</th>
                    <th className="text-end">Cota</th>
                    <th>Ações</th>
                  </tr>
                  <tr className="linha-unidades">
                    <th colSpan={4} />
                    <th className="text-end">m</th>
                    <th className="text-end">m</th>
                    <th className="text-end">m</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {itens.map((t) => (
                    <tr key={t.id} className={`dc-notif__linha dc-notif__linha--${t.tipo}${t.lida ? '' : ' is-nova'}`}>
                      <td className="text-nowrap">{dataHora(t.medido_em)}</td>
                      <td>
                        <IndicadorTipo t={t} /> <span className="small">{TIPOS_TRANSICAO[t.tipo]}</span>
                      </td>
                      <td>
                        {mensagemTransicao(t, agora)}
                        <div className="small text-secondary">
                          <strong>{t.prefixo}</strong> · {t.cidade || '—'} · {UGRHIS[t.ugrhi] ? `UGRHI ${t.ugrhi} — ${UGRHIS[t.ugrhi]}` : 'Sem UGRHI'} · referência anterior de{' '}
                          {dataHora(t.medido_anterior_em)}
                        </div>
                      </td>
                      <td>
                        <SelosTransicao t={t} />
                      </td>
                      <td className="text-end">{m(t.nivel_anterior, 3)}</td>
                      <td className="text-end fw-semibold">{m(t.nivel, 3)}</td>
                      <td className="text-end">{m(t.cota_ref, 2)}</td>
                      <td className="text-nowrap">
                        <BotaoZapNotificacao t={t} hoje={agora} />{' '}
                        {t.lida ? <i className="bi bi-check2 text-success ms-1" title="Lida" /> : <BotaoLida id={t.id} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <PaginacaoAcesso total={total} pagina={pagina} porPagina={POR_PAGINA} base={BASE} params={params} />
      </section>

      <p className="small text-secondary">
        Fonte: SIBH — SP Águas, com as cotas de alerta e a classificação da página da Defesa Civil. A transição é registrada na medição em que o posto mudou
        de estado; postos sem transmissão ou com dados inválidos mantêm o último estado válido. A cota é a do estado atual (em branco no normal).
      </p>
    </>
  );
}
