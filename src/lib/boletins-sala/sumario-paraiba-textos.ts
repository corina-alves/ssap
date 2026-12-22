import { DIAS_VARIACAO, localDoPosto, TRANSPOSICAO_MINIMA } from '@/conteudo/sumario-paraiba';
import { juntar, juntarItens, nf, quandoTexto, sinal } from './sumario-cantareira-textos';
// só tipos: as regras levam o acesso ao banco (sumario-automatico-tp), e este texto roda no navegador
import type { DadosSumario, LinhaEstrutura, LinhaPonto, Referencias, Situacao } from './sumario-paraiba-regras';

/**
 * Diagnóstico executivo do Sumário Executivo do Rio Paraíba do Sul (item 7 do
 * pedido da Sala, 21/12/2026): desde 21/12, um resumo do sumário inteiro, na
 * ordem das seções e no texto do modelo da Sala (listas com "- " onde há
 * vários itens), só com os dados coletados:
 *   1. chuva observada (3 h e 24 h) e prevista (24 h e 72 h) na UGRHI 02;
 *   2. os reservatórios de regularização (volume útil, variação em 7 dias,
 *      afluência e defluência, ONS), Santa Cecília e a transposição (Sabesp;
 *      na falta dela, SSD);
 *   3. as referências operacionais da Resolução Conjunta nº 1.382/2015;
 *   4. os pontos acima das cotas de referência (SIBH), por situação, com a
 *      tendência (posto sem leitura não entra no texto: pedido da Sala, 21/12);
 *   5. o que pede atenção operacional: posto em emergência ou extravasamento,
 *      posto acima das cotas com nível em subida, reservatório com 100% ou mais
 *      do volume útil e o que a Resolução 1.382/2015 aponta (volume abaixo do
 *      mínimo do 1º estágio, defluência média abaixo da vazão mínima);
 *   6. o fecho.
 * Sem a contagem de postos com leitura (pedido da Sala, 21/12). O que não veio
 * sai como "sem dado" (nas listas, "—"), nunca como zero, normal, parado ou
 * fechado. O operador edita à vontade; o texto dele vale no lugar deste. Sem
 * rede nem banco (tests/sumario-paraiba.test.ts).
 */

const mm = (v: number) => `${nf(v, 1)} mm`;
const vazao = (v: number | null) => (v === null ? '—' : nf(v, 1));
const pct = (v: number) => `${nf(v, 2)}%`;
/** "2026-12-20" → "20/12/2026" */
const dia = (iso: string) => iso.split('-').reverse().join('/');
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
const ESTAGIO = ['', '1º', '2º', '3º'];

/** Os reservatórios do texto: a tabela "Usinas com reservatórios". */
const principais = (d: DadosSumario): LinhaEstrutura[] => (d.estruturas?.linhas ?? []).filter((l) => l.tipo === 'usina_reservatorio');

// ---------------------------------------------------------------- 1. chuva e previsão

function chuva(d: DadosSumario, ref: number): string {
  const h = d.hidromet;
  const abre = quandoTexto(ref);
  if (!h) return `${abre}, a chuva na UGRHI 02 não foi consultada neste sumário (sem dado).`;
  const frases: string[] = [];
  const obs = [...h.chuva].sort((a, b) => a.horas - b.horas);
  const com = obs.filter((c) => c.media !== null);
  const sem = obs.filter((c) => c.media === null);
  if (com.length) {
    let f = `${abre}, a chuva média observada na UGRHI 02 foi de ${juntar(com.map((c) => `${mm(c.media!)} nas últimas ${c.horas} h`))}`; // sem a contagem de postos (pedido da Sala, 21/12)
    if (sem.length) f += `, sem leitura válida dos pluviômetros nas últimas ${juntar(sem.map((c) => `${c.horas} h`))}`;
    frases.push(`${f}.`);
    const longo = com.at(-1)!;
    frases.push(
      longo.maior
        ? `O maior acumulado em ${longo.horas} h foi de ${mm(longo.maior.mm)} em ${longo.maior.cidade} (${localDoPosto(longo.maior.nome)}).`
        : `Nenhum pluviômetro com leitura registrou chuva nas últimas ${longo.horas} h.`,
    );
  } else if (obs.some((c) => c.semLeitura !== null))
    // o SIBH respondeu e nenhum pluviômetro tinha leitura (semLeitura null: SIBH ou cadastro sem resposta, não se sabe)
    frases.push(`${abre}, nenhum pluviômetro da UGRHI 02 tinha leitura válida nas últimas ${juntar(obs.map((c) => `${c.horas} h`))} (sem dado de chuva observada).`);
  else frases.push(`${abre}, a chuva observada na UGRHI 02 não estava disponível no SIBH na coleta (sem dado).`);

  const prev = [...h.previsao].sort((a, b) => a.horas - b.horas);
  const pc = prev.filter((p) => p.media !== null);
  const ps = prev.filter((p) => p.media === null);
  if (pc.length) {
    let f = `A previsão do Open-Meteo indica chuva média de ${juntar(pc.map((p) => `${mm(p.media!)} nas próximas ${p.horas} h`))}`;
    if (ps.length) f += ` (previsão indisponível para as próximas ${juntar(ps.map((p) => `${p.horas} h`))})`;
    frases.push(`${f}.`);
  } else frases.push('Previsão do tempo indisponível neste sumário.');
  return frases.join(' ');
}

