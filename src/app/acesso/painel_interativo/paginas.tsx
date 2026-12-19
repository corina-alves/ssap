import Link from 'next/link';
import { SISTEMAS } from '@/lib/hidrologia/painel-interativo';
import {
  AvisosPainel,
  fontes,
  KpisChuvaVazao,
  KpisParaiba,
  SecaoChuva,
  SecaoMapa,
  SecaoParticipacao,
  SecaoTabela,
  SecaoTransposicao,
  SecaoVazao,
  SecaoVolume,
  SistemasPainel,
} from '../../painel/corpo';
import { DiagramaAltoTiete } from './diagrama-alto-tiete';
import { DiagramaPiracicaba } from './diagrama-piracicaba';
import { BASE_ACESSO, endereco, linksSistemas, MolduraPainel } from './moldura';
import { DiagramaParaiba } from './paraiba-do-sul/diagrama';
import { GraficosVolumeParaiba } from './paraiba-do-sul/volumes';
import { TelaPainel } from './tela';
import { VISTAS, type Vista } from './vistas';
import '@/styles/painel.css';
import '@/styles/acesso/painel-interativo.css';

/**
 * Conteúdo das páginas (abas) do Painel de Segurança Hídrica, o mesmo nos dois
 * endereços: na área restrita (/acesso/painel_interativo, com login e usuário)
 * e no site (/painel-seguranca-hidrica, público, sem usuário).
 */

type Contexto = {
  data: string;
  hoje: string;
  /** BASE_ACESSO ou BASE_PUBLICO (moldura.tsx) */
  base?: string;
  /** sem usuário: página pública */
  usuario?: { nome: string; email: string };
};

/**
 * Visão geral, como o Painel de Situação Hídrica (/painel): cards dos sistemas,
 * indicadores de chuva/vazão do SIM e do Paraíba do Sul lado a lado, mapa, volume
 * útil, participação no SIM, precipitação, vazão e a tabela de acompanhamento.
 */
export function PaginaGeral({ data, hoje, base = BASE_ACESSO, usuario }: Contexto) {
  fontes(data); // dispara as consultas já, em paralelo
  return (
    <MolduraPainel pagina="geral" usuario={usuario} base={base} data={data} hoje={hoje}>
      <AvisosPainel data={data} />
      <SistemasPainel data={data} links={linksSistemas(data, hoje, base)} />
      {/* sem .pi-kpis: os dois grupos ficam lado a lado, como no /painel */}
      <section className="pnl-kpis">
        <KpisChuvaVazao data={data} />
        <KpisParaiba data={data} />
      </section>
      <section className="pnl-grid pi-grade">
        <SecaoMapa data={data} />
        <SecaoVolume data={data} />
        <SecaoParticipacao />
        <SecaoChuva data={data} />
        <SecaoVazao data={data} />
        <SecaoTabela data={data} />
      </section>
    </MolduraPainel>
  );
}

/**
 * Bacia do Paraíba do Sul: UHE Jaguari, transferência e transposição, o
 * diagrama unifilar da bacia e os gráficos de volume dos reservatórios. Quem vê
 * só esta página (Sala Vale do Paraíba, acesso 'paraiba') não vê os cartões dos
 * sistemas produtores da RMSP nem as outras abas do painel.
 */
