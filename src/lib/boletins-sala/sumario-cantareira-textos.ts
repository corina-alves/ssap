import { emControleDeCheias, estadoDoSistema, linhasPae, NIVEL_MAXIMO_NORMAL, RES_614, ROTULO_OPERACAO, situacaoOperacao, type SituacaoOperacao } from '@/conteudo/sumario-cantareira';
import type { DadosSumario, LinhaDescarga, LinhaPosto } from './sumario-cantareira-regras';

/**
 * Pré-textos do Sumário Executivo do Sistema Cantareira (situação atual do
 * diagnóstico executivo e status das descargas), montados só com os dados
 * coletados: sem regra operacional presumida e sem dado inventado. O operador
 * edita à vontade; o texto dele vale no lugar deste. Sem rede nem banco: roda
 * na tela e nos testes (tests/sumario-cantareira.test.ts).
 */

const nf = (n: number, casas: number) =>
  n.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
const sinal = (n: number, casas: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), casas)}`;
/** "a, b e c" */
export const juntar = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

/** Ponto do posto na lista da Sala ("Atibaia – Centro") ou o local até o município ("Rio Atibaia em Atibaia"). */
const posto = (p: LinhaPosto) => (/^(Rio|Ribeirão|Córrego)\b/.test(p.nome) ? p.nome.split(' / ')[0]! : p.nome);

/** Status da descarga pelo dado do SSD (o que aconteceu, não o que vai acontecer). */
export function statusDescarga(l: Pick<LinhaDescarga, 'atual' | 'variacao'>): string {
  if (!l.atual) return 'Sem dado';
  if (l.atual.valor === 0) return 'Sem descarga';
  if (!l.variacao || l.variacao.valor === 0) return 'Mantida';
  return l.variacao.valor > 0 ? 'Aumentada' : 'Reduzida';
}

/**
 * Observação da tabela de descargas (texto da Sala, 16/12/2026) com as vazões
 * que o operador digitou em "Vazão programada", na ordem da tabela. A represa
 * sem número digitado fica de fora; sem nenhuma, a observação fica vazia (e
 * não sai no PDF). O número sai como foi digitado ("5", "5,5").
 */
export function observacaoDescargas(linhas: { nome: string; prog: string }[]): string {
  const vazoes = linhas.flatMap((l) => {
    const m = l.prog.match(/\d+(?:[.,]\d+)?/);
    return m ? [`${m[0].replace('.', ',')} m³/s para a represa ${l.nome.trim()}`] : [];
  });
  if (!vazoes.length) return '';
  const varias = vazoes.length > 1;
  return (
    `Conforme estabelecido no Plano de Operação das Represas para o período de cheias, ${varias ? 'as vazões de descarga recomendadas são' : 'a vazão de descarga recomendada é'} de ${juntar(vazoes)}. ` +
    `Considerando as condições hidrológicas da bacia e as previsões meteorológicas disponíveis, ${varias ? 'as descargas poderão ser ajustadas' : 'a descarga poderá ser ajustada'} de forma a convergir para ${varias ? 'os valores recomendados' : 'o valor recomendado'}, ` +
    `buscando assegurar a recomposição ${varias ? 'dos volumes de espera das respectivas represas' : 'do volume de espera da represa'}.`
  );
}

// ---------------------------------------------------------------- situação de operação (Res. ANA/DAEE 614/2010)

type Operacao = { nome: string; sit: SituacaoOperacao | null; cota: number | null; alvo: number | null; maxNormal: number | null };

/**
 * Situação de operação de cada barragem da tabela de referências e do Sistema
 * (o mais grave; barragem sem cota-alvo só pelo nível máximo normal), com a cota
 * atual do Sistema Produtor e a cota-alvo gravada no sumário. foraDoPeriodo:
 * referência de julho a setembro (a resolução vale de outubro a junho).
 */
function operacao(d: DadosSumario, referenciaMs?: number) {
  const mes = referenciaMs === undefined ? null : Number(new Date(referenciaMs - 3 * 3_600_000).toISOString().slice(5, 7));
  if (mes !== null && !emControleDeCheias(mes)) return { foraDoPeriodo: true, estado: null, linhas: [] as Operacao[] };
  const cotaDe = (space: number) => d.reservatorios?.linhas.find((r) => r.space === space)?.cota?.valor ?? null;
  // as 4 barragens (Jaguari/Jacareí sem cota-alvo informada decide só pelo nível máximo normal)
  const linhas: Operacao[] = linhasPae(d.pae?.linhas).map((p) => {
    const cota = cotaDe(p.space);
    const maxNormal = NIVEL_MAXIMO_NORMAL[p.space] ?? null;
    return { nome: p.nome, sit: situacaoOperacao(cota, p.cotaAlvo, maxNormal), cota, alvo: p.cotaAlvo, maxNormal };
  });
  return { foraDoPeriodo: false, estado: estadoDoSistema(linhas.map((l) => l.sit)), linhas };
}

// ---------------------------------------------------------------- situação atual (modelo da Sala, 15/12/2026)

/** "a, com x, e b, com y": itens que já têm vírgula, como no texto da Sala. */
const juntarItens = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')}, e ${xs.at(-1)}`);

