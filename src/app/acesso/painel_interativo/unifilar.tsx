'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ehPostoAna, ehPostoSibh, paresDoDiagrama, pluviometrosDe, SITUACOES_POSTO, VD, type Diagrama, type No } from '@/conteudo/diagramas-unifilares';
import { BASES, type NomeBase } from './bases-mapa';
import { DesenhoNoMapa } from './desenho-mapa';
import { MapaUnifilar } from './mapa-unifilar';
import { chavePosto, COR, COR_COMPORTA, COR_SITUACAO, COR_TENDENCIA, ehClicavel, EscalaTexto, ESTILO_LINHA, Ponto, PontoRadar, Reservatorio, Rotulo, ROTULO_SITUACAO, setas, SimboloRadar, TextoValor, type NoPostoClicavel } from './simbolos-unifilar';
import { COR_FAIXA, duracaoFluxo, noSentido, semVazao, texto, valorDe, type Modo, type ValoresSsd } from './valores-ssd';

/**
 * Diagrama unifilar de um sistema produtor no tema escuro do painel: rios e
 * túneis tracejados com o sentido do escoamento, reservatórios com o nível de
 * água pelo volume útil, e os valores do SSD na data escolhida. Os modos
 * mostram vazões, volume (hm³), nível (m) ou chuva sobre o mesmo desenho.
 * Com mapa de fundo (desenho-mapa.tsx), os mesmos símbolos e valores
 * (simbolos-unifilar.tsx) vão para o lugar real e os rios seguem o traçado
 * deles; "Sem mapa" mostra o esquema.
 */

export type { Modo, NoPostoClicavel, ValoresSsd };
export { chavePosto };

export const MODOS: { modo: Modo; rotulo: string; icone: string }[] = [
  { modo: 'vazao', rotulo: 'Vazão', icone: 'bi-water' },
  { modo: 'volume', rotulo: 'Volume', icone: 'bi-database' },
  { modo: 'nivel', rotulo: 'Nível', icone: 'bi-rulers' },
  { modo: 'chuva', rotulo: 'Chuva', icone: 'bi-cloud-rain' },
];

/** O desenho em si (sem busca de dados): serve também para testes e exportação. */
export function DesenhoUnifilar({
  d,
  valores,
  data,
  modo,
  destaque,
  aoEscolher,
  postoAtivo,
  aoPosto,
  classe = 'un-svg',
}: {
  d: Diagrama;
  valores: ValoresSsd;
  data: string;
  modo: Modo;
  destaque?: number | null;
  aoEscolher?: (space: number) => void;
  /** posto com os gráficos abertos (chavePosto) */
  postoAtivo?: string | null;
  aoPosto?: (n: NoPostoClicavel) => void;
  classe?: string;
}) {
  const vazoes = modo === 'vazao';
  // vazão de um ponto (EEAB, UHE): a dele ou a da ligação que começa ou termina nele
  const vazaoNo = (n: Exclude<No, { tipo: 'reservatorio' }>) =>
    n.valor
      ? valorDe(valores, n.valor)
      : valorDe(valores, d.ligacoes.find((l) => l.valor && [l.pontos[0], l.pontos.at(-1)].some((p) => p && Math.hypot(p[0] - n.x, p[1] - n.y) < 24))?.valor);
  return (
    <EscalaTexto.Provider value={d.escalaTexto ?? 1}>
    <svg className={classe} viewBox={`0 0 ${d.largura} ${d.altura}`} role="img" aria-label={`Diagrama unifilar — ${d.titulo}`}>
      <defs>
        <linearGradient id="un-agua" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fc3f7" />
          <stop offset="1" stopColor="#0b5fbf" />
        </linearGradient>
      </defs>
      {/* água correndo no sentido do escoamento (ordem dos pontos); vazão zero: trecho parado e apagado */}
      <g className="un-linhas">
        {d.ligacoes.map((li, i) => {
          const e = ESTILO_LINHA[li.tipo];
          // trecho reversível (Rio Pinheiros): ao contrário com bombeamento, e a vazão pelo módulo
          const { l, q } = noSentido(li, valores);
          const parado = semVazao(l, q);
          const pontos = l.pontos.map((p) => p.join(',')).join(' ');
          return (
            <g key={i} className={parado ? 'un-parado' : undefined}>
              <polyline points={pontos} fill="none" stroke={e.cor} strokeWidth={e.largura + 5} strokeOpacity={0.13} strokeLinecap="round" strokeLinejoin="round" />
              <polyline
                points={pontos}
                fill="none"
                stroke={e.cor}
                strokeWidth={e.largura}
                strokeDasharray={e.traco}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={parado ? undefined : `un-fluxo un-fluxo--${l.tipo}`}
                style={parado ? undefined : { animationDuration: `${duracaoFluxo(e.passo, q).toFixed(2)}s` }}
              />
              {setas(l, e.cor)}
            </g>
          );
        })}
      </g>
      {d.ligacoes.map((l, i) => (
        <g key={i}>
          {l.rotulo && <Rotulo t={l.rotulo} />}
          {l.valor && <TextoValor v={l.valor} valores={valores} data={data} mostrar={vazoes} />}
        </g>
      ))}
      {(d.valores ?? []).map((v, i) => (
        <TextoValor key={i} v={v} valores={valores} data={data} mostrar={vazoes} />
      ))}
      {(d.textos ?? []).map((t, i) => (
        <Rotulo key={i} t={t} />
      ))}
      {(d.radares ?? []).map((r) => (
        <PontoRadar key={r.id} r={r} valores={valores} data={data} modo={modo} />
      ))}
      {d.nos.map((n, i) =>
        n.tipo === 'reservatorio' ? (
          <Reservatorio key={i} n={n} valores={valores} data={data} modo={modo} ativo={destaque === n.space} aoEscolher={aoEscolher} />
        ) : (
          <Ponto
            key={i}
            n={n}
            valores={valores}
            data={data}
            modo={modo}
            vazao={n.emae ? valorDe(valores, { space: n.emae.space, v: VD.vazao }) : n.tipo === 'eeab' || n.tipo === 'uhe' ? vazaoNo(n) : null}
            ativo={ehClicavel(n) && chavePosto(n) === postoAtivo}
            aoPosto={aoPosto}
            fonte={d.fonte}
          />
        ),
      )}
    </svg>
    </EscalaTexto.Provider>
  );
}

