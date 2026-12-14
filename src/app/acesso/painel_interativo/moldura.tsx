import Form from 'next/form';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { dataDaUrl } from '@/components/hidrologia/filtro-data';
import { BotaoTopo } from '@/components/site/botao-topo';
import { acl, exigirSala } from '@/lib/auth/acl';
import { dataBr, dataHora } from '@/lib/formato';
import { acessoParaiba } from '@/lib/hidrologia/paraiba-do-sul';
import { PERMISSAO_PAINEL, SALA_PAINEL, SISTEMAS as LOCAIS } from '@/lib/hidrologia/painel-interativo';
import { hojeSp } from '@/lib/integracoes/comum';
import { SISTEMAS } from '@/lib/integracoes/sabesp';
import { Relogio } from '../../painel/ao-vivo';
import { DataReferencia } from '../../painel/corpo';
import { sair } from '../actions';
import { CamposDaUrl } from './campos-url';

/**
 * Moldura das páginas do painel interativo: topo (data de referência, relógio,
 * usuário) e as abas que levam a cada página. A data escolhida (?data=) passa
 * de uma página para outra pelos links das abas. O mesmo painel tem dois
 * endereços: o da área restrita (com login) e o público do site (sem login).
 */

export const BASE_ACESSO = '/acesso/painel_interativo';
export const BASE_PUBLICO = '/painel-seguranca-hidrica';

const PAGINAS = [
  { chave: 'geral', caminho: '', rotulo: 'Visão geral', icone: 'bi-grid-1x2-fill' },
  { chave: 'paraiba-do-sul', caminho: '/paraiba-do-sul', rotulo: 'Paraíba do Sul', icone: 'bi-arrow-left-right' },
  { chave: 'sistemas', caminho: '/sistemas', rotulo: 'Sistemas Produtores', icone: 'bi-diagram-3-fill' },
  { chave: 'diagramas', caminho: '/diagramas', rotulo: 'Diagramas Hidrológicos', icone: 'bi-diagram-2-fill' },
] as const;

type Busca = Promise<Record<string, string | string[] | undefined>>;

/** Login, permissão e data de referência de uma página do painel. */
export async function abrirPainel(searchParams: Busca) {
  const a = await acl();
  await exigirSala(SALA_PAINEL, PERMISSAO_PAINEL);
  const busca = await searchParams;
  return { usuario: a.usuario, busca, data: dataDaUrl(busca.data), hoje: hojeSp() };
}

/**
 * Login e permissão da página Paraíba do Sul, a única do painel que a Sala Vale
 * do Paraíba também vê. `acesso`: 'completo' (Alfredo Pisani, todo o painel) ou
 * 'paraiba' (só esta página).
 */
export async function abrirPainelParaiba(searchParams: Busca) {
  const a = await acl();
  const acesso = await acessoParaiba(a);
  if (!acesso) redirect('/acesso/sem-acesso');
  const busca = await searchParams;
  return { usuario: a.usuario, busca, data: dataDaUrl(busca.data), hoje: hojeSp(), acesso };
}

/** Página pública do painel (site): sem login, só a data de referência. */
export async function abrirPainelPublico(searchParams: Busca) {
  const busca = await searchParams;
  return { busca, data: dataDaUrl(busca.data), hoje: hojeSp() };
}

/**
 * Endereço de aba que saiu do painel ("Chuva e vazão" e "Acompanhamento", hoje
 * na Visão geral): leva à Visão geral, mantendo a data. Login, se houver, quem
 * pede é a Visão geral.
 */
export async function paraVisaoGeral(searchParams: Busca, base: string): Promise<never> {
  const busca = await searchParams;
  redirect(endereco('', dataDaUrl(busca.data), hojeSp(), {}, base));
}

/** Endereço de uma página do painel, mantendo a data (quando não é hoje). */
export function endereco(caminho: string, data: string, hoje: string, extra: Record<string, string> = {}, base = BASE_ACESSO) {
  const q = new URLSearchParams(extra);
  if (data !== hoje) q.set('data', data);
  const s = q.toString();
  return `${base}${caminho}${s ? `?${s}` : ''}`;
}

