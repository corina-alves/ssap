import { localDoPosto } from '@/conteudo/sumario-paraiba';
import { juntar, nf, quandoTexto } from './sumario-cantareira-textos';
// só tipos: as regras levam o acesso ao banco (sumario-automatico-tp), e este texto roda no navegador
import type { DadosSumario, LinhaEstrutura, LinhaPonto, Situacao } from './sumario-paraiba-regras';

/**
 * Diagnóstico executivo do Sumário Executivo do Rio Paraíba do Sul, no texto
 * do modelo da Sala (listas com "- " onde há vários itens), só com os dados
 * coletados. Desde 22/12/2026 (pedido da Sala), sem a chuva, os reservatórios,
 * Santa Cecília, a transposição e a Resolução Conjunta nº 1.382/2015:
 *   1. os pontos acima das cotas de referência (SIBH), por situação, com a
 *      tendência (posto sem leitura não entra no texto: pedido da Sala, 21/12);
 *   2. "Atenção Operacional:" posto em emergência ou extravasamento,
 *      posto acima das cotas com nível em subida e reservatório com 100% ou
 *      mais do volume útil;
 *   3. o fecho.
 * Sem a contagem de postos com leitura (pedido da Sala, 21/12). O que não veio
 * sai como "sem dado", nunca como zero ou normal. O operador edita à vontade;
 * o texto dele vale no lugar deste. Sem rede nem banco (tests/sumario-paraiba.test.ts).
 */

const pct = (v: number) => `${nf(v, 2)}%`;
/** "às 09h de 21/12/2026" */
const asDe = (ms: number) => quandoTexto(ms).replace(/^Às/, 'às').replace(' do dia ', ' de ');
/** Quantidade por extenso até dez, como no texto da Sala; acima, em algarismos. */
const NUMERO = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
const extenso = (n: number) => NUMERO[n] ?? String(n);
/** "A; B; e C" (itens com vírgulas dentro) */
const emLista = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join('; ')}; e ${xs.at(-1)}`);
/** O local do posto como no texto da Sala, com travessão ("Rio Paraitinga – Passarela"). */
const localTexto = (nome: string) => localDoPosto(nome).replace(/ - /g, ' – ');
const maiuscula = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}`;

const ROTULO: Record<Situacao, string> = {
  EXTRAVASAMENTO: 'extravasamento',
  EMERGÊNCIA: 'emergência',
  ALERTA: 'alerta',
  ATENÇÃO: 'atenção',
  NORMAL: 'normal',
};
const ORDEM: Situacao[] = ['EXTRAVASAMENTO', 'EMERGÊNCIA', 'ALERTA', 'ATENÇÃO'];
const TENDENCIA = { subida: 'com tendência de subida', queda: 'com tendência de queda', estavel: 'com nível estável' } as const;

/** Os reservatórios da tabela "Usinas com reservatórios" (para o volume útil em 100% ou mais). */
const principais = (d: DadosSumario): LinhaEstrutura[] => (d.estruturas?.linhas ?? []).filter((l) => l.tipo === 'usina_reservatorio');

// ---------------------------------------------------------------- 1. pontos acima das cotas de referência

const nomePosto = (p: LinhaPonto) => `${localTexto(p.nome)} (${p.prefixo}), em ${p.cidade}`;

function itemPonto(p: LinhaPonto): string {
  const tend = p.tendencia ? TENDENCIA[p.tendencia] : 'sem tendência (sem a leitura de 1 h antes)';
  const atraso = p.atrasado && p.lidoEm ? ` e última leitura ${asDe(Date.parse(p.lidoEm))}` : '';
  return `${nomePosto(p)}, ${tend}${atraso}`;
}

