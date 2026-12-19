import { lembrar, ultimoErro } from './cache';
import { somarDias } from './comum';
import { ErroFonte } from './http';
import { classificarErro, classificarStatus, registrarChamada, viaProxy } from './monitor';

/**
 * Dados horários das estruturas da EMAE (sistema Tietê-Pinheiros) lidos no SAISP,
 * no MESMO layout da planilha diária da EMAE (a do CSV manual dos sumários):
 * linha 1 = índice 0, coluna A = índice 0, horas 7…24, 1…7 na coluna A, níveis
 * no referencial EPUSP. Porte de sumario_executivo_cheias/emae_saisp.php (PHP
 * de referência, SSSP_limpo): é a fonte automática dos dados da EMAE.
 *
 * Fontes no SAISP (login SAISP_USUARIO / SAISP_SENHA):
 *   - Rede Observada Rio Tietê/Rio Pinheiros (produto 70): a própria planilha da
 *     EMAE, hora a hora (Pedreira, Traição, Retiro, Edgard de Souza, Pirapora,
 *     vazão do Guarapiranga);
 *   - Rede Telemétrica EMAE - Resolução Conjunta (produto 443): Rasgão, Porto Góes
 *     e a vazão da Billings (BRBP), leitura das HH:00;
 *   - Rede Telemétrica SABESP (produto 63): nível do Guarapiranga, leitura das HH:00.
 *
 * Cada canal é lido numa consulta só. No PHP (19/11/2026) o SAISP chegou a devolver
 * só as 6 leituras mais recentes de cada consulta, e lá a leitura passou a ser em
 * blocos de 6 h. Com o login do SSAP isso não se repetiu (01/12/2026: 50 horas numa
 * consulta), então aqui os blocos ficam de reserva: só o canal que volta com até 6
 * leituras num período maior é lido de novo em blocos.
 */

const PROCESSO = 'https://www.saisp.br/geral/processo.jsp';
const HORA = 3_600_000;
/** Brasília (sem horário de verão desde 2019): instante local = UTC − 3 h. */
const FUSO = -3 * HORA;
/** A planilha da EMAE vai das 07h às 07h do dia seguinte. */
export const HORA_INICIO = 7;
const DIAS_NA_LISTA = 7;
const DIAS_MAXIMO = 31;
const TTL_ABERTO = 120; // dia operacional em andamento (s)
const TTL_FECHADO = 6 * 3600; // dia já encerrado
const TIMEOUT_MS = 60_000;
/** Leituras por consulta quando o SAISP corta a resposta (as mais recentes do período). */
const SAISP_MAX_LINHAS = 6;
/** Consultas abertas ao mesmo tempo no SAISP (a leitura em blocos chega a dezenas). */
const SAISP_PARALELO = 10;
/** A rede observada devolve o período deslocado em 3 h (DI 04:00 → dados a partir das 07:00). */
const DESLOCAMENTO_OBSERVADA = 3 * HORA;
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) SSSP-sumario-executivo';

// O mesmo teste de saisp-telemetria.ts (que é server-only; este módulo é testado fora do Next).
const saispConfigurado = () => !!process.env.SAISP_USUARIO?.trim() && !!process.env.SAISP_SENHA?.trim();

/** Canal do SAISP → produto (rede) a que pertence. */
const CANAIS: Record<number, number> = {
  215: 70, // Retiro (CPI / Tietê, vazão)
  216: 70, // Traição (CPS / CPI, vazão descarregada / bombeada)
  217: 70, // Pedreira (Billings / CPS, vazão descarregada / bombeada)
  218: 70, // Edgard de Souza
  219: 70, // Pirapora
  6000001: 70, // Barragem Guarapiranga - Observado (vazão)
  559: 443, // PCH Rasgão Barramento
  557: 443, // PCH Porto Góes Barramento
  554: 443, // UHE Henry Borden Barramento Billings (vazão BRBP)
  1000849: 63, // Barragem Guarapiranga (nível, SABESP)
};

// Uma hora só entra quando a EMAE já lançou a rede observada (produto 70) dela; as
// redes telemétricas chegam antes e deixariam a última linha quase vazia.
const PRODUTO_REFERENCIA = 70;