// ---------------------------------------------------------------- com dados

type EstadoValores = { valores: ValoresSsd; carregando: boolean; erro?: string };

/** Valores da API de valores do diagrama no endereço `url` (refeitos quando ele muda). */
function useValores(url: string | null): EstadoValores {
  const [st, setSt] = useState<EstadoValores>({ valores: {}, carregando: !!url });
  useEffect(() => {
    if (!url) return;
    let vivo = true;
    setSt((s) => ({ valores: s.valores, carregando: true }));
    fetch(url)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return ((await r.json()) as { valores: ValoresSsd }).valores;
      })
      .then(
        (valores) => vivo && setSt({ valores, carregando: false }),
        (e: Error) => vivo && setSt({ valores: {}, carregando: false, erro: e.message }),
      );
    return () => {
      vivo = false;
    };
  }, [url]);
  return st;
}

/**
 * Valores do SSD (no Paraíba do Sul, do ONS) de todos os campos do diagrama e,
 * numa consulta à parte (SIBH e ANA às vezes demoram e não podem segurar o
 * resto), a chuva por radar, o nível e a vazão dos postos, as estações da ANA e
 * os pluviômetros, na data (refeitos a cada `tick`).
 */
function useValoresSsd(d: Diagrama, data: string, tick: number) {
  const api = d.api?.valores ?? '/api/acesso/painel_interativo/valores';
  const pares = useMemo(() => paresDoDiagrama(d).join(','), [d]);
  const radares = useMemo(() => (d.radares ?? []).map((r) => r.id).join(','), [d]);
  const postos = useMemo(() => d.nos.filter(ehPostoSibh).map((n) => n.sibh.id).join(','), [d]);
  const ana = useMemo(() => d.nos.filter(ehPostoAna).map((n) => n.ana.codigo).join(','), [d]);
  // nós de pluviômetro e os do mesmo local dos postos (Bacia do Piracicaba)
  const pluvio = useMemo(() => pluviometrosDe(d).join(','), [d]);
  const ssd = useValores(`${api}?data=${data}&p=${pares}&t=${tick}`);
  // SIBH (radar, postos, pluviômetros) numa consulta; a telemetria da ANA, mais lenta, noutra
  const partes = [radares && `r=${radares}`, postos && `f=${postos}`, pluvio && `c=${pluvio}`].filter(Boolean);
  const sibh = useValores(partes.length ? `${api}?data=${data}&${partes.join('&')}&t=${tick}` : null);
  const anaQ = useValores(ana ? `${api}?data=${data}&a=${ana}&t=${tick}` : null);
  const valores = useMemo(() => ({ ...ssd.valores, ...sibh.valores, ...anaQ.valores }), [ssd.valores, sibh.valores, anaQ.valores]);
  return { valores, carregando: ssd.carregando, erro: ssd.erro, carregandoSibh: sibh.carregando || anaQ.carregando, erroSibh: sibh.erro ?? anaQ.erro };
}

