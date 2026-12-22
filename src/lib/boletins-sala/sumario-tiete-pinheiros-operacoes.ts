import { BARRAGEM_MOVEL, BARRAGEM_PENHA } from '@/conteudo/sumario-automatico-tp';
import { somarDias } from '../integracoes/comum';
import { instanteDaPosicao, linhaPreenchida, numeroPlanilha, slotsHorarios, type PlanilhaEmae } from '../integracoes/emae-saisp';
import type { EventoBarragem } from '../integracoes/sibh-medicoes';
import { diaSp, paraCampo } from './sumario-cantareira-regras';

/**
 * Operação das estruturas no período do Sumário Executivo de Cheias do
 * Tietê–Pinheiros (pedido da Sala em 22/12/2026): entre a Referência 1 e a
 * Referência 2, as manobras das comportas das barragens (histórico de manobras
 * do SIBH) e as mudanças do bombeamento das usinas elevatórias (planilha horária
 * da EMAE no SAISP), em parágrafos do diagnóstico executivo, no modelo:
 *   "Na Barragem Móvel, foi realizado o fechamento das comportas de fundo nº 1
 *    e nº 2, às 14h40 do dia 20/12/2026."
 *   "Na Usina Elevatória de Pedreira, o bombeamento foi iniciado às XXhXX do dia
 *    20/12/2026 e encerrado às XXhXX do dia 21/12/2026."
 *
 * Regras:
 *   - o estado no início vem do último registro até a Referência 1; só contam as
 *     mudanças depois dela e até a Referência 2;
 *   - registro repetido (mesmo estado) não é manobra; comportas que mudam no
 *     mesmo registro ficam juntas; várias manobras, em ordem de tempo;
 *   - falta de dado nunca vira "fechada" nem "desligado": comporta sem status
 *     (ou fora do registro) e hora sem vazão não mudam o estado conhecido, e a
 *     primeira leitura depois de um estado desconhecido não conta como mudança;
 *   - estrutura sem mudança no período: nenhum parágrafo.
 *
 * O SIBH guarda a hora de cada manobra (sem a hora de término nem o percentual
 * de abertura). A planilha da EMAE é horária: a hora exata da mudança do
 * bombeamento não existe nela, então vai o marcador XXhXX (e XX/XX/XXXX quando
 * nem o dia se sabe) para o operador preencher, com a dica das leituras entre as
 * quais a mudança aconteceu. A hora da leitura nunca vira a hora da manobra.
 */

/** Trecho de um parágrafo: texto, ou marcador para o operador preencher (com a dica de onde tirar a informação). */
export type Parte = string | { marcador: string; dica: string };
export type ParagrafoOperacao = { estrutura: string; texto: string; partes: Parte[] };

export const MARCADOR_HORA = 'XXhXX';
export const MARCADOR_DATA = 'XX/XX/XXXX';

/** Instante → "14h40" (Brasília; sempre com os minutos, como no modelo). */
export function horaMinuto(ms: number): string {
  const c = paraCampo(ms);
  return `${c.slice(11, 13)}h${c.slice(14, 16)}`;
}

