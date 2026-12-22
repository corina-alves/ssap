import 'server-only';
import { BACIA_ONS, LOCAIS_SSD_PARAIBA } from '@/conteudo/diagrama-paraiba';
import { DIAGRAMA_PARAIBA_SUMARIO } from '@/conteudo/diagrama-paraiba-sumario';
import { ehPostoSibh, VD } from '@/conteudo/diagramas-unifilares';
import { DIAS_ULTIMA_TRANSPOSICAO, ESTRUTURAS, TRANSPOSICAO_MINIMA, UGRHI_PARAIBA, type Secao } from '@/conteudo/sumario-paraiba';
import { pontosDiarios, valoresDiagrama } from '../hidrologia/painel-interativo';
import { valoresOnsNaData, type ValorDiagrama } from '../hidrologia/paraiba-do-sul';
import { CANTAREIRA_SABESP } from '../hidrologia/represas-sabesp';
import { chuvaEstado, estacoesDaUgrhi } from '../hidrologia/situacao-rios';
import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { FONTE as FONTE_ONS, periodoBacia } from '../integracoes/ons';
import { chuvaPrevistaGrade, FONTE as FONTE_OPENMETEO } from '../integracoes/openmeteo';
import { FONTE as FONTE_SABESP } from '../integracoes/sabesp';
import { FREQ_DIARIA } from '../integracoes/ssd';
import { cotasAlerta, medicoes } from '../integracoes/sibh-medicoes';
import { MUNICIPIOS } from './paraiba';
import { coleta, comPrazo, FONTE_SIBH, valoresDoDiagramaEm } from './sumario-cantareira';
import { diaSp } from './sumario-cantareira-regras';
import {
  acimaDaCota,
  chuvaPeriodo,
  corpoHidrico,
  linhaEstrutura,
  linhaPonto,
  ordenarPontos,
  referenciasOperacionais,
  ultimaOperacao,
  type DadosSumario,
  type DiagramaParaiba,
  type Estruturas,
  type FonteTransposicao,
  type Hidromet,
  type LinhaPonto,
  type Pontos,
  type PostoParaiba,
  type UltimaTransposicao,
} from './sumario-paraiba-regras';

/**
 * Coleta dos dados do Sumário Executivo do Rio Paraíba do Sul, por seção, na
 * data e hora de referência. Tudo passa pelos caches das integrações (os mesmos
 * do mapa da Defesa Civil, do Boletim Diário Vale do Paraíba e do diagrama do
 * painel): pedir de novo no mesmo intervalo não vai à fonte. Uma fonte fora ou
 * lenta não derruba o sumário: a seção sai com `ok: false` e a mensagem, e o
 * que faltou fica "sem dado" (nunca zero nem normal).
 */

const SERVICO = 'sumario_paraiba';
const REGISTRO = 'sumario_paraiba_fonte';
const HORA = 3_600_000;
/** Leitura de posto mais velha que isto (antes da referência) fica de fora: a mesma regra da tabela de pontos (ultima, 12 h). */
const JANELA_LEITURA_MS = 12 * HORA;
/** Prazo das cotas de referência do SIBH no sumário (as dos painéis valem 1 h). */
const COTAS_SEG = 600;

/** Referência recente (o dado ainda pode chegar): cache curto; referência passada: o período já fechou. */
const ttl = (ref: number) => (Date.now() - ref < 2 * HORA ? 300 : 86_400);

const FONTE_HIDROMET = `${FONTE_SIBH} · ${FONTE_OPENMETEO}`;
const FONTE_PONTOS = `${FONTE_SIBH} (postos fluviométricos)`;

// ---------------------------------------------------------------- condições hidrológicas — UGRHI 02

/** Grade da previsão: os 12 municípios da UGRHI 02 do Boletim Diário Vale do Paraíba. */
const GRADE = MUNICIPIOS.map((m): [number, number] => [m.lat, m.lon]);

