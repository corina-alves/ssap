'use client';

import { createContext, useContext, useId, type CSSProperties, type ReactNode } from 'react';
import {
  CELULA_COMPORTA,
  chaveComporta,
  ehPluviometro,
  ehPostoAna,
  ehPostoSibh,
  extensaoComportas,
  SITUACOES_POSTO,
  VD,
  type Ancora,
  type ComportasBarragem,
  type EstruturaEmae,
  type Ligacao,
  type No,
  type NoAna,
  type NoPluviometro,
  type NoSibh,
  type Radar,
  type SituacaoPosto,
  type Valor,
} from '@/conteudo/diagramas-unifilares';
import { REGRAS_OPERACAO } from '@/conteudo/operacao-emae';
import {
  chaveAna,
  chaveChuva,
  chaveCota,
  chaveNivel,
  chaveRadar,
  chaveSituacao,
  chaveTendencia,
  chaveVariacao,
  chaveVazao,
  COR_FAIXA,
  texto,
  textoChave,
  textoMes,
  textoRadar,
  textoSibh,
  type Modo,
  type ValoresSsd,
} from './valores-ssd';

/**
 * Símbolos e textos dos diagramas unifilares, os mesmos no esquema ("Sem mapa",
 * unifilar.tsx) e sobre o mapa (desenho-mapa.tsx): represa com a água até o
 * volume útil, postos, EEABs, ETAs, valores em azul e nomes em itálico.
 */

export const COR = {
  rio: '#2f9bff',
  tunel: '#7fd3ff',
  aducao: '#9be7c4',
  contorno: '#5fb4ff',
  fundoSimbolo: '#35414e', // = fundo do diagrama (--un-fundo, painel-interativo.css)
  bacia: '#27313c', // parte vazia do reservatório
  valor: '#4fc3f7',
  nome: '#f2f7fc',
  fraco: '#8fb3d9',
  chuva: '#b9ff4f',
  // vazão descarregada (o que a represa solta no rio), em destaque
  descarregada: '#ffb020',
  // variação do volume útil no dia (com a seta, não só a cor)
  sobe: '#5ee39a',
  desce: '#ff8a80',
};

/** Cor do posto do SIBH em cada situação pelas cotas de referência (as cores do Chuva Agora e do SAISP). */
export const COR_SITUACAO: Record<Exclude<SituacaoPosto, 'normal'>, string> = {
  atencao: '#ffd60a',
  alerta: '#ff9500',
  emergencia: '#e040fb',
  extravasamento: '#ff3b30',
};
export const ROTULO_SITUACAO: Record<SituacaoPosto, string> = { normal: 'Normal', atencao: 'Atenção', alerta: 'Alerta', emergencia: 'Emergência', extravasamento: 'Extravasamento' };

/** Situação de um posto do SIBH nos valores (null: diagrama sem cotas, posto sem cota ou sem leitura). */
function situacaoDe(valores: ValoresSsd, id: number): SituacaoPosto | null {
  const x = valores[chaveSituacao(id)];
  return x ? (SITUACOES_POSTO[x.valor] ?? null) : null;
}

const m2 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Linhas da dica com a situação e as cotas de referência do posto (vazio sem cota). */
function dicaCotas(valores: ValoresSsd, id: number): string[] {
  const cotas = (['atencao', 'alerta', 'emergencia', 'extravasamento'] as const).flatMap((k) => {
    const x = valores[chaveCota(k, id)];
    return x ? [`${ROTULO_SITUACAO[k].toLowerCase()} ${m2(x.valor)} m`] : [];
  });
  if (!cotas.length) return [];
  const sit = situacaoDe(valores, id);
  return [...(sit ? [`Situação: ${ROTULO_SITUACAO[sit]}`] : []), `Cotas de referência (SIBH): ${cotas.join(' · ')}`];
}

// ---------------------------------------------------------------- símbolos

