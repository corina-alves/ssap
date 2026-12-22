import 'server-only';
import { DIAGRAMA_PIRACICABA } from '@/conteudo/diagrama-piracicaba';
import { ehPostoSibh, paresDoDiagrama, pluviometrosDe, SITUACOES_POSTO, type Diagrama } from '@/conteudo/diagramas-unifilares';
import { AREAS_CHUVA, gradePrevisao, RADARES_PIRACICABA, RESERVATORIOS, type PostoJusante, type PeriodoCheia, type ReferenciaPae, type Secao } from '@/conteudo/sumario-cantareira';
import { pontosCantareira, valoresDiagramaComSabesp } from '../hidrologia/represas-sabesp';
import { horaSp, leiturasDe } from '../hidrologia/cantareira-operacao';
import { pontosDiarios, valoresDiagrama, VAR } from '../hidrologia/painel-interativo';
import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { chuvaPrevistaGrade, FONTE as FONTE_OPENMETEO } from '../integracoes/openmeteo';
import { chuvaAcumuladaPostos, cotasAlerta, medicoes } from '../integracoes/sibh-medicoes';
import { classificar as classificarCotas } from '../hidrologia/situacao-rios';
import { erroSeguro, log } from '../log';
import {
  diaSp,
  linhaPosto,
  mediaRadares,
  somaChuva,
  ultimoAte,
  variacaoVolume,
  type AreaChuva,
  type Coleta,
  type DadosSumario,
  type Descargas,
  type Hidromet,
  type LinhaDescarga,
  type LinhaReservatorio,
  type Postos,
  type ReferenciasPae,
  type Reservatorios,
  type ValoresDiagrama,
} from './sumario-cantareira-regras';

/**
 * Coleta dos dados do Sumário Executivo do Sistema Cantareira, por seção, na
 * data e hora de referência. Tudo passa pelos caches das integrações (as mesmas
 * consultas em lote dos painéis): pedir de novo no mesmo intervalo não vai à
 * fonte, e pedidos iguais ao mesmo tempo esperam a mesma consulta. Uma fonte
 * fora ou lenta não derruba o sumário: a seção sai com `ok: false` e a mensagem.
 */

const SERVICO = 'sumario_cantareira';
/** Prazo das cotas de referência do SIBH no sumário (as dos painéis valem 1 h). */
const COTAS_SEG = 600;
const HORA = 3_600_000;
/** Depois disto a seção sai como indisponível (o operador pode atualizar só ela depois). */
const PRAZO_MS = 45_000;

export const FONTE_SIBH = 'SIBH — SP Águas';
/** Como a fonte das represas aparece no sumário (pedido da Sala em 14/12/2026); desde 18/12/2026, a API da Sabesp. */
export const FONTE_SSD = 'Sistema Produtor/Sabesp';

/** Referência recente (o dado ainda pode chegar): cache curto; referência passada: o período já fechou. */
const ttl = (ref: number) => (Date.now() - ref < 2 * HORA ? 300 : 86_400);

/** Coleta de uma seção: a fonte, a hora e se deu certo (também do sumário do Paraíba do Sul). */
export const coleta = (fonte: string, ok = true, mensagem?: string): Coleta => ({
  fonte,
  coletadoEm: new Date().toISOString(),
  ok,
  ...(mensagem ? { mensagem } : {}),
});

/**
 * A seção com prazo (PRAZO_MS): fonte lenta ou fora sai como indisponível, com a
 * mensagem, sem segurar a tela. `registro`: o nome no log (o sumário que chamou).
 */
export async function comPrazo<T extends Coleta>(p: Promise<T>, fonte: string, vazio: Omit<T, keyof Coleta>, registro = 'sumario_cantareira_fonte'): Promise<T> {
  let espera: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<T>((ok) => {
    espera = setTimeout(
      () =>
        ok({
          ...coleta(fonte, false, `${fonte} demorou a responder: atualize esta seção em alguns minutos.`),
          ...vazio,
        } as T),
      PRAZO_MS,
    );
  });
  const resultado = p.catch((e): T => {
    log.warn(registro, { fonte, erro: erroSeguro(e) });
    return {
      ...coleta(fonte, false, `${fonte} indisponível no momento.`),
      ...vazio,
    } as T;
  });
  return Promise.race([resultado, limite]).finally(() => clearTimeout(espera));
}