/**
 * Coluna da planilha → [canal, grandeza]. Grandeza = cabeçalho da tabela do SAISP em
 * minúsculas e sem espaços; "#2" = segunda coluna com o mesmo nome. "vazao_bomba":
 * vazão descarregada, ou a bombeada com sinal negativo quando houver bombeamento
 * (como a EMAE lança na planilha).
 */
const COLUNAS: [number, number, string][] = [
  [1, 217, 'flu(m)-epusp'], // B  Billings (Pedreira, lado Billings)
  [2, 217, 'flu(m)-epusp#2'], // C  Pedreira CPS
  [3, 217, 'vazao_bomba'], // D  Pedreira m³/s
  [4, 216, 'flu(m)-epusp'], // E  Traição CPS (Pinheiros Superior)
  [5, 216, 'flu(m)-epusp#2'], // F  Traição CPI (Pinheiros Inferior)
  [6, 216, 'vazao_bomba'], // G  Traição m³/s
  [7, 215, 'flu(m)-epusp'], // H  Retiro CPI
  [8, 215, 'flu(m)-epusp#2'], // I  Retiro Tietê (Barragem Móvel)
  [9, 215, 'vaz.descarg(m3/s)'], // J  Retiro m³/s
  [12, 218, 'flu(m)-epusp'], // M  Edgard de Souza
  [13, 218, 'vaz.descarg(m3/s)'], // N
  [14, 219, 'flu(m)-epusp'], // O  Pirapora
  [15, 219, 'vaz.descarg(m3/s)'], // P
  [16, 559, 'flu(m)-epusp'], // Q  Rasgão
  [17, 559, 'q(m3/s)'], // R
  [18, 557, 'flu(m)-epusp'], // S  Porto Góes
  [19, 557, 'q(m3/s)'], // T
  [20, 1000849, 'flu(m)'], // U  Guarapiranga
  [21, 6000001, 'vaz.descarg(m3/s)'], // V
  [24, 554, 'q(m3/s)'], // Y  Billings m³/s (BRBP)
];

/** Cabeçalho (2 linhas) igual ao da planilha da EMAE. */
const CABECALHO: string[][] = [
  ['h', 'PEDREIRA', '', 'B', 'SÃO PAULO', '', 'B', 'RETIRO', '', '', 'PTE PIQUERÍ', '', 'E. SOUZA', '', 'PIRAPORA', '', 'RASGÃO', '', 'P.GÓES', '', 'GUARAPIRANGA', '', '', 'R. GRANDE', 'BRBP'],
  ['', 'Billings', 'CPS', 'm³/s', 'CPS', 'CPI', 'm³/s', 'CPI', 'TIETÊ', 'm³/s', 'TIETÊ', '', 'TIETÊ-Mon', 'm³/s', 'TIETÊ-Mon', 'm³/s', 'TIETÊ-Mon', 'm³/s', 'TIETÊ-Mon', 'm³/s', 'Montante', 'm³/s', '', 'm', 'm³/s'],
];

/** Resposta no formato do emae_saisp.php (o JavaScript do sumário lê estes campos). */
export type PlanilhaEmae = {
  ok: true;
  origem: 'saisp';
  /** Dia operacional (dd/mm/aaaa). */
  aba: string;
  abas: string[];
  /** Hora do último dado da rede observada (dd/mm/aaaa HH:MM). */
  salva_em: string | null;
  linhas: string[][];
  /** Dia operacional anterior, no mesmo layout (base da variação de 24 h). */
  linhas_anterior: string[][];
  /**
   * Dois dias antes, só com as 01h–07h preenchidas: base da variação quando o
   * sumário usa uma hora antes das 07h (a EMAE ainda não lançou a das 07h).
   */
  linhas_anterior2: string[][];
  /** Parte das consultas ao SAISP ficou sem resposta: pode faltar algum valor. */
  aviso?: string;
  /** O SAISP não respondeu agora: são os últimos dados obtidos. */
  desatualizado: boolean;
};
export type FalhaEmae = { ok: false; erro: string; detalhe: string; status: number };

// ---------------------------------------------------------------- datas (instante local = UTC − 3 h)