export function PaginaParaiba({ data, hoje, base = BASE_ACESSO, usuario, acesso = 'completo' }: Contexto & { acesso?: 'completo' | 'paraiba' }) {
  fontes(data);
  return (
    <MolduraPainel pagina="paraiba-do-sul" usuario={usuario} base={base} data={data} hoje={hoje} somente={acesso === 'paraiba' ? 'paraiba-do-sul' : undefined}>
      <AvisosPainel data={data} />
      {acesso === 'completo' && <SistemasPainel data={data} links={linksSistemas(data, hoje, base)} />}
      <section className="pnl-kpis pi-kpis">
        <KpisParaiba data={data} />
      </section>
      <section className="pi-card pi-paraiba-diagrama" aria-label="Diagrama unifilar — Bacia do Rio Paraíba do Sul">
        <h3>
          <i className="bi bi-diagram-3" /> Diagrama unifilar — Bacia do Rio Paraíba do Sul
        </h3>
        <DiagramaParaiba data={data} hoje={hoje} />
      </section>
      <GraficosVolumeParaiba data={data} hoje={hoje} />
      <section className="pnl-grid pi-grade">
        <SecaoTransposicao data={data} />
      </section>
    </MolduraPainel>
  );
}

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Análise por sistema (dados do SSD): diagrama unifilar, gráficos por período e
 * reservatórios. ?sistema= e ?vista= abrem direto num sistema e numa sub-aba.
 */
export function PaginaSistemas({ data, hoje, base = BASE_ACESSO, usuario, busca }: Contexto & { busca: Record<string, string | string[] | undefined> }) {
  const s = um(busca.sistema);
  const v = um(busca.vista);
  const sistema = SISTEMAS.some((x) => x.chave === s) ? s! : 'sim';
  const vista: Vista = VISTAS.some((x) => x.chave === v) ? (v as Vista) : 'diagrama';
  return (
    <MolduraPainel pagina="sistemas" usuario={usuario} base={base} data={data} hoje={hoje} manter={['sistema', 'vista']}>
      <section className="pi-analise" aria-label="Sistemas Produtores">
        <TelaPainel data={data} hoje={hoje} sistemaInicial={sistema} vistaInicial={vista} />
      </section>
    </MolduraPainel>
  );
}

/**
 * Bacias da aba "Diagramas Hidrológicos" (submenu), fora dos sistemas
 * produtores e do Paraíba do Sul, que têm aba própria. `pronto: false`: o
 * diagrama unifilar ainda está sendo feito e a bacia mostra "em preparação".
 */
const BACIAS = [
  { chave: 'piracicaba', nome: 'Bacia do Piracicaba', pronto: true },
  { chave: 'alto-tiete', nome: 'Bacia do Alto Tietê', pronto: true },
] as const;

/** Diagramas Hidrológicos: submenu das bacias e o diagrama unifilar da escolhida (?bacia=). */
export function PaginaDiagramas({ data, hoje, base = BASE_ACESSO, usuario, busca }: Contexto & { busca: Record<string, string | string[] | undefined> }) {
  const b = um(busca.bacia);
  const bacia = BACIAS.find((x) => x.chave === b) ?? BACIAS[0];
  return (
    <MolduraPainel pagina="diagramas" usuario={usuario} base={base} data={data} hoje={hoje} manter={['bacia']}>
      <nav className="pi-bacias" aria-label="Bacias">
        {BACIAS.map((x) => (
          <Link
            key={x.chave}
            href={endereco('/diagramas', data, hoje, { bacia: x.chave }, base)}
            className={x.chave === bacia.chave ? 'is-ativo' : undefined}
            aria-current={x.chave === bacia.chave ? 'page' : undefined}
            scroll={false}
          >
            <i className="bi bi-bezier2" /> {x.nome}
          </Link>
        ))}
      </nav>
      <section className="pnl-card pi-bacia" aria-label={`Diagrama unifilar — ${bacia.nome}`}>
        <h2>
          <i className="bi bi-diagram-2-fill" /> Diagrama unifilar — {bacia.nome}
        </h2>
        {bacia.chave === 'piracicaba' && <DiagramaPiracicaba data={data} hoje={hoje} />}
        {bacia.chave === 'alto-tiete' && <DiagramaAltoTiete data={data} hoje={hoje} />}
        {!bacia.pronto && (
          <div className="pi-bacia-preparo">
            <i className="bi bi-tools" />
            <strong>Diagrama em preparação</strong>
            <span>O diagrama unifilar da {bacia.nome.replace(/^Bacia/, 'bacia')} será publicado aqui.</span>
          </div>
        )}
      </section>
    </MolduraPainel>
  );
}