// ---------------------------------------------------------------- condições hidrometeorológicas

/** Pontos de radar de cada área com chuva pela média de vários pontos. */
const RADARES: Record<string, readonly { id: number; prefixo: string; nome: string }[]> = { piracicaba: RADARES_PIRACICABA };

async function hidromet(ref: number): Promise<Hidromet> {
  // uma consulta só: o ponto de radar de cada área e os pontos ao longo do Rio Piracicaba
  const ids = [...new Set([...AREAS_CHUVA.map((a) => a.radar.id), ...RADARES_PIRACICABA.map((r) => r.id)])].sort((a, b) => a - b);
  const horaCheia = Math.floor(ref / HORA) * HORA;
  const chave = `radar24h:${horaCheia}:${ids.join(',')}`;
  const [radar, ...previsoes] = await Promise.all([
    medicoes(SERVICO, {
      [chave]: {
        ids,
        ini: ref - 24 * HORA,
        fim: ref,
        grupo: 'minute',
        ttlSeg: ttl(ref),
        timeoutMs: 40_000,
      },
    })
      .then((r) => r[chave] ?? null)
      .catch(() => null),
    ...AREAS_CHUVA.flatMap((a) =>
      ([24, 72] as const).map((h) => chuvaPrevistaGrade(`sumario-cantareira:${a.chave}:${h}:${horaCheia}`, gradePrevisao(a.centro), horaCheia, h, 30_000).catch(() => null)),
    ),
  ]);
  const areas = AREAS_CHUVA.map((a, i): AreaChuva => {
    const p24 = previsoes[2 * i] ?? null;
    const p72 = previsoes[2 * i + 1] ?? null;
    const base = {
      chave: a.chave,
      rotulo: a.rotulo,
      radar: { ...a.radar },
      previsao24h: p24 ? arred(p24.media, 1) : null,
      previsao72h: p72 ? arred(p72.media, 1) : null,
      pontosPrevisao: p24?.pontos ?? p72?.pontos ?? 0,
    };
    const varios = 'radares' in a ? RADARES[a.radares] : undefined;
    if (varios) {
      const m = mediaRadares(radar, varios, ref - 24 * HORA, ref);
      return {
        ...base,
        origem: 'radares',
        pontosRadar: m.pontos,
        chuva24h: m.mm,
        ultimaLeitura: m.ultima === null ? null : new Date(m.ultima).toISOString(),
      };
    }
    const c = somaChuva(radar, a.radar.id, ref - 24 * HORA, ref);
    return {
      ...base,
      origem: 'radar',
      chuva24h: c?.mm ?? null,
      ultimaLeitura: c ? new Date(c.ultima).toISOString() : null,
    };
  });
  const semRadar = radar === null;
  const semPrevisao = previsoes.every((p) => p === null);
  const falhas = [semRadar && `${FONTE_SIBH} (radar) indisponível`, semPrevisao && `${FONTE_OPENMETEO} (previsão) indisponível`].filter(Boolean);
  return {
    ...coleta(`${FONTE_SIBH} (radar) · ${FONTE_OPENMETEO}`, !(semRadar && semPrevisao), falhas.length ? `${falhas.join('; ')}.` : undefined),
    areas,
  };
}

// ---------------------------------------------------------------- reservatórios (Sabesp no Cantareira, SSD no Alto Tietê)

/** Represa de uma tabela do SSD (nome mostrado e local no SSD). */
export type RepresaSsd = { nome: string; space: number };

/** Pontos diários de um local e variável (pontosDiarios do SSD ou pontosCantareira da Sabesp). */
type SerieDiaria = (space: number, v: number, de: string, ate: string) => Promise<{ data: string; valor: number }[]>;

/**
 * Cota, volume, afluência, defluência e variação de volume de cada represa no
 * último dia até a referência (médias diárias). No Cantareira, pela Sabesp
 * (pontosCantareira: o dia sai às 07h, o SSD só depois das 09h); no sumário do
 * Tietê–Pinheiros, com as represas do Alto Tietê, pelo SSD.
 */