function BotoesModo({ modo, aoMudar }: { modo: Modo; aoMudar: (m: Modo) => void }) {
  return (
    <div className="un-modos" role="group" aria-label="O que mostrar no diagrama">
      {MODOS.map((m) => (
        <button key={m.modo} type="button" className={modo === m.modo ? 'is-ativo' : ''} onClick={() => aoMudar(m.modo)} aria-pressed={modo === m.modo}>
          <i className={`bi ${m.icone}`} /> {m.rotulo}
        </button>
      ))}
    </div>
  );
}

/** Faixas do volume útil (as cores de COR_FAIXA). */
const FAIXAS: [number, string][] = [
  [60, '≥ 60%'],
  [40, '40–60%'],
  [30, '30–40%'],
  [20, '20–30%'],
  [0, '< 20%'],
];

/** Que símbolos o diagrama usa (a legenda só mostra esses). */
function simbolosDe(d: Diagrama) {
  const linhas = new Set(d.ligacoes.map((l) => l.tipo));
  const nos = new Set(d.nos.map((n) => n.tipo));
  const valores = [...d.ligacoes.map((l) => l.valor), ...(d.valores ?? []), ...d.nos.map((n) => (n.tipo === 'reservatorio' ? undefined : n.valor))];
  return {
    rio: linhas.has('rio'),
    tunel: linhas.has('tunel'),
    aducao: linhas.has('aducao'),
    descarregada: valores.some((v) => v?.v === VD.descarregada),
    posto: nos.has('posto'),
    sibh: d.nos.some(ehPostoSibh),
    ana: d.nos.some(ehPostoAna),
    reservatorio: nos.has('reservatorio'),
    eeab: nos.has('eeab'),
    eta: nos.has('eta'),
    uhe: nos.has('uhe'),
    pluviometro: nos.has('pluviometro'),
    estrutura: nos.has('estrutura'),
    cidade: nos.has('cidade'),
    radar: !!d.radares?.length,
    cotas: !!d.cotas,
    chuvaPosto: d.nos.some((n) => ehPostoSibh(n) && !!n.sibh.pluvio),
    barragem: nos.has('barragem'),
    elevatoria: nos.has('elevatoria'),
    emae: d.nos.some((n) => n.tipo !== 'reservatorio' && !!n.emae),
    comportas: d.nos.some((n) => n.tipo !== 'reservatorio' && !!n.comportas),
    reversivel: d.ligacoes.some((l) => !!l.sentido),
  };
}