/** Setas no sentido do escoamento, nas frações pedidas do comprimento da linha. */
export function setas(l: Ligacao, cor: string) {
  const fracoes = l.setas ?? (l.tipo === 'rio' ? [0.5] : [1]);
  const trechos = l.pontos.slice(1).map((p, i) => {
    const a = l.pontos[i]!;
    return { a, b: p, c: Math.hypot(p[0] - a[0], p[1] - a[1]) };
  });
  const total = trechos.reduce((s, t) => s + t.c, 0);
  if (!total) return null;
  return fracoes.map((f, k) => {
    let resto = f * total;
    const t = trechos.find((x) => (resto -= x.c) <= 0) ?? trechos.at(-1)!;
    const p = f >= 1 ? 1 : (t.c + resto) / t.c;
    const x = t.a[0] + (t.b[0] - t.a[0]) * p;
    const y = t.a[1] + (t.b[1] - t.a[1]) * p;
    const ang = (Math.atan2(t.b[1] - t.a[1], t.b[0] - t.a[0]) * 180) / Math.PI;
    // arredondado: servidor e navegador podem diferir na última casa do ângulo (linha diagonal) e a hidratação reclama
    return <polygon key={k} points="0,0 -11,-6 -11,6" fill={cor} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})`} />;
  });
}

// passo = quanto o tracejado anda por ciclo da animação (múltiplo do traço; o mesmo de @keyframes un-fluxo-* no CSS)
export const ESTILO_LINHA: Record<Ligacao['tipo'], { cor: string; largura: number; traco: string; passo: number }> = {
  rio: { cor: COR.rio, largura: 3, traco: '9 6', passo: 30 },
  tunel: { cor: COR.tunel, largura: 2.2, traco: '3 5', passo: 16 },
  aducao: { cor: COR.aducao, largura: 2.2, traco: '12 4 2 4', passo: 22 },
};

const BACIA = '-52,-20 78,-20 52,20 -52,20';

/** Escala dos textos do desenho (Diagrama.escalaTexto); 1 nos diagramas que cabem bem na tela. */
export const EscalaTexto = createContext(1);

/**
 * Textos aumentados pela escala do diagrama em torno de (x, y), que fica no
 * lugar; com escala 1 não muda nada (nem a marcação).
 */
function Escalado({ x = 0, y = 0, children }: { x?: number; y?: number; children: ReactNode }) {
  const k = useContext(EscalaTexto);
  if (k === 1) return <>{children}</>;
  return <g transform={x || y ? `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})` : `scale(${k})`}>{children}</g>;
}

export function TextoValor({ v, valores, data, mostrar }: { v: Valor; valores: ValoresSsd; data: string; mostrar: boolean }) {
  if (!mostrar || v.semTexto) return null;
  // vazão descarregada: em destaque, com a média do mês em cima (embaixo fica a linha do rio)
  if (v.v === VD.descarregada)
    return (
      <g className="un-valor un-valor--descarregada">
        <title>{`Vazão descarregada: ${texto(valores, v.space, v.v, data)} (média do dia) · média do mês: ${textoMes(valores, v.space, v.v)}`}</title>
        <Escalado x={v.x} y={v.y}>
          <text x={v.x} y={v.y - 16} textAnchor={v.ancora ?? 'middle'} fill={COR.descarregada} fontSize={11} fontWeight={700}>
            {v.compacto ? `${v.rotulo ? `${v.rotulo} · ` : ''}mês: ${textoMes(valores, v.space, v.v)}` : `${v.rotulo ? `${v.rotulo} · ` : ''}descarregada · mês ${textoMes(valores, v.space, v.v)}`}
          </text>
          <text x={v.x} y={v.y} textAnchor={v.ancora ?? 'middle'} fill={COR.descarregada} fontSize={16} fontWeight={900} className="un-sombra">
            {texto(valores, v.space, v.v, data)}
          </text>
        </Escalado>
      </g>
    );
  return (
    <g className="un-valor">
      <Escalado x={v.x} y={v.y}>
        <text x={v.x} y={v.y} textAnchor={v.ancora ?? 'middle'} fill={COR.valor} fontSize={15} fontWeight={800}>
          {texto(valores, v.space, v.v, data)}
        </text>
        {v.rotulo && (
          <text x={v.x} y={v.y + 15} textAnchor={v.ancora ?? 'middle'} fill={COR.fraco} fontSize={11}>
            {v.rotulo}
          </text>
        )}
      </Escalado>
    </g>
  );
}

export function Rotulo({ t }: { t: { texto: string; x: number; y: number; ancora?: Ancora; giro?: number } }) {
  return (
    <Escalado x={t.x} y={t.y}>
      <text x={t.x} y={t.y} textAnchor={t.ancora ?? 'middle'} fill={COR.fraco} fontSize={12} fontStyle="italic" transform={t.giro ? `rotate(${t.giro} ${t.x} ${t.y})` : undefined}>
        {t.texto}
      </text>
    </Escalado>
  );
}

/** Ícone de nuvem com chuva (20×16), canto superior esquerdo em (x, y); as gotas caem quando choveu no dia. */
export const Nuvem = ({ x, y, cor, chovendo = false }: { x: number; y: number; cor: string; chovendo?: boolean }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke={cor} strokeWidth={1.6} strokeLinecap="round">
    <path d="M5 11h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.4 1.6A3.3 3.3 0 0 0 5 11z" />
    <path d="M6 14l-1 3M10 14l-1 3M14 14l-1 3" className={chovendo ? 'un-gotas' : undefined} />
  </g>
);

/** Cor do texto sobre a cor da faixa: escuro no amarelo e no laranja, claro nas demais. */
const corNoFaixa = (p: number | null) => (p !== null && p >= 30 && p < 60 ? '#1b1f24' : '#fff');

export function Reservatorio({
  n,
  valores,
  data,
  modo,
  ativo,
  aoEscolher,
}: {
  n: Extract<No, { tipo: 'reservatorio' }>;
  valores: ValoresSsd;
  data: string;
  modo: Modo;
  ativo: boolean;
  aoEscolher?: (space: number) => void;
}) {
  const pct = valores[`${n.space}:${VD.volumePct}`]?.valor ?? null;
  const diaDado = valores[`${n.space}:${VD.volumePct}`]?.data ?? null;
  const dif = valores[`${n.space}:${VD.volumePct}:dia`]?.valor ?? null;
  const temVazoes = `${n.space}:${VD.afluente}` in valores || `${n.space}:${VD.defluente}` in valores;
  // barragem à direita (rio correndo para a direita): o desenho espelha, os textos não
  const cxVol = n.espelhar ? -10 : 10;
  const nivelAgua = pct === null ? 0 : Math.max(0, Math.min(1, pct / 100));
  const yAgua = 20 - 40 * nivelAgua; // superfície da água (fundo da bacia em y = 20)
  const chovendo = (valores[`${n.space}:${VD.chuva}`]?.valor ?? 0) > 0;
  const id = `un-cp-${n.space}-${useId().replace(/[^\w-]/g, '')}`; // único na página (vários diagramas juntos)
  // bloco do nome: acima (padrão), abaixo, à direita ou à esquerda do símbolo
  const lado = n.rotulo ?? 'acima';
  const bx = lado === 'direita' ? 96 : lado === 'esquerda' ? -88 : -52;
  const by = lado === 'abaixo' ? 44 : lado === 'acima' ? -48 : -14;
  const anc: Ancora = lado === 'esquerda' ? 'end' : 'start';
  const circ = lado === 'esquerda' ? 14 : -18;
  const extra = modo === 'volume' ? texto(valores, n.space, VD.volumeHm3, data) : modo === 'nivel' ? texto(valores, n.space, VD.nivel, data) : null;
  // variação do volume útil no dia: embaixo da bacia (acima dela quando o nome fica embaixo)
  const yDif = lado === 'abaixo' ? -34 : extra ? 58 : 38;
  // afluência e defluência junto do símbolo (opção do diagrama, só no modo Vazão): por padrão embaixo da bacia, sob a variação do dia
  const vz = n.vazoes && modo === 'vazao' ? { x: n.vazoes.dx ?? cxVol, y: n.vazoes.dy ?? (lado === 'abaixo' ? 84 : yDif + 20), anc: n.vazoes.ancora ?? 'middle' } : null;
  const fmtDif = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dica = [
    `${n.nome} — volume útil ${texto(valores, n.space, VD.volumePct, data)}`,
    texto(valores, n.space, VD.volumeHm3, data),
    `nível ${texto(valores, n.space, VD.nivel, data)}`,
    ...(n.semChuva ? [] : [`chuva ${texto(valores, n.space, VD.chuva, data)}`]),
    ...(temVazoes ? [`afluência ${texto(valores, n.space, VD.afluente, data)}`, `defluência ${texto(valores, n.space, VD.defluente, data)}`] : []),
    ...(dif !== null ? [`variação no dia ${fmtDif(dif)} p.p.`] : []),
  ].join(' · ') + (diaDado ? `