async function hidromet(ref: number): Promise<Hidromet> {
  const horaCheia = Math.floor(ref / HORA) * HORA;
  const [c3, c24, cadastro, p24, p72] = await Promise.all([
    chuvaEstado(3, ref).catch(() => null),
    chuvaEstado(24, ref).catch(() => null),
    estacoesDaUgrhi('plu', UGRHI_PARAIBA).catch(() => null),
    chuvaPrevistaGrade(`sumario-paraiba:24:${horaCheia}`, GRADE, horaCheia, 24, 30_000).catch(() => null),
    chuvaPrevistaGrade(`sumario-paraiba:72:${horaCheia}`, GRADE, horaCheia, 72, 30_000).catch(() => null),
  ]);
  const transmitindo = cadastro ? cadastro.filter((e) => e.transmitindo).map((e) => String(e.id)) : null;
  // SIBH fora e nada guardado: lista vazia com "falhou" (a média fica sem dado, não zero)
  const lista = (c: typeof c3) => (c && !(c.falhou && !c.postos.length) ? c.postos : null);
  const chuva = [chuvaPeriodo(3, lista(c3), UGRHI_PARAIBA, transmitindo), chuvaPeriodo(24, lista(c24), UGRHI_PARAIBA, transmitindo)];
  const previsao = [
    { horas: 24, media: p24 ? arred(p24.media, 1) : null, pontos: p24?.pontos ?? 0 },
    { horas: 72, media: p72 ? arred(p72.media, 1) : null, pontos: p72?.pontos ?? 0 },
  ];
  const semChuva = chuva.every((c) => c.media === null);
  const semPrevisao = previsao.every((p) => p.media === null);
  const falhas = [semChuva && `${FONTE_SIBH} (chuva) sem dados`, semPrevisao && `${FONTE_OPENMETEO} (previsão) indisponível`].filter(Boolean);
  return {
    ...coleta(FONTE_HIDROMET, !(semChuva && semPrevisao), falhas.length ? `${falhas.join('; ')}.` : undefined),
    chuva,
    previsao,
  };
}

// ---------------------------------------------------------------- reservatórios e usinas (ONS)

async function estruturas(ref: number): Promise<Estruturas> {
  const data = diaSp(ref);
  // 7 dias da variação + 7 de folga (o último dia do ONS pode ser de até 7 dias antes)
  const ons = await periodoBacia(BACIA_ONS, somarDias(data, -15), data);
  const linhas = ESTRUTURAS.map((e) => linhaEstrutura(e, ons?.valor[e.ons], data));
  const vazio = linhas.every((l) => l.dia === null);
  const msg = !ons
    ? `${FONTE_ONS} indisponível no momento.`
    : vazio
      ? `${FONTE_ONS} sem dados da bacia nos 7 dias até ${data.split('-').reverse().join('/')}.`
      : ons.desatualizado
        ? `${FONTE_ONS}: usada a última cópia guardada (o arquivo não pôde ser baixado agora).`
        : undefined;
  return { ...coleta(FONTE_ONS, !!ons && !vazio, msg), data, linhas, referencias: referenciasOperacionais(linhas) };
}

// ---------------------------------------------------------------- pontos acima das cotas de referência

/** Postos do SIBH do diagrama simplificado (seção 4): entram na tabela em qualquer situação (pedido da Sala, 21/12). */
const POSTOS_DO_DIAGRAMA = new Set(DIAGRAMA_PARAIBA_SUMARIO.nos.filter(ehPostoSibh).map((n) => n.sibh.id));

