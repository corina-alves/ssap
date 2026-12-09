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
import { BASE_ACESSO, linksSistemas, MolduraPainel } from './moldura';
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

/** Visão geral: cards dos sistemas, mapa, volume útil e participação no SIM. */
export function PaginaGeral({ data, hoje, base = BASE_ACESSO, usuario }: Contexto) {
  fontes(data); // dispara as consultas já, em paralelo
  return (
    <MolduraPainel pagina="geral" usuario={usuario} base={base} data={data} hoje={hoje}>
      <AvisosPainel data={data} />
      <SistemasPainel data={data} links={linksSistemas(data, hoje, base)} />
      <section className="pnl-grid pi-grade">
        <SecaoMapa data={data} />
        <SecaoVolume data={data} />
        <SecaoParticipacao />
      </section>
    </MolduraPainel>
  );
}

/** Chuva e vazão natural do dia no SIM e por sistema produtor. */
export function PaginaChuvaVazao({ data, hoje, base = BASE_ACESSO, usuario }: Contexto) {
  fontes(data);
  return (
    <MolduraPainel pagina="chuva-vazao" usuario={usuario} base={base} data={data} hoje={hoje}>
      <AvisosPainel data={data} />
      <SistemasPainel data={data} links={linksSistemas(data, hoje, base)} />
      <section className="pnl-kpis pi-kpis">
        <KpisChuvaVazao data={data} />
      </section>
      <section className="pnl-grid pi-grade">
        <SecaoChuva data={data} />
        <SecaoVazao data={data} />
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

/** Tabela de acompanhamento: volume, estágio, chuva e vazão de cada sistema. */
export function PaginaAcompanhamento({ data, hoje, base = BASE_ACESSO, usuario }: Contexto) {
  fontes(data);
  return (
    <MolduraPainel pagina="acompanhamento" usuario={usuario} base={base} data={data} hoje={hoje}>
      <AvisosPainel data={data} />
      <SistemasPainel data={data} links={linksSistemas(data, hoje, base)} />
      <section className="pnl-grid pi-grade">
        <SecaoTabela data={data} />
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
      <section className="pi-analise" aria-label="Análise por sistema">
        <TelaPainel data={data} hoje={hoje} sistemaInicial={sistema} vistaInicial={vista} />
      </section>
    </MolduraPainel>
  );
}