export async function reservatorios(ref: number, lista: readonly RepresaSsd[] = RESERVATORIOS, pontos: SerieDiaria = pontosDiarios): Promise<Reservatorios> {
  const data = diaSp(ref);
  const de = somarDias(data, -7);
  const serie = (space: number, v: number) => pontos(space, v, de, data).catch(() => []);
  const linhas: LinhaReservatorio[] = await Promise.all(
    lista.map(async (r) => {
      const [cota, volume, aflu, deflu] = await Promise.all([
        serie(r.space, VAR.nivel),
        serie(r.space, VAR.volumePct),
        serie(r.space, VAR.afluente),
        serie(r.space, VAR.defluente),
      ]);
      return {
        nome: r.nome,
        space: r.space,
        cota: ultimoAte(cota, data),
        volume: ultimoAte(volume, data),
        afluencia: ultimoAte(aflu, data),
        defluencia: ultimoAte(deflu, data),
        variacao: variacaoVolume(volume, data, (d) => somarDias(d, -1)),
      };
    }),
  );
  const vazio = linhas.every((l) => !l.cota && !l.volume && !l.afluencia && !l.defluencia);
  return {
    ...coleta(FONTE_SSD, !vazio, vazio ? `${FONTE_SSD} sem dados até ${data.split('-').reverse().join('/')}.` : undefined),
    linhas,
  };
}

// ---------------------------------------------------------------- postos a jusante (SIBH / Chuva Agora)

async function postos(ref: number, lista: PostoJusante[]): Promise<Postos> {
  const ids = [...new Set(lista.map((p) => p.id))].sort((a, b) => a - b);
  if (!ids.length) return { ...coleta(FONTE_SIBH), linhas: [] };
  // 74 h: a leitura atual (até 12 h antes da referência) e as de 24 h e 72 h antes dela
  const chave = `postos74h:${Math.floor(ref / 600_000)}:${ids.join(',')}`;
  const [med, cotas] = await Promise.all([
    medicoes(SERVICO, {
      [chave]: {
        ids,
        ini: ref - 74 * HORA,
        fim: ref,
        grupo: 'minute',
        ttlSeg: ttl(ref),
        timeoutMs: 40_000,
      },
    })
      .then((r) => r[chave] ?? null)
      .catch(() => null),
    // 10 min: "Atualizar dados da API" traz a cota recém-cadastrada no SIBH
    cotasAlerta(SERVICO, ids, COTAS_SEG).catch(() => null),
  ]);
  const linhas = lista.map((p) => linhaPosto(p, med, cotas?.[String(p.id)] ?? null, ref));
  const falhas = [med === null && 'leituras indisponíveis', cotas === null && 'cotas de referência indisponíveis'].filter(Boolean);
  return {
    ...coleta(FONTE_SIBH, med !== null, falhas.length ? `${FONTE_SIBH}: ${falhas.join(' e ')}.` : undefined),
    linhas,
  };
}

// ---------------------------------------------------------------- execução das descargas (Sabesp no Cantareira, SSD no Alto Tietê)

/** Vazão descarregada de cada represa: média diária do último dia até a referência e a variação para o dia anterior (fonte como em reservatorios). */
export async function descargas(ref: number, lista: readonly RepresaSsd[] = RESERVATORIOS, pontos: SerieDiaria = pontosDiarios): Promise<Descargas> {
  const data = diaSp(ref);
  const de = somarDias(data, -7);
  const linhas: LinhaDescarga[] = await Promise.all(
    lista.map(async (r) => {
      const serie = await pontos(r.space, VAR.descarregada, de, data).catch(() => []);
      return {
        nome: r.nome,
        space: r.space,
        atual: ultimoAte(serie, data),
        variacao: variacaoVolume(serie, data, (d) => somarDias(d, -1)),
      };
    }),
  );
  const vazio = linhas.every((l) => !l.atual);
  return {
    ...coleta(FONTE_SSD, !vazio, vazio ? `${FONTE_SSD} sem vazão descarregada até ${data.split('-').reverse().join('/')}.` : undefined),
    linhas,
  };
}

// ---------------------------------------------------------------- diagrama unifilar da Bacia do Piracicaba

/** Leitura de posto mais velha que isto (antes do instante do diagrama) fica de fora ("—"). */
const JANELA_POSTO_MS = 3 * HORA;