async function pontos(ref: number): Promise<Pontos> {
  const cadastro = await estacoesDaUgrhi('flu', UGRHI_PARAIBA);
  if (!cadastro) throw new Error('cadastro de estações do SIBH indisponível');
  const posto = (e: (typeof cadastro)[number]): PostoParaiba => ({ id: e.id, prefixo: e.prefixo, nome: e.nome, cidade: e.cidade, corpo: corpoHidrico(e.nome, e.cidade) });
  // telemétricos transmitindo; só os que têm alguma cota entram na contagem; os do diagrama entram sempre na consulta
  const candidatos = cadastro.filter((e) => e.transmitindo).map(posto);
  const doDiagrama = cadastro.filter((e) => POSTOS_DO_DIAGRAMA.has(e.id)).map(posto);
  const todos = [...new Set([...candidatos, ...doDiagrama].map((p) => p.id))].sort((a, b) => a - b);
  const cotas = await cotasAlerta(SERVICO, todos, COTAS_SEG);
  if (!cotas) throw new Error('cotas de referência do SIBH indisponíveis');
  const comCota = candidatos.filter((p) => Object.values(cotas[String(p.id)] ?? {}).some((v) => v !== null));
  const ids = [...new Set([...comCota, ...doDiagrama].map((p) => p.id))].sort((a, b) => a - b);
  if (!ids.length) return { ...coleta(FONTE_PONTOS), linhas: [], tabela: [], comCota: 0, comLeitura: 0, normais: 0, semLeitura: [] };
  // 13 h: a leitura atual (de até 12 h antes da referência) e a de 1 h antes dela, para a tendência
  const chave = `pontos13h:${Math.floor(ref / 600_000)}:${ids.join(',')}`;
  const med = await medicoes(SERVICO, { [chave]: { ids, ini: ref - 13 * HORA, fim: ref, grupo: 'minute', ttlSeg: ttl(ref), timeoutMs: 40_000 } })
    .then((r) => r[chave] ?? null)
    .catch(() => null);
  if (med === null) {
    return {
      ...coleta(FONTE_PONTOS, false, `${FONTE_SIBH}: leituras dos postos indisponíveis.`),
      linhas: [],
      tabela: [],
      comCota: comCota.length,
      comLeitura: 0,
      normais: 0,
      semLeitura: [],
    };
  }
  const linhas = comCota.map((p) => linhaPonto(p, med, cotas[String(p.id)] ?? null, ref));
  // tabela: os acima das cotas e todos os do diagrama (normal, sem cota ou sem leitura também), sem repetir
  const naTabela = new Map<number, LinhaPonto>();
  for (const l of linhas.filter(acimaDaCota)) naTabela.set(l.id, l);
  for (const p of doDiagrama) naTabela.set(p.id, linhas.find((l) => l.id === p.id) ?? linhaPonto(p, med, cotas[String(p.id)] ?? null, ref));
  return {
    ...coleta(FONTE_PONTOS),
    linhas: ordenarPontos(linhas.filter(acimaDaCota)),
    tabela: ordenarPontos([...naTabela.values()]),
    comCota: comCota.length,
    comLeitura: linhas.filter((l) => l.nivel !== null).length,
    normais: linhas.filter((l) => l.situacao === 'NORMAL').length,
    semLeitura: linhas.filter((l) => l.nivel === null).map((l) => l.prefixo),
  };
}

// ---------------------------------------------------------------- diagrama unifilar simplificado

const FONTE_DIAGRAMA = `${FONTE_ONS} · ${FONTE_SABESP} ou SSD · ${FONTE_SIBH}`;
const fonteDoDiagrama = (f: FonteTransposicao) => (f === 'Sabesp' ? `${FONTE_ONS} · ${FONTE_SABESP} · ${FONTE_SIBH}` : f === 'SSD' ? `${FONTE_ONS} · SSD · ${FONTE_SIBH}` : FONTE_DIAGRAMA);

/** A transposição Jaguari → Atibainha nas chaves do painel: local 44 do SSD, vazão (na Sabesp, a EEAB Jaguari). */
const TRANSPOSICAO: [number, number] = [LOCAIS_SSD_PARAIBA[0], VD.vazao];
const CHAVE_TRANSPOSICAO = TRANSPOSICAO.join(':');

/**
 * Transposição Jaguari → Atibainha (pedido da Sala, 21/12/2026): a API da
 * Sabesp (o último dia publicado até a data, no mesmo cache do sumário do
 * Cantareira) e, só se ela estiver fora ou sem o valor, o SSD (o do diagrama da
 * bacia no painel). Um ou outro: com a Sabesp, o SSD nem é consultado. Sem
 * nenhum dos dois: null (nunca zero nem "parada").
 */
async function transposicao(data: string): Promise<{ valor: ValorDiagrama; fonte: FonteTransposicao }> {
  const ds = await CANTAREIRA_SABESP.dias(data).catch(() => null);
  const sabesp = ds ? CANTAREIRA_SABESP.pontosDosDias(ds, ...TRANSPOSICAO).at(-1) : undefined;
  if (sabesp) return { valor: { valor: sabesp.valor, data: sabesp.data }, fonte: 'Sabesp' };
  const ssd = (await valoresDiagrama([TRANSPOSICAO], data).catch(() => null))?.[CHAVE_TRANSPOSICAO] ?? null;
  return { valor: ssd, fonte: ssd ? 'SSD' : null };
}

/** Espera pela série da última operação: passado isso, o diagnóstico sai sem ela, e a consulta segue e fica no cache para o próximo "Atualizar". */
const ESPERA_ULTIMA_MS = 15_000;

/**
 * Com a transposição sem operação na data: a última operação na série diária
 * dos 12 meses anteriores (no cache), da mesma fonte do valor (Sabesp; se ela
 * não responder, o SSD). Pedido da Sala, 21/12/2026 (diagnóstico). null: nenhuma
 * das duas respondeu a tempo.
 */