function pontos(d: DadosSumario): string {
  const p = d.pontos;
  if (!p) return 'Os postos fluviométricos com cotas de referência não foram consultados neste sumário (sem dado).';
  if (!p.ok) return `Sem dados dos postos fluviométricos do SIBH na coleta: não é possível dizer se há pontos acima das cotas de referência.`;
  if (!p.comCota) return 'Nenhum posto fluviométrico telemétrico da UGRHI 02 tem cotas de referência no SIBH.';
  // a contagem é a dos postos com cotas de referência no SIBH; o texto não diz isso (pedido da Sala, 22/12/2026)
  const base = `Dos ${p.comCota} postos fluviométricos monitorados na UGRHI 02`;
  const linhas: string[] = [];
  const n = p.linhas.length;
  if (!n) linhas.push(`${base}, nenhum apresenta nível acima das respectivas cotas de referência.`);
  else {
    linhas.push(`${base}, ${extenso(n)} ${n > 1 ? 'apresentam níveis acima das respectivas cotas de referência' : 'apresenta nível acima da respectiva cota de referência'}:`);
    for (const s of ORDEM) {
      const ps = p.linhas.filter((l) => l.situacao === s);
      if (ps.length) linhas.push(`- ${maiuscula(ROTULO[s])}: ${emLista(ps.map(itemPonto))}.`);
    }
  }
  // posto sem leitura não entra no texto (pedido da Sala, 21/12/2026): não é contado como acima das cotas nem como normal
  return linhas.join('\n');
}

// ---------------------------------------------------------------- 2. atenção operacional

function atencao(d: DadosSumario): string {
  const pts = d.pontos?.ok ? d.pontos.linhas : [];
  const graves = pts.filter((p) => p.situacao === 'EXTRAVASAMENTO' || p.situacao === 'EMERGÊNCIA');
  const subindo = pts.filter((p) => p.tendencia === 'subida' && !graves.includes(p));
  const comVolume = principais(d).filter((l) => l.volume !== null);
  const cheios = comVolume.filter((l) => l.volume! >= 100);

  const itens = [
    ...graves.map((p) => `${nomePosto(p)}, em ${ROTULO[p.situacao!]}${p.tendencia === 'subida' ? ', com tendência de subida' : ''}`),
    ...subindo.map((p) => `${nomePosto(p)}, em ${ROTULO[p.situacao!]}, com tendência de subida`),
    ...cheios.map((l) => `${l.nome}, com ${pct(l.volume!)} do volume útil`),
  ];
  const frases: string[] = [];
  // rótulo da Sala (22/12/2026): "Atenção Operacional:", sem o "Pede(m)"
  if (itens.length) frases.push(`Atenção Operacional: ${emLista(itens)}.`);

  // o que não aparece acima só é dito "não há" sobre o que foi consultado
  const nada: string[] = [];
  if (d.pontos?.ok && !graves.length && !subindo.length) {
    const semTend = pts.some((p) => p.tendencia === null);
    nada.push(`posto em emergência ou extravasamento nem acima das cotas com tendência de subida${semTend ? ' (fora os sem a leitura de 1 h antes, citados acima)' : ''}`);
  }
  if (comVolume.length && !cheios.length) nada.push('reservatório com 100% ou mais do volume útil');
  if (nada.length) frases.push(`Não há ${nada.join(', nem ')}.`);
  const falta = [!d.pontos?.ok ? 'os postos fluviométricos' : '', !comVolume.length ? 'o volume dos reservatórios' : ''].filter(Boolean);
  if (falta.length) frases.push(`Sem dado para avaliar ${juntar(falta)}.`);
  return frases.join(' ');
}

// ---------------------------------------------------------------- texto

/** O texto do diagnóstico executivo (situação atual): um assunto por parágrafo (listas em linhas com "- "). */
export function textosDiagnostico(d: DadosSumario): { situacao: string } {
  return {
    situacao: [
      pontos(d),
      atencao(d),
      'As condições de chuva, dos reservatórios e dos cursos d’água da bacia do Rio Paraíba do Sul seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani/SP-Águas.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}