const local = (t: number) => t + FUSO;
const iso = (l: number) => new Date(l).toISOString();
/** "2026-11-10 09:00" (chave das leituras). */
const chaveHora = (l: number) => iso(l).slice(0, 16).replace('T', ' ');
/** "10/11/2026 09:00" (DI / DF do SAISP e salva_em). */
const dmyHora = (l: number) => {
  const s = iso(l);
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}`;
};
const dmy = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
/** 07h (local) do dia AAAA-MM-DD. */
const as07 = (ymd: string) => Date.parse(`${ymd}T${String(HORA_INICIO).padStart(2, '0')}:00:00Z`);

/** Dia operacional atual (AAAA-MM-DD): antes das 07h ainda é o dia anterior. */
export function diaOperacional(agora = Date.now()): string {
  const l = local(agora);
  const dia = iso(l).slice(0, 10);
  return new Date(l).getUTCHours() < HORA_INICIO ? somarDias(dia, -1) : dia;
}

/** "dd/mm/aaaa" válido → AAAA-MM-DD; senão null. */
function ymdDe(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
  const ymd = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== ymd ? null : ymd;
}

const MESES: Record<string, string> = { JAN: '01', FEV: '02', MAR: '03', ABR: '04', MAI: '05', JUN: '06', JUL: '07', AGO: '08', SET: '09', OUT: '10', NOV: '11', DEZ: '12' };

/** "10 NOV 2026 09:00" → "2026-11-10 09:00". */
function dataSaisp(texto: string): string | null {
  const m = /(\d{1,2})\s+([A-Z]{3})\s+(\d{4})\s+(\d{2}):(\d{2})/.exec(texto.toUpperCase());
  const mes = m && MESES[m[2]!];
  return m && mes ? `${m[3]}-${mes}-${m[1]!.padStart(2, '0')} ${m[4]}:${m[5]}` : null;
}

// ---------------------------------------------------------------- leitura da tabela de um canal

const ENTIDADES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTIDADES[e.toLowerCase()] ?? m),
  );

type LinhaHtml = { classe: string; celulas: string[] };

/**
 * Linhas (tr) do HTML com o texto de cada célula (td/th) filha direta, como o
 * textContent do DOM: o texto de uma tabela aninhada entra na célula de fora.
 */
export function linhasHtml(html: string): LinhaHtml[] {
  const linhas: LinhaHtml[] = [];
  const trs: LinhaHtml[] = []; // linhas abertas
  const tds: { l: LinhaHtml; i: number }[] = []; // células abertas (de qualquer linha)
  const re = /<(\/?)(tr|td|th)\b([^>]*)>|<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\4\s*>|<[^>]*>|([^<]+)/gi;
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) {
      const t = decodificar(m[5]);
      for (const c of tds) c.l.celulas[c.i] += t;
      continue;
    }
    const tag = m[2]?.toLowerCase();
    if (!tag) continue;
    if (tag === 'tr') {
      if (m[1]) {
        const l = trs.pop();
        while (l && tds.length && tds.at(-1)!.l === l) tds.pop();
      } else {
        const l = { classe: /\bclass\s*=\s*["']([^"']*)/i.exec(m[3] ?? '')?.[1] ?? '', celulas: [] };
        linhas.push(l);
        trs.push(l);
      }
      continue;
    }
    const l = trs.at(-1);
    if (!l) continue;
    if (tds.at(-1)?.l === l) tds.pop(); // fecha a célula anterior da mesma linha (com ou sem </td>)
    if (!m[1]) {
      l.celulas.push('');
      tds.push({ l, i: l.celulas.length - 1 });
    }
  }
  return linhas;
}

/** Leituras de um canal: "2026-11-10 09:00" → { "flu(m)-epusp": 714.75, "flu(m)-epusp#2": 712.93, … }. */
export function lerTabelaCanal(html: string): Map<string, Record<string, number>> {
  const dados = new Map<string, Record<string, number>>();
  const ini = html.indexOf('id="tbDadosTelem"');
  const linhas = linhasHtml(ini < 0 ? html : html.slice(Math.max(0, html.lastIndexOf('<table', ini))));
  // Cabeçalho: a linha cuja 1ª célula é "Data"
  const cab = linhas.find((l) => l.celulas.length >= 2 && l.celulas[0]!.trim() === 'Data');
  if (!cab) return dados;
  const vistas = new Map<string, number>();
  const chaves = cab.celulas.map((c, i) => {
    if (!i) return '';
    const k = c.replace(/\s+/g, '').toLowerCase();
    const n = (vistas.get(k) ?? 0) + 1;
    vistas.set(k, n);
    return n > 1 ? `${k}#${n}` : k;
  });
  for (const l of linhas) {
    if (!/(^|\s)ln(\s|$)/.test(l.classe) || l.celulas.length < 2) continue;
    const quando = dataSaisp(l.celulas[0]!);
    if (!quando) continue;
    const valores: Record<string, number> = {};
    for (let i = 1; i < chaves.length && i < l.celulas.length; i++) {
      const t = l.celulas[i]!.replace(/\s+/g, ' ').trim();
      if (/^-?\d+(?:[.,]\d+)?$/.test(t)) valores[chaves[i]!] = Number(t.replace(',', '.'));
    }
    dados.set(quando, valores);
  }
  return dados;
}

