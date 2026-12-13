import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import '@/styles/legado/estilo-inicio.css';
import '@/styles/legado/index.css';
import '@/styles/legado/index-inline.css';
import '@/styles/legado/pagina-inicio-volume.css';
import '@/styles/legado/pagina-inicio-faixas.css';
import '@/styles/legado/pagina-inicio-salas.css';
import '@/styles/legado/pagina-inicio-hero.css';
import '@/styles/legado/pagina-inicio-cartoes.css';
import { Esqueleto } from '@/components/carregamento';
import { FonteOpenMeteo } from '@/components/fonte-open-meteo';
import { texto } from '@/components/paginacao';
import { dataBr, dataHora, hora } from '@/lib/formato';
import { FALHA_LEITURAS, SITUACOES, situacaoRios } from '@/lib/hidrologia/situacao-rios';
import { mensagemTransicao } from '@/lib/hidrologia/transicoes';
import { transicoesRecentes } from '@/lib/hidrologia/transicoes-registro';
import { ESPERA_TELA_SEG } from '@/lib/integracoes/cache';
import { hojeSp, textoReserva } from '@/lib/integracoes/comum';
import { municipiosSP } from '@/lib/integracoes/ibge';
import { CENTROIDES_SISTEMAS, previsaoSistemas } from '@/lib/integracoes/openmeteo';
import { chuvaAgora } from '@/lib/integracoes/sibh';
import { AcompanhamentoVolume } from './acompanhamento-volume';
import { FaixasAtuacao } from './faixas-atuacao';
import { PrevisaoHero } from './previsao-hero';
import { previsaoHero } from './previsao-hero-acao';
import { SalasSituacao } from './salas-situacao';

/** Página inicial — mesma estrutura do index.php do site PHP. */