async function ultimaTransposicao(data: string, fonte: FonteTransposicao): Promise<UltimaTransposicao | null> {
  const de = somarDias(data, -DIAS_ULTIMA_TRANSPOSICAO);
  const buscar = async (): Promise<UltimaTransposicao | null> => {
    if (fonte === 'Sabesp') {
      const ps = await CANTAREIRA_SABESP.serie(...TRANSPOSICAO, FREQ_DIARIA, de, data).catch(() => null);
      if (ps?.length) return ultimaOperacao(ps, data, 'Sabesp');
    }
    const ps = await pontosDiarios(...TRANSPOSICAO, de, data).catch(() => null);
    return ps?.length ? ultimaOperacao(ps, data, 'SSD') : null;
  };
  let espera: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((ok) => {
    espera = setTimeout(() => ok(null), ESPERA_ULTIMA_MS);
  });
  return Promise.race([buscar(), limite]).finally(() => clearTimeout(espera));
}

/**
 * Valores do diagrama simplificado no instante da referência, pelas mesmas
 * funções do diagrama da bacia no painel (valoresOnsNaData: ONS), da
 * transposição acima (Sabesp; na falta, SSD) e do diagrama dos outros sumários
 * (valoresDoDiagramaEm: postos do SIBH com a última leitura de até 12 h antes,
 * como na tabela de pontos, as cotas e o estado por elas; posto sem cota fica
 * sem estado, nunca normal).
 */
async function diagrama(ref: number): Promise<DiagramaParaiba> {
  const t = Math.min(ref, Date.now());
  // num objeto: o TypeScript não acompanha a variável trocada dentro da função passada
  const fonte: { transposicao: FonteTransposicao; ultima?: UltimaTransposicao | null } = { transposicao: null };
  const { valores, ssdVazio, semPostos } = await valoresDoDiagramaEm(DIAGRAMA_PARAIBA_SUMARIO, t, 'paraiba-sumario-12h', {
    pares: [],
    soComCota: true,
    represas: async (_pares, data) => {
      const [ons, tr] = await Promise.all([valoresOnsNaData(data), transposicao(data)]);
      fonte.transposicao = tr.fonte;
      // sem operação: a última operação, para o diagnóstico (só nesse caso: operando, nenhuma consulta a mais)
      if (tr.valor && tr.valor.valor < TRANSPOSICAO_MINIMA) fonte.ultima = await ultimaTransposicao(tr.valor.data, tr.fonte);
      return { ...ons, [CHAVE_TRANSPOSICAO]: tr.valor };
    },
    // a mesma janela da tabela de pontos: o posto em alerta na tabela também tem o nível no desenho
    janelaMs: JANELA_LEITURA_MS,
  });
  const falhas = [ssdVazio && `${FONTE_ONS}, ${FONTE_SABESP} e SSD sem dados`, semPostos && `${FONTE_SIBH} indisponível (postos sem valor)`].filter(Boolean);
  return {
    ...coleta(fonteDoDiagrama(fonte.transposicao), !ssdVazio, falhas.length ? `${falhas.join('; ')}.` : undefined),
    data: diaSp(t),
    instante: new Date(t).toISOString(),
    valores,
    fonteTransposicao: fonte.transposicao,
    ...(fonte.ultima !== undefined && { ultimaTransposicao: fonte.ultima }),
  };
}

// ---------------------------------------------------------------- entrada

/** Coleta uma seção (com prazo: fonte lenta não segura a tela). */
export function coletarSecao(secao: Secao, ref: number): Promise<NonNullable<DadosSumario[Secao]>> {
  switch (secao) {
    case 'hidromet':
      return comPrazo(hidromet(ref), FONTE_HIDROMET, { chuva: [], previsao: [] }, REGISTRO);
    case 'estruturas':
      return comPrazo(estruturas(ref), FONTE_ONS, { data: diaSp(ref), linhas: [], referencias: referenciasOperacionais([]) }, REGISTRO);
    case 'pontos':
      return comPrazo(pontos(ref), FONTE_PONTOS, { linhas: [], tabela: [], comCota: 0, comLeitura: 0, normais: 0, semLeitura: [] }, REGISTRO);
    case 'diagrama':
      return comPrazo(diagrama(ref), FONTE_DIAGRAMA, { data: diaSp(ref), instante: new Date(ref).toISOString(), valores: {} }, REGISTRO);
  }
}

/** Todas as seções, em paralelo. */
export async function coletarTudo(ref: number): Promise<DadosSumario> {
  const [h, e, p, d] = await Promise.all((['hidromet', 'estruturas', 'pontos', 'diagrama'] as const).map((s) => coletarSecao(s, ref)));
  return { hidromet: h as Hidromet, estruturas: e as Estruturas, pontos: p as Pontos, diagrama: d as DiagramaParaiba };
}