Dado de ${dataBr(diaDado)}` : '');
  const chuva = texto(valores, n.space, VD.chuva, data);
  // chuva ao lado do nome (largura do nome estimada pelo número de letras)
  const larguraNome = Math.max(n.nome.length * 9.6, (n.prefixo ?? 'Represa').length * 6.2);
  const cx = anc === 'end' ? bx - 4 - larguraNome - 92 : bx + larguraNome + 12;

  return (
    <g
      className={`un-res${ativo ? ' is-ativo' : ''}`}
      transform={`translate(${n.x} ${n.y})`}
      onClick={aoEscolher ? () => aoEscolher(n.space) : undefined}
      role={aoEscolher ? 'button' : undefined}
      tabIndex={aoEscolher ? 0 : undefined}
      onKeyDown={aoEscolher ? (e) => (e.key === 'Enter' || e.key === ' ') && aoEscolher(n.space) : undefined}
    >
      <title>{dica}</title>
      <g transform={n.espelhar ? 'scale(-1 1)' : undefined}>
      {/* água até o volume útil; y e height também no style, para a transição (represa enchendo) */}
      <clipPath id={id}>
        <rect className="un-agua-nivel" x={-60} y={yAgua} width={150} height={20 - yAgua} style={{ y: yAgua, height: 20 - yAgua } as CSSProperties} />
      </clipPath>
      <clipPath id={`${id}-b`}>
        <polygon points={BACIA} />
      </clipPath>
      {/* barragem e bacia */}
      <polygon points="-72,20 -52,-28 -52,20" fill={COR.fundoSimbolo} stroke={COR.contorno} strokeWidth={1.5} />
      <polygon points={BACIA} fill={COR.bacia} stroke={ativo ? '#ffb020' : COR.contorno} strokeWidth={ativo ? 3 : 1.6} />
      <polygon points={BACIA} fill="url(#un-agua)" clipPath={`url(#${id})`} />
      <g clipPath={`url(#${id}-b)`}>
        <line className="un-agua-nivel" x1={-60} x2={90} y1={0} y2={0} style={{ transform: `translateY(${yAgua}px)` }} stroke="#bfe9ff" strokeWidth={1.2} opacity={pct === null ? 0 : 0.8} />
      </g>
      </g>
      <Escalado x={cxVol}>
        <text x={cxVol} y={6} textAnchor="middle" fill="#fff" fontSize={17} fontWeight={800} className="un-sombra">
          {texto(valores, n.space, VD.volumePct, data)}
        </text>
      </Escalado>
      {/* nome (com a escala dos textos, aumenta a partir do canto do bloco) */}
      <Escalado x={bx} y={by}>
        {/* número na cor da faixa do volume útil (a mesma das barras e da legenda) */}
        <circle cx={bx + circ} cy={by - 6} r={11} fill={COR_FAIXA(pct)} stroke={COR.nome} strokeWidth={1.4} />
        <text x={bx + circ} y={by - 1.5} textAnchor="middle" fill={corNoFaixa(pct)} fontSize={12} fontWeight={800}>
          {n.num}
        </text>
        <text x={bx + (anc === 'end' ? -4 : 0)} y={by - 12} textAnchor={anc} fill={COR.fraco} fontSize={11}>
          {n.prefixo ?? 'Represa'}
        </text>
        <text x={bx + (anc === 'end' ? -4 : 0)} y={by + 5} textAnchor={anc} fill={COR.nome} fontSize={16} fontWeight={800}>
          {n.nome}
        </text>
        {/* chuva (destacada no modo chuva) */}
        {!n.semChuva && (
          <g opacity={modo === 'chuva' || modo === 'vazao' ? 1 : 0.55}>
            <Nuvem x={cx} y={by - 16} cor={modo === 'chuva' ? COR.chuva : COR.fraco} chovendo={chovendo} />
            <text x={cx + 25} y={by + 1} fill={modo === 'chuva' ? COR.chuva : COR.valor} fontSize={modo === 'chuva' ? 17 : 14} fontWeight={800}>
              {chuva}
            </text>
          </g>
        )}
      </Escalado>
      {/* embaixo da bacia (fundo em y = 20); a variação fica acima dela (topo em −28) quando o nome vai embaixo */}
      {extra && (
        <Escalado x={cxVol} y={20}>
          <text x={cxVol} y={40} textAnchor="middle" fill={COR.chuva} fontSize={15} fontWeight={800} className="un-sombra">
            {extra}
          </text>
        </Escalado>
      )}
      {dif !== null && (
        <Escalado x={cxVol} y={yDif < 0 ? -28 : 20}>
          <text x={cxVol} y={yDif} textAnchor="middle" fill={dif > 0 ? COR.sobe : dif < 0 ? COR.desce : COR.fraco} fontSize={12} fontWeight={800} className="un-sombra">
            {`${dif > 0 ? '▲' : dif < 0 ? '▼' : '▬'} ${fmtDif(dif)} p.p.`}
          </text>
        </Escalado>
      )}
      {vz && (
        <Escalado x={vz.x} y={vz.y}>
          <text x={vz.x} y={vz.y} textAnchor={vz.anc} fill={COR.valor} fontSize={13} fontWeight={800} className="un-sombra">
            <tspan fill={COR.fraco} fontWeight={700}>
              Afluência{' '}
            </tspan>
            {texto(valores, n.space, VD.afluente, data)}
            <tspan x={vz.x} dy={16} fill={COR.fraco} fontWeight={700}>
              Defluência{' '}
            </tspan>
            <tspan>{texto(valores, n.space, VD.defluente, data)}</tspan>
          </text>
        </Escalado>
      )}
    </g>
  );
}