/** Legenda com os símbolos do diagrama; com mapa, o rio é a linha cheia pelo traçado real (desenho-mapa.tsx). */
function Legenda({ nota, comMapa, tem, variacao, tendencia }: { nota: string; comMapa: boolean; tem: ReturnType<typeof simbolosDe>; variacao: boolean; tendencia: boolean }) {
  const textoPosto =
    tem.sibh && tem.ana
      ? 'Posto fluviométrico (SIBH em SP, telemetria da ANA no RJ e em MG: clique para ver os gráficos)'
      : tem.sibh
        ? 'Posto fluviométrico (do SIBH: clique para ver os gráficos)'
        : tem.ana
          ? 'Posto fluviométrico (telemetria da ANA: clique para ver os gráficos)'
          : 'Posto fluviométrico';
  return (
    <div className="un-legenda" aria-label="Legenda">
      {tem.rio &&
        (comMapa ? (
          <span>
            <svg width="34" height="12" aria-hidden>
              <line x1="2" y1="6" x2="32" y2="6" stroke="rgba(6,16,28,.55)" strokeWidth="7.5" strokeLinecap="round" />
              <line x1="2" y1="6" x2="32" y2="6" stroke="#1f8fff" strokeWidth="4" strokeLinecap="round" />
              <polygon points="4,0 -6,-5.5 -3,0 -6,5.5" fill="#fff" transform="translate(19 6)" />
            </svg>
            Rio (traçado real, no sentido da água)
          </span>
        ) : (
          <span>
            <svg width="34" height="10" aria-hidden>
              <line x1="1" y1="5" x2="33" y2="5" stroke={COR.rio} strokeWidth="3" strokeDasharray="9 6" className="un-fluxo un-fluxo--rio" />
            </svg>
            Rio / canal (a seta indica o sentido da água)
          </span>
        ))}
      {tem.tunel && (
        <span>
          <svg width="34" height="10" aria-hidden>
            <line x1="1" y1="5" x2="33" y2="5" stroke={COR.tunel} strokeWidth="2.2" strokeDasharray="3 5" className="un-fluxo un-fluxo--tunel" />
          </svg>
          Túnel / transferência / bombeamento
        </span>
      )}
      {tem.aducao && (
        <span>
          <svg width="34" height="10" aria-hidden>
            <line x1="1" y1="5" x2="33" y2="5" stroke={COR.aducao} strokeWidth="2.2" strokeDasharray="12 4 2 4" className="un-fluxo un-fluxo--aducao" />
          </svg>
          Adução para ETA
        </span>
      )}
      {!comMapa && tem.descarregada && (
        <span>
          <b style={{ color: COR.descarregada }}>0,25 m³/s</b>
          Vazão descarregada (média do dia; em cima, a média do mês)
        </span>
      )}
      <span>
        <svg width="34" height="10" aria-hidden className="un-parado">
          <line x1="1" y1="5" x2="33" y2="5" stroke={COR.rio} strokeWidth="3" strokeDasharray="9 6" />
        </svg>
        Sem vazão no dia ou túnel sem dado (parado)
      </span>
      {tem.posto && (
        <span>
          <svg width="26" height="16" viewBox="-12 -8 24 16" aria-hidden>
            <circle r="6" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.6" />
          </svg>
          {textoPosto}
        </span>
      )}
      {tem.cotas && (
        <span>
          Situação do posto (cotas do SIBH, as do Chuva Agora):
          {SITUACOES_POSTO.map((k) => (
            <span key={k} className="un-legenda-faixa">
              <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden>
                <circle r="5.5" fill={k === 'normal' ? COR.fundoSimbolo : COR_SITUACAO[k]} stroke={k === 'normal' ? COR.contorno : '#fff'} strokeWidth="1.4" />
              </svg>
              {ROTULO_SITUACAO[k]}
            </span>
          ))}
        </span>
      )}
      {tendencia && (
        <span>
          <b style={{ color: COR_TENDENCIA.sobe }}>▲</b>
          <b style={{ color: COR_TENDENCIA.desce }}>▼</b>
          <b style={{ color: COR.fraco }}>▬</b>
          Nível do posto subindo, descendo ou estável na última hora (variação acima de 1 cm)
        </span>
      )}
      {tem.reversivel && (
        <span>
          <svg width="34" height="12" aria-hidden>
            <line x1="4" y1="6" x2="30" y2="6" stroke={COR.rio} strokeWidth="3" strokeDasharray="9 6" />
            <polygon points="0,0 -9,-5 -9,5" fill={COR.rio} transform="translate(33 6)" />
            <polygon points="0,0 -9,-5 -9,5" fill={COR.rio} transform="translate(1 6) rotate(180)" />
          </svg>
          Trecho reversível: o sentido segue o bombeamento (vazão negativa na EMAE)
        </span>
      )}
      {tem.chuvaPosto && (
        <span>
          <b style={{ color: COR.chuva }}>12,4 mm</b>
          Chuva em 24 h no pluviômetro do posto (modo Chuva; 72 h e no mês na dica)
        </span>
      )}
      {tem.pluviometro && (
        <span>
          <svg width="22" height="22" viewBox="-12 -12 24 24" aria-hidden>
            <circle r="11" fill={COR.fundoSimbolo} stroke={COR.chuva} strokeWidth="1.6" />
            <path d="M-6-6h12l-4 5v8h-4v-8z" fill="none" stroke={COR.chuva} strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          Pluviômetro (SIBH): chuva em 24 h; 72 h e no mês na dica
        </span>
      )}
      {tem.reservatorio && (
        <span>
          <svg width="34" height="16" viewBox="-74 -24 156 48" aria-hidden>
            <polygon points="-52,-20 78,-20 52,20 -52,20" fill="url(#un-agua)" stroke={COR.contorno} strokeWidth="3" />
          </svg>
          Reservatório (volume útil)
        </span>
      )}
      {variacao && (
        <span>
          <b style={{ color: COR.sobe }}>▲</b>
          <b style={{ color: COR.desce }}>▼</b>
          Variação do volume útil no dia (p.p.)
        </span>
      )}
      {tem.eeab && (
        <span>
          <svg width="22" height="22" viewBox="-15 -15 30 30" aria-hidden>
            <circle r="13" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
            <circle r="4" fill={COR.contorno} />
          </svg>
          EEAB (elevatória de água bruta)
        </span>
      )}
      {tem.uhe && (
        <span>
          <svg width="24" height="24" viewBox="-17 -17 34 34" aria-hidden>
            <circle r="16" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
            <path d="M2-9l-7 10h6l-3 8 8-11h-6z" fill={COR.chuva} />
          </svg>
          Usina hidrelétrica (vazão defluente)
        </span>
      )}
      {tem.barragem && (
        <span>
          <svg width="20" height="30" viewBox="-10 -20 20 40" aria-hidden>
            <rect x="-8" y="-18" width="16" height="36" rx="2" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
            <path d="M-4-12h8M-4-4h8M-4 4h8M-4 12h8" stroke={COR.contorno} strokeWidth="2.2" />
          </svg>
          Barragem com comportas (cota e vazão da EMAE, quando a planilha traz)
        </span>
      )}
      {tem.comportas && (
        <span>
          <svg width="16" height="30" viewBox="-8 -15 16 30" aria-hidden>
            <rect x="-7" y="-14" width="14" height="28" rx="2" fill="#121a23" stroke={COR.contorno} strokeWidth="1" />
            <rect x="-5" y="-11.5" width="10" height="6" rx="1" fill={COR_COMPORTA.aberta} />
            <rect x="-5" y="-3" width="10" height="6" rx="1" fill={COR_COMPORTA.fechada} />
            <rect x="-5" y="5.5" width="10" height="6" rx="1" fill={COR_COMPORTA.semDado} stroke="#9fb0c2" strokeWidth="0.8" strokeDasharray="2 2" />
          </svg>
          Comportas (último evento no SIBH): <b style={{ color: COR_COMPORTA.aberta }}>aberta</b> · <b style={{ color: COR_COMPORTA.fechada }}>fechada</b> · <b style={{ color: COR_COMPORTA.semDado }}>sem informação</b>
        </span>
      )}
      {tem.elevatoria && (
        <span>
          <svg width="24" height="24" viewBox="-18 -18 36 36" aria-hidden>
            <circle r="17" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
            <path d="M0-11l6 7h-12zM0 11l6-7h-12z" fill={COR.contorno} />
          </svg>
          Usina elevatória (bombeia para a Billings; as setas pulsam com o bombeamento ligado)
        </span>
      )}
      {tem.eta && (
        <span>
          <svg width="30" height="22" viewBox="-19 -13 38 26" aria-hidden>
            <rect x="-18" y="-12" width="36" height="24" rx="3" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
          </svg>
          ETA
        </span>
      )}
      {tem.estrutura && (
        <span>
          <svg width="20" height="20" viewBox="-10 -10 20 20" aria-hidden>
            <rect x="-9" y="-9" width="18" height="18" rx="2" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth="1.8" />
          </svg>
          Estrutura / represa de outro sistema
        </span>
      )}
      {tem.cidade && (
        <span>
          <svg width="30" height="26" viewBox="-24 -24 48 40" aria-hidden>
            <g fill="none" stroke={COR.contorno} strokeWidth="1.8">
              <rect x={-22} y={-10} width={12} height={22} />
              <rect x={-8} y={-22} width={14} height={34} />
              <rect x={8} y={-14} width={12} height={26} />
            </g>
          </svg>
          Destino da água (cidade, ETA, foz)
        </span>
      )}
      {tem.radar && (
        <span>
          <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden>
            <SimboloRadar />
          </svg>
          Chuva do dia por radar na bacia (SIBH, 00h–24h)
        </span>
      )}
      {tem.reservatorio && (
        <span>
          Nº da represa: volume útil
          {FAIXAS.map(([p, t]) => (
            <span key={p} className="un-legenda-faixa">
              <i style={{ background: COR_FAIXA(p) }} />
              {t}
            </span>
          ))}
        </span>
      )}
      <span className="un-legenda-nota">{nota}</span>
    </div>
  );
}