/** Cards do topo → página de análise de cada sistema (id do sistema → endereço). */
export function linksSistemas(data: string, hoje: string, base = BASE_ACESSO): Record<number, string> {
  return Object.fromEntries(
    Object.entries(SISTEMAS).flatMap(([id, nome]) => {
      const l = LOCAIS.find((x) => x.nome === nome);
      return l ? [[Number(id), endereco('/sistemas', data, hoje, l.chave === 'sim' ? {} : { sistema: l.chave }, base)]] : [];
    }),
  );
}

export type PaginaPainel = (typeof PAGINAS)[number]['chave'];

export function MolduraPainel({
  pagina,
  usuario,
  base = BASE_ACESSO,
  data,
  hoje,
  manter = [],
  somente,
  children,
}: {
  pagina: PaginaPainel;
  /** só esta página nas abas (quem vê só a página Paraíba do Sul) */
  somente?: PaginaPainel;
  /** sem usuário: página pública do site (link de volta ao site no lugar do "Sair") */
  usuario?: { nome: string; email: string };
  /** endereço das abas: BASE_ACESSO (área restrita) ou BASE_PUBLICO (site) */
  base?: string;
  data: string;
  hoje: string;
  /** parâmetros da URL que a troca de data deve manter (ex.: sistema escolhido) */
  manter?: string[];
  children: ReactNode;
}) {
  return (
    <div className="pnl pi-pnl" id="pnl">
      <link rel="stylesheet" href="/acesso/vendor/leaflet/leaflet.css" precedence="default" />

      <header className="pnl-top">
        <div className="pnl-brand">
          {usuario ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/legado/logo/spaguas_white.png" alt="SP Águas" />
          ) : (
            <Link href="/" title="Voltar ao site da Sala de Situação">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/legado/logo/spaguas_white.png" alt="SP Águas" />
            </Link>
          )}
          <div>
            <h1>Painel de Segurança Hídrica</h1>
            <span>
              {somente === 'paraiba-do-sul'
                ? 'Bacia do Rio Paraíba do Sul: reservatórios, transposição e postos'
                : 'Situação hídrica e análise dos sistemas produtores da RMSP - Sala de Situação Alfredo Pisani'}
            </span>
          </div>
        </div>
        <Form action="" scroll={false} className="pnl-busca" key={data}>
          <label htmlFor="pnlDataInput">
            <i className="bi bi-calendar3" /> Data de referência
          </label>
          <div className="pnl-busca-campo">
            <input type="date" id="pnlDataInput" name="data" defaultValue={data} min="2010-01-01" max={hoje} />
            <button type="submit" title="Buscar" aria-label="Buscar">
              <i className="bi bi-search" />
            </button>
          </div>
          {manter.length > 0 && (
            <Suspense fallback={null}>
              <CamposDaUrl nomes={manter} />
            </Suspense>
          )}
        </Form>

        <div className="pnl-top-meta">
          <Relogio />
          <div className="pnl-data">
            Referência:{' '}
            <Suspense fallback={<strong>{dataBr(data)}</strong>}>
              <DataReferencia data={data} />
            </Suspense>
          </div>
          <div className="pnl-atualiza">
            <i className="bi bi-arrow-repeat" /> atualiza a cada hora · {dataHora(new Date())}
          </div>
          {usuario ? (
            <form action={sair} className="pi-usuario">
              <span title={usuario.email}>
                <i className="bi bi-person-circle" /> {usuario.nome}
              </span>
              <button type="submit">
                <i className="bi bi-box-arrow-right" /> Sair
              </button>
            </form>
          ) : (
            <div className="pi-usuario">
              <Link href="/" className="pi-site">
                <i className="bi bi-house-door" /> Site da Sala de Situação
              </Link>
            </div>
          )}
        </div>
      </header>

      <nav className="pi-abas" aria-label="Páginas do painel interativo">
        {PAGINAS.filter((p) => !somente || p.chave === somente).map((p) => (
          <Link
            key={p.chave}
            href={endereco(p.caminho, data, hoje, {}, base)}
            className={`pi-aba${p.chave === pagina ? ' is-ativo' : ''}`}
            aria-current={p.chave === pagina ? 'page' : undefined}
          >
            <i className={`bi ${p.icone}`} /> {p.rotulo}
          </Link>
        ))}
      </nav>

      {children}
      <BotaoTopo classe="acesso-subir pi-subir" />
    </div>
  );
}