/**
 * Símbolo do ponto; `ativo` (vazão > 0) faz o rotor da EEAB girar e o raio da UHE
 * pulsar. Posto fora do normal pelas cotas (`situacao`): pintado na cor da
 * situação, com um halo pulsando.
 */
export function Simbolo({ n, ativo, situacao = null }: { n: Exclude<No, { tipo: 'reservatorio' }>; ativo: boolean; situacao?: SituacaoPosto | null }) {
  const s = { fill: COR.fundoSimbolo, stroke: COR.contorno, strokeWidth: 1.8 };
  switch (n.tipo) {
    case 'posto':
      if (situacao && situacao !== 'normal')
        return (
          <g>
            <circle r={15} fill="none" stroke={COR_SITUACAO[situacao]} strokeWidth={2} className="un-pulso" />
            <circle r={9} fill={COR_SITUACAO[situacao]} stroke="#fff" strokeWidth={1.8} />
          </g>
        );
      return <circle r={9} {...s} />;
    case 'estrutura':
      return <rect x={-9} y={-9} width={18} height={18} rx={2} {...s} />;
    case 'eeab':
      return (
        <g>
          <circle r={14} {...s} />
          <g className={ativo ? 'un-rotor' : undefined}>
            <circle r={4} fill={COR.contorno} />
            <path d="M0-4a8 8 0 0 1 8 6M4 2a8 8 0 0 1-8 6M-4 2a8 8 0 0 1 0-10" fill="none" stroke={COR.contorno} strokeWidth={1.6} />
          </g>
        </g>
      );
    case 'eta':
      return (
        <g>
          <rect x={-18} y={-12} width={36} height={24} rx={3} {...s} />
          <path d="M-12-6h24M-12 0h24M-12 6h24" stroke={COR.contorno} strokeWidth={1.4} />
        </g>
      );
    case 'uhe':
      return (
        <g>
          <circle r={16} {...s} />
          <path d="M2-9l-7 10h6l-3 8 8-11h-6z" fill={COR.chuva} className={ativo ? 'un-pulso' : undefined} />
        </g>
      );
    case 'pluviometro':
      // funil do pluviômetro sobre o cilindro, no verde da chuva
      return (
        <g>
          <circle r={11} fill={COR.fundoSimbolo} stroke={COR.chuva} strokeWidth={1.6} />
          <path d="M-6-6h12l-4 5v8h-4v-8z" fill="none" stroke={COR.chuva} strokeWidth={1.5} strokeLinejoin="round" />
        </g>
      );
    case 'cidade':
      return (
        <g {...s} fill="none">
          <rect x={-22} y={-10} width={12} height={22} />
          <rect x={-8} y={-22} width={14} height={34} />
          <rect x={8} y={-14} width={12} height={26} />
        </g>
      );
    case 'barragem':
      // paredão atravessando o rio, com as comportas (giro 90: rio vertical)
      return (
        <g transform={n.giro ? `rotate(${n.giro})` : undefined}>
          <rect x={-8} y={-18} width={16} height={36} rx={2} {...s} />
          <path d="M-4-12h8M-4-4h8M-4 4h8M-4 12h8" stroke={COR.contorno} strokeWidth={2.2} />
        </g>
      );
    case 'elevatoria':
      // bomba nos dois sentidos: as setas pulsam bombeando
      return (
        <g>
          <circle r={17} {...s} />
          <path d="M0-11l6 7h-12zM0 11l6-7h-12z" fill={COR.contorno} className={ativo ? 'un-pulso' : undefined} />
        </g>
      );
  }
}

/** Situação operacional de uma estrutura da EMAE pela vazão (null sem regra ou sem vazão). */
const operacaoEmae = (e: EstruturaEmae, q: number | null) => (e.regra ? REGRAS_OPERACAO[e.regra](q) : null);
const cotasEmae = (e: EstruturaEmae) => e.cotas ?? [{ space: e.space, rotulo: '' }];

/**
 * Valores de uma estrutura da EMAE (planilha horária): a vazão no modo Vazão (a
 * cota, se a planilha não traz a vazão dela), as cotas no de Nível e, embaixo, a
 * situação operacional (bombeamento, Retiro). Sem leitura: "—" e nenhuma
 * situação (falta de dado não vira "desligado" nem "fechada").
 */