const BASE_PADRAO: NomeBase = 'Satélite';

const NOTA_FONTE = 'Vazões médias diárias (SSD SP Águas)';
const NOTA_ANTIGOS = '* último dado disponível, anterior à data escolhida';
const notaPostos = (sibh: boolean, ana: boolean) =>
  `postos ${sibh && ana ? 'do SIBH e da ANA' : sibh ? 'do SIBH' : 'da ANA'}: leitura mais recente do dia (dia que já acabou: média do dia)`;

const ZOOM_MAX = 3;
const ZOOM_PASSO = 0.5;

/**
 * Esquema com zoom (botões) e arrastar para mover, para o diagrama que não
 * cabe na tela. Com zoom, o desenho fica maior que a caixa e ela rola; arrastar
 * com o mouse rola também (um arrasto não conta como clique num posto).
 * Com `proporcao` (largura / altura do desenho), a caixa tem a proporção do
 * desenho: em 100% ele aparece inteiro, sem barra de rolagem; com zoom, a
 * caixa mantém essa altura e rola.
 */
function ZoomPan({ children, proporcao }: { children: ReactNode; proporcao?: string }) {
  const [zoom, setZoom] = useState(1);
  const caixa = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ x: number; y: number; sl: number; st: number; moveu: boolean } | null>(null);

  // mantém o centro do que se via ao mudar o zoom
  const mudar = (z: number) => {
    const el = caixa.current;
    const novo = Math.min(ZOOM_MAX, Math.max(1, z));
    if (!el || novo === zoom) return;
    const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setZoom(novo);
    requestAnimationFrame(() => {
      el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
      el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
    });
  };

  return (
    <div className="un-zoom">
      <div className="un-zoom-botoes" role="group" aria-label="Zoom do diagrama">
        <button type="button" onClick={() => mudar(zoom - ZOOM_PASSO)} disabled={zoom <= 1} aria-label="Diminuir o zoom" title="Diminuir">
          <i className="bi bi-zoom-out" aria-hidden />
        </button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => mudar(zoom + ZOOM_PASSO)} disabled={zoom >= ZOOM_MAX} aria-label="Aumentar o zoom" title="Aumentar">
          <i className="bi bi-zoom-in" aria-hidden />
        </button>
        <button type="button" onClick={() => mudar(1)} disabled={zoom === 1} title="Mostrar o diagrama inteiro">
          <i className="bi bi-arrows-angle-contract" aria-hidden /> Inteiro
        </button>
        {zoom > 1 && <small>arraste para mover</small>}
      </div>
      <div
        ref={caixa}
        className={`un-zoom-area${proporcao ? ' un-zoom-area--inteiro' : ''}${zoom > 1 ? ' is-ampliado' : ''}`}
        style={proporcao ? { aspectRatio: proporcao } : undefined}
        onPointerDown={(e) => {
          const el = caixa.current;
          if (zoom <= 1 || e.button !== 0 || !el) return;
          arrasto.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop, moveu: false };
        }}
        onPointerMove={(e) => {
          const a = arrasto.current;
          const el = caixa.current;
          if (!a || !el) return;
          const dx = e.clientX - a.x;
          const dy = e.clientY - a.y;
          if (!a.moveu && Math.hypot(dx, dy) < 5) return;
          if (!a.moveu) el.setPointerCapture(e.pointerId);
          a.moveu = true;
          el.scrollLeft = a.sl - dx;
          el.scrollTop = a.st - dy;
        }}
        onPointerUp={() => {
          // o clique vem logo depois do pointerup: se arrastou, ele é ignorado (onClickCapture)
          setTimeout(() => (arrasto.current = null), 0);
        }}
        onPointerCancel={() => (arrasto.current = null)}
        onClickCapture={(e) => {
          if (arrasto.current?.moveu) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <div style={{ width: `${zoom * 100}%` }}>{children}</div>
      </div>
    </div>
  );
}

