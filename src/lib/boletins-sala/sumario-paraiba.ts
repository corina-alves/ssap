import 'server-only';
import { BACIA_ONS } from '@/conteudo/diagrama-paraiba';
import { ESTRUTURAS, UGRHI_PARAIBA, type Secao } from '@/conteudo/sumario-paraiba';
import { chuvaEstado, estacoesDaUgrhi } from '../hidrologia/situacao-rios';
import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { FONTE as FONTE_ONS, periodoBacia } from '../integracoes/ons';
import { chuvaPrevistaGrade, FONTE as FONTE_OPENMETEO } from '../integracoes/openmeteo';
import { cotasAlerta, medicoes } from '../integracoes/sibh-medicoes';
import { MUNICIPIOS } from './paraiba';
import { coleta, comPrazo, FONTE_SIBH } from './sumario-cantareira';
import { diaSp } from './sumario-cantareira-regras';
import {
  acimaDaCota,
  chuvaPeriodo,
  corpoHidrico,
  linhaEstrutura,
  linhaPonto,
  ordenarPontos,
  type DadosSumario,
  type Estruturas,
  type Hidromet,
  type Pontos,
  type PostoParaiba,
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
  return { ...coleta(FONTE_ONS, !!ons && !vazio, msg), data, linhas };
}

// ---------------------------------------------------------------- pontos acima das cotas de referência

async function pontos(ref: number): Promise<Pontos> {
  const cadastro = await estacoesDaUgrhi('flu', UGRHI_PARAIBA);
  if (!cadastro) throw new Error('cadastro de estações do SIBH indisponível');
  // telemétricos transmitindo; só os que têm alguma cota entram na consulta das leituras
  const candidatos: PostoParaiba[] = cadastro
    .filter((e) => e.transmitindo)
    .map((e) => ({ id: e.id, prefixo: e.prefixo, nome: e.nome, cidade: e.cidade, corpo: corpoHidrico(e.nome, e.cidade) }));
  const cotas = await cotasAlerta(SERVICO, candidatos.map((p) => p.id).sort((a, b) => a - b), COTAS_SEG);
  if (!cotas) throw new Error('cotas de referência do SIBH indisponíveis');
  const comCota = candidatos.filter((p) => Object.values(cotas[String(p.id)] ?? {}).some((v) => v !== null));
  const ids = comCota.map((p) => p.id).sort((a, b) => a - b);
  if (!ids.length) return { ...coleta(FONTE_PONTOS), linhas: [], comCota: 0, comLeitura: 0, semLeitura: [] };
  // 13 h: a leitura atual (de até 12 h antes da referência) e a de 1 h antes dela, para a tendência
  const chave = `pontos13h:${Math.floor(ref / 600_000)}:${ids.join(',')}`;
  const med = await medicoes(SERVICO, { [chave]: { ids, ini: ref - 13 * HORA, fim: ref, grupo: 'minute', ttlSeg: ttl(ref), timeoutMs: 40_000 } })
    .then((r) => r[chave] ?? null)
    .catch(() => null);
  if (med === null) {
    return {
      ...coleta(FONTE_PONTOS, false, `${FONTE_SIBH}: leituras dos postos indisponíveis.`),
      linhas: [],
      comCota: comCota.length,
      comLeitura: 0,
      semLeitura: [],
    };
  }
  const linhas = comCota.map((p) => linhaPonto(p, med, cotas[String(p.id)] ?? null, ref));
  return {
    ...coleta(FONTE_PONTOS),
    linhas: ordenarPontos(linhas.filter(acimaDaCota)),
    comCota: comCota.length,
    comLeitura: linhas.filter((l) => l.nivel !== null).length,
    semLeitura: linhas.filter((l) => l.nivel === null).map((l) => l.prefixo),
  };
}

// ---------------------------------------------------------------- entrada

/** Coleta uma seção (com prazo: fonte lenta não segura a tela). */
export function coletarSecao(secao: Secao, ref: number): Promise<NonNullable<DadosSumario[Secao]>> {
  switch (secao) {
    case 'hidromet':
      return comPrazo(hidromet(ref), FONTE_HIDROMET, { chuva: [], previsao: [] }, REGISTRO);
    case 'estruturas':
      return comPrazo(estruturas(ref), FONTE_ONS, { data: diaSp(ref), linhas: [] }, REGISTRO);
    case 'pontos':
      return comPrazo(pontos(ref), FONTE_PONTOS, { linhas: [], comCota: 0, comLeitura: 0, semLeitura: [] }, REGISTRO);
  }
}

/** Todas as seções, em paralelo. */
export async function coletarTudo(ref: number): Promise<DadosSumario> {
  const [h, e, p] = await Promise.all((['hidromet', 'estruturas', 'pontos'] as const).map((s) => coletarSecao(s, ref)));
  return { hidromet: h as Hidromet, estruturas: e as Estruturas, pontos: p as Pontos };
}
