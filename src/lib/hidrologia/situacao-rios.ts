import { lembrar } from '../integracoes/cache';
import { buscarSibh, chuvaAcumuladaPostos, type Cotas } from '../integracoes/sibh-medicoes';
import type { LinhaMes } from '../climatologia/chuva-mes';
import { GRAVES, juntar, montarZap, ORDEM, SITUACOES, type PartesZap, type Situacao } from './mensagem-zap';

export { SITUACOES, type PartesZap, type Situacao };

/**
 * Situação dos rios, córregos e piscinões (fluviômetros do SIBH) para as
 * demandas da Defesa Civil — por UGRHI, com o texto pronto para responder.
 * Porte de acesso/services/SituacaoRios.php.
 *
 * Duas consultas "em massa" ao SIBH: o cadastro dos postos e a última leitura de
 * cada fluviômetro com cota, com as cotas (measurements/now_flu, a mesma do Chuva
 * Agora do SIBH — os números batem com os dele). Só para os postos que passaram de
 * alguma cota, as leituras minuto a minuto das últimas 6 h (tendência). Tudo no
 * cache das integrações — nada no banco.
 */

const SERVICO = 'defesa_civil';
/** Falha (ou cópia antiga) da consulta das leituras: a página inicial avisa com a hora do dado. */
export const FALHA_LEITURAS = 'leituras mais recentes';
export const CACHE_SEGUNDOS = 180;

export const UGRHIS: Record<number, string> = {
  1: 'Mantiqueira', 2: 'Paraíba do Sul', 3: 'Litoral Norte', 4: 'Pardo',
  5: 'Piracicaba, Capivari e Jundiaí', 6: 'Alto Tietê', 7: 'Baixada Santista',
  8: 'Sapucaí-Mirim/Grande', 9: 'Mogi-Guaçu', 10: 'Sorocaba e Médio Tietê',
  11: 'Ribeira de Iguape e Litoral Sul', 12: 'Baixo Pardo/Grande', 13: 'Tietê-Jacaré',
  14: 'Alto Paranapanema', 15: 'Turvo/Grande', 16: 'Tietê-Batalha',
  17: 'Médio Paranapanema', 18: 'São José dos Dourados', 19: 'Baixo Tietê',
  20: 'Aguapeí', 21: 'Peixe', 22: 'Pontal do Paranapanema',
};

/** Filtro 'Tipo de ponto' da página da Defesa Civil (valor na URL → rótulo). */
export const TIPOS_PONTO = { '': 'Rios, córregos e piscinões', rios: 'Somente rios e córregos', piscinoes: 'Somente piscinões' } as const;
export type TipoPonto = keyof typeof TIPOS_PONTO;
/** Título das mensagens conforme o tipo de ponto. */
export const TITULO_TIPO: Record<TipoPonto, string> = { '': 'RIOS, CÓRREGOS E PISCINÕES', rios: 'RIOS E CÓRREGOS', piscinoes: 'PISCINÕES' };

export function filtrarTipo(postos: Posto[], tipo: TipoPonto): Posto[] {
  return tipo === '' ? postos : postos.filter((p) => p.piscinao === (tipo === 'piscinoes'));
}

/** Variação em 1 h (m) a partir da qual o nível é considerado subindo/descendo. */
const LIMIAR_TENDENCIA = 0.01;
/** A leitura de "1 h antes" é a mais recente com pelo menos este intervalo (s) da atual. */
export const INTERVALO_VARIACAO_SEG = 3000;

export type Tendencia = 'elevacao' | 'reducao' | 'estavel';
/** Tendência do nível pela variação em ~1 h (m): a regra do Chuva Agora e dos avisos da Defesa Civil. */
export const tendenciaDe = (variacao1h: number): Tendencia =>
  variacao1h > LIMIAR_TENDENCIA ? 'elevacao' : variacao1h < -LIMIAR_TENDENCIA ? 'reducao' : 'estavel';
export type Posto = {
  id: string;
  prefixo: string;
  nome: string;
  cidade: string;
  ugrhi: number;
  piscinao: boolean;
  cotas: Cotas;
  nivel: number;
  /** Instante da última leitura (segundos, como no PHP); o nível é o dessa leitura. */
  hora: number | null;
  /** Instante (s) da medição que deu a situação (= hora). Usado nas notificações de mudança de estado. */
  medido_em?: number | null;
  tendencia: Tendencia | null;
  variacao_1h: number | null;
  situacao: Situacao;
  cota_ref: number | null;
  acima: number | null;
};
export type SituacaoGeral = { gerado_em: number; postos: Posto[]; falhas: string[] };

const arred = (v: number, casas = 3) => Math.round(v * 10 ** casas) / 10 ** casas;
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
type Linha = Record<string, unknown>;
/** Data do SIBH em ISO ("2026-12-10T14:30:00.000Z") → instante (s); null se não for data. */
const instanteSibh = (v: unknown): number | null => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
};

/** Do cache; se a fonte falhou, usa a última cópia boa e anota a falha. */
async function cacheOu<T>(chave: string, ttl: number, buscar: () => Promise<T | null>, falhas: string[], vazio: T): Promise<T> {
  const l = await lembrar(SERVICO, chave, ttl, buscar, { validadeMaxSeg: 30 * 86_400 });
  if (!l || l.desatualizado) falhas.push(chave);
  return l?.valor ?? vazio;
}

// ------------------------------------------------------------------ SIBH

type Estacao = { prefixo: string; nome: string; cidade: string; ugrhi: number };

async function estacoes(): Promise<Record<string, Estacao> | null> {
  const r = await buscarSibh('stations?station_type_id=1');
  if (!Array.isArray(r) || (r[0] as Linha | undefined)?.id === undefined) return null;
  return Object.fromEntries(
    (r as Linha[]).map((e) => [String(e.id), { prefixo: String(e.prefix), nome: String(e.name), cidade: String(e.city_name ?? ''), ugrhi: Number(e.ugrhi_cod ?? 0) || 0 }]),
  );
}

/** Cota do now_flu (cm, texto; "" = sem cota) → m. */
const cotaM = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : arred(n / 100);
};