/**
 * Os valores do diagrama da Bacia do Piracicaba do Painel de Segurança Hídrica
 * (conteudo/diagrama-piracicaba.ts) num instante (a referência do sumário ou o
 * "Ver situação em" do diagrama), nas mesmas chaves do painel:
 *   Sabesp       médias do dia do instante (represas e túneis do Cantareira; o dia
 *                sai às 07h, o SSD do painel só depois das 09h; pedido da Sala em 18/12/2026);
 *   postos       nível e vazão da última leitura até o instante (de até 3 h antes),
 *                as cotas de referência e a situação por elas (as do Chuva Agora);
 *   pluviômetros chuva acumulada em 24 h e 72 h até o instante (a consulta do
 *                estado inteiro, a mesma dos boletins).
 * Pedido da Sala em 15/12/2026 (antes era o diagrama do Sistema Cantareira).
 * SIBH fora não derruba o SSD.
 */
async function diagrama(instante: number): Promise<ValoresDiagrama> {
  const t = Math.min(instante, Date.now());
  const data = diaSp(t);
  const { valores, ssdVazio, semPostos, semChuva } = await valoresDoDiagramaEm(DIAGRAMA_PIRACICABA, t, 'diagrama-piracicaba', { represas: valoresDiagramaComSabesp });
  const falhas = [ssdVazio && `${FONTE_SSD} sem dados`, semPostos && `${FONTE_SIBH} indisponível (postos sem valor)`, semChuva && `${FONTE_SIBH} (chuva) indisponível`].filter(Boolean);
  return {
    ...coleta(`${FONTE_SSD} · ${FONTE_SIBH}`, !ssdVazio, falhas.length ? `${falhas.join('; ')}.` : undefined),
    chave: 'piracicaba',
    data,
    instante: new Date(t).toISOString(),
    valores,
  };
}

/**
 * Valores de um diagrama do painel no instante `t` (já limitado a agora), nas
 * chaves do painel: SSD do dia de `t` (os pares dados, ou todos os do
 * diagrama), postos do SIBH com a última leitura de até 3 h antes de `t`, as
 * cotas e a situação por elas, chuva de 24 h e 72 h até `t`. `nome` separa o
 * cache das leituras de cada diagrama. Também do sumário do Tietê–Pinheiros,
 * com `soComCota` como no diagrama do Alto Tietê do painel: posto sem nenhuma
 * cota cadastrada fica sem situação (o do Piracicaba segue como no painel).
 * `represas`: de onde vêm os valores do SSD (os do painel, ou os da Sabesp no Cantareira).
 * `janelaMs`: até quanto antes de `t` vale a leitura do posto (padrão 3 h; o
 * sumário do Paraíba do Sul usa 12 h, a mesma da tabela de pontos dele).
 */
