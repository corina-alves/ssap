import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { Cabecalho, Mensagem } from '@/components/acesso/pecas';
import { SelectAutoEnvio } from '@/components/site/auto-envio';
import { exigirSala } from '@/lib/auth/acl';
import { dataBr } from '@/lib/formato';
import { PERMISSAO_PAINEL, SALA_PAINEL } from '@/lib/hidrologia/painel-interativo';
import { MESES, periodoDoMes, ROTULO_PERIODO, SISTEMAS, volumesEspera, type Faixa, type Periodo } from '@/lib/hidrologia/volumes-espera';
import { hojeSp } from '@/lib/integracoes/comum';
import { GraficoVolumesEspera } from '../graficos';
import { LinhaClicavel, LinhaGrafico } from '../linha-clicavel';
import '@/styles/acesso/acompanhamento.css';

export const metadata: Metadata = { title: 'Volumes de espera e operacional' };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const num = (v: number | null | undefined, casas = 1) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
/** Um valor, ou "mín.–máx." quando muda de mês a mês no período. */
const fx = (f: Faixa) => (!f ? '—' : f.min === f.max ? num(f.min) : `${num(f.min)}–${num(f.max)}`);
const espera = (f: Faixa): Faixa => (f ? { min: Math.round((100 - f.max) * 10) / 10, max: Math.round((100 - f.min) * 10) / 10 } : null);
/** Espera em hm³: a fração (%) do volume útil total do reservatório. */
const emHm3 = (util: number | null, f: Faixa): Faixa => (util === null || !f ? null : { min: (util * f.min) / 100, max: (util * f.max) / 100 });

/** Situação do volume atual × operacional do mês. */
function Situacao({ atual, limite }: { atual: number | null; limite: number | null }) {
  if (atual === null || limite === null) return <>—</>;
  return atual > limite ? (
    <span className="acp-situacao acp-situacao--acima" title={`Acima do operacional do mês (${num(limite)}%): ocupa o volume de espera.`}>
      <i className="bi bi-exclamation-triangle-fill" /> Acima do operacional
    </span>
  ) : (
    <span className="acp-situacao" title={`Operacional do mês: ${num(limite)}%.`}>
      <i className="bi bi-check-circle-fill" /> Dentro do operacional
    </span>
  );
}

/**
 * Acompanhamento — volumes de espera e operacional dos sistemas produtores.
 * Só o Cantareira tem os períodos chuvoso (dez–mai) e seco (jun–nov); nos
 * outros, cartões e tabela mostram o mês atual. Clicar num reservatório da
 * tabela abre o gráfico dele logo abaixo da linha (?reservatorio=); sem o
 * gráfico do sistema desde 22/12/2026 (pedido da Sala). Mesmo acesso do Painel
 * interativo: visualizar_dashboard na Sala Alfredo Pisani.
 */