// ---------------------------------------------------------------- montagem no layout da planilha

const numeroLimpo = (n: number) => String(Number(n.toFixed(6)));

function valorDaColuna(leitura: Record<string, number> | undefined, grandeza: string): number | null {
  if (!leitura) return null;
  if (grandeza !== 'vazao_bomba') return leitura[grandeza] ?? null;
  const bombeada = leitura['vaz.bombeada(m3/s)'] ?? null;
  const descarga = leitura['vaz.descarg(m3/s)'] ?? null;
  if (bombeada !== null && bombeada > 0) return -bombeada; // bombeamento: negativo, como na planilha
  return descarga ?? bombeada;
}

type Series = Map<number, Map<string, Record<string, number>>>;

/** Linhas (layout da planilha) do dia operacional que começa às 07h de `dia`, e o instante local do último dado da rede observada. */
export function linhasDoDia(series: Series, dia: string): { linhas: string[][]; ultimo: number | null } {
  const inicio = as07(dia);
  const linhas = CABECALHO.map((l) => [...l]);
  let ultimo: number | null = null;
  for (let i = 0; i <= 24; i++) {
    const t = inicio + i * HORA;
    const quando = chaveHora(t);
    const hora = new Date(t).getUTCHours();
    const linha = [hora === 0 ? '24' : String(hora)];
    const temReferencia = Object.entries(CANAIS).some(([c, p]) => p === PRODUTO_REFERENCIA && Object.keys(series.get(Number(c))?.get(quando) ?? {}).length > 0);
    if (temReferencia) {
      ultimo = t;
      for (const [col, canal, grandeza] of COLUNAS) {
        const v = valorDaColuna(series.get(canal)?.get(quando), grandeza);
        while (linha.length < col) linha.push('');
        linha[col] = v === null ? '' : numeroLimpo(v);
      }
    }
    linhas.push(linha);
  }
  return { linhas, ultimo };
}

// ---------------------------------------------------------------- download (todos os canais em paralelo)

/** Endereço da tabela de um canal entre `di` e `df` (instantes locais); `passo` em minutos ('' = todas as leituras). */
function urlCanal(canal: number, produto: number, di: number, df: number, passo = ''): string {
  const q = new URLSearchParams({
    AUTOUPDATE: '0',
    COMBOFILTROGRUPO: 'TELEM',
    OVLCODE: 'G_ESP',
    PRODUTO: String(produto),
    WHICHCHANNEL: String(canal),
    WHICHCODE: '100',
    STEP: passo,
    DI: dmyHora(di),
    DF: dmyHora(df),
  });
  return `${PROCESSO}?${q}`;
}

class ErroLogin extends ErroFonte {}

// No máximo SAISP_PARALELO consultas abertas; quem chega depois espera a vez (a vaga passa direto ao próximo).
let abertas = 0;
const fila: (() => void)[] = [];
async function naVez<T>(f: () => Promise<T>): Promise<T> {
  if (abertas < SAISP_PARALELO) abertas++;
  else await new Promise<void>((vez) => fila.push(vez));
  try {
    return await f();
  } finally {
    const proximo = fila.shift();
    if (proximo) proximo();
    else abertas--;
  }
}

/**
 * Uma consulta ao SAISP, com até 3 tentativas. O login recusado (401) também tenta de
 * novo, depois de uma pausa: desde 19/12/2026 o SAISP recusa, de vez em quando, o mesmo
 * login que aceitou segundos antes (responde 401 depois de ~30 s); só a recusa nas 3
 * tentativas chega como ErroLogin.
 */
async function baixarTentando(url: string): Promise<string> {
  let erro: unknown;
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      return await naVez(() => baixar(url));
    } catch (e) {
      erro = e;
      if (e instanceof ErroLogin && tentativa < 3) await new Promise((ok) => setTimeout(ok, 1_500 * tentativa));
    }
  }
  throw erro;
}