function ValoresEmae({ e, valores, data, modo }: { e: EstruturaEmae; valores: ValoresSsd; data: string; modo: Modo }) {
  const q = valores[`${e.space}:${VD.vazao}`] ?? null;
  const cotas = cotasEmae(e);
  const op = operacaoEmae(e, q?.valor ?? null);
  const textosCotas = cotas.map((c) => `${c.rotulo ? `${c.rotulo} ` : ''}${texto(valores, c.space, VD.nivel, data)}`);
  // uma linha (cotas juntas com " · ") ou, com `empilhar`, uma cota por linha
  const linhas =
    modo === 'vazao' && !e.semVazao
      ? [texto(valores, e.space, VD.vazao, data)]
      : modo === 'nivel' || modo === 'vazao'
        ? e.empilhar
          ? textosCotas
          : [textosCotas.join(' · ')]
        : [];
  const anc = e.ancora ?? 'middle';
  const x = e.dx ?? 0;
  const y = e.dy ?? -40;
  return (
    <g className="un-valor">
      {linhas.map((l, i) => (
        <text key={i} x={x} y={y + i * 16} textAnchor={anc} fill={modo === 'nivel' ? COR.chuva : COR.valor} fontSize={14} fontWeight={800}>
          {l}
        </text>
      ))}
      {op && (
        <text x={x} y={y + Math.max(0, linhas.length - 1) * 16 + 15} textAnchor={anc} fill={op === 'Bombeamento ligado' ? COR.descarregada : COR.fraco} fontSize={11} fontWeight={700}>
          {op}
        </text>
      )}
    </g>
  );
}

/** Cor de cada comporta: aberta, fechada e sem informação no SIBH (cinza, nunca "fechada" por falta de dado). */
export const COR_COMPORTA = { aberta: '#2ecc71', fechada: '#ff3b30', semDado: '#6f8196' } as const;

type EstadoComporta = { id: string; fundo: boolean; aberta: boolean | null; data: string | null; hora: string | null };

/** Estado de cada comporta da barragem nos valores (o último evento no SIBH). */
export function estadosComportas(c: ComportasBarragem, valores: ValoresSsd): EstadoComporta[] {
  return [...c.superficie.map((id) => ({ id, fundo: false })), ...(c.fundo ?? []).map((id) => ({ id, fundo: true }))].map((g) => {
    const v = valores[chaveComporta(c.barragem, g.id)] ?? null;
    return { ...g, aberta: v ? v.valor === 1 : null, data: v?.data || null, hora: v?.hora ?? null };
  });
}

const quandoManobra = (g: { data: string | null; hora: string | null }) => (g.data ? ` desde ${dataBr(g.data).slice(0, 5)}${g.hora ? ` às ${g.hora.replace(':', 'h')}` : ''}` : '');
const textoEstado = (g: EstadoComporta) => (g.aberta === null ? 'sem informação no SIBH' : `${g.aberta ? 'aberta' : 'fechada'}${quandoManobra(g)}`);

/** Resumo de um grupo de comportas: "0 de 6 abertas" (com quantas estão sem informação). */
function resumoComportas(gs: EstadoComporta[]): { texto: string; cor: string } {
  const sabidas = gs.filter((g) => g.aberta !== null);
  const abertas = sabidas.filter((g) => g.aberta).length;
  if (!sabidas.length) return { texto: `${gs.length} comportas · sem informação`, cor: COR_COMPORTA.semDado };
  const falta = gs.length - sabidas.length;
  const cor = falta ? COR.descarregada : abertas === gs.length ? COR_COMPORTA.aberta : abertas === 0 ? COR_COMPORTA.fechada : COR.descarregada;
  return { texto: `${abertas} de ${gs.length} abertas${falta ? ` · ${falta} sem informação` : ''}`, cor };
}

/** Linhas da dica de uma barragem com comportas: o resumo de cada grupo e a última manobra. */
function dicaComportas(c: ComportasBarragem, valores: ValoresSsd): string[] {
  const gs = estadosComportas(c, valores);
  const sup = gs.filter((g) => !g.fundo);
  const fun = gs.filter((g) => g.fundo);
  const manobra = gs.find((g) => g.data);
  return [
    `Comportas (SIBH): ${resumoComportas(sup).texto}${fun.length ? ` · de fundo: ${resumoComportas(fun).texto}` : ''}`,
    manobra ? `Última manobra registrada:${quandoManobra(manobra).replace(' desde', '')}` : 'Sem evento de comportas no SIBH',
  ];
}

/**
 * Barra das comportas sobre o rio, como no diagrama do SIBH: uma célula por
 * comporta (as de superfície centradas no rio; as de fundo embaixo, depois de
 * um vão), na cor do estado, cada uma com a dica dela.
 */
function BarraComportas({ c, valores }: { c: ComportasBarragem; valores: ValoresSsd }) {
  const { largura, altura, vao, fundo, margem } = CELULA_COMPORTA;
  const ext = extensaoComportas(c);
  const gs = estadosComportas(c, valores);
  const nSup = c.superficie.length;
  let y = -ext.acima + margem;
  return (
    <g className="un-comportas">
      <rect x={-ext.meiaLargura} y={-ext.acima} width={ext.meiaLargura * 2} height={ext.acima + ext.abaixo} rx={3} fill="#121a23" stroke={COR.contorno} strokeWidth={1.3} />
      {gs.map((g, i) => {
        if (i === nSup) y += fundo - vao;
        const yi = y;
        y += altura + vao;
        const cor = g.aberta === null ? COR_COMPORTA.semDado : g.aberta ? COR_COMPORTA.aberta : COR_COMPORTA.fechada;
        return (
          <rect key={g.id} x={-largura / 2} y={yi} width={largura} height={altura} rx={1.2} fill={cor} stroke={g.aberta === null ? '#9fb0c2' : 'none'} strokeWidth={0.8} strokeDasharray={g.aberta === null ? '2 2' : undefined}>
            <title>{`Comporta ${g.id}${g.fundo ? ' (de fundo)' : ''}: ${textoEstado(g)}`}</title>
          </rect>
        );
      })}
    </g>
  );
}

