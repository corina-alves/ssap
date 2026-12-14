import 'server-only';
import { DIAGRAMAS_UNIFILARES, ehPostoSibh, paresDoDiagrama } from '@/conteudo/diagramas-unifilares';
import { AREAS_CHUVA, gradePrevisao, RADARES_PIRACICABA, RESERVATORIOS, type PostoJusante, type ReferenciaPae, type Secao } from '@/conteudo/sumario-cantareira';
import { leiturasPostos } from '../hidrologia/cantareira-operacao';
import { chuvaRadarDia, pontosDiarios, valoresDiagrama, VAR } from '../hidrologia/painel-interativo';
import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { chuvaPrevistaGrade, FONTE as FONTE_OPENMETEO } from '../integracoes/openmeteo';
import { cotasAlerta, medicoes } from '../integracoes/sibh-medicoes';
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
const HORA = 3_600_000;
/** Depois disto a seção sai como indisponível (o operador pode atualizar só ela depois). */
const PRAZO_MS = 45_000;

export const FONTE_SIBH = 'SIBH — SP Águas';
/** Como a fonte dos dados do SSD aparece no sumário (pedido da Sala em 14/12/2026). */
export const FONTE_SSD = 'Sistema Produtor/Sabesp';

/** Referência recente (o dado ainda pode chegar): cache curto; referência passada: o período já fechou. */
const ttl = (ref: number) => (Date.now() - ref < 2 * HORA ? 300 : 86_400);

const coleta = (fonte: string, ok = true, mensagem?: string): Coleta => ({
  fonte,
  coletadoEm: new Date().toISOString(),
  ok,
  ...(mensagem ? { mensagem } : {}),
});

async function comPrazo<T extends Coleta>(p: Promise<T>, fonte: string, vazio: Omit<T, keyof Coleta>): Promise<T> {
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
    log.warn('sumario_cantareira_fonte', { fonte, erro: erroSeguro(e) });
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

// ---------------------------------------------------------------- reservatórios (SSD)

async function reservatorios(ref: number): Promise<Reservatorios> {
  const data = diaSp(ref);
  const de = somarDias(data, -7);
  const serie = (space: number, v: number) => pontosDiarios(space, v, de, data).catch(() => []);
  const linhas: LinhaReservatorio[] = await Promise.all(
    RESERVATORIOS.map(async (r) => {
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
  const chave = `postos:${Math.floor(ref / 600_000)}:${ids.join(',')}`;
  const [med, cotas] = await Promise.all([
    medicoes(SERVICO, {
      [chave]: {
        ids,
        ini: ref - 26 * HORA,
        fim: ref,
        grupo: 'minute',
        ttlSeg: ttl(ref),
        timeoutMs: 40_000,
      },
    })
      .then((r) => r[chave] ?? null)
      .catch(() => null),
    cotasAlerta(SERVICO, ids).catch(() => null),
  ]);
  const linhas = lista.map((p) => linhaPosto(p, med, cotas?.[String(p.id)] ?? null, ref));
  const falhas = [med === null && 'leituras indisponíveis', cotas === null && 'cotas de referência indisponíveis'].filter(Boolean);
  return {
    ...coleta(FONTE_SIBH, med !== null, falhas.length ? `${FONTE_SIBH}: ${falhas.join(' e ')}.` : undefined),
    linhas,
  };
}

// ---------------------------------------------------------------- execução das descargas (SSD)

/** Vazão descarregada de cada represa: média diária do SSD do último dia até a referência e a variação para o dia anterior. */
async function descargas(ref: number): Promise<Descargas> {
  const data = diaSp(ref);
  const de = somarDias(data, -7);
  const linhas: LinhaDescarga[] = await Promise.all(
    RESERVATORIOS.map(async (r) => {
      const serie = await pontosDiarios(r.space, VAR.descarregada, de, data).catch(() => []);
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

// ---------------------------------------------------------------- diagrama unifilar do Sistema Cantareira

/**
 * Os valores do diagrama do Cantareira do Painel de Segurança Hídrica no dia da
 * referência, pelas mesmas consultas (e caches) dele: SSD, chuva do dia por
 * radar e nível e vazão dos postos do SIBH. SIBH fora não derruba o SSD.
 */
async function diagrama(ref: number): Promise<ValoresDiagrama> {
  const d = DIAGRAMAS_UNIFILARES.cantareira!;
  const data = diaSp(ref);
  const pares = paresDoDiagrama(d).map((p) => p.split(':').map(Number) as [number, number]);
  const [ssd, radar, postos] = await Promise.all([
    valoresDiagrama(pares, data),
    chuvaRadarDia(
      (d.radares ?? []).map((r) => r.id),
      data,
    ).catch(() => null),
    leiturasPostos(
      d.nos.filter(ehPostoSibh).map((n) => n.sibh.id),
      data,
    ).catch(() => null),
  ]);
  const vazio = Object.values(ssd).every((x) => !x);
  const falhas = [vazio && `${FONTE_SSD} sem dados`, (radar === null || postos === null) && `${FONTE_SIBH} indisponível (postos e radar sem valor)`].filter(Boolean);
  return {
    ...coleta(`${FONTE_SSD} · ${FONTE_SIBH}`, !vazio, falhas.length ? `${falhas.join('; ')}.` : undefined),
    data,
    valores: { ...ssd, ...radar, ...postos },
  };
}

// ---------------------------------------------------------------- entrada

/** O que vem da configuração do sumário (lib/acesso/sumario-cantareira.ts): postos a jusante e referências do PAE. */
export type ContextoColeta = { postos: PostoJusante[]; pae: ReferenciaPae[] };

/** Coleta uma seção (com prazo: fonte lenta não segura a tela). */
export function coletarSecao(secao: Secao, ref: number, ctx: ContextoColeta): Promise<NonNullable<DadosSumario[Secao]>> {
  switch (secao) {
    case 'hidromet':
      return comPrazo(hidromet(ref), `${FONTE_SIBH} · ${FONTE_OPENMETEO}`, {
        areas: [],
      });
    case 'reservatorios':
      return comPrazo(reservatorios(ref), FONTE_SSD, { linhas: [] });
    case 'postos':
      return comPrazo(postos(ref, ctx.postos), FONTE_SIBH, { linhas: [] });
    case 'descargas':
      return comPrazo(descargas(ref), FONTE_SSD, { linhas: [] });
    case 'diagrama':
      return comPrazo(diagrama(ref), `${FONTE_SSD} · ${FONTE_SIBH}`, {
        data: diaSp(ref),
        valores: {},
      });
    case 'pae':
      // da configuração (sem API): guardada no sumário como estava na coleta
      return Promise.resolve({
        ...coleta('Configuração do sumário (referências do PAE)'),
        linhas: ctx.pae.map((l) => ({ ...l })),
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