async function baixar(url: string): Promise<string> {
  const inicio = performance.now();
  const auth = `Basic ${Buffer.from(`${process.env.SAISP_USUARIO?.trim()}:${process.env.SAISP_SENHA?.trim()}`).toString('base64')}`;
  let r: Response;
  try {
    r = await fetch(url, {
      headers: { Authorization: auth, 'User-Agent': NAVEGADOR, Accept: 'text/html', 'Accept-Language': 'pt-BR,pt;q=0.9', Referer: 'https://www.saisp.br/app/index.html' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (e) {
    void registrarChamada({ url, inicio, falha: classificarErro(e, viaProxy(url)), erro: e });
    throw new ErroFonte((e as Error).name === 'TimeoutError' ? 'tempo esgotado' : 'falha de conexão');
  }
  void registrarChamada({ url, inicio, status: r.status, falha: r.ok ? null : classificarStatus(r.status) });
  if (r.status === 401) throw new ErroLogin('O SAISP recusou o login (usuário ou senha inválidos).', 401);
  if (!r.ok) {
    await r.body?.cancel();
    throw new ErroFonte(`HTTP ${r.status}`, r.status);
  }
  // Erro no meio da transferência lança aqui: o HTML cortado perderia as horas mais antigas sem aviso.
  const texto = await r.text();
  if (/acesso negado/i.test(texto)) throw new ErroLogin('O SAISP recusou o login (usuário ou senha inválidos).');
  return texto;
}

type Serie = Map<string, Record<string, number>>;
type Lido = { serie: Serie; falhas: number };

/** Horas cheias ("…:00") da série entre `de` e `ate` (instantes locais, inclusive). */
function horasCheias(serie: Serie, de: number, ate: number): number {
  const [a, b] = [chaveHora(de), chaveHora(ate)];
  return [...serie.keys()].filter((k) => k.endsWith(':00') && k >= a && k <= b).length;
}

/** Última hora cheia já passada com 20 min de folga (a leitura das telemétricas leva um tempo até chegar ao SAISP). */
function limiteTelemetria(agora: number): number {
  const folga = local(agora) - 20 * 60_000;
  return folga - (folga % HORA);
}

/** Um canal entre `de` e `ate` (instantes locais) numa consulta só; lança se o SAISP não responder. */
async function lerCanalInteiro(canal: number, de: number, ate: number, agora: number): Promise<Serie> {
  const produto = CANAIS[canal]!;
  // Rede observada (produto 70, já horária): janela mais larga que o período, porque ela
  // devolve o período deslocado em 3 h. As horas mostradas batem com a planilha da EMAE;
  // filtra-se depois pela hora.
  if (produto === PRODUTO_REFERENCIA) return lerTabelaCanal(await baixarTentando(urlCanal(canal, produto, de - 4 * HORA, ate + HORA)));
  // Redes telemétricas (leitura a cada 10 min): só a leitura horária (STEP=60). O passo conta
  // a partir do fim do período quando há leitura nele, por isso o fim é uma hora cheia já
  // passada; se a leitura dela ainda não chegou, o passo sai desalinhado e o canal é lido de
  // novo sem passo.
  const serie = lerTabelaCanal(await baixarTentando(urlCanal(canal, produto, de - HORA, Math.min(ate, limiteTelemetria(agora)), '60')));
  if (!serie.size || [...serie.keys()].some((k) => k.endsWith(':00'))) return serie;
  return lerTabelaCanal(await baixarTentando(urlCanal(canal, produto, de - HORA, ate + HORA)));
}

/** Um canal em blocos de 6 h a partir de `de` (para quando o SAISP corta a resposta). Bloco sem resposta conta como falha. */
async function lerCanalEmBlocos(canal: number, de: number, ate: number, agora: number): Promise<Lido> {
  const produto = CANAIS[canal]!;
  const limite = limiteTelemetria(agora);
  const blocos: Promise<Serie>[] = [];
  for (let ini = de; ini <= ate; ini += SAISP_MAX_LINHAS * HORA) {
    const fim = ini + (SAISP_MAX_LINHAS - 1) * HORA;
    if (produto === PRODUTO_REFERENCIA) {
      blocos.push(baixarTentando(urlCanal(canal, produto, ini - DESLOCAMENTO_OBSERVADA, fim - DESLOCAMENTO_OBSERVADA)).then(lerTabelaCanal));
      continue;
    }
    if (Math.min(fim, limite) < ini) break;
    blocos.push(
      (async () => {
        // Sem passo, as leituras de 10 min também seriam cortadas: o passo desalinhado (faltou a
        // leitura do fim do bloco) é pedido de novo terminando uma hora antes.
        for (let df = Math.min(fim, limite); df >= ini; df -= HORA) {
          const s = lerTabelaCanal(await baixarTentando(urlCanal(canal, produto, ini, df, '60')));
          if (!s.size || horasCheias(s, ini, fim) > 0) return s;
        }
        return new Map();
      })(),
    );
  }
  const lidos = await Promise.allSettled(blocos);
  const serie: Serie = new Map();
  let falhas = 0;
  for (const r of lidos) {
    // bloco recusado (mesmo depois das tentativas) fica sem leitura, como um bloco sem resposta
    if (r.status === 'rejected') falhas++;
    else for (const [k, v] of r.value) serie.set(k, v);
  }
  return { serie, falhas };
}

/** Um canal entre `de` e `ate`: numa consulta; resposta cortada (até 6 leituras num período maior), em blocos de 6 h. */
async function lerCanal(canal: number, de: number, ate: number, agora: number): Promise<Lido> {
  const serie = await lerCanalInteiro(canal, de, ate, agora);
  const horaAtual = local(agora) - (local(agora) % HORA);
  const esperadas = Math.floor((Math.min(ate, horaAtual) - de) / HORA) + 1;
  if (serie.size === 0 || serie.size > SAISP_MAX_LINHAS || esperadas <= SAISP_MAX_LINHAS) return { serie, falhas: 0 };
  const blocos = await lerCanalEmBlocos(canal, de, Math.min(ate, horaAtual), agora);
  return blocos.serie.size >= serie.size ? blocos : { serie, falhas: blocos.falhas };
}

/** Séries de todos os canais entre `de` e `ate` (instantes locais) e quantas consultas ficaram sem resposta. */
async function baixarSeries(de: number, ate: number, agora: number): Promise<{ series: Series; falhas: number }> {
  const canais = Object.keys(CANAIS).map(Number);
  const lidos = await Promise.allSettled(canais.map((c) => lerCanal(c, de, ate, agora)));
  const series: Series = new Map();
  const erros: string[] = [];
  let falhas = 0;
  let recusados = 0;
  lidos.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      series.set(canais[i]!, r.value.serie);
      falhas += r.value.falhas;
      return;
    }
    // login recusado num canal só (SAISP instável): o canal fica sem dado e os outros entram
    if (r.reason instanceof ErroLogin) recusados++;
    erros.push(`${canais[i]} (${(r.reason as Error).message})`);
    falhas++;
  });
  // todos recusados: aí sim o login (usuário ou senha)
  if (recusados === canais.length) throw (lidos[0] as PromiseRejectedResult).reason;
  if (erros.length === canais.length) throw new ErroFonte(`Não foi possível acessar o SAISP: ${erros.join('; ')}`);
  return { series, falhas };
}

type DiaMontado = Pick<PlanilhaEmae, 'aba' | 'salva_em' | 'linhas' | 'linhas_anterior' | 'linhas_anterior2' | 'aviso'>;

/**
 * O dia pedido, o anterior (base da variação de 24 h: a mesma hora um dia antes) e as
 * 01h–07h de dois dias antes numa só leva de consultas, das 01h do dia anterior às 07h
 * do seguinte. `podeVoltar`: sem nenhuma hora lançada, usa o dia anterior.
 */
async function montar(dia: string, podeVoltar: boolean, agora: number): Promise<DiaMontado> {
  const doDia = async (d: string) => {
    const inicio = as07(d);
    const { series, falhas } = await baixarSeries(inicio - 30 * HORA, inicio + 24 * HORA, agora);
    const [anterior, anterior2] = [-1, -2].map((n) => linhasDoDia(series, somarDias(d, n)).linhas);
    return { dia: d, falhas, ...linhasDoDia(series, d), anterior: anterior!, anterior2: anterior2! };
  };
  let r = await doDia(dia);
  if (r.ultimo === null && podeVoltar) r = await doDia(somarDias(dia, -1));
  return {
    aba: dmy(r.dia),
    salva_em: r.ultimo === null ? null : dmyHora(r.ultimo),
    linhas: r.linhas,
    linhas_anterior: r.anterior,
    linhas_anterior2: r.anterior2,
    ...(r.falhas ? { aviso: `${r.falhas} consulta(s) ao SAISP sem resposta: alguns valores podem estar faltando.` } : {}),
  };
}

/**
 * Dados da EMAE do dia operacional `aba` (dd/mm/aaaa, até 31 dias atrás) ou, sem
 * ele, do dia atual (antes de a EMAE lançar a 1ª hora de hoje, o anterior).
 * Guardados 2 min (dia em andamento) ou 6 h (dia encerrado).
 */
export async function emaeSaisp(aba = '', agora = Date.now()): Promise<PlanilhaEmae | FalhaEmae> {
  const falha = (status: number, erro: string, detalhe = ''): FalhaEmae => ({ ok: false, erro, detalhe, status });
  if (!saispConfigurado()) return falha(503, 'Login do SAISP não configurado.', 'Defina SAISP_USUARIO e SAISP_SENHA no ambiente do servidor.');
  const diaAtual = diaOperacional(agora);
  const abas = Array.from({ length: DIAS_NA_LISTA }, (_, i) => dmy(somarDias(diaAtual, -i)));

  const pedida = aba.trim();
  let dia = diaAtual;
  if (pedida) {
    const ymd = ymdDe(pedida);
    if (!ymd) return falha(400, 'Dia inválido: use dd/mm/aaaa.');
    if (ymd > diaAtual || ymd < somarDias(diaAtual, -DIAS_MAXIMO)) return falha(400, `Dia fora do período disponível (últimos ${DIAS_MAXIMO} dias).`);
    dia = ymd;
  }
  const fechado = pedida !== '' && dia < somarDias(diaAtual, -1);
  // "v2": as respostas guardadas antes de 01/12/2026 não têm linhas_anterior2 (o sumário as lê)
  const chave = `v2:${pedida ? dia : `atual:${diaAtual}`}`;
  const buscar = () => montar(dia, !pedida, agora);
  const opcoes = { esperaFalhaSeg: 60, validadeMaxSeg: fechado ? undefined : 6 * 3600 };
  let l = await lembrar('emae_saisp', chave, fechado ? TTL_FECHADO : TTL_ABERTO, buscar, opcoes);
  // Com consultas sem resposta (aviso), o dia encerrado não fica guardado por 6 h: passados
  // 2 min, tenta de novo (prazo 0 = vencido); se o SAISP falhar, fica o que já havia.
  if (l?.valor.aviso && !l.desatualizado && Date.now() - l.obtidoEm.getTime() > TTL_ABERTO * 1000) {
    l = (await lembrar('emae_saisp', chave, 0, buscar, opcoes)) ?? l;
  }
  if (!l) return falha(502, ultimoErro('emae_saisp', chave) ?? 'Não foi possível acessar o SAISP.');
  return { ok: true, origem: 'saisp', ...l.valor, abas, desatualizado: l.desatualizado };
}

// ---------------------------------------------------------------- leitura das linhas (para quem usa no servidor)

/** Número de uma célula da planilha, ou null. */
export const numeroPlanilha = (t: string | undefined) => {
  const s = String(t ?? '')
    .trim()
    .replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};

/**
 * As 25 linhas horárias do dia operacional, na ordem da planilha (posição 0 = 07h,
 * 1 = 08h, …, 17 = 24h, 18 = 01h, …, 24 = 07h do dia seguinte), sem o cabeçalho e
 * com as horas ainda em branco, para a posição de cada hora não mudar.
 */
export const slotsHorarios = (linhas: string[][]) => linhas.slice(2).filter((l) => /^\d{1,2}$/.test(String(l[0] ?? '').trim())).slice(0, 25);

/** Hora já lançada: ao menos um valor numérico na linha. */
export const linhaPreenchida = (l: string[] | undefined) => !!l && l.slice(1, 30).some((c) => numeroPlanilha(c) !== null);

/** Dia operacional "dd/mm/aaaa" + posição (0 = 07h) → instante (ms, UTC). */
export function instanteDaPosicao(aba: string, posicao: number): number {
  const ymd = ymdDe(aba);
  return ymd ? as07(ymd) - FUSO + posicao * HORA : Number.NaN;
}