export async function valoresDoDiagramaEm(
  d: Diagrama,
  t: number,
  nome: string,
  {
    pares = paresDoDiagrama(d).map((p) => p.split(':').map(Number) as [number, number]),
    soComCota = false,
    represas = valoresDiagrama,
    janelaMs = JANELA_POSTO_MS,
  }: { pares?: [number, number][]; soComCota?: boolean; represas?: typeof valoresDiagrama; janelaMs?: number } = {},
): Promise<{ valores: ValoresDiagrama['valores']; ssdVazio: boolean; semPostos: boolean; semChuva: boolean }> {
  const data = diaSp(t);
  const postos = [...new Set(d.nos.filter(ehPostoSibh).map((n) => n.sibh.id))].sort((a, b) => a - b);
  const pluvios = pluviometrosDe(d);
  // instante em passos de 10 min: pedidos iguais no mesmo intervalo usam o mesmo cache
  const chaveP = `${nome}:${Math.floor(t / 600_000)}:${postos.join(',')}`;
  const [ssd, med, cotas, c24, c72] = await Promise.all([
    represas(pares, data),
    medicoes(SERVICO, { [chaveP]: { ids: postos, ini: t - janelaMs, fim: t, grupo: 'minute', ttlSeg: ttl(t), timeoutMs: 40_000 } })
      .then((r) => r[chaveP] ?? null)
      .catch(() => null),
    cotasAlerta(SERVICO, postos, COTAS_SEG).catch(() => null),
    // diagrama sem pluviômetro (o simplificado do Paraíba do Sul): sem a consulta da chuva do estado inteiro
    pluvios.length ? chuvaAcumuladaPostos(24, t).catch(() => null) : null,
    pluvios.length ? chuvaAcumuladaPostos(72, t).catch(() => null) : null,
  ]);
  const valores: ValoresDiagrama['valores'] = { ...ssd };
  for (const id of postos) {
    const ls = leiturasDe(med, id);
    for (const qual of ['nivel', 'vazao'] as const) {
      const u = ls.filter((l) => l[qual] !== null).at(-1);
      valores[`sibh-${qual}:${id}`] = u ? { valor: u[qual]!, data: diaSp(u.t), hora: horaSp(u.t) } : null;
    }
    const c = cotas?.[String(id)];
    if (!c) continue;
    for (const [k, v] of Object.entries(c)) if (v !== null) valores[`sibh-cota-${k}:${id}`] = { valor: v, data };
    const n = valores[`sibh-nivel:${id}`];
    // soComCota: posto sem nenhuma cota cadastrada (só vazões de referência) fica sem situação, nunca "normal"
    if (n && (!soComCota || Object.values(c).some((v) => v !== null))) {
      valores[`sibh-situacao:${id}`] = { valor: SITUACOES_POSTO.indexOf(classificarCotas(n.valor, c).situacao), data: n.data, hora: n.hora };
    }
  }
  for (const id of pluvios) {
    for (const [h, l] of [
      ['24', c24],
      ['72', c72],
    ] as const) {
      const mm = l?.valor[String(id)]?.mm;
      valores[`chuva${h}:sibh:${id}`] = mm === undefined ? null : { valor: arred(Math.max(0, mm), 1), data, hora: horaSp(t) };
    }
  }
  return { valores, ssdVazio: Object.values(ssd).every((x) => !x), semPostos: med === null, semChuva: pluvios.length > 0 && c24 === null };
}

/** O diagrama num instante escolhido pelo operador ("Ver situação em"), com prazo. */
export function coletarDiagrama(instante: number): Promise<ValoresDiagrama> {
  return comPrazo(diagrama(instante), `${FONTE_SSD} · ${FONTE_SIBH}`, { data: diaSp(instante), instante: new Date(instante).toISOString(), valores: {} });
}

// ---------------------------------------------------------------- entrada

/** O que vem da configuração do sumário (lib/acesso/sumario-cantareira.ts): postos a jusante e referências do PAE. */
export type ContextoColeta = { postos: PostoJusante[]; pae: ReferenciaPae[]; periodo: PeriodoCheia };

/** Coleta uma seção (com prazo: fonte lenta não segura a tela). */
export function coletarSecao(secao: Secao, ref: number, ctx: ContextoColeta): Promise<NonNullable<DadosSumario[Secao]>> {
  switch (secao) {
    case 'hidromet':
      return comPrazo(hidromet(ref), `${FONTE_SIBH} · ${FONTE_OPENMETEO}`, {
        areas: [],
      });
    case 'reservatorios':
      return comPrazo(reservatorios(ref, RESERVATORIOS, pontosCantareira), FONTE_SSD, { linhas: [] });
    case 'postos':
      return comPrazo(postos(ref, ctx.postos), FONTE_SIBH, { linhas: [] });
    case 'descargas':
      return comPrazo(descargas(ref, RESERVATORIOS, pontosCantareira), FONTE_SSD, { linhas: [] });
    case 'diagrama':
      return coletarDiagrama(ref);
    case 'pae':
      // da configuração (sem API): guardada no sumário como estava na coleta
      return Promise.resolve({
        ...coleta('Configuração do sumário (referências de cheia)'),
        linhas: ctx.pae.map((l) => ({ ...l })),
        periodo: ctx.periodo,
      } satisfies ReferenciasPae);
  }
}

/** Todas as seções, em paralelo. */
export async function coletarTudo(ref: number, ctx: ContextoColeta): Promise<DadosSumario> {
  const [h, r, p, de, dg, pae] = await Promise.all((['hidromet', 'reservatorios', 'postos', 'descargas', 'diagrama', 'pae'] as const).map((s) => coletarSecao(s, ref, ctx)));
  return {
    hidromet: h as Hidromet,
    reservatorios: r as Reservatorios,
    postos: p as Postos,
    descargas: de as Descargas,
    diagrama: dg as ValoresDiagrama,
    pae: pae as ReferenciasPae,
  };
}