/** Dica de uma estrutura da EMAE: cotas, vazão, situação e a hora da planilha. */
function dicaEmae(e: EstruturaEmae, valores: ValoresSsd, data: string): string[] {
  const q = valores[`${e.space}:${VD.vazao}`] ?? null;
  const cotas = cotasEmae(e);
  const x = q ?? valores[`${cotas[0]!.space}:${VD.nivel}`] ?? null;
  const op = operacaoEmae(e, q?.valor ?? null);
  const partes = [
    ...cotas.map((c) => `cota${c.rotulo ? ` ${c.rotulo.toLowerCase()}` : ''} ${texto(valores, c.space, VD.nivel, data)}`),
    ...(e.semVazao ? [] : [`vazão ${texto(valores, e.space, VD.vazao, data)}`]),
  ];
  return [
    `EMAE (planilha horária no SAISP): ${partes.join(' · ')}`,
    ...(op ? [`Situação: ${op}`] : []),
    x ? `Leitura de ${dataBr(x.data)}${x.hora ? ` às ${x.hora.replace(':', 'h')}` : ''} (cotas no referencial IGG)` : 'Sem leitura da EMAE (só no dia de hoje)',
  ];
}

/** Antena de radar (raio 9): a varredura gira quando choveu no dia. */
export const SimboloRadar = ({ choveu = false }: { choveu?: boolean }) => (
  <g>
    <circle r={9} fill={COR.fundoSimbolo} stroke={COR.chuva} strokeWidth={1.5} />
    <circle r={4.6} fill="none" stroke={COR.chuva} strokeWidth={0.8} opacity={0.5} />
    <g className={choveu ? 'un-rotor' : undefined}>
      <path d="M0 0V-8.2A8.2 8.2 0 0 1 5.8-5.8Z" fill={COR.chuva} opacity={0.45} />
      <line x2={5.8} y2={-5.8} stroke={COR.chuva} strokeWidth={1.4} strokeLinecap="round" />
    </g>
    <circle r={1.6} fill={COR.chuva} />
  </g>
);

const dataBr = (d: string) => d.split('-').reverse().join('/');

/**
 * Chuva do dia estimada pelo radar na bacia (posto "Precipitação Radar" do
 * SIBH): a antena, o acumulado e o nome da bacia, do lado `rotulo`.
 */
export function PontoRadar({ r, valores, data, modo }: { r: Radar; valores: ValoresSsd; data: string; modo: Modo }) {
  const v = valores[chaveRadar(r.id)] ?? null;
  const lado = r.rotulo ?? 'direita';
  const anc: Ancora = lado === 'direita' ? 'start' : lado === 'esquerda' ? 'end' : 'middle';
  const x = lado === 'direita' ? 15 : lado === 'esquerda' ? -15 : 0;
  const [yValor, yNome] = lado === 'acima' ? [-27, -14] : lado === 'abaixo' ? [28, 41] : [1, 14];
  const valor = textoRadar(valores, r.id);
  return (
    <g transform={`translate(${r.x} ${r.y})`} className="un-radar">
      <title>{`Chuva por radar — ${r.nome}: ${valor} em ${dataBr(data)}${v?.hora ? `, de 00h às ${v.hora.replace(':', 'h')}` : ''} (SIBH, posto ${r.prefixo})`}</title>
      <SimboloRadar choveu={(v?.valor ?? 0) > 0} />
      <Escalado>
        <text x={x} y={yValor} textAnchor={anc} fill={COR.chuva} fontSize={modo === 'chuva' ? 16 : 14} fontWeight={800}>
          {valor}
        </text>
        <text x={x} y={yNome} textAnchor={anc} fill={COR.fraco} fontSize={11}>
          {r.nome}
        </text>
      </Escalado>
    </g>
  );
}

/**
 * O que um posto do SIBH mostra no modo: no de vazão, a vazão (o posto que só
 * mede nível, o nível); no de nível, o nível; no de chuva, a de 24 h do
 * pluviômetro do mesmo local (quando o posto tem). Junto, a hora da leitura (ou
 * "média do dia", dia que já acabou) para a dica.
 */
function valorSibh(n: NoSibh, valores: ValoresSsd, modo: Modo): { texto: string; hora: string | null } | null {
  const id = n.sibh.id;
  if (modo === 'chuva') {
    if (!n.sibh.pluvio) return null;
    const c = valores[chaveChuva('24', 'sibh', n.sibh.pluvio)];
    return { texto: textoChave(valores, chaveChuva('24', 'sibh', n.sibh.pluvio), 'mm'), hora: c?.hora ?? null };
  }
  const q = valores[chaveVazao(id)];
  const h = valores[chaveNivel(id)];
  const qual = modo === 'nivel' || (modo === 'vazao' && !q && h) ? 'nivel' : modo === 'vazao' ? 'vazao' : null;
  if (!qual) return null;
  const x = qual === 'nivel' ? h : q;
  return { texto: textoSibh(valores, id, qual), hora: x ? (x.hora ?? 'média do dia') : null };
}

/** Cores da seta da tendência do nível: subindo em âmbar, descendo em azul claro (a situação fica na cor do posto). */
export const COR_TENDENCIA = { sobe: '#ffb020', desce: '#7fd3ff' };

/**
 * Tendência do nível de um posto em ~1 h (▲ subindo, ▼ descendo, ▬ estável) e a
 * linha da dica; null sem a variação (dia que já acabou, posto sem leitura de
 * ~1 h antes ou diagrama que não pede).
 */