// ---------------------------------------------------------------- 2. reservatórios, Santa Cecília e transposição

function reservatorios(d: DadosSumario): string {
  if (!d.estruturas) return 'Os reservatórios e as usinas não foram consultados neste sumário (sem dado do ONS).';
  const rs = principais(d);
  const dataOns = rs
    .map((l) => l.dia)
    .filter((x): x is string => !!x)
    .sort()
    .at(-1);
  if (!dataOns) return `Sem dado do ONS para os reservatórios ${juntar(rs.map((l) => l.nome))} nos ${DIAS_VARIACAO} dias até a data da referência.`;
  const itens = rs.map((l) => {
    if (!l.dia) return `- ${l.nome}: sem dado do ONS`;
    const vol =
      l.volume === null
        ? 'sem dado de volume útil'
        : `${pct(l.volume)} do volume útil (${l.variacao7d === null ? `sem dado da variação em ${DIAS_VARIACAO} dias` : `${sinal(l.variacao7d, 2)} p.p. em ${DIAS_VARIACAO} dias`})`;
    const aflu = l.afluencia === null ? 'sem dado de afluência' : `afluência de ${vazao(l.afluencia)} m³/s`;
    const deflu = l.defluencia === null ? 'sem dado de defluência' : `defluência de ${vazao(l.defluencia)} m³/s`;
    return `- ${l.nome}: ${vol}, ${aflu} e ${deflu}${l.dia !== dataOns ? ` (dado de ${dia(l.dia)})` : ''}`;
  });
  return [`As médias diárias de ${dia(dataOns)}, disponibilizadas pelo Sistema de Acompanhamento de Reservatórios (SAR/ONS), indicam as seguintes condições dos reservatórios de regularização da bacia do rio Paraíba do Sul:`, ...itens.map((t, i) => `${t}${i < itens.length - 1 ? ';' : '.'}`)].join('\n');
}

function bombeamento(d: DadosSumario): string {
  const frases: string[] = [];
  const sc = d.estruturas?.linhas.find((l) => l.ons === 'PBSTAC');
  if (d.estruturas) {
    if (!sc?.dia) frases.push('Sem dado do ONS para Santa Cecília.');
    else {
      const bomb = sc.transferida !== null ? `a vazão bombeada para o Guandu foi de ${nf(sc.transferida, 1)} m³/s` : 'sem dado da vazão bombeada para o Guandu';
      const def = sc.defluencia !== null ? `a defluência para o Rio Paraíba do Sul, de ${nf(sc.defluencia, 1)} m³/s` : 'sem dado da defluência para o Rio Paraíba do Sul';
      frases.push(`Em Santa Cecília, ${bomb}, e ${def}.`);
    }
  }
  // transposição Jaguari → Atibainha (chave 44:3): a Sabesp e, na falta dela, o SSD (sem a fonte: coleta de antes de 21/12/2026, só SSD); sem dado não é "parada"
  if (!d.diagrama) frases.push('A transposição Jaguari → Atibainha não foi consultada neste sumário (sem dado).');
  else {
    const t = d.diagrama.valores['44:3'] ?? null;
    const sabesp = d.diagrama.fonteTransposicao === 'Sabesp';
    // sem operação: abaixo de TRANSPOSICAO_MINIMA (leitura residual conta como sem operação)
    const u = d.diagrama.ultimaTransposicao;
    const zero = (v: number) => (v === 0 ? '0' : nf(v, 2));
    frases.push(
      t === null
        ? 'Sem dado da Sabesp nem do SSD para a transposição Jaguari → Atibainha (o que não quer dizer que esteja parada).'
        : t.valor >= TRANSPOSICAO_MINIMA
          ? sabesp
            ? `A transposição Jaguari → Atibainha registrou média de ${nf(t.valor, 2)} m³/s nas 24 h até as 07h de ${dia(t.data)} (Sabesp).`
            : `A transposição Jaguari → Atibainha registrou média de ${nf(t.valor, 2)} m³/s em ${dia(t.data)} (SSD).`
          : u?.ultima
            ? // texto da Sala (21/12/2026); o valor é o do último dia com operação, o dia antes do "desde"
              `A transposição Jaguari–Atibainha permanece sem operação desde ${dia(u.desde)}; o último valor de vazão transposta, de ${nf(u.ultima.valor, 2)} m³/s, foi registrado em ${dia(u.ultima.data)}.`
            : u
              ? `A transposição Jaguari–Atibainha permanece sem operação, sem vazão transposta registrada desde ${dia(u.desde)} (início dos dados consultados).`
              : u === null
                ? `A transposição Jaguari–Atibainha está sem operação (${zero(t.valor)} m³/s ${sabesp ? `na Sabesp nas 24 h até as 07h de ${dia(t.data)}` : `no SSD em ${dia(t.data)}`}), sem dado da data do último valor de vazão transposta.`
                : // coleta sem a procura da última operação (de antes de 21/12/2026)
                  sabesp
                  ? `A transposição Jaguari → Atibainha está parada (${zero(t.valor)} m³/s na Sabesp nas 24 h até as 07h de ${dia(t.data)}).`
                  : `A transposição Jaguari → Atibainha está parada (${zero(t.valor)} m³/s no SSD em ${dia(t.data)}).`,
    );
  }
  return frases.join(' ');
}