export default async function VolumesEspera({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirSala(SALA_PAINEL, PERMISSAO_PAINEL);
  const sp = await searchParams;
  const sistema = SISTEMAS[um(sp.sistema)] ? um(sp.sistema) : 'cantareira';
  const def = SISTEMAS[sistema]!;
  const hoje = hojeSp();
  const mesAtual = Number(hoje.slice(5, 7));
  const atual = periodoDoMes(mesAtual);
  const { linhas, meses, totais, totaisMes, capacidadeHm3 } = await volumesEspera(sistema, hoje);
  const leitura = linhas.map((l) => l.dataAtual).filter(Boolean).sort().at(-1);
  const falhas = linhas.filter((l) => l.erro);
  const varia = linhas.some((l) => l.periodo.chuvoso?.min !== l.periodo.chuvoso?.max || l.periodo.seco?.min !== l.periodo.seco?.max);
  /** operacional que muda de mês a mês (Guarapiranga): os rótulos citam o mês */
  const mensalVaria = linhas.some((l) => l.operacional.some((v) => v !== l.operacional[0]));
  const doMes = mensalVaria ? ` • ${MESES[mesAtual - 1]}` : '';
  const selecionado = linhas.find((l) => l.nome === um(sp.reservatorio)) ?? null;
  const href = (r?: string) => `?sistema=${sistema}${r ? `&reservatorio=${encodeURIComponent(r)}` : ''}`;

  const cartao = (rotulo: string, p: Periodo, tipo: 'espera' | 'operacional') => {
    const t = totais?.[p][tipo];
    return (
      <div className={`acp-cartao acp-cartao--${tipo}${p === atual ? ' acp-cartao--atual' : ''}`}>
        <span className="acp-cartao__rotulo">
          {rotulo} • {ROTULO_PERIODO[p]}
          {p === atual && <em>período atual</em>}
        </span>
        <strong>{fx(t?.hm3 ?? null)} hm³</strong>
        <span className="acp-cartao__pct">{fx(t?.pct ?? null)}%</span>
      </div>
    );
  };
  const cartaoMes = (rotulo: string, tipo: 'espera' | 'operacional') => (
    <div className={`acp-cartao acp-cartao--${tipo}`}>
      <span className="acp-cartao__rotulo">
        {rotulo}
        {doMes}
      </span>
      <strong>{num(tipo === 'espera' ? totaisMes?.esperaHm3 : totaisMes?.operacionalHm3)} hm³</strong>
      <span className="acp-cartao__pct">{num(tipo === 'espera' ? totaisMes?.esperaPct : totaisMes?.operacionalPct)}%</span>
    </div>
  );

  /** colunas da tabela: reservatório, volume total, espera e operacional de cada período (% e hm³), volume atual (% e hm³), situação e a seta */
  const colunas = 1 + 1 + (def.periodos ? 8 : 4) + 2 + 1 + 1;
  // gráfico do reservatório clicado: abre na tabela, logo abaixo da linha dele
  const grafico = (g: { titulo: string; volume: (number | null)[]; anterior: (number | null)[]; operacional: (number | null)[]; fechar?: boolean }) => (
    <>
      <div className="acp-grafico-cabeca">
        <h2>Volume útil × operacional, mês a mês — {g.titulo}</h2>
        {g.fechar && (
          <Link href={href()} scroll={false} className="btn btn-sm btn-outline-primary">
            <i className="bi bi-x-lg" /> Fechar
          </Link>
        )}
      </div>
      <p className="acp-nota mt-0 mb-2">
        Barras: volume útil nos últimos 12 meses, no último dia com leitura de cada mês (SSD), em laranja quando acima do operacional. Linhas: volume operacional da tabela e o
        volume do mesmo mês um ano antes.
      </p>
      <GraficoVolumesEspera meses={meses} volume={g.volume} anterior={g.anterior} operacional={g.operacional} periodos={def.periodos} />
    </>
  );

  return (
    <>
      <Cabecalho
        titulo={`Sistema ${def.nome} — volumes de espera e operacional`}
        subtitulo={`${def.periodos ? 'Os volumes de espera e operacionais variam conforme o período do ano.' : 'Volumes de espera e operacionais do mês atual.'}${leitura ? ` Volume atual: leitura do SSD de ${dataBr(leitura)}.` : ''}`}
        trilha={[
          ['Início', '/acesso'],
          ['Acompanhamento', null],
          ['Volumes de espera e operacional', null],
        ]}
      />

      <form className="acesso-card mb-3 row g-2 align-items-end mx-0" method="get">
        <div className="col-md-4">
          <label className="form-label small" htmlFor="sistema">
            Sistema
          </label>
          <SelectAutoEnvio className="form-select" id="sistema" name="sistema" defaultValue={sistema}>
            {Object.entries(SISTEMAS).map(([k, s]) => (
              <option key={k} value={k}>
                {s.nome}
              </option>
            ))}
          </SelectAutoEnvio>
        </div>
      </form>

      {falhas.length > 0 && (
        <Mensagem tipo="aviso">
          O SSD não respondeu para {falhas.map((l) => l.nome).join(', ')}: os totais e o gráfico do sistema ficam sem valor até a próxima leitura.
        </Mensagem>
      )}

      {/* Cartões: só o volume útil total. Os de espera e do operacional estão ocultos; para voltar, usar
          className={`acp-cartoes${def.periodos ? '' : ' acp-cartoes--mes'}`} e, depois do volume útil total,
          {def.periodos ? <>{cartao('Volume de espera', 'chuvoso', 'espera')}{cartao('Volume de espera', 'seco', 'espera')}</> : cartaoMes('Volume de espera', 'espera')}
          (operacional: cartao('Operacional', 'chuvoso' | 'seco', 'operacional') ou cartaoMes('Operacional', 'operacional')). */}
      <div className="acp-cartoes">
        <div className="acp-cartao acp-cartao--sistema">
          <span className="acp-cartao__rotulo">Volume útil total</span>
          <strong>{num(capacidadeHm3)} hm³</strong>
        </div>
      </div>

      <div className="acesso-card acp-tabela mb-3">
        <p className="acp-nota mt-0 mb-2">
          <i className="bi bi-hand-index" /> Clique num reservatório para ver o gráfico dele, logo abaixo da linha.
        </p>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr className="acp-titulos">
                <th rowSpan={2}>Reservatório</th>
                <th className="text-center">Volume total</th>
                {/* Espera e operacional de cada período (ou do mês), em % e hm³. Oculta: <th className="text-center">Oper. do mês</th>,
                    com "%" na linha das unidades (a situação no mês continua usando o operacional do mês). */}
                {def.periodos ? (
                  <>
                    <th colSpan={2} className="text-center">
                      Espera dez–mai
                    </th>
                    <th colSpan={2} className="text-center">
                      Operacional dez–mai
                    </th>
                    <th colSpan={2} className="text-center">
                      Espera jun–nov
                    </th>
                    <th colSpan={2} className="text-center">
                      Operacional jun–nov
                    </th>
                  </>
                ) : (
                  <>
                    <th colSpan={2} className="text-center">
                      Espera{doMes}
                    </th>
                    <th colSpan={2} className="text-center">
                      Operacional{doMes}
                    </th>
                  </>
                )}
                <th colSpan={2} className="text-center" title={leitura ? `Leitura do SSD de ${dataBr(leitura)}` : undefined}>
                  Volume atual
                </th>
                <th rowSpan={2}>Situação no mês</th>
                <th rowSpan={2} className="acp-seta-celula">
                  <span className="visually-hidden">Gráfico</span>
                </th>
              </tr>
              {/* unidade de cada coluna (hm³, %, m³/s...): espera, operacional e volume atual em % e em hm³ */}
              <tr className="acp-unidades">
                <th className="text-center">hm³</th>
                {/* espera e operacional de cada período (2 ou 1) e o volume atual */}
                {Array.from({ length: def.periodos ? 5 : 3 }, (_, i) => (
                  <Fragment key={i}>
                    <th className="text-center">%</th>
                    <th className="text-center">hm³</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const operMes = l.operacional[mesAtual - 1] ?? null;
                const esperaMes = operMes === null ? null : 100 - operMes;
                const ativa = selecionado?.nome === l.nome;
                /** clicar abre o gráfico; com ele aberto, fecha */
                const destino = ativa ? href() : href(l.nome);
                return (
                  <Fragment key={l.nome}>
                    <LinhaClicavel href={destino} ativa={ativa}>
                      <th scope="row">
                        <Link href={destino} scroll={false} aria-expanded={ativa}>
                          {l.nome}
                        </Link>
                      </th>
                      <td className="text-center">{num(l.utilHm3)}</td>
                      {/* Oculta: <td className="text-center">{num(l.limiteMes)}</td> (operacional do mês). */}
                      {def.periodos ? (
                        <>
                          <td className="text-center">{fx(espera(l.periodo.chuvoso))}</td>
                          <td className="text-center">{fx(emHm3(l.utilHm3, espera(l.periodo.chuvoso)))}</td>
                          <td className="text-center">{fx(l.periodo.chuvoso)}</td>
                          <td className="text-center">{fx(emHm3(l.utilHm3, l.periodo.chuvoso))}</td>
                          <td className="text-center">{fx(espera(l.periodo.seco))}</td>
                          <td className="text-center">{fx(emHm3(l.utilHm3, espera(l.periodo.seco)))}</td>
                          <td className="text-center">{fx(l.periodo.seco)}</td>
                          <td className="text-center">{fx(emHm3(l.utilHm3, l.periodo.seco))}</td>
                        </>
                      ) : (
                        <>
                          <td className="text-center">{num(esperaMes)}</td>
                          <td className="text-center">{num(esperaMes === null || l.utilHm3 === null ? null : (l.utilHm3 * esperaMes) / 100)}</td>
                          <td className="text-center">{num(operMes)}</td>
                          <td className="text-center">{num(operMes === null || l.utilHm3 === null ? null : (l.utilHm3 * operMes) / 100)}</td>
                        </>
                      )}
                      <td className="text-center fw-semibold">{num(l.atualPct)}</td>
                      <td className="text-center fw-semibold">{num(l.atualHm3)}</td>
                      <td>
                        <Situacao atual={l.atualPct} limite={l.limiteMes} />
                      </td>
                      {/* seta: avisa que a linha abre o gráfico (vira para cima com ele aberto) */}
                      <td className="acp-seta-celula" title={ativa ? 'Fechar o gráfico' : 'Ver o gráfico'}>
                        <i className="bi bi-chevron-down acp-seta" aria-hidden="true" />
                      </td>
                    </LinhaClicavel>
                    {ativa && (
                      <LinhaGrafico colunas={colunas}>
                        {grafico({ titulo: l.nome, volume: l.mensal.volume, anterior: l.mensal.volumeAnterior, operacional: l.operacional, fechar: true })}
                      </LinhaGrafico>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="acp-nota">
          {def.chuvosoDoSumario
            ? 'Operacional dez–mai (%): meta de armazenamento máximo das referências operacionais do Sumário Executivo do Cantareira (os mesmos valores do sumário); jun–nov: tabela de volumes operacionais mensais.'
            : 'Operacional (%): tabela de volumes operacionais mensais.'}{' '}
          Espera (%) = 100 − operacional. Em hm³, espera e operacional são a parte do volume total.
          {def.periodos && varia && ' Faixas (mín.–máx.) quando o operacional muda de mês a mês no período.'} Volume total e volume atual (última
          leitura, usada na situação do mês): SSD SP Águas.
        </p>
        <dl className="acp-legenda">
          <dt>Volume útil total</dt>
          <dd>Volume de água disponível para utilização no reservatório.</dd>
          <dt>Volume de espera</dt>
          <dd>Volume do reservatório mantido vazio para armazenar água durante períodos de cheias.</dd>
          <dt>Volume operacional</dt>
          <dd>Volume de água utilizado na operação do reservatório.</dd>
        </dl>
      </div>

      {/* sem o gráfico do sistema abaixo da tabela (pedido da Sala, 22/12/2026): só os dos reservatórios, na linha de cada um */}
    </>
  );
}