/** Instante → "20/12/2026" (Brasília). */
export function dataCompleta(ms: number): string {
  const c = paraCampo(ms);
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)}`;
}

const juntar = (itens: string[]) => (itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);

const montar = (estrutura: string, partes: Parte[]): ParagrafoOperacao => ({
  estrutura,
  partes,
  texto: partes.map((p) => (typeof p === 'string' ? p : p.marcador)).join(''),
});

// ------------------------------------------------------------------ comportas das barragens

/** Barragens do diagnóstico (id no SIBH) com o nome do modelo. */
export const BARRAGENS_DIAGNOSTICO: readonly { id: number; nome: string }[] = [
  { id: BARRAGEM_PENHA, nome: 'Barragem da Penha' },
  { id: BARRAGEM_MOVEL, nome: 'Barragem Móvel' },
];

/** Manobra: as comportas que abriram e as que fecharam num mesmo registro do SIBH. */
export type Manobra = { t: number; abertas: string[]; fechadas: string[] };

const estadoComporta = (status: string): boolean | null => (status === 'true' ? true : status === 'false' ? false : null);

/** Comporta de fundo ("F-1"); as numéricas são de superfície. */
const deFundo = (id: string) => /^F-/i.test(id);
const numeroComporta = (id: string) => id.replace(/^F-/i, '');
const ordemComporta = (a: string, b: string) => Number(deFundo(a)) - Number(deFundo(b)) || Number(numeroComporta(a)) - Number(numeroComporta(b)) || a.localeCompare(b);

/**
 * Manobras da barragem com hora depois de `de` e até `ate` (ms). O estado de
 * cada comporta vem dos registros anteriores (o último até `de` é a condição
 * inicial); registro sem mudança fica de fora.
 */
export function manobrasNoPeriodo(eventos: readonly EventoBarragem[], barragem: number, de: number, ate: number): Manobra[] {
  const registros = eventos
    .filter((e) => e.id === barragem && e.inicio)
    .map((e) => ({ t: Date.parse(e.inicio!), comportas: e.comportas }))
    .filter((e) => Number.isFinite(e.t) && e.t <= ate)
    .sort((a, b) => a.t - b.t);
  const estados = new Map<string, boolean>();
  const manobras: Manobra[] = [];
  for (const r of registros) {
    const abertas: string[] = [];
    const fechadas: string[] = [];
    for (const c of r.comportas) {
      const agora = estadoComporta(c.status);
      if (agora === null) continue; // sem status: o estado conhecido continua
      const antes = estados.get(c.id);
      estados.set(c.id, agora);
      if (r.t > de && antes !== undefined && antes !== agora) (agora ? abertas : fechadas).push(c.id);
    }
    if (abertas.length || fechadas.length) manobras.push({ t: r.t, abertas: abertas.sort(ordemComporta), fechadas: fechadas.sort(ordemComporta) });
  }
  return manobras;
}

/** "nº 5" com espaço que não quebra: o número não fica sozinho no começo da linha. */
const numeroNo = (n: string | undefined) => `nº ${n}`;

/** "nº 5 e nº 6"; sequência de 3 ou mais: "nº 1 a nº 4". */
export function numerosComportas(ids: string[]): string {
  const ns = ids.map(numeroComporta);
  const itens: string[] = [];
  for (let i = 0; i < ns.length; ) {
    let j = i;
    while (j + 1 < ns.length && Number(ns[j + 1]) === Number(ns[j]) + 1) j++;
    if (j - i >= 2) {
      itens.push(`${numeroNo(ns[i])} a ${numeroNo(ns[j])}`);
      i = j + 1;
    } else itens.push(numeroNo(ns[i++]));
  }
  return juntar(itens);
}

/** "das comportas nº 5 e nº 6" / "da comporta de fundo nº 1"; barragem com comportas de fundo: superfície e fundo separadas. */
function comportasTexto(ids: string[], temFundo: boolean): string {
  const grupo = (g: string[], tipo: string) => (g.length === 1 ? `da comporta${tipo} ${numerosComportas(g)}` : `das comportas${tipo} ${numerosComportas(g)}`);
  const sup = ids.filter((id) => !deFundo(id));
  const fundo = ids.filter(deFundo);
  return [sup.length ? grupo(sup, temFundo ? ' de superfície' : '') : '', fundo.length ? grupo(fundo, ' de fundo') : ''].filter(Boolean).join(' e ');
}

/** "a abertura das comportas nº 1 e nº 2 e o fechamento das comportas nº 5 e nº 6" */
function acaoTexto(m: Manobra, temFundo: boolean): string {
  return [m.abertas.length ? `a abertura ${comportasTexto(m.abertas, temFundo)}` : '', m.fechadas.length ? `o fechamento ${comportasTexto(m.fechadas, temFundo)}` : '']
    .filter(Boolean)
    .join(' e ');
}

/**
 * Parágrafo das manobras de uma barragem no período; sem manobra, null.
 * `temFundo`: a barragem tem comportas de fundo (as outras viram "de superfície").
 */
export function textoManobras(nome: string, manobras: Manobra[], temFundo = manobras.some((m) => [...m.abertas, ...m.fechadas].some(deFundo))): ParagrafoOperacao | null {
  if (!manobras.length) return null;
  if (manobras.length === 1) {
    const m = manobras[0]!;
    const verbo = m.abertas.length && m.fechadas.length ? 'foram realizados' : m.abertas.length ? 'foi realizada' : 'foi realizado';
    return montar(nome, [`Na ${nome}, ${verbo} ${acaoTexto(m, temFundo)}, às ${horaMinuto(m.t)} do dia ${dataCompleta(m.t)}.`]);
  }
  // várias: o dia só quando muda em relação à manobra anterior
  const itens = manobras.map((m, i) => {
    const dia = i === 0 || dataCompleta(m.t) !== dataCompleta(manobras[i - 1]!.t) ? ` do dia ${dataCompleta(m.t)}` : '';
    return `${acaoTexto(m, temFundo)}, às ${horaMinuto(m.t)}${dia}`;
  });
  return montar(nome, [`Na ${nome}, foram realizadas ${manobras.length} manobras: ${itens.slice(0, -1).join('; ')}; e ${itens.at(-1)}.`]);
}

/** Parágrafos das barragens com manobra no período (as sem manobra ficam de fora). */
export function paragrafosBarragens(eventos: readonly EventoBarragem[], de: number, ate: number): ParagrafoOperacao[] {
  return BARRAGENS_DIAGNOSTICO.flatMap((b) => {
    const temFundo = eventos.some((e) => e.id === b.id && e.comportas.some((c) => deFundo(c.id)));
    const p = textoManobras(b.nome, manobrasNoPeriodo(eventos, b.id, de, ate), temFundo);
    return p ? [p] : [];
  });
}

// ------------------------------------------------------------------ bombeamento das usinas elevatórias

/**
 * Usinas e a coluna de vazão na planilha da EMAE (as mesmas regras da tabela de
 * situação operacional do sumário): vazão negativa = bombeamento ligado. Na
 * Usina São Paulo (Traição), zero ou positiva = desligado; em Pedreira, zero =
 * desligado e positiva fica sem estado (a tabela também não tem regra para ela).
 */
export const USINAS_DIAGNOSTICO: readonly { nome: string; coluna: number; ligado: (q: number) => boolean | null }[] = [
  { nome: 'Usina Elevatória de Pedreira', coluna: 3, ligado: (q) => (q < 0 ? true : q === 0 ? false : null) }, // D
  { nome: 'Usina Elevatória São Paulo', coluna: 6, ligado: (q) => q < 0 }, // G (Traição)
];

export type LeituraUsina = { t: number; ligado: boolean | null };
/** Mudança do bombeamento: aconteceu depois da leitura `depoisDe` e até a leitura `ate` (ms). */
export type MudancaBombeamento = { ligado: boolean; depoisDe: number; ate: number };

type Planilha = Pick<PlanilhaEmae, 'aba' | 'linhas' | 'linhas_anterior' | 'linhas_anterior2'>;

/** "dd/mm/aaaa" de `n` dias antes. */
function abaAntes(aba: string, n: number): string {
  const [d, m, a] = aba.split('/');
  const ymd = somarDias(`${a}-${m}-${d}`, -n);
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

/** Horas lançadas das planilhas (dia pedido, o anterior e o fim do de dois dias antes) → instante (ms) → linha. */
export function linhasPorHora(planilhas: readonly Planilha[]): Map<number, string[]> {
  const porHora = new Map<number, string[]>();
  for (const p of planilhas) {
    [p.linhas, p.linhas_anterior, p.linhas_anterior2].forEach((linhas, n) => {
      const aba = abaAntes(p.aba, n);
      slotsHorarios(linhas ?? []).forEach((l, i) => {
        const t = instanteDaPosicao(aba, i);
        if (linhaPreenchida(l) && Number.isFinite(t)) porHora.set(t, l);
      });
    });
  }
  return porHora;
}

/** Estado do bombeamento de uma usina em cada hora lançada (sem vazão: null). */
export function leiturasUsina(porHora: Map<number, string[]>, u: (typeof USINAS_DIAGNOSTICO)[number]): LeituraUsina[] {
  return [...porHora]
    .map(([t, l]) => {
      const q = numeroPlanilha(l[u.coluna]);
      return { t, ligado: q === null ? null : u.ligado(q) };
    })
    .sort((a, b) => a.t - b.t);
}

/**
 * Mudanças do bombeamento depois de `de` e até `ate`: o estado inicial é o da
 * última leitura com estado até `de`; hora sem estado não muda nada.
 */
export function mudancasBombeamento(leituras: readonly LeituraUsina[], de: number, ate: number): MudancaBombeamento[] {
  const mudancas: MudancaBombeamento[] = [];
  let atual: { t: number; ligado: boolean } | null = null;
  for (const l of [...leituras].sort((a, b) => a.t - b.t)) {
    if (l.ligado === null || l.t > ate) continue;
    if (atual && l.t > de && l.ligado !== atual.ligado) mudancas.push({ ligado: l.ligado, depoisDe: atual.t, ate: l.t });
    atual = { t: l.t, ligado: l.ligado };
  }
  return mudancas;
}

/** "16h de 20/12" (leitura horária da planilha da EMAE). */
const leituraTexto = (ms: number) => `${horaMinuto(ms).slice(0, 2)}h de ${dataCompleta(ms).slice(0, 5)}`;

/** Parágrafo do bombeamento de uma usina no período; sem mudança, null. */
export function textoBombeamento(nome: string, mudancas: MudancaBombeamento[]): ParagrafoOperacao | null {
  if (!mudancas.length) return null;
  const partes: Parte[] = [`Na ${nome}, o bombeamento foi `];
  mudancas.forEach((m, i) => {
    if (i > 0) partes.push(i === mudancas.length - 1 ? ' e ' : ', ');
    const dica = `Planilha da EMAE: bombeamento ${m.ligado ? 'desligado' : 'ligado'} na leitura das ${leituraTexto(m.depoisDe)} e ${m.ligado ? 'ligado' : 'desligado'} na das ${leituraTexto(m.ate)}; a hora da mudança não é informada.`;
    // o dia só é certo quando as duas leituras cercam um único dia
    const dia = diaSp(m.depoisDe + 60_000) === diaSp(m.ate) ? dataCompleta(m.ate) : null;
    partes.push(`${m.ligado ? 'iniciado' : 'encerrado'} às `, { marcador: MARCADOR_HORA, dica }, ' do dia ', dia ?? { marcador: MARCADOR_DATA, dica });
  });
  partes.push('.');
  return montar(nome, partes);
}

/** Parágrafos das usinas com mudança do bombeamento no período (as sem mudança ficam de fora). */
export function paragrafosUsinas(planilhas: readonly Planilha[], de: number, ate: number): ParagrafoOperacao[] {
  const porHora = linhasPorHora(planilhas);
  return USINAS_DIAGNOSTICO.flatMap((u) => {
    const p = textoBombeamento(u.nome, mudancasBombeamento(leiturasUsina(porHora, u), de, ate));
    return p ? [p] : [];
  });
}

/**
 * Dias operacionais da EMAE (AAAA-MM-DD, 07h → 07h) a pedir para cobrir o
 * período e a leitura antes dele: cada planilha traz o dia e o anterior, então
 * de dois em dois a partir do dia da Referência 2, mais o da Referência 1 (os
 * mesmos dias que a página pede ao SAISP para a tabela das estruturas).
 */
export function diasEmaeDoPeriodo(diaDe: string, diaAte: string): string[] {
  const dias = [diaAte];
  for (let d = somarDias(diaAte, -2); d > diaDe; d = somarDias(d, -2)) dias.push(d);
  if (diaDe < somarDias(diaAte, -1) && !dias.includes(diaDe)) dias.push(diaDe);
  return dias;
}