const fmt = (v: number | null | undefined, casas = 1, suf = '') =>
  v === null || v === undefined ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}${suf}`;
const soma = (vs: (number | null)[], n: number) => vs.slice(0, n).reduce<number>((s, v) => s + (v ?? 0), 0);

const ACESSO_RAPIDO = [
  { href: '/monitoramento_hidrologico', cor: 'card-blue', icone: 'bi-broadcast-pin', titulo: 'Monitoramento', texto: 'Rede de chuvas, rios, níveis e vazões.' },
  { href: '/reservatorios', cor: 'card-cyan', icone: 'bi-droplet-half', titulo: 'Reservatórios', texto: 'Volumes, descargas e curvas operacionais.' },
  { href: '/precipitacao', cor: 'card-green', icone: 'bi-cloud-rain-heavy', titulo: 'Precipitação', texto: 'Chuva observada nos sistemas produtores.' },
  { href: '/vazao', cor: 'card-orange', icone: 'bi-water', titulo: 'Vazões', texto: 'Vazão natural, afluência e médias históricas.' },
  { href: '/protocolo_escassez', cor: 'card-purple', icone: 'bi-shield-exclamation', titulo: 'Escassez Hídrica', texto: 'Estágios, indicadores e ações de contingência.' },
  { href: 'https://hidroapp.spaguas.sp.gov.br/', cor: 'card-red', icone: 'bi-bar-chart-line', titulo: 'HidroApp', texto: 'Indicadores para apoio à gestão hídrica.', externo: true },
];

const DESTAQUES = [
  { href: 'https://apps.spaguas.sp.gov.br/sibh/chuva_agora/', img: 'chuvaagora.png', cor: 'azul', icone: 'bi-cloud-drizzle', titulo: 'Chuva Agora', texto: 'Monitoramento em tempo real das chuvas registradas no Estado.', acao: 'Acessar mapa', externo: true },
  { href: 'https://hidroapp.spaguas.sp.gov.br/', img: 'hidroapp.png', cor: 'verde', icone: 'bi-bar-chart-line', titulo: 'HidroApp', texto: 'Indicadores de disponibilidade, clima e vulnerabilidade hídrica.', acao: 'Acessar indicadores', externo: true },
  { href: 'https://www.saisp.br/estaticos/sitenovo/home.html', img: 'radar_salesopolis.jpg', cor: 'indigo', icone: 'bi-bullseye', titulo: 'Radar SP Águas', texto: 'Acompanhamento meteorológico e radar de Ponte Nova.', acao: 'Acessar radar', externo: true },
  { href: '/protocolo_escassez', img: 'protocolo_escassez.png', cor: 'laranja', icone: 'bi-file-earmark-text', titulo: 'Protocolo de Escassez', texto: 'Consulte o enquadramento e as medidas previstas para cada estágio.', acao: 'Consultar estágios' },
];

function Atalho({ href, externo, className, style, children }: { href: string; externo?: boolean; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return externo ? (
    <a href={href} target="_blank" rel="noopener" className={className} style={style}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className} style={style}>
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------

/** Lista de municípios e previsão inicial do cartão; a troca de município é feita no cliente. */
async function CartaoPrevisao({ municipio }: { municipio: string }) {
  const [lista, inicial] = await Promise.all([municipiosSP(), previsaoHero(municipio)]);
  return <PrevisaoHero municipios={lista.ok ? lista.dados.map((m) => m.nome) : ['São Paulo']} municipio={municipio} inicial={inicial} />;
}

/** O cartão de previsão como vai ficar, com os números em esqueleto. */
function CartaoPrevisaoEsqueleto({ municipio }: { municipio: string }) {
  return (
    <div role="status" aria-label="Carregando a previsão…">
      <label htmlFor="municipioSelectHero" className="form-label">
        Selecione o município
      </label>
      <select id="municipioSelectHero" className="form-select hero-municipio-select" disabled defaultValue={municipio}>
        <option value={municipio}>{municipio}</option>
      </select>
      <h2>{municipio}</h2>
      <div className="hp-previsao">
        {['Chuva prevista para o dia', 'Temperatura máxima', 'Temperatura mínima'].map((t) => (
          <div key={t}>
            <Esqueleto className="esq-valor esq-centro" />
            <small>{t}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Cartões dos sistemas produtores com os nomes e os números em esqueleto. */
function PrevisaoSistemasEsqueleto() {
  return (
    <>
      {CENTROIDES_SISTEMAS.map(({ sistema }) => (
        <div className="col-lg-3 col-md-4 col-sm-6" key={sistema}>
          <div className={`previsao-card text-center${sistema === 'Cantareira' ? ' cantareira' : ''}`} role="status" aria-label={`Carregando a previsão de ${sistema}…`}>
            <h5>{sistema}</h5>
            <Esqueleto className="esq-centro my-3" altura="3.5rem" largura="3.5rem" style={{ borderRadius: '50%' }} />
            <Esqueleto className="esq-valor esq-centro" largura="50%" />
            <small className="text-secondary">Chuva hoje</small>
            <hr />
            <Esqueleto largura="80%" className="esq-linha esq-centro" />
            <Esqueleto largura="70%" className="esq-linha esq-centro" />
            <Esqueleto largura="75%" className="esq-linha esq-centro" />
          </div>
        </div>
      ))}
    </>
  );
}

/**
 * Intensidade da chuva em 1 hora (mm), classificação da Sala, para a cor do TOP 5:
 * fraca ≤ 5 · moderada 5,1 a 25 · forte 25,1 a 50 · muito forte > 50.
 */
const intensidade = (mm: number | null) => (mm === null || mm <= 5 ? 'fraca' : mm <= 25 ? 'moderada' : mm <= 50 ? 'forte' : 'muito-forte');
const ROTULO_INTENSIDADE = { fraca: 'fraca', moderada: 'moderada', forte: 'forte', 'muito-forte': 'muito forte' } as const;

/** Situações fora do normal, da mais grave para a menos grave (mesma ordem e cores da tela da Defesa Civil). */
const FORA_DO_NORMAL = ['extravasamento', 'emergencia', 'alerta', 'atencao'] as const;
/** Quantos pontos listar: em dia de cheia passam de dezenas; os demais entram só na contagem. */
const MAX_PONTOS_NIVEL = 5;
const SETA_TENDENCIA = {
  elevacao: { icone: 'bi-arrow-up', texto: 'subindo' },
  reducao: { icone: 'bi-arrow-down', texto: 'descendo' },
  estavel: { icone: 'bi-arrow-right', texto: 'estável' },
} as const;

/** Títulos das colunas de uma lista (o da direita fica em cima dos valores). */
function Colunas({ esquerda, direita }: { esquerda: string; direita: string }) {
  return (
    <div className="sibh-colunas">
      <span>{esquerda}</span>
      <span>{direita}</span>
    </div>
  );
}

/** Cabeçalho da caixa de níveis (também no esqueleto). */
function NiveisCabeca({ quando }: { quando: React.ReactNode }) {
  return (
    <div className="sibh-top-head">
      <strong> NÍVEIS DE RIOS E PISCINÕES </strong>
      <span className="sibh-niveis__quando">{quando}</span>
    </div>
  );
}

/**
 * Fluviômetros do SIBH que passaram de alguma cota (atenção, alerta, emergência,
 * extravasamento): a contagem por situação e só os mais graves, maior excedência primeiro.
 */
async function NiveisRios() {
  const s = await situacaoRios(false, ESPERA_TELA_SEG);
  const geradoEm = new Date(s.gerado_em * 1000);
  const velho = s.falhas.includes(FALHA_LEITURAS);
  if (!s.postos.length) {
    return (
      <div className="sibh-top sibh-niveis">
        <NiveisCabeca quando="" />
        <div className="sibh-error">
          <i className="bi bi-cloud-slash fs-3 d-block mb-2" />
          O SIBH não respondeu os níveis agora. Tente de novo em alguns minutos.
        </div>
      </div>
    );
  }
  const fora = s.postos.filter((p) => p.situacao !== 'normal');
  const normais = s.postos.length - fora.length;
  const resto = Math.max(0, fora.length - MAX_PONTOS_NIVEL);
  return (
    <div className="sibh-top sibh-niveis">
      <NiveisCabeca quando={velho ? `dados de ${dataHora(geradoEm)}` : `às ${hora(geradoEm)}`} />
      <ul className="sibh-niveis__contagem" aria-label="Pontos por situação">
        {FORA_DO_NORMAL.map((k) => {
          const n = fora.filter((p) => p.situacao === k).length;
          return (
            <li key={k} className={`sibh-nv--${k}${n ? '' : ' is-zero'}`}>
              <strong>{n}</strong>
              <small>{SITUACOES[k]}</small>
            </li>
          );
        })}
      </ul>
      {fora.length > 0 && <Colunas esquerda="Ponto" direita="Acima da cota" />}
      <ul className="sibh-top-list">
        {fora.length ? (
          fora.slice(0, MAX_PONTOS_NIVEL).map((p) => (
            <li key={p.id} className={`sibh-nivel-item sibh-nv--${p.situacao}`}>
              <span className="sibh-nivel-marca" aria-hidden />
              <div className="sibh-station">
                <strong title={p.nome}>{p.nome}</strong>
                <small>
                  {p.cidade || p.prefixo}
                  {p.piscinao && ' · Piscinão'} · {SITUACOES[p.situacao]}
                  {p.tendencia && (
                    <>
                      {' '}
                      · <i className={`bi ${SETA_TENDENCIA[p.tendencia].icone}`} aria-hidden /> {SETA_TENDENCIA[p.tendencia].texto}
                    </>
                  )}
                </small>
              </div>
              <div className="sibh-nivel-valor" title={`Nível ${fmt(p.nivel, 2)} m; cota de ${SITUACOES[p.situacao].toLocaleLowerCase('pt-BR')} ${fmt(p.cota_ref, 2)} m`}>
                +{fmt(p.acima, 2)} m
              </div>
            </li>
          ))
        ) : (
          <li>
            <div className="sibh-station">
              <strong>Todos os pontos em condição normal.</strong>
              <small> Nenhum rio, córrego ou piscinão monitorado passou da cota de atenção.</small>
            </div>
          </li>
        )}
      </ul>
      <p className="sibh-niveis__rodape">
        {resto > 0 && (
          <>
            <strong>
              + {resto.toLocaleString('pt-BR')} {resto === 1 ? 'outro ponto fora do normal' : 'outros pontos fora do normal'}
            </strong>{' '}
            ·{' '}
          </>
        )}
        {normais.toLocaleString('pt-BR')} de {s.postos.length.toLocaleString('pt-BR')} normais
      </p>
    </div>
  );
}

function NiveisRiosEsqueleto() {
  return (
    <div className="sibh-top sibh-niveis" role="status" aria-label="Carregando os níveis…">
      <NiveisCabeca quando={<Esqueleto largura="3.5rem" altura="1em" style={{ margin: 0 }} />} />
      <ul className="sibh-niveis__contagem" aria-hidden>
        {FORA_DO_NORMAL.map((k) => (
          <li key={k} className={`sibh-nv--${k} is-zero`}>
            <Esqueleto className="esq-valor" largura="1.6rem" />
            <small>{SITUACOES[k]}</small>
          </li>
        ))}
      </ul>
      <Colunas esquerda="Ponto" direita="Acima da cota" />
      <ul className="sibh-top-list" aria-hidden>
        {Array.from({ length: MAX_PONTOS_NIVEL }, (_, i) => (
          <li key={i}>
            <div className="sibh-station">
              {/* mesma altura das duas linhas de texto (nome e município) */}
              <strong>
                <Esqueleto largura="70%" altura="1em" style={{ margin: '.25em 0' }} />
              </strong>
              <small>
                <Esqueleto largura="45%" altura="1em" style={{ margin: '.25em 0' }} />
              </small>
            </div>
            <Esqueleto largura="3.5rem" altura="1.5rem" style={{ margin: 0 }} />
          </li>
        ))}
      </ul>
      <p className="sibh-niveis__rodape">
        <Esqueleto largura="80%" altura="1em" style={{ margin: '.25em 0' }} />
      </p>
    </div>
  );
}

async function ChuvaAgora() {
  const r = await chuvaAgora(0.2);
  const cabeca = (titulo: string, sub: string, selo: string) => (
    <div className="sibh-now-head">
      <div className="sibh-now-title">
        <div className="sibh-now-icon">
          <i className="bi bi-cloud-rain-heavy" />
        </div>
        <div>
          <h3>{titulo}</h3>
          <p>{sub}</p>
        </div>
      </div>
      <div className="sibh-now-acoes">
        <span className="sibh-live">{selo}</span>
        <a className="sibh-btn-chuva" target="_blank" rel="noopener" href="https://apps.spaguas.sp.gov.br/sibh/chuva_agora/">
          <span className="sibh-btn-chuva__icone">
            <i className="bi bi-cloud-rain-heavy" />
          </span>
          <span className="sibh-btn-chuva__texto">
            <strong>Acessar Chuva Agora</strong>
            <small>Mapa e detalhes de cada posto</small>
          </span>
          <i className="bi bi-arrow-up-right sibh-btn-chuva__seta" />
        </a>
      </div>
    </div>
  );
  if (!r.ok) {
    return (
      <div className="sibh-now-panel">
        {cabeca('Monitoramento hidrológico SIBH', 'Última 1 hora', 'SIBH')}
        <div className="sibh-error">
          <i className="bi bi-cloud-slash fs-3 d-block mb-2" />
          {r.mensagem}
        </div>
      </div>
    );
  }
  const c = r.dados;
  return (
    <div className="sibh-now-panel">
      {cabeca('Monitoramento hidrológico em tempo real', 'Última 1 hora · SIBH / SP-Águas', r.desatualizado ? `Dados de ${dataHora(r.obtidoEm)}` : 'Dados telemétricos')}
      <div className="sibh-now-body">
        <div className="sibh-metrics">
          {/* na cor da intensidade da maior chuva da hora (a mesma escala do TOP 5) */}
          <div className={`sibh-metric is-rain sibh-int--${intensidade(c.maximaMm)}`}>
            <i className="bi bi-cloud-rain-heavy-fill sibh-metric__icone" />
            <small>Maior chuva registrada</small>
            <strong>{fmt(c.maximaMm)} mm</strong>
            <span>
              maior valor entre os postos com leitura · intensidade <b>{ROTULO_INTENSIDADE[intensidade(c.maximaMm)]}</b>
            </span>
          </div>
          <div className="sibh-metric is-green">
            <i className="bi bi-droplet-half sibh-metric__icone" />
            <small>Postos com chuva</small>
            <strong>{c.postosComChuva.toLocaleString('pt-BR')}</strong>
            <span>postos com valor acima de 0,2 mm</span>
          </div>
          <div className="sibh-metric is-purple">
            <i className="bi bi-broadcast-pin sibh-metric__icone" />
            <small>Postos com leitura</small>
            <strong>{c.postosMonitorados.toLocaleString('pt-BR')}</strong>
            <span>leituras válidas recebidas do SIBH</span>
          </div>
          {/* notificações da Defesa Civil: só leitura do banco, 1 min em memória (a mesma consulta da lista abaixo) */}
          <Suspense fallback={<div className="sibh-skeleton" />}>
            <CartaoMudancas />
          </Suspense>
        </div>
        <div className="sibh-detail-grid">
          <div className="sibh-top">
            <div className="sibh-top-head">
              <strong> TOP 5 DA ÚLTIMA 1 HORA </strong>
              <span className="sibh-legenda" aria-label="Intensidade em 1 hora">
                <i className="sibh-int--fraca" title="até 5 mm" /> fraca <i className="sibh-int--moderada" title="5,1 a 25 mm" /> moderada{' '}
                <i className="sibh-int--forte" title="25,1 a 50 mm" /> forte <i className="sibh-int--muito-forte" title="acima de 50 mm" /> muito forte
              </span>
            </div>
            {c.maiores.length > 0 && <Colunas esquerda="Posto" direita="Volume" />}
            <ul className="sibh-top-list">
              {c.maiores.length ? (
                c.maiores.map((p, i) => (
                  <li key={p.prefixo} className={`sibh-top-item sibh-int--${intensidade(p.chuvaMm)}`}>
                    <span className="sibh-rank">{i + 1}</span>
                    <div className="sibh-station">
                      <strong>{p.nome}</strong>
                      <small>{p.municipio ?? p.prefixo}</small>
                      {/* barra proporcional à maior chuva da hora */}
                      <span className="sibh-barra" style={{ width: `${c.maximaMm ? Math.max(6, (100 * p.chuvaMm) / c.maximaMm) : 0}%` }} aria-hidden />
                    </div>
                    <div className="sibh-rain-value">{fmt(p.chuvaMm)} mm</div>
                  </li>
                ))
              ) : (
                <li>
                  <div className="sibh-station">
                    <strong>Nenhuma chuva acima de 0,2 mm.</strong>
                    <small> Nenhuma estação registrou volume significativo de chuva na última hora.</small>
                  </div>
                </li>
              )}
            </ul>
          </div>
          {/* níveis: consulta própria ao SIBH, com o seu esqueleto (não segura a chuva) */}
          <Suspense fallback={<NiveisRiosEsqueleto />}>
            <NiveisRios />
          </Suspense>
        </div>
        {/* mudanças de estado (notificações da Defesa Civil): só leitura do banco, 1 min em memória */}
        <Suspense fallback={null}>
          <MudancasEstado />
        </Suspense>
        <div className="sibh-updated">
          <i className="bi bi-clock me-1" />
          Atualizado em {dataHora(r.obtidoEm)}. Dados do SIBH atualizados a cada 10 minutos.
        </div>
      </div>
    </div>
  );
}

/** Período e quantidade das mudanças de estado mostradas na página inicial. */
const MUDANCAS_HORAS = 24;
const MAX_MUDANCAS = 5;

/**
 * Mudanças de estado dos rios e piscinões monitorados (as notificações da Defesa
 * Civil): agravamento em vermelho, recuo em verde, com a frase da notificação.
 * Fica no card "Chuva Agora", abaixo da chuva e dos níveis.
 */
async function MudancasEstado() {
  const { itens } = await transicoesRecentes(MUDANCAS_HORAS, MAX_MUDANCAS);
  const agora = new Date();
  return (
    <div className="sibh-top hp-mudancas" id="hp-mudancas" role="region" aria-labelledby="hp-mudancas-titulo">
      <div className="sibh-top-head">
        <strong id="hp-mudancas-titulo">
          <i className="bi bi-bell-fill hp-mudancas__sino" aria-hidden /> MUDANÇAS DE ESTADO DOS RIOS E PISCINÕES
        </strong>
        <span className="sibh-niveis__quando">últimas {MUDANCAS_HORAS} horas</span>
      </div>
      {!itens.length && (
        <p className="hp-mudancas__vazio">
          <i className="bi bi-check-circle-fill" aria-hidden /> Nenhum ponto monitorado mudou de estado nas últimas {MUDANCAS_HORAS} horas.
        </p>
      )}
      <ul className="hp-mudancas__lista">
        {itens.map((t) => (
          <li key={t.id} className={`hp-mudancas__item hp-mudancas__item--${t.tipo}`}>
            <i className={`bi ${t.tipo === 'agravamento' ? 'bi-arrow-up-circle-fill' : 'bi-arrow-down-circle-fill'} hp-mudancas__seta`} aria-hidden />
            <div className="hp-mudancas__corpo">
              <p>
                <span className="visually-hidden">{t.tipo === 'agravamento' ? 'Agravamento: ' : 'Recuo: '}</span>
                {mensagemTransicao(t, agora)}
              </p>
              <small>
                <span className={`hp-mudancas__selo sibh-nv--${t.estado_anterior}`}>{SITUACOES[t.estado_anterior]}</span>
                <i className="bi bi-arrow-right" aria-label="para" />
                <span className={`hp-mudancas__selo sibh-nv--${t.estado_atual}`}>{SITUACOES[t.estado_atual]}</span>
                {t.cidade && <> · {t.cidade}</>} · nível {fmt(t.nivel, 2)} m
              </small>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/**
 * Cartão "Mudanças de estado" na fileira de números do Chuva Agora: quantas
 * mudanças houve nas últimas MUDANCAS_HORAS horas, em vermelho se houve
 * agravamento, em verde se só recuos. Leva à lista logo abaixo.
 */
async function CartaoMudancas() {
  const r = await transicoesRecentes(MUDANCAS_HORAS, MAX_MUDANCAS);
  const tom = r.agravamentos ? 'is-agravamento' : r.recuos ? 'is-recuo' : 'is-calmo';
  return (
    <a href="#hp-mudancas" className={`sibh-metric sibh-metric--link ${tom}`}>
      <i className={`bi ${r.total ? 'bi-bell-fill' : 'bi-bell'} sibh-metric__icone`} />
      <small>Mudanças de estado</small>
      <strong>{r.total.toLocaleString('pt-BR')}</strong>
      <span>
        {r.total ? (
          <>
            {r.agravamentos > 0 && <b className="hp-agrav">{plural(r.agravamentos, 'agravamento', 'agravamentos')}</b>}
            {r.agravamentos > 0 && r.recuos > 0 && ' · '}
            {r.recuos > 0 && <b className="hp-recuo">{plural(r.recuos, 'recuo', 'recuos')}</b>} nas últimas {MUDANCAS_HORAS} h
          </>
        ) : (
          <>rios e piscinões sem mudança nas últimas {MUDANCAS_HORAS} h</>
        )}
      </span>
    </a>
  );
}

async function PrevisaoSistemas() {
  const r = await previsaoSistemas(7);
  if (!r.ok) return <div className="col-12 text-center text-secondary py-4">{r.mensagem}</div>;
  return (
    <>
      {r.desatualizado && <div className="col-12 small text-secondary">{textoReserva(r.fonte, r.obtidoEm)}</div>}
      {r.dados.map((s) => {
        const hoje = s.chuvaMm[0] ?? null;
        return (
          <div className="col-lg-3 col-md-4 col-sm-6" key={s.sistema}>
            <Link href="/previsao-reservatorios" className={`previsao-card text-center d-block text-decoration-none${s.sistema === 'Cantareira' ? ' cantareira' : ''}`}>
              <h5>{s.sistema}</h5>
              <div className="display-5 my-3" aria-hidden>
                {(hoje ?? 0) >= 5 ? '🌧️' : '⛅'}
              </div>
              <strong className="text-info">{fmt(hoje)} mm</strong>
              <br />
              <small className="text-secondary">Chuva hoje</small>
              <hr />
              <small>
                Próx. 72h: <strong>{fmt(soma(s.chuvaMm, 3))} mm</strong>
              </small>
              <br />
              <small>
                Prob. chuva: <strong>{fmt(s.probabilidade[0] ?? null, 0, '%')}</strong>
              </small>
              <br />
              <small>
                🌙 {fmt(s.tmin[0] ?? null, 1, '°C')} | ☀️ {fmt(s.tmax[0] ?? null, 1, '°C')}
              </small>
            </Link>
          </div>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------

export default async function Inicio({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const municipio = texto((await searchParams).municipio, 80) || 'São Paulo';

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-lg-7">
              <div className="hero-content">
                {/* Homenagem ao patrono da Sala de Situação */}
                <Link href="/institucional/alfredo-pisani" className="hero-tag hero-tag--pisani">
                  <i className="bi bi-award-fill" />
                  Quem foi Alfredo Pisani
                  <i className="bi bi-arrow-right" />
                </Link>
                <h1>
                  Sala de Situação
                  <span>Alfredo Pisani</span>
                </h1>
                <p>
                  A Sala de Situação São Paulo é definida como o conjunto de atividades de monitoramento e acompanhamento da situação de
                  chuvas, cotas e vazões de rios, níveis piezométricos, balanço hídrico e níveis dos principais reservatórios de
                  regularização, estruturadas de modo a permitir a disponibilização de informações sistematizadas sobre condições
                  hidrológicas de interesse para a gestão de recursos hídricos no Estado de São Paulo.
                </p>
                <div className="hp-estado">
                  <strong>
                    <Link href="/deliberacao_dss">Leia mais</Link>
                  </strong>
                  <span>Dados hidrológicos - meteorológicos - reservatórios</span>
                </div>
                <div className="hero-actions">
                  <a href="#painel" className="btn btn-primary">
                    <i className="bi bi-bar-chart-fill" />
                    Acessar painel
                    <i className="bi bi-arrow-right" />
                  </a>
                  <a href="https://apps.spaguas.sp.gov.br/sibh/chuva_agora/" target="_blank" rel="noopener" className="btn btn-outline-light">
                    <i className="bi bi-cloud-rain-heavy-fill" />
                    Chuva Agora
                    <i className="bi bi-arrow-right" />
                  </a>
                </div>
              </div>
            </div>
            <div className="col-lg-5">
              <div className="hero-weather-card">
                <div className="hero-weather-header">
                  <div className="hero-weather-icon">
                    <i className="bi bi-geo-alt-fill" />
                  </div>
                  <h2>Previsão meteorológica</h2>
                  <span className="hp-data">
                    <i className="bi bi-calendar3" />
                    {dataBr(hojeSp())}
                  </span>
                </div>
                <Suspense fallback={<CartaoPrevisaoEsqueleto municipio={municipio} />}>
                  <CartaoPrevisao municipio={municipio} />
                </Suspense>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="main-area" id="painel">
        <div className="container">
          <section className="mb-5">
            <div className="section-head">
              <div>
                <h2>Acesso rápido</h2>
                <p>Principais áreas de consulta e acompanhamento.</p>
              </div>
            </div>
            <div className="row row-cols-2 row-cols-md-3 row-cols-xl-6 g-3">
              {ACESSO_RAPIDO.map((a) => (
                <div className="col" key={a.titulo}>
                  <Atalho href={a.href} externo={a.externo} className={`quick-card ${a.cor} d-block`}>
                    <div className="quick-icon">
                      <i className={`bi ${a.icone}`} />
                    </div>
                    <strong>{a.titulo}</strong>
                    <p>{a.texto}</p>
                    <span className="quick-arrow">
                      <i className="bi bi-arrow-right" />
                    </span>
                  </Atalho>
                </div>
              ))}
            </div>
          </section>

          <section className="mb-5 sibh-now-section" id="chuva-agora-sibh">
            <div className="section-head">
              <div>
                <h2>Chuva Agora</h2>
                <p>Chuva e níveis de rios e piscinões observados na rede da SP-Águas na última hora.</p>
              </div>
            </div>
            <Suspense fallback={<div className="sibh-now-panel"><div className="sibh-now-body"><div className="sibh-metrics"><div className="sibh-skeleton" /><div className="sibh-skeleton" /><div className="sibh-skeleton" /></div></div></div>}>
              <ChuvaAgora />
            </Suspense>
          </section>

          <section className="mb-5">
            <div className="section-head">
              <div>
                <h2>Acompanhamento de Volume</h2>
                <p>Evolução do Cantareira e documentos de referência.</p>
              </div>
            </div>
            <AcompanhamentoVolume />
          </section>

          <section className="systems-wrap" id="sistemas">
            <div className="section-head">
              <div>
                <h2>Previsão dos Sistemas Produtores</h2>
                <p>Chuva, probabilidade e temperatura nas áreas de influência da RMSP.</p>
              </div>
              <a href="https://sssp.spaguas.sp.gov.br/ssdsp/" className="btn btn-sm btn-primary p-2" target="_blank" rel="noopener">
                Acessar SSD
                <i className="bi bi-box-arrow-up-right ms-1" />
              </a>
            </div>
            <div className="row g-3">
              <Suspense fallback={<PrevisaoSistemasEsqueleto />}>
                <PrevisaoSistemas />
              </Suspense>
            </div>
            <p className="small text-secondary mt-2 mb-0">
              <FonteOpenMeteo />
            </p>
          </section>

          <section className="mt-5">
            <div className="section-head">
              <div>
                <h2>Rede de Salas de Situação</h2>
                <p>Parcerias regionais para monitoramento e acompanhamento das condições hidrológicas.</p>
              </div>
            </div>
            <SalasSituacao />
          </section>

          <section className="mt-5">
            <div className="section-head">
              <div>
                <h2>Acompanhamento das FAIXAS de atuação</h2>
                <p>
                  <strong>SP-Águas e Arsesp:</strong> Integração de dados e acompanhamento das condições hidrológicas.
                </p>
              </div>
            </div>
            <FaixasAtuacao />
          </section>

          <section className="mt-5">
            <div className="section-head">
              <div>
                <h2>Destaques e serviços</h2>
                <p>Acesso a produtos e plataformas de monitoramento.</p>
              </div>
            </div>
            <div className="row row-cols-1 row-cols-md-2 row-cols-xl-4 g-3">
              {DESTAQUES.map((d) => (
                <div className="col" key={d.titulo}>
                  <Atalho href={d.href} externo={d.externo} className={`dq-card dq-card--${d.cor}`}>
                    {d.img && (
                      <span className="dq-card__fundo">
                        {/* Largura que a foto ocupa com "cover" (medida em 02/12/2026): até 572 px a partir de 1200 px de tela, 508 px abaixo. */}
                        <Image src={`/legado/img/${d.img}`} alt="" fill sizes="(min-width: 1200px) 572px, 508px" />
                      </span>
                    )}
                    <span className="dq-card__icone">
                      <i className={`bi ${d.icone}`} />
                    </span>
                    <h3>{d.titulo}</h3>
                    <p>{d.texto}</p>
                    <span className="dq-card__acao">
                      {d.acao}
                      <i className="bi bi-arrow-right" />
                    </span>
                  </Atalho>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