export function tendenciaPosto(valores: ValoresSsd, id: number): { seta: string; cor: string; dica: string } | null {
  const t = valores[chaveTendencia(id)];
  const v = valores[chaveVariacao(id)];
  if (!t || !v) return null;
  const [seta, cor, nome] = t.valor > 0 ? ['▲', COR_TENDENCIA.sobe, 'subindo'] : t.valor < 0 ? ['▼', COR_TENDENCIA.desce, 'descendo'] : ['▬', COR.fraco, 'estável'];
  const sinal = v.valor > 0 ? '+' : v.valor < 0 ? '−' : '';
  return { seta, cor, dica: `Variação em ~1 h: ${sinal}${m2(Math.abs(v.valor))} m (${nome}, até ${v.hora?.replace(':', 'h') ?? '—'})` };
}

/** Posto que abre gráficos ao ser clicado: do SIBH, uma estação da ANA ou um pluviômetro do SIBH. */
export type NoPostoClicavel = NoSibh | NoAna | NoPluviometro;
export const ehClicavel = (n: No): n is NoPostoClicavel => ehPostoSibh(n) || ehPostoAna(n) || ehPluviometro(n);

/** Identificador do posto clicável (o de gráficos abertos): "sibh:<id>", "ana:<código>" ou "pluvio:<id>". */
export const chavePosto = (n: NoPostoClicavel) => (ehPostoSibh(n) ? `sibh:${n.sibh.id}` : ehPostoAna(n) ? `ana:${n.ana.codigo}` : `pluvio:${n.pluvio}`);

/** "às 13h50" (leitura de hoje) ou "média do dia" (dia que já acabou); vazio sem leitura. */
const quando = (x: { hora?: string } | null | undefined) => (!x ? '' : x.hora ? ` às ${x.hora.replace(':', 'h')}` : ' (média do dia)');

/**
 * O que uma estação da ANA mostra no modo: vazão (sem vazão, o nível), nível
 * ou a chuva de 24 h; e a hora da leitura para a dica.
 */
function valorAna(n: NoAna, valores: ValoresSsd, modo: Modo): { texto: string; cor: string } | null {
  const c = n.ana.codigo;
  const q = valores[chaveAna('vazao', c)];
  if (modo === 'chuva') return { texto: textoChave(valores, chaveChuva('24', 'ana', c), 'mm'), cor: COR.chuva };
  if (modo === 'nivel' || (modo === 'vazao' && !q)) return { texto: textoChave(valores, chaveAna('nivel', c), 'm'), cor: modo === 'nivel' ? COR.chuva : COR.valor };
  if (modo === 'vazao') return { texto: textoChave(valores, chaveAna('vazao', c), 'm³/s'), cor: COR.valor };
  return null;
}