/** Situação, cota ultrapassada (m) e quanto acima dela (m). */
export function classificar(nivel: number, c: Cotas): { situacao: Situacao; cota_ref: number | null; acima: number | null } {
  for (const k of GRAVES) {
    const cota = c[k];
    if (cota !== null && nivel >= cota) return { situacao: k, cota_ref: cota, acima: arred(nivel - cota) };
  }
  return { situacao: 'normal', cota_ref: null, acima: null };
}

/**
 * Última leitura de cada fluviômetro com cota — a mesma consulta do Chuva Agora
 * do SIBH (measurements/now_flu), com as cotas na própria resposta. O SIBH traz
 * ali a leitura mais recente das últimas ~6 h: muitas estações transmitem em
 * pacotes, com 1 a 3 h de atraso, e a janela da "última hora" as deixava de fora.
 */
const NOW_FLU = 'measurements/now_flu?references[]=extravasation&references[]=emergency&references[]=alert&references[]=attention&with_one_ref=true';
/** Janela das leituras minuto a minuto da tendência: cobre o atraso da transmissão e mais 1 h. */
const JANELA_TENDENCIA_MS = 6 * 3_600_000;

async function montar(): Promise<SituacaoGeral> {
  const falhas: string[] = [];
  const [est, agora] = await Promise.all([
    cacheOu('estacoes', 86_400, estacoes, falhas, {} as Record<string, Estacao>),
    buscarSibh(NOW_FLU) as Promise<{ measurements?: Linha[] }>,
  ]);
  if (!Array.isArray(agora.measurements)) throw new Error(FALHA_LEITURAS);

  const postos = new Map<string, Posto>();
  for (const m of agora.measurements) {
    const id = String(m.station_prefix_id ?? m.id);
    const valor = num(m.value);
    const t = instanteSibh(m.date_hour);
    const cotas: Cotas = { atencao: cotaM(m.attention), alerta: cotaM(m.alert), emergencia: cotaM(m.emergency), extravasamento: cotaM(m.extravasation) };
    if (valor === null || t === null || Object.values(cotas).every((v) => v === null)) continue;
    const e = est[id];
    const nome = e?.nome ?? String(m.station_name ?? '').trim();
    postos.set(id, {
      id,
      prefixo: e?.prefixo ?? String(m.prefix ?? ''),
      nome,
      cidade: e?.cidade ?? String(m.city ?? ''),
      ugrhi: e?.ugrhi ?? 0, // ugrhi_id do now_flu é o id interno, não o número da UGRHI
      piscinao: /pisc|reservat[oó]rio|\bRD\b/iu.test(nome),
      cotas,
      nivel: arred(valor / 100), // última leitura (cm → m)
      hora: t,
      medido_em: t,
      tendencia: null, variacao_1h: null,
      situacao: 'normal', cota_ref: null, acima: null,
    });
  }

  // Tendência (variação em ~1 h), só para quem passou de alguma cota: leituras minuto a minuto.
  const suspeitos = [...postos.values()].filter((p) => classificar(p.nivel, p.cotas).situacao !== 'normal').map((p) => p.id);
  if (suspeitos.length) {
    const z = (ms: number) => new Date(ms).toISOString().slice(0, 19) + 'Z';
    const fim = Date.now();
    const lotes: string[][] = [];
    for (let i = 0; i < suspeitos.length; i += 10) lotes.push(suspeitos.slice(i, i + 10));
    const leituras = new Map<string, [t: number, nivel: number][]>();
    await Promise.all(
      lotes.map(async (lote) => {
        try {
          const r = (await buscarSibh(
            `measurements?${lote.map((i) => `station_prefix_ids[]=${Number(i)}`).join('&')}&start_date=${z(fim - JANELA_TENDENCIA_MS)}&end_date=${z(fim)}&group_type=minute`,
          )) as { measurements?: Linha[] };
          if (!Array.isArray(r.measurements)) throw new Error();
          for (const m of r.measurements) {
            const v = num(m.value);
            if (v === null) continue;
            const id = String(m.station_prefix_id);
            const t = Date.parse(`${String(m.date).replace(/\//g, '-').replace(' ', 'T')}:00Z`) / 1000;
            leituras.set(id, [...(leituras.get(id) ?? []), [t, v / 100]]);
          }
        } catch {
          falhas.push('leituras detalhadas');
        }
      }),
    );
    for (const [id, lista] of leituras) {
      const p = postos.get(id);
      if (!p) continue;
      lista.sort((a, b) => b[0] - a[0]); // mais recente primeiro
      const [t, nivel] = lista[0]!;
      if (t > (p.hora ?? 0)) {
        // leitura mais nova que a do now_flu: fica a mais recente
        p.nivel = arred(nivel);
        p.hora = t;
        p.medido_em = t;
      }
      const ref = p.hora!;
      const antes = lista.find(([t2]) => ref - t2 >= INTERVALO_VARIACAO_SEG)?.[1]; // leitura mais próxima de 1 h antes
      if (antes !== undefined) {
        const d = p.nivel - antes;
        p.variacao_1h = arred(d);
        p.tendencia = tendenciaDe(d);
      }
    }
  }

  const lista = [...postos.values()].map((p) => ({ ...p, ...classificar(p.nivel, p.cotas) }));
  lista.sort((a, b) => ORDEM.indexOf(a.situacao) - ORDEM.indexOf(b.situacao) || (b.acima ?? -99) - (a.acima ?? -99));
  return { gerado_em: Math.floor(Date.now() / 1000), postos: lista, falhas: [...new Set(falhas)] };
}

/**
 * Situação de todos os postos. `renovar`: vai ao SIBH se a cópia tiver mais de 1 minuto.
 * `esperaMaxSeg`: na página inicial, quanto esperar o SIBH quando já há uma cópia guardada
 * (passado esse tempo, mostra a cópia e a consulta segue em segundo plano).
 */