// ---------------------------------------------------------------- 3. referências operacionais (Resolução 1.382/2015)

/** O que a resolução aponta: volume abaixo do mínimo do 1º estágio e defluência média abaixo da vazão mínima. */
function foraDaResolucao(d: DadosSumario) {
  const r = d.estruturas?.referencias;
  return {
    volume: (r?.linhas ?? []).filter((l) => l.vuMinimo1 !== null && l.volume !== null && (l.faixa ?? 0) > 0),
    vazao: (r?.linhas ?? []).filter((l) => l.defluencia !== null && l.defluencia < l.minima),
  };
}

function referencias(d: DadosSumario): string {
  const r = d.estruturas?.referencias;
  if (!r) return ''; // estruturas não consultadas: já dito no parágrafo dos reservatórios
  const fora = foraDaResolucao(d);
  const comEstagio = r.linhas.filter((l) => l.vuMinimo1 !== null);
  const comVolume = comEstagio.filter((l) => l.volume !== null);
  const semVolume = comEstagio.filter((l) => l.volume === null).map((l) => l.nome);
  const semDefluencia = r.linhas.filter((l) => l.defluencia === null).map((l) => l.nome);
  const p = r.paraibuna;
  const partes = [
    fora.volume.length
      ? `volume útil abaixo do mínimo do 1º estágio em ${juntar(fora.volume.map((l) => `${l.nome} (${pct(l.volume!)}; mínimo de ${l.vuMinimo1}%${l.faixa! > 1 ? `, abaixo também do mínimo do ${ESTAGIO[l.faixa!]} estágio` : ''})`))}`
      : comVolume.length
        ? `volume útil no mínimo do 1º estágio ou acima em ${juntar(comVolume.map((l) => l.nome))}`
        : '',
    p.folga === null || p.cota === null
      ? 'sem dado de cota de Paraibuna para o mínimo operacional normal'
      : `cota de Paraibuna ${p.folga === 0 ? 'no' : `${nf(Math.abs(p.folga), 2)} m ${p.folga > 0 ? 'acima do' : 'abaixo do'}`} mínimo operacional normal (${nf(p.minimo, 2)} m)`,
    fora.vazao.length
      ? `defluência média do dia abaixo da vazão mínima em ${juntar(fora.vazao.map((l) => `${l.nome} (${vazao(l.defluencia)} m³/s; mínima de ${l.minima} m³/s)`))}`
      : r.linhas.some((l) => l.defluencia !== null)
        ? 'nenhuma defluência média do dia abaixo da vazão mínima'
        : '',
    semVolume.length ? `sem dado de volume útil em ${juntar(semVolume)}` : '',
    semDefluencia.length ? `sem dado de defluência em ${juntar(semDefluencia)}` : '',
  ].filter(Boolean);
  return `Referências operacionais (Resolução Conjunta nº 1.382/2015): ${emLista(partes)}.`;
}

// ---------------------------------------------------------------- 4. pontos acima das cotas de referência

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
  const base = `Dos ${p.comCota} postos fluviométricos monitorados na UGRHI 02 com cotas de referência cadastradas no SIBH`;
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

// ---------------------------------------------------------------- 5. atenção operacional