/** "Às 07h do dia 15/12/2026" (Brasília); com minutos, "Às 07h30 do dia …". */
function quandoTexto(referenciaMs: number): string {
  const c = new Date(referenciaMs - 3 * 3_600_000).toISOString();
  const min = c.slice(14, 16);
  return `Às ${c.slice(11, 13)}h${min === '00' ? '' : min} do dia ${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)}`;
}

/** Bacias do PCJ nas frases, nesta ordem, e a bacia de cada rio dos postos. Rio fora daqui (ex.: Juqueri) não entra nas frases. */
const BACIAS = ['Piracicaba', 'Capivari', 'Jundiaí'] as const;
type Bacia = (typeof BACIAS)[number];
const BACIA_DO_RIO: Record<string, Bacia> = {
  'Rio Atibaia': 'Piracicaba',
  'Rio Atibainha': 'Piracicaba',
  'Rio Cachoeira': 'Piracicaba',
  'Rio Jaguari': 'Piracicaba',
  'Rio Camanducaia': 'Piracicaba',
  'Ribeirão Anhumas': 'Piracicaba',
  'Ribeirão Quilombo': 'Piracicaba',
  'Rio Corumbataí': 'Piracicaba',
  'Rio Piracicaba': 'Piracicaba',
  'Rio Capivari': 'Capivari',
  'Rio Capivari Mirim': 'Capivari',
  'Rio Jundiaí': 'Jundiaí',
  'Rio Piraí': 'Jundiaí',
};

/** Situação de operação do Cantareira (Res. ANA/DAEE 614/2010) e as vazões descarregadas, num parágrafo. */
function operacaoEDescargas(d: DadosSumario, referenciaMs?: number): string {
  const frases: string[] = [];
  const abre = referenciaMs === undefined ? 'O' : `${quandoTexto(referenciaMs)}, o`;
  const op = operacao(d, referenciaMs);
  if (op.foraDoPeriodo) frases.push(`${abre} Sistema Cantareira está fora do período de controle de cheias (outubro a junho, ${RES_614}).`);
  else if (op.estado) {
    const nomes = (sit: SituacaoOperacao) => op.linhas.filter((o) => o.sit === sit).map((o) => o.nome);
    const em = nomes('emergencia');
    const at = nomes('atencao');
    const normais = nomes('normal');
    const acima = [
      em.length ? `${juntar(em)} acima ${em.length > 1 ? 'dos respectivos níveis máximos normais' : 'do nível máximo normal'}` : '',
      at.length ? `${juntar(at)} acima ${at.length > 1 ? 'das respectivas cotas-alvo' : 'da cota-alvo'}` : '',
    ].filter(Boolean);
    let f = `${abre} Sistema Cantareira encontra-se em ${ROTULO_OPERACAO[op.estado]}`;
    if (acima.length) f += `, com ${acima.join(' e ')}`;
    if (normais.length)
      f += acima.length
        ? `, enquanto ${juntar(normais)} ${normais.length > 1 ? 'permanecem' : 'permanece'} em Operação Normal`
        : `, com ${juntar(normais)} em cotas iguais ou inferiores às cotas-alvo`;
    frases.push(`${f}.`);
  }

  const desc = (d.descargas?.linhas ?? []).filter((l) => l.atual);
  if (desc.length) {
    const vazoes = juntar(desc.map((l) => `${nf(l.atual!.valor, 2)} m³/s em ${l.nome}`));
    const mudou = desc.filter((l) => l.variacao && l.variacao.valor !== 0);
    const comparou = desc.some((l) => l.variacao);
    if (mudou.length)
      frases.push(
        `As vazões descarregadas estão em ${vazoes}, com ${juntar(mudou.map((l) => `${l.variacao!.valor > 0 ? 'aumento' : 'redução'} em ${l.nome} (${sinal(l.variacao!.valor, 2)} m³/s)`))} em relação ao dia anterior.`,
      );
    else frases.push(`As vazões descarregadas ${comparou ? 'permanecem' : 'estão'} em ${vazoes}${comparou ? ', sem alteração em relação ao dia anterior' : ''}.`);
  }
  return frases.join(' ');
}

