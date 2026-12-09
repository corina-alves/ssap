import { GraficoSistemas } from '@/components/graficos-php';
import { EsqueletoGrafico, EsqueletoTabela } from '@/components/carregamento';
import { anosDeReferencia, type Resumo } from '@/lib/hidrologia/sistemas';

const num = (v: number | null, casas = 1) =>
  v === null ? '--' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/**
 * Gráfico da seção "… por sistema" (Precipitação e Vazões), igual ao do PHP:
 * dia, 7 dias, mês, anos de referência e média histórica em barras, e a MLT
 * em linha no eixo da direita.
 */
export function GraficosSistemas({ d, tipo }: { d: Resumo; tipo: 'chuva' | 'vazao' }) {
  const linhas = [...d.produtores, ...(d.sim ? [d.sim] : [])];
  return (
    <div className={tipo === 'chuva' ? 'pcp-grafico-wrap' : 'vzo-grafico-wrap'}>
      <GraficoSistemas
        tipo={tipo}
        anosReferencia={d.anosReferencia}
        linhas={linhas.map((l) => ({
          sistema: l.nome,
          dia: l.dia,
          seteDias: l.seteDias,
          mes: l.mes,
          refs: d.anosReferencia.map((a) => l.refs[a] ?? null),
          mediaHistorica: l.mediaHistorica,
          mlt: l.mlt,
        }))}
      />
    </div>
  );
}

/** Unidade dos valores e nome da última coluna: na chuva, "Média climatológica"; na vazão, MLT. */
const TIPOS = { chuva: { unidade: 'mm', percentual: 'Média climatológica' }, vazao: { unidade: 'm³/s', percentual: 'MLT' } } as const;

/** Tabela "Acompanhamento …" com as mesmas colunas do PHP e, embaixo dos nomes, a linha das unidades. */
export function TabelaSistemas({ d, classe, rotuloDia, tipo }: { d: Resumo; classe: string; rotuloDia: string; tipo: 'chuva' | 'vazao' }) {
  const linhas = [...d.produtores, ...(d.sim ? [d.sim] : [])];
  const cols = colunas(Number(d.dataUsada.slice(0, 4)), rotuloDia, tipo, d.anosReferencia);
  return (
    <div className="table-responsive">
      <table className={`table table-striped ${classe}`}>
        <thead>
          <tr>
            {cols.map(([c, u]) => (
              <th key={c} rowSpan={u ? undefined : 2}>
                {c}
              </th>
            ))}
          </tr>
          <tr className="linha-unidades">{cols.map(([c, u]) => (u ? <th key={c}>{u}</th> : null))}</tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id}>
              <td>{l.id === d.sim?.id ? <strong>{l.nome}</strong> : l.nome}</td>
              <td>{num(l.dia)}</td>
              <td>{num(l.seteDias)}</td>
              <td>{num(l.mes)}</td>
              {d.anosReferencia.map((a) => (
                <td key={a}>{num(l.refs[a] ?? null)}</td>
              ))}
              <td>{num(l.mediaHistorica)}</td>
              <td>{num(l.mlt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Colunas da tabela "Acompanhamento …" e a unidade de cada uma (as mesmas na tabela e no esqueleto). */
function colunas(ano: number, rotuloDia: string, tipo: 'chuva' | 'vazao', anos = anosDeReferencia(ano)): [string, string][] {
  const u = TIPOS[tipo].unidade;
  return [
    ['Sistema', ''],
    [rotuloDia, u],
    ['Últimos 7 dias', u],
    [`Mês ${ano}`, u],
    ...anos.map((a): [string, string] => [`Mês ${a}`, u]),
    ['Média histórica', u],
    [TIPOS[tipo].percentual, '%'],
  ];
}

/** Lugar do gráfico enquanto a SABESP responde (mesma altura do gráfico). */
export function EsqueletoGraficosSistemas({ tipo }: { tipo: 'chuva' | 'vazao' }) {
  return <EsqueletoGrafico className={tipo === 'chuva' ? 'pcp-grafico-wrap' : 'vzo-grafico-wrap'} altura="auto" rotulo="Carregando gráfico por sistema…" />;
}

/** Tabela com os cabeçalhos do ano pedido e as 8 linhas (7 sistemas + SIM) em esqueleto. */
export function EsqueletoTabelaSistemas({ ano, classe, rotuloDia, tipo }: { ano: number; classe: string; rotuloDia: string; tipo: 'chuva' | 'vazao' }) {
  const cols = colunas(ano, rotuloDia, tipo);
  return <EsqueletoTabela colunas={cols.map(([c]) => c)} unidades={cols.map(([, u]) => u)} linhas={8} className={`table table-striped ${classe}`} />;
}