function atencao(d: DadosSumario): string {
  const pts = d.pontos?.ok ? d.pontos.linhas : [];
  const graves = pts.filter((p) => p.situacao === 'EXTRAVASAMENTO' || p.situacao === 'EMERGÊNCIA');
  const subindo = pts.filter((p) => p.tendencia === 'subida' && !graves.includes(p));
  const rs = principais(d);
  const comVolume = rs.filter((l) => l.volume !== null);
  const cheios = comVolume.filter((l) => l.volume! >= 100);
  const fora = foraDaResolucao(d);

  const itens = [
    ...graves.map((p) => `${nomePosto(p)}, em ${ROTULO[p.situacao!]}${p.tendencia === 'subida' ? ', com tendência de subida' : ''}`),
    ...subindo.map((p) => `${nomePosto(p)}, em ${ROTULO[p.situacao!]}, com tendência de subida`),
    ...cheios.map((l) => `${l.nome}, com ${pct(l.volume!)} do volume útil`),
    ...fora.volume.map((l) => `${l.nome}, com volume útil abaixo do mínimo do 1º estágio da Resolução 1.382/2015`),
    ...fora.vazao.map((l) => `${l.nome}, com defluência média do dia abaixo da vazão mínima da Resolução 1.382/2015`),
  ];
  const frases: string[] = [];
  if (itens.length) frases.push(`${itens.length > 1 ? 'Pedem' : 'Pede'} atenção operacional: ${emLista(itens)}.`);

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

/** O texto do diagnóstico executivo (situação atual): um resumo do sumário, um assunto por parágrafo (listas em linhas com "- "). */
export function textosDiagnostico(d: DadosSumario, referenciaMs: number): { situacao: string } {
  return {
    situacao: [
      chuva(d, referenciaMs),
      [reservatorios(d), bombeamento(d)].filter(Boolean).join('\n'),
      referencias(d),
      pontos(d),
      atencao(d),
      'As condições de chuva, dos reservatórios e dos cursos d’água da bacia do Rio Paraíba do Sul seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/**
 * Texto abaixo da tabela de referências operacionais (Resolução Conjunta nº
 * 1.382/2015): a cota de Paraibuna e o nível mínimo operacional normal (Art. 2º),
 * o volume útil abaixo do mínimo do 1º estágio (Art. 1º, V) e a defluência média
 * do dia abaixo da vazão mínima (Art. 1º, I). Sem dado não vira atendimento nem
 * descumprimento: sai como sem dado. `diaParaibuna`: dia do dado do ONS (AAAA-MM-DD).
 * Uma frase por linha: o texto fica numa caixa de destaque abaixo da tabela.
 */
export function textoReferencias(r: Referencias | undefined, diaParaibuna: string | null): string {
  if (!r) return '';
  const p = r.paraibuna;
  const quando = diaParaibuna ? ` (média de ${diaParaibuna.split('-').reverse().join('/')})` : '';
  const frases = [
    p.cota === null || p.folga === null
      ? `Paraibuna: sem dado de cota no ONS para comparar com o nível mínimo operacional normal (${nf(p.minimo, 2)} m).`
      : `Paraibuna: cota de ${nf(p.cota, 2)} m${quando}, ${p.folga === 0 ? 'no' : `${nf(Math.abs(p.folga), 2)} m ${p.folga > 0 ? 'acima do' : 'abaixo do'}`} mínimo operacional normal (${nf(p.minimo, 2)} m).`,
  ];
  const comEstagio = r.linhas.filter((l) => l.vuMinimo1 !== null);
  const abaixo = comEstagio.filter((l) => l.volume !== null && (l.faixa ?? 0) > 0);
  const comVolume = comEstagio.filter((l) => l.volume !== null).map((l) => l.nome);
  const semVolume = comEstagio.filter((l) => l.volume === null).map((l) => l.nome);
  if (abaixo.length) {
    const item = (l: (typeof abaixo)[number]) =>
      `${l.nome} (${nf(l.volume!, 2)}%; mínimo de ${l.vuMinimo1}%${l.faixa! > 1 ? `, abaixo também do mínimo do ${ESTAGIO[l.faixa!]} estágio` : ''})`;
    frases.push(`Volume útil abaixo do mínimo de referência do 1º estágio: ${juntar(abaixo.map(item))}.`);
  } else if (comVolume.length) {
    frases.push(`${juntar(comVolume)} com volume útil no mínimo do 1º estágio ou acima.`);
  }
  if (semVolume.length) frases.push(`Sem dado de volume útil para comparar com os estágios: ${juntar(semVolume)}.`);
  const vazaoAbaixo = r.linhas.filter((l) => l.defluencia !== null && l.defluencia < l.minima);
  if (vazaoAbaixo.length) {
    frases.push(
      `Defluência média do dia abaixo da vazão mínima da resolução: ${juntar(vazaoAbaixo.map((l) => `${l.nome} (${nf(l.defluencia!, 1)} m³/s; mínima de ${l.minima} m³/s)`))}.`,
    );
  }
  return frases.join('\n');
}