export async function situacaoRios(renovar = false, esperaMaxSeg?: number): Promise<SituacaoGeral> {
  const l = await lembrar(SERVICO, 'situacao', renovar ? 60 : CACHE_SEGUNDOS, montar, { esperaFalhaSeg: 30, esperaMaxSeg });
  if (!l) return { gerado_em: Math.floor(Date.now() / 1000), postos: [], falhas: [FALHA_LEITURAS] };
  return l.desatualizado ? { ...l.valor, falhas: [...new Set([...l.valor.falhas, FALHA_LEITURAS])] } : l.valor;
}

// ------------------------------------------------------------------ textos

/** 1234.5 → "1.234,500" (— quando vazio). */
export function m(v: number | null, casas: number): string {
  return v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Instante (s) → "07h05", horário de São Paulo. */
export function hora(t: number): string {
  return fmtHora.format(new Date(t * 1000)).replace(':', 'h');
}

/** "Piracaia (Cachoeira Montante)" → "Piracaia – Cachoeira Montante". */
export function nomeTexto(p: { nome: string }): string {
  const n = p.nome.replace(/\s+/g, ' ').trim();
  const r = /^(.*?)\s*\((.+)\)$/u.exec(n);
  return r ? `${r[1]!.trim()} – ${r[2]!.trim()}` : n;
}

const EXTENSO: Record<number, string> = { 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove', 10: 'dez' };

function fraseTendencia(t: Tendencia | null, tambem: boolean): string {
  const tb = tambem ? 'também ' : '';
  if (t === 'elevacao') return `${tb}apresenta tendência de elevação`;
  if (t === 'reducao') return `${tb}apresenta tendência de redução`;
  if (t === 'estavel') return `${tb}permanece estável`;
  return 'não tem tendência definida (poucas leituras recentes)';
}

function porSituacao(postos: Posto[]): Record<Situacao, Posto[]> {
  const por = Object.fromEntries(ORDEM.map((k) => [k, [] as Posto[]])) as Record<Situacao, Posto[]>;
  for (const p of postos) por[p.situacao].push(p);
  return por;
}

/**
 * Texto para a Defesa Civil a partir dos postos de UMA UGRHI (mesmo formato das respostas enviadas).
 * `destaque`: como marcar a situação em que os pontos se encontram ("em emergência",
 * "condição normal"); sem ele, o texto sai sem marcação.
 */
export function texto(postos: Posto[], destaque: (t: string) => string = (t) => t): string {
  if (!postos.length) return 'Não há pontos monitorados com leitura recente nesta UGRHI.';
  const por = porSituacao(postos);
  const normal = destaque('condição normal');
  if (por.normal.length === postos.length) {
    return postos.length === 1
      ? `O único ponto monitorado permanece em ${normal}.`
      : `Entre os ${postos.length} pontos monitorados, todos permanecem em ${normal}.`;
  }
  const partes: string[] = [];
  for (const k of GRAVES) {
    const n = por[k].length;
    if (n) partes.push(`${n} ${partes.length ? '' : n === 1 ? 'encontra-se ' : 'encontram-se '}${destaque(`em ${SITUACOES[k].toLocaleLowerCase('pt-BR')}`)}`);
  }
  const demais = por.normal.length === 0 ? '' : por.normal.length === 1 ? ` O outro ponto permanece em ${normal}.` : ` Os demais pontos permanecem em ${normal}.`;
  const par = [`Entre os pontos monitorados, ${juntar(partes)}.${demais}`];
  for (const k of GRAVES) {
    const lista = por[k];
    if (!lista.length) continue;
    const rot = SITUACOES[k].toLocaleLowerCase('pt-BR');
    const nomes = juntar(lista.map((p) => `${nomeTexto(p)} (${p.prefixo})`));
    const em = destaque(`em ${rot}`);
    par.push(lista.length === 1 ? `O ponto ${em} é ${nomes}.` : `Os ${EXTENSO[lista.length] ?? lista.length} pontos ${em} são ${nomes}.`);
    if (k === 'atencao') continue; // atenção: só a lista
    let anterior: Tendencia | null = null;
    for (const p of lista) {
      par.push(
        `Em ${nomeTexto(p)}, o nível ${fraseTendencia(p.tendencia, p.tendencia !== null && p.tendencia === anterior)}` +
          `, registrando ${m(p.nivel, 3)} m${p.hora ? ` às ${hora(p.hora)}` : ''}` +
          `, valor ${m(p.acima, 3)} m acima da cota de ${rot} de ${m(p.cota_ref, 2)} m.`,
      );
      anterior = p.tendencia;
    }
  }
  return par.join('\n\n');
}

const SETAS_ZAP: Record<Tendencia, string> = { elevacao: '⬆️ subindo', reducao: '⬇️ descendo', estavel: '➡️ estável' };

/** Linhas de um ponto fora do normal na mensagem de WhatsApp: nome, nível e quanto passou da cota. */
function linhasPonto(p: Posto): string[] {
  return [
    `▪️ *${nomeTexto(p)}* (${p.prefixo})`,
    `     📏 ${m(p.nivel, 2)} m${p.hora ? ` às ${hora(p.hora)}` : ''}${p.tendencia ? `  ${SETAS_ZAP[p.tendencia]}` : ''}`,
    `     ⚠️ ${m(p.acima, 2)} m acima da cota de ${SITUACOES[p.situacao].toLocaleLowerCase('pt-BR')} (${m(p.cota_ref, 2)} m)`,
  ];
}

/** Ícone de cada situação (mensagem de WhatsApp). */
export const EMOJIS: Record<Situacao, string> = { extravasamento: '🔴', emergencia: '🟣', alerta: '🟠', atencao: '🟡', normal: '🟢' };

const fmtDia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Primeira linha das mensagens de WhatsApp, antes do título. */
export const CABECALHO_ZAP = '*SP-Águas* planilha atualizada';

const FONTE_ZAP = '_Fonte: SIBH — SP Águas · Sala de Situação Alfredo Pisani_';
const contagemPor = (por: Record<Situacao, Posto[]>) => Object.fromEntries(ORDEM.map((k) => [k, por[k].length])) as Record<Situacao, number>;
const tituloBloco = (k: Situacao) => `${EMOJIS[k]} *${k === 'normal' ? 'CONDIÇÃO NORMAL' : SITUACOES[k].toLocaleUpperCase('pt-BR')}*`;
/** Linha de um ponto em condição normal: só o nome e o nível. */
const linhaNormal = (p: Posto) => `▪️ ${nomeTexto(p)} (${p.prefixo}) — ${m(p.nivel, 2)} m`;

/** Linhas do resumo: quantos pontos em cada situação. */
function linhasResumo(por: Record<Situacao, Posto[]>): string[] {
  return ORDEM.filter((k) => por[k].length).map(
    (k) => `${EMOJIS[k]} ${por[k].length}${k === 'normal' ? ' em condição normal' : ` em ${SITUACOES[k].toLocaleLowerCase('pt-BR')}`}`,
  );
}

/**
 * Mesma informação do texto(), formatada para WhatsApp: ícones, *negrito* e
 * _itálico_, um bloco por situação e uma linha por ponto. Em partes: a tela
 * monta a mensagem só com as situações escolhidas (mensagem-zap.ts). O bloco
 * "condição normal" (nome e nível de cada ponto) só entra se for escolhido.
 */
export function partesWhatsapp(postos: Posto[], titulo: string, geradoEm: number, blocoChuva = '', tipo: TipoPonto = 'rios'): PartesZap {
  const por = porSituacao(postos);
  const inicio = [CABECALHO_ZAP, `🌊 *SITUAÇÃO DOS ${TITULO_TIPO[tipo]}*`, `📍 *${titulo}*`, `🗓️ ${fmtDia.format(new Date(geradoEm * 1000))}  🕒 ${hora(geradoEm)}`, ''];
  if (!postos.length) inicio.push('ℹ️ Sem pontos monitorados com leitura recente.');
  else inicio.push(`📊 *Resumo* (${postos.length} ${postos.length === 1 ? 'ponto monitorado' : 'pontos monitorados'})`, ...linhasResumo(por));
  const blocos: PartesZap['blocos'] = {};
  for (const k of GRAVES) if (por[k].length) blocos[k] = [tituloBloco(k), ...por[k].flatMap(linhasPonto)];
  if (por.normal.length) blocos.normal = [tituloBloco('normal'), ...por.normal.map(linhaNormal)];
  return { inicio, blocos, contagem: contagemPor(por), fim: [...(blocoChuva ? [blocoChuva] : []), FONTE_ZAP] };
}

/** Mensagem de WhatsApp de uma UGRHI com os pontos fora do normal (todas as situações de alerta). */
export function textoWhatsapp(postos: Posto[], titulo: string, geradoEm: number, blocoChuva = '', tipo: TipoPonto = 'rios'): string {
  return montarZap(partesWhatsapp(postos, titulo, geradoEm, blocoChuva, tipo), GRAVES);
}

const nomeUgrhiZap = (u: number) => (UGRHIS[u] ? `UGRHI ${u} — ${UGRHIS[u]}` : 'Sem UGRHI');

/**
 * Mensagem única do estado: os pontos de todas as UGRHIs, um bloco por
 * situação e, dentro dele, agrupados por UGRHI (o bloco "condição normal" só
 * entra se for escolhido). Com `todas`, o título diz "todas as UGRHIs" e a
 * mensagem traz no fim a situação de cada uma das 22 UGRHIs, inclusive as sem
 * ponto monitorado.
 */
export function partesWhatsappEstado(postos: Posto[], geradoEm: number, tipo: TipoPonto, todas: boolean): PartesZap {
  const por = porSituacao(postos);
  const fora = postos.length - por.normal.length;
  const nUgrhisFora = new Set(postos.filter((p) => p.situacao !== 'normal').map((p) => p.ugrhi)).size;
  const inicio = [
    CABECALHO_ZAP,
    `🌊 *SITUAÇÃO DOS ${TITULO_TIPO[tipo]}*`,
    `📍 *Estado de São Paulo — ${todas ? 'todas as UGRHIs' : 'pontos fora do normal'}*`,
    `🗓️ ${fmtDia.format(new Date(geradoEm * 1000))}  🕒 ${hora(geradoEm)}`,
    '',
  ];
  if (!postos.length) {
    inicio.push('ℹ️ Sem pontos monitorados com leitura recente.');
  } else {
    inicio.push(
      `📊 *Resumo* (${fora} ${fora === 1 ? 'ponto fora do normal' : 'pontos fora do normal'}${fora ? ` em ${nUgrhisFora} ${nUgrhisFora === 1 ? 'UGRHI' : 'UGRHIs'}` : ''}; ${postos.length} monitorados)`,
      ...linhasResumo(por),
    );
  }
  // a lista já vem por gravidade; dentro de cada situação, por UGRHI
  const porUgrhi = (lista: Posto[], linhas: (p: Posto) => string[]) => {
    const g = new Map<number, Posto[]>();
    for (const p of [...lista].sort((a, b) => a.ugrhi - b.ugrhi)) g.set(p.ugrhi, [...(g.get(p.ugrhi) ?? []), p]);
    return [...g].flatMap(([u, l]) => [`📍 _${nomeUgrhiZap(u)}_`, ...l.flatMap(linhas)]);
  };
  const blocos: PartesZap['blocos'] = {};
  for (const k of GRAVES) if (por[k].length) blocos[k] = [tituloBloco(k), ...porUgrhi(por[k], linhasPonto)];
  if (por.normal.length) blocos.normal = [tituloBloco('normal'), ...porUgrhi(por.normal, (p) => [linhaNormal(p)])];

  const fim: string[] = [];
  if (todas) {
    // situação de cada UGRHI do estado, inclusive as sem ponto monitorado
    const l = ['📋 *SITUAÇÃO POR UGRHI*'];
    for (const u of Object.keys(UGRHIS).map(Number)) {
      const lista = postos.filter((p) => p.ugrhi === u);
      if (!lista.length) {
        l.push(`⚪ ${nomeUgrhiZap(u)}: sem ponto monitorado`);
        continue;
      }
      const pu = porSituacao(lista);
      const partes = ORDEM.filter((k) => pu[k].length).map((k) => `${pu[k].length} ${k === 'normal' ? 'normal' : SITUACOES[k].toLocaleLowerCase('pt-BR')}`);
      l.push(`${EMOJIS[ORDEM.find((k) => pu[k].length)!]} ${nomeUgrhiZap(u)}: ${partes.join(', ')}`);
    }
    fim.push(l.join('\n'));
  }
  fim.push(FONTE_ZAP);
  return { inicio, blocos, contagem: contagemPor(por), fim };
}

/** Mensagem do estado: com `todas`, também os pontos em condição normal. */
export function textoWhatsappEstado(postos: Posto[], geradoEm: number, tipo: TipoPonto, todas: boolean): string {
  return montarZap(partesWhatsappEstado(postos, geradoEm, tipo, todas), todas ? ORDEM : GRAVES);
}

// ------------------------------------------------------------------ mapa

/** Chuva acumulada mostrada no mapa: só postos acima deste valor (mm). */
export const LIMITE_CHUVA_MM = 10;
/** Períodos de chuva acumulada que o usuário pode escolher (horas → rótulo). */
export const HORAS_CHUVA: Record<number, string> = { 1: '1 hora', 2: '2 horas', 3: '3 horas', 6: '6 horas', 12: '12 horas', 24: '24 horas', 48: '48 horas', 72: '72 horas' };

type EstacaoMapa = { p: string; n: string; c: string; u: number; lat: number; lng: number; tx: boolean };
export type PontoEstacao = { t: 'flu' | 'plu'; id: string; p: string; n: string; c: string; lat: number; lng: number };
export type PontoChuva = { id: string; p: string; n: string; c: string; lat: number; lng: number; v: number };

/** Estações de um tipo do SIBH (1 = fluviométrica, 2 = pluviométrica) com coordenadas. */
async function estacoesMapa(tipo: 1 | 2): Promise<Record<string, EstacaoMapa> | null> {
  const r = await buscarSibh(`stations?station_type_id=${tipo}`);
  if (!Array.isArray(r) || (r[0] as Linha | undefined)?.id === undefined) return null;
  const saida: Record<string, EstacaoMapa> = {};
  for (const e of r as Linha[]) {
    const lat = num(e.latitude);
    const lng = num(e.longitude);
    if (lat === null || lng === null) continue;
    saida[String(e.id)] = {
      p: String(e.prefix), n: String(e.name).trim(), c: String(e.city_name ?? ''), u: Number(e.ugrhi_cod ?? 0) || 0,
      lat: arred(lat, 5), lng: arred(lng, 5),
      tx: e.transmission_status === 'ok', // telemétrica transmitindo
    };
  }
  return saida;
}

/** Coordenadas dos postos fluviométricos do cadastro do SIBH (id do posto → lat/lng). */
export async function coordenadasPostos(): Promise<Record<string, { lat: number; lng: number }>> {
  const l = await lembrar(SERVICO, 'mapa_estacoes_flu', 86_400, () => estacoesMapa(1), { validadeMaxSeg: 30 * 86_400 });
  return l?.valor ?? {};
}

/** Estação do cadastro do SIBH numa UGRHI: id (station_prefix_id), prefixo, nome, município e se a telemetria está transmitindo. */
export type EstacaoUgrhi = { id: number; prefixo: string; nome: string; cidade: string; transmitindo: boolean };

/**
 * Estações fluviométricas ou pluviométricas de uma UGRHI, do mesmo cadastro
 * guardado do mapa (1 dia; até 30 dias se o SIBH estiver fora). null: sem
 * cadastro (SIBH fora e nada guardado). Usada pelo sumário do Paraíba do Sul.
 */
export async function estacoesDaUgrhi(tipo: 'flu' | 'plu', ugrhi: number): Promise<EstacaoUgrhi[] | null> {
  const l = await lembrar(SERVICO, `mapa_estacoes_${tipo}`, 86_400, () => estacoesMapa(tipo === 'flu' ? 1 : 2), { validadeMaxSeg: 30 * 86_400 });
  if (!l?.valor) return null;
  return Object.entries(l.valor)
    .filter(([, e]) => e.u === ugrhi)
    .map(([id, e]) => ({ id: Number(id), prefixo: e.p, nome: e.n, cidade: e.c, transmitindo: e.tx }));
}

/**
 * Chuva acumulada (mm) nas últimas `horas` de todos os pluviômetros: posto → mm.
 * Com `ateMs`, a janela termina nesse instante (ex.: 07h) em vez de agora. A
 * consulta é a mesma dos sumários automáticos (chuvaAcumuladaPostos, um cache
 * só); sem resposta do SIBH, ou com a cópia antiga, entra em `falhas`.
 */
async function chuvaAcumulada(horas: number, falhas: string[], ateMs?: number): Promise<Record<string, number>> {
  const l = await chuvaAcumuladaPostos(horas, ateMs).catch(() => null);
  if (!l || l.desatualizado) falhas.push(`mapa_chuva_${horas}h`);
  return Object.fromEntries(Object.entries(l?.valor ?? {}).map(([id, c]) => [id, arred(c.mm, 1)]));
}

/**
 * Pontos do mapa de uma UGRHI: estações telemétricas (transmissão em dia no
 * SIBH) e postos com chuva acumulada acima de LIMITE_CHUVA_MM nas últimas
 * `horas`. `chuva_todos`: todos os postos com leitura, do maior para o menor.
 */
export async function mapaUgrhi(ugrhi: number, horasPedidas: number) {
  const horas = HORAS_CHUVA[horasPedidas] ? horasPedidas : 24;
  const falhas: string[] = [];
  const [flu, plu, acum] = await Promise.all([
    cacheOu('mapa_estacoes_flu', 86_400, () => estacoesMapa(1), falhas, {} as Record<string, EstacaoMapa>),
    cacheOu('mapa_estacoes_plu', 86_400, () => estacoesMapa(2), falhas, {} as Record<string, EstacaoMapa>),
    chuvaAcumulada(horas, falhas),
  ]);
  const estacoesUgrhi: PontoEstacao[] = [];
  for (const [t, lista] of [['flu', flu], ['plu', plu]] as const) {
    for (const [id, e] of Object.entries(lista)) {
      if (e.u === ugrhi && e.tx) estacoesUgrhi.push({ t, id, p: e.p, n: e.n, c: e.c, lat: e.lat, lng: e.lng });
    }
  }
  const todos: PontoChuva[] = []; // todos os pluviômetros da UGRHI com leitura no período (inclusive 0 mm)
  for (const [id, v] of Object.entries(acum)) {
    const e = plu[id];
    if (e && e.u === ugrhi) todos.push({ id, p: e.p, n: e.n, c: e.c, lat: e.lat, lng: e.lng, v });
  }
  todos.sort((a, b) => b.v - a.v);
  const rotulos: Record<string, string> = { mapa_estacoes_flu: 'estações fluviométricas', mapa_estacoes_plu: 'estações pluviométricas', [`mapa_chuva_${horas}h`]: 'chuva acumulada' };
  return {
    horas,
    estacoes: estacoesUgrhi,
    chuva: todos.filter((c) => c.v > LIMITE_CHUVA_MM),
    chuva_todos: todos,
    falhas: falhas.map((k) => rotulos[k] ?? k),
  };
}

export type PontoChuvaEstado = PontoChuva & { u: number };

/**
 * Todos os pluviômetros do estado com leitura nas últimas `horas` (inclusive
 * 0 mm), do maior para o menor, com a UGRHI de cada um. Com `ateMs`, a janela
 * termina nesse instante (boletins: 07h); janela já encerrada há mais de um dia
 * fica guardada por 1 dia.
 */
export async function chuvaEstado(horasPedidas: number, ateMs?: number) {
  const horas = HORAS_CHUVA[horasPedidas] ? horasPedidas : 24;
  const falhas: string[] = [];
  const [plu, acum] = await Promise.all([
    cacheOu('mapa_estacoes_plu', 86_400, () => estacoesMapa(2), falhas, {} as Record<string, EstacaoMapa>),
    chuvaAcumulada(horas, falhas, ateMs),
  ]);
  const postos: PontoChuvaEstado[] = [];
  for (const [id, v] of Object.entries(acum)) {
    const e = plu[id];
    if (e) postos.push({ id, p: e.p, n: e.n, c: e.c, u: e.u, lat: e.lat, lng: e.lng, v });
  }
  postos.sort((a, b) => b.v - a.v);
  return { horas, postos, falhou: falhas.length > 0 };
}

export type ChuvaMunicipio = { cidade: string; ugrhi: number; v: number; posto: string; lat: number; lng: number };

/**
 * Municípios com os maiores acumulados de chuva nas últimas `horas` — do estado
 * todo ou só dos pluviômetros de uma UGRHI.
 * O valor do município é o do posto que mais registrou chuva nele (`posto`).
 */
export async function chuvaPorMunicipio(horasPedidas: number, ugrhi: number | null = null, max = 15) {
  const horas = HORAS_CHUVA[horasPedidas] ? horasPedidas : 24;
  const falhas: string[] = [];
  const [plu, acum] = await Promise.all([
    cacheOu('mapa_estacoes_plu', 86_400, () => estacoesMapa(2), falhas, {} as Record<string, EstacaoMapa>),
    chuvaAcumulada(horas, falhas),
  ]);
  const porCidade = new Map<string, ChuvaMunicipio>();
  for (const [id, v] of Object.entries(acum)) {
    const e = plu[id];
    if (!e || e.c === '' || (ugrhi !== null && e.u !== ugrhi)) continue;
    const atual = porCidade.get(e.c);
    if (!atual || v > atual.v) porCidade.set(e.c, { cidade: e.c, ugrhi: e.u, v, posto: `${e.p} ${e.n}`, lat: e.lat, lng: e.lng });
  }
  const municipios = [...porCidade.values()].filter((c) => c.v > 0).sort((a, b) => b.v - a.v || a.cidade.localeCompare(b.cidade, 'pt-BR'));
  return { horas, municipios: municipios.slice(0, max), falhou: falhas.length > 0 };
}

/** Bloco da mensagem de WhatsApp com os postos de chuva do mapa (os `max` maiores). */
export function textoChuvaWhatsapp(chuva: PontoChuva[], horas: number, max = 10): string {
  const periodo = HORAS_CHUVA[horas] ?? `${horas} horas`;
  const limite = m(LIMITE_CHUVA_MM, 0);
  if (!chuva.length) return `🌧️ Nenhum posto com chuva acima de ${limite} mm nas últimas ${periodo}.`;
  const l = [
    `🌧️ *CHUVA NAS ÚLTIMAS ${periodo.toLocaleUpperCase('pt-BR')}*`,
    `_Acima de ${limite} mm: ${chuva.length} ${chuva.length === 1 ? 'posto' : 'postos'} (ver mapa)_`,
  ];
  for (const c of chuva.slice(0, max)) {
    const nome = nomeTexto({ nome: c.n });
    // o município só entra quando o nome do posto ainda não começa com ele
    const comCidade = c.c !== '' && !nome.toLocaleLowerCase('pt-BR').startsWith(c.c.toLocaleLowerCase('pt-BR')) ? `${c.c} – ` : '';
    l.push(`▪️ *${m(c.v, 1)} mm* — ${comCidade}${nome}`);
  }
  if (chuva.length > max) l.push(`_e mais ${chuva.length - max} ${chuva.length - max === 1 ? 'posto' : 'postos'}._`);
  return l.join('\n');
}

// ------------------------------------------------------------------ chuva do mês (climatologia)

/** Chuva do mês em andamento de UMA área (climatologia, chuva-mes.ts); `linha` null = sem dados. */
export type ChuvaDoMes = { ano: number; mes: number; linha: LinhaMes | null };

const fmtNomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
/** 12 → "dezembro". */
export const nomeMes = (mes: number) => fmtNomeMes.format(new Date(Date.UTC(2000, mes - 1, 15)));
/** "1º a 07/12" (até o último dia fechado). */
export const periodoMes = (c: ChuvaDoMes) =>
  c.linha?.ateDia ? `1º a ${String(c.linha.ateDia).padStart(2, '0')}/${String(c.mes).padStart(2, '0')}` : '';
/** [2015, …, 2025] → "2015–2025". */
export const anosMedia = (anos: number[]) => (anos.length > 1 ? `${anos[0]}–${anos[anos.length - 1]}` : anos.length ? String(anos[0]) : '');

/** Bloco da mensagem de WhatsApp: chuva do mês até ontem e a média histórica do mês. */
export function textoChuvaMesWhatsapp(c: ChuvaDoMes): string {
  const nm = nomeMes(c.mes);
  const l = c.linha;
  const per = periodoMes(c);
  const linhas = [`📅 *CHUVA DO MÊS — ${nm.toLocaleUpperCase('pt-BR')}*${per ? ` (${per})` : ''}`];
  linhas.push(
    l?.acumulado != null
      ? `▪️ Acumulado: *${m(l.acumulado, 1)} mm*${l.postos > 1 ? ` (média de ${l.postos} pluviômetros)` : ''}`
      : '▪️ Acumulado: sem dado do mês ainda',
  );
  linhas.push(
    l?.historica != null
      ? `▪️ Média histórica de ${nm}: ${m(l.historica, 1)} mm (${anosMedia(l.anos)})${l.percentual != null ? ` — *${m(l.percentual, 0)}%* da média` : ''}`
      : `▪️ Média histórica de ${nm}: sem dado`,
  );
  return linhas.join('\n');
}

/** Parágrafo do comunicado com a chuva do mês (`onde`: "no município", "na UGRHI"); null sem dados. */
export function textoChuvaMes(c: ChuvaDoMes, onde: string): string | null {
  const l = c.linha;
  if (!l || (l.acumulado == null && l.historica == null)) return null;
  const nm = nomeMes(c.mes);
  const media = l.historica != null ? `**${m(l.historica, 1)} mm**, média de ${anosMedia(l.anos).replace('–', ' a ')}` : null;
  if (l.acumulado == null) return `A média histórica de chuva de ${nm} ${onde} é de ${media}. Ainda não há dia fechado com chuva medida neste mês.`;
  const quando = l.ateDia ? `De 1º a ${l.ateDia} de ${nm}` : `Em ${nm}`;
  const comparacao =
    l.percentual != null ? `, o que corresponde a **${m(l.percentual, 0)}%** da média histórica do mês (${media})` : media ? `; a média histórica do mês é de ${media}` : '';
  return `${quando}, a chuva ${l.postos > 1 ? 'média acumulada' : 'acumulada'} ${onde} foi de **${m(l.acumulado, 1)} mm**${comparacao}.`;
}

// ------------------------------------------------------------------ consulta por município

/** Janelas da consulta por município (horas), na ordem em que aparecem. */
export const HORAS_MUNICIPIO = [1, 2, 3, 6, 12, 24, 48, 72] as const;
const rotuloHoras = (h: number) => `${h} h`;

/** "São José dos Campos" e "sao jose dos campos" viram a mesma chave. */
export function chaveMunicipio(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Municípios com pluviômetro ou fluviômetro no cadastro do SIBH, em ordem alfabética. */
export async function municipiosSibh(): Promise<string[]> {
  const falhas: string[] = [];
  const [flu, plu] = await Promise.all([
    cacheOu('mapa_estacoes_flu', 86_400, () => estacoesMapa(1), falhas, {} as Record<string, EstacaoMapa>),
    cacheOu('mapa_estacoes_plu', 86_400, () => estacoesMapa(2), falhas, {} as Record<string, EstacaoMapa>),
  ]);
  const nomes = new Map<string, string>();
  for (const e of [...Object.values(flu), ...Object.values(plu)]) if (e.c) nomes.set(chaveMunicipio(e.c), e.c);
  return [...nomes.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export type ChuvaPostoJanelas = { id: string; p: string; n: string; u: number; lat: number; lng: number; mm: Record<number, number | null> };
export type MaximoJanela = { v: number; posto: string } | null;
/** Média do município numa janela: soma dos postos com leitura ÷ quantidade deles (negativo conta 0). */
export type MediaJanela = { v: number; postos: number } | null;
type ChuvaMun = { postos: ChuvaPostoJanelas[]; maximo: Record<number, MaximoJanela>; media: Record<number, MediaJanela> };

/**
 * Chuva acumulada de 1 h a 72 h (HORAS_MUNICIPIO) de cada pluviômetro do
 * município e, por janela, a média dos postos com leitura (soma ÷ quantidade)
 * e o maior valor (como na lista dos maiores acumulados).
 */
export async function chuvaMunicipio(cidade: string) {
  const chave = chaveMunicipio(cidade);
  const falhas: string[] = [];
  const [plu, ...acumulados] = await Promise.all([
    cacheOu('mapa_estacoes_plu', 86_400, () => estacoesMapa(2), falhas, {} as Record<string, EstacaoMapa>),
    ...HORAS_MUNICIPIO.map((h) => chuvaAcumulada(h, falhas)),
  ]);
  const postos: ChuvaPostoJanelas[] = [];
  for (const [id, e] of Object.entries(plu)) {
    if (chaveMunicipio(e.c) !== chave) continue;
    const mm = Object.fromEntries(HORAS_MUNICIPIO.map((h, i) => [h, acumulados[i]![id] ?? null])) as Record<number, number | null>;
    if (Object.values(mm).every((v) => v === null)) continue; // sem leitura em nenhuma janela
    postos.push({ id, p: e.p, n: e.n, u: e.u, lat: e.lat, lng: e.lng, mm });
  }
  postos.sort((a, b) => (b.mm[72] ?? -1) - (a.mm[72] ?? -1) || a.p.localeCompare(b.p));
  const maximo = Object.fromEntries(
    HORAS_MUNICIPIO.map((h) => {
      let melhor: MaximoJanela = null;
      for (const c of postos) {
        const v = c.mm[h];
        if (v !== null && v !== undefined && (!melhor || v > melhor.v)) melhor = { v, posto: `${semCidade(c.n, cidade)} (${c.p})` };
      }
      return [h, melhor];
    }),
  ) as Record<number, MaximoJanela>;
  const media = Object.fromEntries(
    HORAS_MUNICIPIO.map((h) => {
      const valores = postos.flatMap((c) => (c.mm[h] === null || c.mm[h] === undefined ? [] : [Math.max(0, c.mm[h]!)]));
      return [h, valores.length ? { v: arred(valores.reduce((a, b) => a + b, 0) / valores.length, 1), postos: valores.length } : null];
    }),
  ) as Record<number, MediaJanela>;
  return { postos, maximo, media, falhou: falhas.length > 0 };
}

/** Nome do posto sem o município na frente ("São Paulo – Luz" → "Luz"), para os textos de um município só. */
function semCidade(nome: string, cidade: string): string {
  const n = nomeTexto({ nome });
  if (chaveMunicipio(n.slice(0, cidade.length)) !== chaveMunicipio(cidade)) return n;
  const curto = n.slice(cidade.length).replace(/^\s*[–-]\s*/u, '').trim();
  return curto && curto !== n.slice(cidade.length).trim() ? curto : n; // só tira quando vem "Cidade – resto"
}

/** Mensagem de WhatsApp do município: chuva de 1 h a 72 h, chuva do mês (`mes`) e nível dos pontos monitorados. */
export function textoWhatsappMunicipio(
  cidade: string,
  ugrhis: string,
  chuva: ChuvaMun,
  rios: Posto[],
  geradoEm: number,
  tipo: TipoPonto,
  mes?: ChuvaDoMes,
): string {
  const l = [CABECALHO_ZAP, `📍 *MUNICÍPIO DE ${cidade.toLocaleUpperCase('pt-BR')}*`];
  if (ugrhis) l.push(`_${ugrhis}_`);
  l.push(`🗓️ ${fmtDia.format(new Date(geradoEm * 1000))}  🕒 ${hora(geradoEm)}`, '');
  if (!chuva.postos.length) {
    l.push('🌧️ Sem pluviômetro com leitura no município.');
  } else {
    const varios = chuva.postos.length > 1;
    l.push(`🌧️ *CHUVA ACUMULADA*`);
    if (varios) {
      const ns = new Set(HORAS_MUNICIPIO.map((h) => chuva.media[h]?.postos ?? 0));
      const n = ns.size === 1 ? [...ns][0]! : 0;
      l.push(n ? `_Média do município (soma dos ${n} pluviômetros ÷ ${n}) e maior registro_` : '_Média do município (soma dos pluviômetros com leitura ÷ quantidade deles) e maior registro_');
    }
    for (const h of HORAS_MUNICIPIO) {
      const x = chuva.maximo[h];
      const md = chuva.media[h];
      if (!x || !md) l.push(`▪️ ${rotuloHoras(h)}: sem leitura`);
      else if (!varios) l.push(`▪️ ${rotuloHoras(h)}: *${m(x.v, 1)} mm*`);
      else l.push(`▪️ ${rotuloHoras(h)}: média *${m(md.v, 1)} mm* · máx. ${m(x.v, 1)} mm — ${x.posto}`);
    }
    if (!varios) l.push(`_Pluviômetro ${semCidade(chuva.postos[0]!.n, cidade)} (${chuva.postos[0]!.p})_`);
  }
  if (mes) l.push('', textoChuvaMesWhatsapp(mes));
  l.push('', `🌊 *NÍVEL DOS ${TITULO_TIPO[tipo]}*`);
  if (!rios.length) {
    l.push('ℹ️ Sem ponto com cota de alerta monitorado no município.');
  } else {
    for (const p of rios) {
      l.push(`${EMOJIS[p.situacao]} *${semCidade(p.nome, cidade)}* (${p.prefixo}) — ${SITUACOES[p.situacao]}`);
      l.push(`     📏 ${m(p.nivel, 2)} m${p.hora ? ` às ${hora(p.hora)}` : ''}${p.tendencia ? `  ${SETAS_ZAP[p.tendencia]}` : ''}`);
      if (p.situacao !== 'normal') l.push(`     ⚠️ ${m(p.acima, 2)} m acima da cota de ${SITUACOES[p.situacao].toLocaleLowerCase('pt-BR')} (${m(p.cota_ref, 2)} m)`);
    }
  }
  l.push('', '_Fonte: SIBH — SP Águas · Sala de Situação Alfredo Pisani_');
  return l.join('\n');
}

/** Texto corrido do município (comunicado), com **negrito** nos valores e na situação; `mes` acrescenta a chuva do mês. */
export function textoMunicipio(cidade: string, chuva: ChuvaMun, rios: Posto[], mes?: ChuvaDoMes): string {
  const par: string[] = [];
  if (!chuva.postos.length) {
    par.push(`Não há pluviômetro com leitura no município de ${cidade}.`);
  } else {
    const periodo = (h: number) => (h === 1 ? '1 hora' : `${h} horas`);
    const lista = (fonte: Record<number, { v: number } | null>) =>
      juntar(HORAS_MUNICIPIO.filter((h) => fonte[h]).map((h) => `**${m(fonte[h]!.v, 1)} mm** em ${periodo(h)}`));
    if (chuva.postos.length === 1) {
      par.push(`No município de ${cidade}, o pluviômetro ${semCidade(chuva.postos[0]!.n, cidade)} (${chuva.postos[0]!.p}) registrou os seguintes acumulados de chuva: ${lista(chuva.maximo)}.`);
    } else {
      par.push(
        `No município de ${cidade}, a chuva média acumulada dos ${chuva.postos.length} pluviômetros com leitura (soma dos postos dividida pela quantidade de postos) foi de ${lista(chuva.media)}.`,
      );
      par.push(`Os maiores registros em um único posto foram de ${lista(chuva.maximo)}.`);
      const max72 = chuva.maximo[72];
      if (max72) par.push(`O maior acumulado de 72 horas foi registrado no posto ${max72.posto}.`);
    }
  }
  const paragrafoMes = mes ? textoChuvaMes(mes, 'no município') : null;
  if (paragrafoMes) par.push(paragrafoMes);
  if (!rios.length) par.push('Não há ponto fluviométrico com cota de alerta monitorado no município.');
  else par.push(texto(rios, (t) => `**${t}**`));
  return par.join('\n\n');
}