/** "Na bacia do Piracicaba, 2 postos encontram-se em situação de extravasamento: …. Além disso, 1 posto …emergência: …." */
function fraseBacia(bacia: Bacia, postos: LinhaPosto[]): string {
  const comTendencia = (p: LinhaPosto) =>
    `${posto(p)}${p.tendencia === 'subida' ? ', com tendência de subida' : p.tendencia === 'queda' ? ', com tendência de queda' : p.tendencia === 'estavel' ? ', com nível estável' : ''}`;
  const grupo = (ps: LinhaPosto[], situacao: string) =>
    `${ps.length} posto${ps.length > 1 ? 's' : ''} encontra${ps.length > 1 ? 'm' : ''}-se em situação de ${situacao}: ${juntarItens(ps.map(comTendencia))}`;
  const ext = postos.filter((p) => p.situacao === 'EXTRAVASAMENTO');
  const emerg = postos.filter((p) => p.situacao === 'EMERGÊNCIA');
  if (!ext.length && !emerg.length) return `Na bacia do ${bacia}, nenhum posto encontra-se em situação de extravasamento ou de emergência.`;
  const frases = [];
  if (ext.length) frases.push(`Na bacia do ${bacia}, ${grupo(ext, 'extravasamento')}.`);
  if (emerg.length) frases.push(ext.length ? `Além disso, ${grupo(emerg, 'emergência')}.` : `Na bacia do ${bacia}, ${grupo(emerg, 'emergência')}.`);
  return frases.join(' ');
}

/**
 * Situação atual, no modelo da Sala (15/12/2026): a situação de operação do
 * Cantareira e as descargas; uma frase por bacia do PCJ com os postos em
 * extravasamento e em emergência; e o fecho. Um parágrafo por linha.
 */
function situacaoAtual(d: DadosSumario, referenciaMs?: number): string[] {
  const linhas: string[] = [];
  const abertura = operacaoEDescargas(d, referenciaMs);
  if (abertura) linhas.push(abertura);
  const postos = d.postos?.linhas ?? [];
  for (const bacia of BACIAS) {
    const daBacia = postos.filter((p) => BACIA_DO_RIO[p.rio] === bacia);
    if (daBacia.length) linhas.push(fraseBacia(bacia, daBacia));
  }
  linhas.push('As condições das represas, das descargas e dos cursos d’água nas bacias do PCJ seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani.');
  return linhas;
}

/** O texto do diagnóstico executivo (só a situação atual, a pedido da Sala em 15/12/2026): um parágrafo por linha. */
export function textosDiagnostico(d: DadosSumario, referenciaMs?: number): { situacao: string } {
  return { situacao: situacaoAtual(d, referenciaMs).join('\n') };
}