export function Ponto({
  n,
  valores,
  data,
  modo,
  vazao,
  ativo = false,
  aoPosto,
  fonte = 'SSD',
}: {
  n: Exclude<No, { tipo: 'reservatorio' }>;
  valores: ValoresSsd;
  data: string;
  modo: Modo;
  vazao: number | null;
  ativo?: boolean;
  aoPosto?: (n: NoPostoClicavel) => void;
  /** de onde vem o valor do nó (n.valor), para a dica */
  fonte?: string;
}) {
  const lado = n.rotulo ?? 'acima';
  const raio = n.tipo === 'eta' || n.tipo === 'cidade' ? 24 : n.tipo === 'eeab' || n.tipo === 'uhe' || n.tipo === 'elevatoria' || n.tipo === 'barragem' ? 18 : 12;
  // barragem com comportas: a barra das comportas no lugar do símbolo (mais alta que larga)
  const ext = n.comportas ? extensaoComportas(n.comportas) : { acima: raio, abaixo: raio, meiaLargura: raio };
  const pos =
    lado === 'acima'
      ? { x: 0, y1: -ext.acima - 22, y2: -ext.acima - 6, anc: 'middle' as Ancora }
      : lado === 'abaixo'
        ? { x: 0, y1: ext.abaixo + 14, y2: ext.abaixo + 30, anc: 'middle' as Ancora }
        : lado === 'direita'
          ? { x: ext.meiaLargura + 6, y1: -2, y2: 14, anc: 'start' as Ancora }
          : { x: -ext.meiaLargura - 6, y1: -2, y2: 14, anc: 'end' as Ancora };
  // com a escala dos textos, o bloco do nome da barra das comportas cresce a partir da borda dela (o resto, do centro)
  const [nx, ny] = !n.comportas ? [0, 0] : lado === 'acima' ? [0, -ext.acima] : lado === 'abaixo' ? [0, ext.abaixo] : lado === 'direita' ? [ext.meiaLargura, 0] : [-ext.meiaLargura, 0];
  const yNome = n.prefixo ? pos.y2 : pos.y1 + 8;
  const titulo = [n.prefixo, n.nome].filter(Boolean).join(' ');
  const sibh = ehPostoSibh(n) ? n : null;
  const ana = ehPostoAna(n) ? n : null;
  const pluvio = ehPluviometro(n) ? n : null;
  // vazão do nó (média do dia) no modo de vazão; o SIBH no lugar dela no de nível, ou no lugar próprio do posto sem valor
  const doSsd = n.valor && modo === 'vazao';
  const lido = sibh && !doSsd ? valorSibh(sibh, valores, modo) : null;
  const ondeSibh = n.valor ?? { dx: sibh?.sibh.dx ?? 0, dy: sibh?.sibh.dy ?? -50, ancora: sibh?.sibh.ancora };
  const lidoAna = ana ? valorAna(ana, valores, modo) : null;
  const chuva = (fonteChuva: 'sibh' | 'ana', id: number | string) =>
    `Chuva: 24 h ${textoChave(valores, chaveChuva('24', fonteChuva, id), 'mm')} · 72 h ${textoChave(valores, chaveChuva('72', fonteChuva, id), 'mm')} · no mês ${textoChave(valores, chaveChuva('mes', fonteChuva, id), 'mm')}${quando(valores[chaveChuva('24', fonteChuva, id)])}`;
  const tend = sibh ? tendenciaPosto(valores, sibh.sibh.id) : null;
  // a seta da tendência vai junto do nível (no modo Vazão, quando o posto não mede vazão)
  const comTendencia = tend && lido && (modo === 'nivel' || (modo === 'vazao' && !valores[chaveVazao(sibh!.sibh.id)]));
  const dica = [
    n.valor ? `${titulo}: ${texto(valores, n.valor.space, n.valor.v, data)} (média do dia, ${fonte})` : titulo,
    ...(n.municipio ? [`Município: ${n.municipio}`] : []),
    ...(n.emae ? dicaEmae(n.emae, valores, data) : []),
    ...(n.comportas ? dicaComportas(n.comportas, valores) : []),
    ...(sibh
      ? [
          `SIBH: nível ${textoSibh(valores, sibh.sibh.id, 'nivel')} · vazão ${textoSibh(valores, sibh.sibh.id, 'vazao')}${quando(valores[chaveNivel(sibh.sibh.id)])}`,
          ...(tend ? [tend.dica] : []),
          ...dicaCotas(valores, sibh.sibh.id),
          ...(sibh.sibh.pluvio ? [chuva('sibh', sibh.sibh.pluvio)] : []),
          'Clique para ver os gráficos de vazão e chuva',
        ]
      : []),
    ...(ana
      ? [
          `ANA (telemetria): vazão ${textoChave(valores, chaveAna('vazao', ana.ana.codigo), 'm³/s')} · nível ${textoChave(valores, chaveAna('nivel', ana.ana.codigo), 'm')}${quando(valores[chaveAna('nivel', ana.ana.codigo)] ?? valores[chaveAna('vazao', ana.ana.codigo)])}`,
          chuva('ana', ana.ana.codigo),
          'Clique para ver os gráficos de vazão, nível e chuva',
        ]
      : []),
    ...(pluvio ? [`SIBH (pluviômetro ${n.prefixo ?? pluvio.pluvio})`, chuva('sibh', pluvio.pluvio), ...(aoPosto ? ['Clique para ver o gráfico de chuva'] : [])] : []),
  ].join('\n');
  const clicavel = sibh ?? ana ?? pluvio;
  const abrir = clicavel && aoPosto ? () => aoPosto(clicavel) : undefined;
  return (
    <g
      transform={`translate(${n.x} ${n.y})`}
      className={`un-ponto${abrir ? ' un-ponto--clicavel' : ''}${ativo ? ' is-ativo' : ''}`}
      onClick={abrir}
      role={abrir ? 'button' : undefined}
      tabIndex={abrir ? 0 : undefined}
      aria-label={abrir ? `${titulo}: ${pluvio ? 'gráfico de chuva' : 'gráficos de vazão e chuva'}` : undefined}
      onKeyDown={
        abrir
          ? (e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              abrir();
            }
          : undefined
      }
    >
      <title>{dica}</title>
      {ativo && <circle r={15} fill="none" stroke="#ffb020" strokeWidth={2.5} />}
      {n.comportas ? (
        <BarraComportas c={n.comportas} valores={valores} />
      ) : (
        /* elevatória: ativa bombeando (vazão negativa, a convenção da EMAE) */
        <Simbolo n={n} ativo={vazao !== null && (n.tipo === 'elevatoria' ? vazao < 0 : vazao > 0)} situacao={sibh ? situacaoDe(valores, sibh.sibh.id) : null} />
      )}
      {/* textos: com a escala do diagrama, aumentam (e se afastam) a partir do símbolo */}
      <Escalado x={nx} y={ny}>
        {n.prefixo && (
          <text x={pos.x} y={pos.y1} textAnchor={pos.anc} fill={COR.fraco} fontSize={11}>
            {n.prefixo}
          </text>
        )}
        <text x={pos.x} y={yNome} textAnchor={pos.anc} fill={COR.nome} fontSize={13} fontWeight={700}>
          {n.nome}
        </text>
        {/* pluviômetro: chuva de 24 h embaixo do nome (destacada no modo chuva) */}
        {pluvio && (
          <text x={pos.x} y={yNome + (modo === 'chuva' ? 19 : 17)} textAnchor={pos.anc} fill={COR.chuva} fontSize={modo === 'chuva' ? 16 : 14} fontWeight={800}>
            {textoChave(valores, chaveChuva('24', 'sibh', pluvio.pluvio), 'mm')}
          </text>
        )}
      </Escalado>
      <Escalado>
        {doSsd && (
          <text x={n.valor!.dx} y={n.valor!.dy} textAnchor={n.valor!.ancora ?? 'middle'} fill={COR.valor} fontSize={15} fontWeight={800}>
            {texto(valores, n.valor!.space, n.valor!.v, data)}
          </text>
        )}
        {lido && (
          <text x={ondeSibh.dx} y={ondeSibh.dy} textAnchor={ondeSibh.ancora ?? 'middle'} fill={modo === 'nivel' || modo === 'chuva' ? COR.chuva : COR.valor} fontSize={15} fontWeight={800}>
            {lido.texto}
            {comTendencia && (
              <tspan fill={tend.cor} fontSize={13} dx={4}>
                {tend.seta}
              </tspan>
            )}
          </text>
        )}
        {n.emae && <ValoresEmae e={n.emae} valores={valores} data={data} modo={modo} />}
        {lidoAna && (
          <text x={ana!.ana.dx ?? 0} y={ana!.ana.dy ?? -50} textAnchor={ana!.ana.ancora ?? 'middle'} fill={lidoAna.cor} fontSize={15} fontWeight={800}>
            {lidoAna.texto}
          </text>
        )}
      </Escalado>
    </g>
  );
}