type NoReservatorio = Extract<No, { tipo: 'reservatorio' }>;

const dataCurta = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7);
const pp = (v: number) => `${v > 0 ? '▲ +' : v < 0 ? '▼ −' : '▬ '}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} p.p.`;

/**
 * Volumes dos reservatórios num cartão por represa, acima do desenho
 * (diagramas com `volumesAcima`): número na cor da faixa, volume útil, barra,
 * nível e variação no dia, e de quando é o dado (dia da média do SSD ou hora da
 * leitura da EMAE). Sem dado: "—" e a barra vazia, na cor de "sem dado".
 */
function CartoesVolumes({ reservatorios, valores, data, destaque, aoEscolher }: { reservatorios: NoReservatorio[]; valores: ValoresSsd; data: string; destaque?: number | null; aoEscolher?: (space: number) => void }) {
  return (
    <div className="un-cartoes" role="list" aria-label="Volumes dos reservatórios">
      {reservatorios.map((r) => {
        const v = valores[`${r.space}:${VD.volumePct}`] ?? null;
        const p = v?.valor ?? null;
        const dif = valores[`${r.space}:${VD.volumePct}:dia`]?.valor ?? null;
        const quando = v ? (v.hora ? `${dataCurta(v.data)} às ${v.hora.replace(':', 'h')}` : `média de ${dataCurta(v.data)}`) : 'sem dado';
        const conteudo = (
          <>
            <span className="un-cartao-topo">
              <i style={{ background: COR_FAIXA(p) }}>{r.num}</i>
              <span>
                <small>{r.prefixo ?? 'Represa'}</small>
                <strong>{r.nome}</strong>
              </span>
            </span>
            <b className="un-cartao-valor">{texto(valores, r.space, VD.volumePct, data)}</b>
            <span className="un-barra-trilho">
              <span style={{ width: `${Math.max(0, Math.min(100, p ?? 0))}%`, background: COR_FAIXA(p) }} />
            </span>
            <span className="un-cartao-info">
              nível {texto(valores, r.space, VD.nivel, data)}
              {dif !== null && <em style={{ color: dif > 0 ? COR.sobe : dif < 0 ? COR.desce : COR.fraco }}>{pp(dif)}</em>}
            </span>
            <small className="un-cartao-quando">{quando}</small>
          </>
        );
        return (
          <div key={r.space} role="listitem">
            {aoEscolher ? (
              <button type="button" className={`un-cartao${destaque === r.space ? ' is-ativo' : ''}`} onClick={() => aoEscolher(r.space)} aria-pressed={destaque === r.space}>
                {conteudo}
              </button>
            ) : (
              <div className="un-cartao">{conteudo}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Diagrama com os valores do SSD na data, os botões de modo, as barras de volume e a legenda. */
/**
 * Tela cheia do diagrama (API Fullscreen do navegador), para apresentação: só o
 * mapa (ou o esquema) ocupa a tela, sem os cartões ao lado e a legenda; os
 * botões de modo e o de sair flutuam sobre ele (painel-interativo.css, .un.is-tela-cheia).
 * Esc ou o mesmo botão volta ao normal. `pode`: o navegador permite (depois de montar).
 */
function useTelaCheia() {
  const ref = useRef<HTMLDivElement>(null);
  const [cheia, setCheia] = useState(false);
  const [pode, setPode] = useState(false);
  useEffect(() => {
    setPode(!!document.fullscreenEnabled);
    const mudou = () => setCheia(!!ref.current && document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', mudou);
    return () => document.removeEventListener('fullscreenchange', mudou);
  }, []);
  const alternar = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else ref.current?.requestFullscreen().catch(() => {});
  };
  return { ref, cheia, pode, alternar };
}

export function DiagramaUnifilar({
  d,
  data,
  tick = 0,
  destaque,
  aoEscolher,
  postoAtivo,
  aoPosto,
  sobre,
  lateral,
}: {
  d: Diagrama;
  data: string;
  tick?: number;
  destaque?: number | null;
  aoEscolher?: (space: number) => void;
  /** posto com os gráficos abertos (chavePosto) */
  postoAtivo?: string | null;
  aoPosto?: (n: NoPostoClicavel) => void;
  /** painel por cima do desenho (gráficos do posto clicado) */
  sobre?: ReactNode;
  /** mais conteúdo na coluna da direita, abaixo dos volumes (Cantareira: vazão descarregada) */
  lateral?: ReactNode;
}) {
  const [modo, setModo] = useState<Modo>('vazao');
  const [base, setBase] = useState<NomeBase | null>(d.semMapa ? null : BASE_PADRAO);
  const [hidro, setHidro] = useState(true);
  const st = useValoresSsd(d, data, tick);
  const reservatorios = d.nos.filter((n): n is Extract<No, { tipo: 'reservatorio' }> => n.tipo === 'reservatorio');
  const antigos = Object.values(st.valores).some((v) => v && v.data < data);
  const tem = useMemo(() => simbolosDe(d), [d]);
  const variacao = Object.entries(st.valores).some(([k, v]) => v && k.endsWith(':dia'));
  const tendencia = Object.entries(st.valores).some(([k, v]) => v && k.startsWith('sibh-tend:'));
  const ondePostos = tem.emae ? 'postos no SIBH e estruturas da EMAE' : tem.ana ? (tem.sibh ? 'postos no SIBH e na ANA' : 'postos na ANA') : 'radar e postos no SIBH';
  const tela = useTelaCheia();
  const desenho = (
    <DesenhoUnifilar
      d={d}
      valores={st.valores}
      data={data}
      modo={modo}
      destaque={destaque}
      aoEscolher={aoEscolher}
      postoAtivo={postoAtivo}
      aoPosto={aoPosto}
      classe={d.zoom ? 'un-svg un-svg--zoom' : undefined}
    />
  );

  return (
    <div className={`un${tela.cheia ? ' is-tela-cheia' : ''}`} ref={tela.ref}>
      <div className="un-topo">
        <BotoesModo modo={modo} aoMudar={setModo} />
        {tela.pode && (
          <button
            type="button"
            className={`un-tela-cheia${tela.cheia ? ' is-ativo' : ''}`}
            aria-pressed={tela.cheia}
            onClick={tela.alternar}
            title={tela.cheia ? 'Voltar ao tamanho normal (Esc)' : 'Mostrar o diagrama na tela inteira (para apresentação)'}
          >
            <i className={`bi ${tela.cheia ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen'}`} aria-hidden /> {tela.cheia ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>
        )}
        {!d.semMapa && (
          <div className="mu-grupo un-bases" role="group" aria-label="Mapa de fundo">
            <span>Mapa de fundo</span>
            {[null, ...BASES.map((b) => b.nome)].map((nome) => (
              <button key={nome ?? 'nenhum'} type="button" className={base === nome ? 'is-ativo' : ''} aria-pressed={base === nome} onClick={() => setBase(nome)}>
                {nome ?? 'Sem mapa'}
              </button>
            ))}
            {base && (
              <button type="button" className={`un-hidro${hidro ? ' is-ativo' : ''}`} aria-pressed={hidro} onClick={() => setHidro((h) => !h)} title={d.mapa?.hidrografia ? 'Rios principais e represas da bacia (IBGE)' : 'Rios principais e represas do sistema (IBGE e OpenStreetMap)'}>
                <i className="bi bi-water" aria-hidden /> Hidrografia
              </button>
            )}
          </div>
        )}
        {st.carregando && <span className="un-status">Atualizando valores…</span>}
        {st.erro && <span className="un-status is-erro">Valores indisponíveis ({st.erro}).</span>}
        {!st.carregando && st.carregandoSibh && <span className="un-status">Buscando {ondePostos}…</span>}
        {st.erroSibh && <span className="un-status is-erro">Postos indisponíveis ({st.erroSibh}): ficam sem valor.</span>}
      </div>
      {d.volumesAcima && reservatorios.length > 0 && (
        <CartoesVolumes reservatorios={reservatorios} valores={st.valores} data={data} destaque={destaque} aoEscolher={aoEscolher} />
      )}
      <div className={`un-corpo${d.volumesAcima && !lateral ? ' un-corpo--largo' : ''}`}>
        <div className="un-palco">
          <div className={`un-desenho${st.carregando ? ' is-carregando' : ''}${base ? ` com-mapa com-mapa--${base === 'Escuro' ? 'escuro' : base === 'Satélite' ? 'satelite' : 'claro'}` : ''}`}>
            {base ? (
              <MapaUnifilar d={d} base={base} hidro={hidro}>
                {(v) => (
                  <DesenhoNoMapa d={d} {...v} valores={st.valores} data={data} modo={modo} destaque={destaque} aoEscolher={aoEscolher} postoAtivo={postoAtivo} aoPosto={aoPosto} />
                )}
              </MapaUnifilar>
            ) : d.zoom ? (
              <ZoomPan proporcao={d.volumesAcima ? `${d.largura} / ${d.altura}` : undefined}>{desenho}</ZoomPan>
            ) : (
              desenho
            )}
          </div>
          {sobre}
        </div>
        {(!d.volumesAcima || lateral) && (
        <div className="un-lateral">
        {reservatorios.length > 0 && !d.volumesAcima && (
          <aside className="un-volumes" aria-label="Volumes dos reservatórios">
            <h4>Volumes dos reservatórios</h4>
            {reservatorios.map((r) => {
              const p = st.valores[`${r.space}:${VD.volumePct}`]?.valor ?? null;
              return (
                <button key={r.space} type="button" className={`un-barra${destaque === r.space ? ' is-ativo' : ''}`} onClick={() => aoEscolher?.(r.space)}>
                  <span className="un-barra-nome">{r.nome}</span>
                  <span className="un-barra-trilho">
                    <span style={{ width: `${Math.max(0, Math.min(100, p ?? 0))}%`, background: COR_FAIXA(p) }} />
                  </span>
                  <b>{texto(st.valores, r.space, VD.volumePct, data)}</b>
                </button>
              );
            })}
            {aoEscolher && <p>Clique num reservatório para ver os gráficos dele.</p>}
          </aside>
        )}
        {lateral}
        </div>
        )}
      </div>
      <Legenda
        nota={[d.nota ?? NOTA_FONTE, ...(tem.sibh || tem.ana ? [notaPostos(tem.sibh, tem.ana)] : []), ...(antigos ? [NOTA_ANTIGOS] : [])].join(' · ')}
        comMapa={!!base}
        tem={tem}
        variacao={variacao}
        tendencia={tendencia}
      />
      {d.notas?.length ? (
        <ul className="un-notas">
          {d.notas.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
