import { emControleDeCheias, estadoDoSistema, NIVEL_MAXIMO_NORMAL, RES_614, ROTULO_OPERACAO, situacaoOperacao, type SituacaoOperacao } from '@/conteudo/sumario-cantareira';
import type { AreaChuva, DadosSumario, LinhaDescarga, LinhaPosto, ValorDia } from './sumario-cantareira-regras';

/**
 * Pré-textos do Sumário Executivo do Sistema Cantareira (diagnóstico executivo
 * e status das descargas), montados só com os dados coletados: sem regra
 * operacional presumida e sem dado inventado. Falta de dado também vira texto
 * ("sem dado do radar", "sem leitura"). O operador edita à vontade; o texto
 * dele vale no lugar deste. Sem rede nem banco: roda na tela e nos testes
 * (tests/sumario-cantareira.test.ts).
 */

const nf = (n: number, casas: number) =>
  n.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
const sinal = (n: number, casas: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), casas)}`;
const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** "a, b e c" */
export const juntar = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

/** Nome curto de cada área da tabela de condições hidrometeorológicas, para o texto. */
const AREA: Record<string, string> = {
  atibaia: 'bacia do posto Atibaia',
  valinhos: 'bacia do posto Valinhos',
  piracicaba: 'Bacia do Rio Piracicaba',
};
const nomeArea = (a: AreaChuva) => AREA[a.chave] ?? a.rotulo;
const onde = (a: AreaChuva) => (AREA[a.chave] ? `na ${AREA[a.chave]}` : `em ${a.rotulo}`);

const SITUACAO_TEXTO: Record<string, string> = {
  ATENÇÃO: 'atenção',
  ALERTA: 'alerta',
  EMERGÊNCIA: 'emergência',
  EXTRAVASAMENTO: 'extravasamento',
};
/** Da mais grave para a menos grave (para listar primeiro o que pede atenção). */
const GRAVIDADE = ['EXTRAVASAMENTO', 'EMERGÊNCIA', 'ALERTA', 'ATENÇÃO'];
const posto = (p: LinhaPosto) => `${p.prefixo} ${p.nome} (${p.rio})`;

/** Status da descarga pelo dado do SSD (o que aconteceu, não o que vai acontecer). */
export function statusDescarga(l: Pick<LinhaDescarga, 'atual' | 'variacao'>): string {
  if (!l.atual) return 'Sem dado';
  if (l.atual.valor === 0) return 'Sem descarga';
  if (!l.variacao || l.variacao.valor === 0) return 'Mantida';
  return l.variacao.valor > 0 ? 'Aumentada' : 'Reduzida';
}

/** Data mais recente de uma lista de valores diários. */
const ultimaData = (vs: ValorDia[]) =>
  vs
    .map((v) => v?.data)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);

// ---------------------------------------------------------------- situação de operação (Res. ANA/DAEE 614/2010)

type Operacao = { nome: string; sit: SituacaoOperacao | null; cota: number | null; alvo: number | null; maxNormal: number | null };

/**
 * Situação de operação de cada barragem da tabela de referências e do Sistema
 * (o mais grave; Jaguari-Jacareí só pelo nível máximo normal), com a cota
 * atual do Sistema Produtor e a cota-alvo gravada no sumário. foraDoPeriodo:
 * referência de julho a setembro (a resolução vale de outubro a junho).
 */
function operacao(d: DadosSumario, referenciaMs?: number) {
  const mes = referenciaMs === undefined ? null : Number(new Date(referenciaMs - 3 * 3_600_000).toISOString().slice(5, 7));
  if (mes !== null && !emControleDeCheias(mes)) return { foraDoPeriodo: true, estado: null, linhas: [] as Operacao[] };
  const cotaDe = (space: number) => d.reservatorios?.linhas.find((r) => r.space === space)?.cota?.valor ?? null;
  const linhas: Operacao[] = (d.pae?.linhas ?? []).map((p) => {
    const cota = cotaDe(p.space);
    const maxNormal = NIVEL_MAXIMO_NORMAL[p.space] ?? null;
    return { nome: p.nome, sit: situacaoOperacao(cota, p.cotaAlvo, maxNormal), cota, alvo: p.cotaAlvo, maxNormal };
  });
  const jaguari = situacaoOperacao(cotaDe(20), null, NIVEL_MAXIMO_NORMAL[20] ?? null);
  if (jaguari) linhas.push({ nome: 'Jaguari/Jacareí', sit: jaguari, cota: cotaDe(20), alvo: null, maxNormal: NIVEL_MAXIMO_NORMAL[20] ?? null });
  return { foraDoPeriodo: false, estado: estadoDoSistema(linhas.map((l) => l.sit)), linhas };
}

/** "Cachoeira acima da cota-alvo (cota 820,51 m; cota-alvo 819,23 m)" */
function porQue(o: Operacao): string {
  if (o.sit === 'emergencia') return `${o.nome} acima do nível máximo normal (cota ${nf(o.cota!, 2)} m; máximo normal ${nf(o.maxNormal!, 2)} m)`;
  return `${o.nome} acima da cota-alvo (cota ${nf(o.cota!, 2)} m; cota-alvo ${nf(o.alvo!, 2)} m)`;
}

// ---------------------------------------------------------------- situação atual

function situacaoAtual(d: DadosSumario, referenciaMs?: number): string[] {
  const linhas: string[] = [];

  const res = (d.reservatorios?.linhas ?? []).filter((l) => l.volume);
  if (res.length) {
    const partes = res.map((l) => {
      const v = l.variacao;
      const dia = !v ? '' : v.valor === 0 ? ', estável no dia' : `, ${sinal(v.valor, 2)} p.p. no dia`;
      return `${l.nome} ${nf(l.volume!.valor, 1)}%${l.cota ? ` (cota ${nf(l.cota.valor, 2)} m${dia})` : dia ? ` (${dia.slice(2)})` : ''}`;
    });
    linhas.push(`Volume útil das represas (Sistema Produtor/Sabesp, ${diaMes(ultimaData(res.map((l) => l.volume))!)}): ${juntar(partes)}.`);
  } else if (d.reservatorios) linhas.push('Represas: sem dado do Sistema Produtor/Sabesp até a referência.');

  const op = operacao(d, referenciaMs);
  if (op.foraDoPeriodo) linhas.push(`Fora do período de controle de cheias (outubro a junho, ${RES_614}).`);
  else if (op.estado) {
    const fora = op.linhas.filter((o) => o.sit === 'emergencia' || o.sit === 'atencao').sort((a, b) => (a.sit === b.sit ? 0 : a.sit === 'emergencia' ? -1 : 1));
    const normais = op.linhas.filter((o) => o.sit === 'normal').map((o) => o.nome);
    const partes = [fora.length ? ` — ${juntar(fora.map(porQue))}` : '', normais.length ? `${fora.length ? '; ' : ' — '}${juntar(normais)} em Operação Normal` : ''];
    linhas.push(`Situação de operação para controle de cheias (${RES_614}): Sistema Cantareira em ${ROTULO_OPERACAO[op.estado]}${partes.join('')}.`);
  }

  const desc = (d.descargas?.linhas ?? []).filter((l) => l.atual);
  if (desc.length) {
    const vazoes = desc.map((l) => `${l.nome} ${nf(l.atual!.valor, 2)} m³/s`);
    const mudou = desc
      .filter((l) => l.variacao && l.variacao.valor !== 0)
      .map((l) => `${l.variacao!.valor > 0 ? 'aumento' : 'redução'} em ${l.nome} (${sinal(l.variacao!.valor, 2)} m³/s)`);
    const comparou = desc.some((l) => l.variacao);
    const resto = mudou.length ? `, com ${juntar(mudou)} em relação ao dia anterior` : comparou ? ', sem alteração em relação ao dia anterior' : '';
    linhas.push(`Vazões descarregadas (média diária, Sistema Produtor/Sabesp, ${diaMes(ultimaData(desc.map((l) => l.atual))!)}): ${juntar(vazoes)}${resto}.`);
  } else if (d.descargas) linhas.push('Vazões descarregadas: sem dado do Sistema Produtor/Sabesp até a referência.');

  const areas = d.hidromet?.areas ?? [];
  if (areas.length) {
    // área com vários pontos de radar (Rio Piracicaba): quantos entraram na média e o maior acumulado, se passar da média
    const detalhe = (a: AreaChuva) => {
      if (a.origem !== 'radares') return '';
      const com = (a.pontosRadar ?? []).filter((p) => p.mm !== null);
      const maior = com.reduce<(typeof com)[number] | null>((m, p) => (!m || p.mm! > m.mm! ? p : m), null);
      const max = maior && maior.mm! > a.chuva24h! ? `; máximo de ${nf(maior.mm!, 1)} mm na ${maior.nome.replace(/^Bacia /, 'bacia ')}` : '';
      return ` (média de ${com.length} pontos de radar ao longo do rio${max})`;
    };
    const com = areas.filter((a) => a.chuva24h !== null).map((a) => `${nf(a.chuva24h!, 1)} mm ${onde(a)}${detalhe(a)}`);
    const sem = areas.filter((a) => a.chuva24h === null).map(nomeArea);
    const partes = [juntar(com), sem.length ? `sem dado do radar: ${juntar(sem)}` : ''];
    linhas.push(`Chuva acumulada nas últimas 24 h (SIBH): ${partes.filter(Boolean).join('; ')}.`);
  }

  const postos = d.postos?.linhas ?? [];
  if (postos.length) {
    const fora = postos
      .filter((p) => p.situacao && p.situacao !== 'NORMAL')
      .sort((a, b) => GRAVIDADE.indexOf(a.situacao!) - GRAVIDADE.indexOf(b.situacao!))
      .map(
        (p) =>
          `${posto(p)} em ${SITUACAO_TEXTO[p.situacao!]}, nível ${nf(p.nivel!, 2)} m${p.tendencia === 'subida' ? ' e em subida' : p.tendencia === 'queda' ? ' e em queda' : ''}`,
      );
    const normais = postos.filter((p) => p.situacao === 'NORMAL').length;
    const semCota = postos.filter((p) => p.nivel !== null && !p.situacao).map(posto);
    const semDado = postos.filter((p) => p.nivel === null).map(posto);
    const partes = [
      ...fora,
      !normais
        ? ''
        : fora.length
          ? `demais postos com cota de referência (${normais}) em situação normal`
          : `${normais === 1 ? 'posto' : `todos os ${normais} postos`} com cota de referência em situação normal`,
      semCota.length ? `sem cota de referência no SIBH: ${juntar(semCota)}` : '',
      semDado.length ? `sem leitura: ${juntar(semDado)}` : '',
    ].filter(Boolean);
    linhas.push(`Postos a jusante: ${partes.join('; ')}.`);
  }
  return linhas;
}

// ---------------------------------------------------------------- próximas 72 horas

function proximas72h(d: DadosSumario): string[] {
  const linhas: string[] = [];
  const areas = (d.hidromet?.areas ?? []).filter((a) => a.previsao72h !== null);
  if (areas.length) {
    if (areas.every((a) => a.previsao72h! < 1)) linhas.push('Previsão de chuva (Open-Meteo): menos de 1 mm nas próximas 72 h em todas as áreas.');
    else {
      const em72 = areas.map((a) => `${nf(a.previsao72h!, 1)} mm ${onde(a)}`);
      const com24 = areas.filter((a) => a.previsao24h !== null);
      const em24 = com24.length === areas.length ? `; nas próximas 24 h: ${juntar(com24.map((a) => `${nf(a.previsao24h!, 1)} mm`))}, respectivamente` : '';
      linhas.push(`Previsão de chuva acumulada em 72 h (Open-Meteo): ${juntar(em72)}${em24}.`);
    }
  } else if (d.hidromet) linhas.push('Previsão de chuva: indisponível na coleta (Open-Meteo).');

  const postos = (d.postos?.linhas ?? []).filter((p) => p.variacao24h !== null);
  const sobe = postos.filter((p) => p.tendencia === 'subida').map((p) => `${p.prefixo} ${p.nome} (${sinal(p.variacao24h!, 2)} m)`);
  const desce = postos.filter((p) => p.tendencia === 'queda').map((p) => `${p.prefixo} ${p.nome} (${sinal(p.variacao24h!, 2)} m)`);
  if (sobe.length || desce.length) {
    const partes = [sobe.length && `em subida em ${juntar(sobe)}`, desce.length && `em queda em ${juntar(desce)}`].filter(Boolean);
    linhas.push(`Tendência dos níveis nas últimas 24 h: ${partes.join('; ')}${postos.length > sobe.length + desce.length ? '; estável nos demais' : ''}.`);
  } else if (postos.length) linhas.push('Níveis estáveis nos postos a jusante nas últimas 24 h.');

  linhas.push('Programação das descargas: conforme a tabela de execução e programação, a confirmar com o empreendedor.');
  return linhas;
}

// ---------------------------------------------------------------- encaminhamentos

function encaminhamentos(d: DadosSumario, referenciaMs?: number): string[] {
  const linhas: string[] = [];
  const op = operacao(d, referenciaMs);
  const emAtencao = op.linhas.filter((o) => o.sit === 'atencao').map((o) => o.nome);
  const emEmergencia = op.linhas.filter((o) => o.sit === 'emergencia').map((o) => o.nome);
  if (emEmergencia.length)
    linhas.push(
      `${juntar(emEmergencia)} em Operação em Emergência: operação pelo Plano de Contingência da Sabesp para o Sistema Cantareira, aprovado pelo DAEE, até o retorno aos níveis máximos normais (${RES_614}, art. 5º).`,
    );
  if (emAtencao.length)
    linhas.push(
      `${juntar(emAtencao)} em Operação em Atenção: retorno às cotas-alvo (níveis máximos operacionais) sem violar as vazões de restrição para jusante, considerando a previsão de tempo de curto prazo e as vazões incrementais nos pontos de controle (${RES_614}, art. 4º).`,
    );
  if (!op.foraDoPeriodo && op.estado)
    linhas.push(`Acompanhamento da Declaração de Situação de Operação do Sistema Cantareira para Controle de Cheias, emitida diariamente pela Sabesp (${RES_614}, art. 2º, §1º).`);
  const postos = d.postos?.linhas ?? [];
  const graves = postos.filter((p) => p.situacao && ['ALERTA', 'EMERGÊNCIA', 'EXTRAVASAMENTO'].includes(p.situacao));
  const atencao = postos.filter((p) => p.situacao === 'ATENÇÃO');
  if (graves.length)
    linhas.push(
      `Acompanhamento contínuo de ${juntar(graves.map((p) => `${p.prefixo} ${p.nome} (${SITUACAO_TEXTO[p.situacao!]})`))}, com informação à Defesa Civil e aos municípios a jusante.`,
    );
  if (atencao.length) linhas.push(`Acompanhamento da evolução dos níveis em ${juntar(atencao.map((p) => `${p.prefixo} ${p.nome}`))} (atenção).`);

  const faltas = [
    ...(d.hidromet?.areas ?? [])
      .filter((a) => a.chuva24h === null)
      .map((a) => (a.origem === 'radares' ? `pontos de radar da ${nomeArea(a)}` : `radar ${a.radar.prefixo} (${a.rotulo})`)),
    ...postos.filter((p) => p.nivel === null).map((p) => `posto ${p.prefixo} ${p.nome} (sem leitura nas 12 h antes da referência)`),
    ...postos.filter((p) => p.nivel !== null && p.atrasado).map((p) => `posto ${p.prefixo} ${p.nome} (leitura atrasada)`),
  ];
  if (faltas.length) linhas.push(`Verificação da transmissão de dados: ${juntar(faltas)}.`);

  linhas.push('Confirmação com o empreendedor da programação das descargas e do horário de cada alteração.');
  linhas.push('Monitoramento dos reservatórios, das descargas e dos postos a jusante pela Sala de Situação, com atualização deste sumário a cada nova leitura relevante.');
  return linhas;
}

/** Os três textos do diagnóstico executivo (uma linha por assunto). */
export function textosDiagnostico(
  d: DadosSumario,
  referenciaMs?: number,
): {
  situacao: string;
  proximas: string;
  encaminhamentos: string;
} {
  return {
    situacao: situacaoAtual(d, referenciaMs).join('\n'),
    proximas: proximas72h(d).join('\n'),
    encaminhamentos: encaminhamentos(d, referenciaMs).join('\n'),
  };
}
