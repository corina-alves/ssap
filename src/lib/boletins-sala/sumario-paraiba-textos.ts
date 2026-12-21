import { DIAS_VARIACAO, localDoPosto } from '@/conteudo/sumario-paraiba';
import { juntar, juntarItens, nf, quandoTexto, sinal } from './sumario-cantareira-textos';
// só tipos: as regras levam o acesso ao banco (sumario-automatico-tp), e este texto roda no navegador
import type { DadosSumario, LinhaEstrutura, LinhaPonto, Referencias, Situacao } from './sumario-paraiba-regras';

/**
 * Diagnóstico executivo do Sumário Executivo do Rio Paraíba do Sul (item 7 do
 * pedido da Sala, 21/12/2026), montado só com os dados gravados no sumário, um
 * parágrafo por linha:
 *   1. chuva observada (3 h e 24 h) e prevista (24 h e 72 h) na UGRHI 02;
 *   2. volume útil dos reservatórios e a evolução em 7 dias (ONS);
 *   3. afluência e defluência, o bombeamento de Santa Cecília e a transposição
 *      Jaguari → Atibainha (SSD);
 *   4. pontos acima das cotas de referência (SIBH), com a tendência;
 *   5. o que pede atenção operacional: posto em emergência ou extravasamento,
 *      posto acima das cotas com nível em subida e reservatório com 100% ou mais
 *      do volume útil (fatos dos dados, sem limite operacional presumido; a
 *      Resolução 1.382/2015 tem tabela e texto próprios: textoReferencias);
 *   6. o fecho.
 * Os reservatórios do texto são os da tabela "Usinas com reservatórios"
 * (Paraibuna/Paraitinga, Santa Branca, Jaguari e Funil), os do diagrama. O que
 * não veio sai como "sem dado", nunca como zero, normal, parado ou fechado. O
 * operador edita à vontade; o texto dele vale no lugar deste. Sem rede nem
 * banco (tests/sumario-paraiba.test.ts).
 */

const mm = (v: number) => `${nf(v, 1)} mm`;
const vazao = (v: number | null) => (v === null ? 's/d' : nf(v, 1));
const pct = (v: number) => `${nf(v, 2)}%`;
/** "2026-12-20" → "20/12/2026" */
const dia = (iso: string) => iso.split('-').reverse().join('/');
/** "às 09h do dia 21/12/2026" */
const as = (ms: number) => quandoTexto(ms).replace(/^Às/, 'às');

const ROTULO: Record<Situacao, string> = {
  EXTRAVASAMENTO: 'extravasamento',
  EMERGÊNCIA: 'emergência',
  ALERTA: 'alerta',
  ATENÇÃO: 'atenção',
  NORMAL: 'normal',
};
const ORDEM: Situacao[] = ['EXTRAVASAMENTO', 'EMERGÊNCIA', 'ALERTA', 'ATENÇÃO'];
const TENDENCIA = { subida: 'nível em subida', queda: 'nível em queda', estavel: 'nível estável' } as const;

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
    let f = `${abre}, a chuva média observada na UGRHI 02 foi de ${juntar(com.map((c) => `${mm(c.media!)} nas últimas ${c.horas} h (${c.postos} posto${c.postos > 1 ? 's' : ''} com leitura)`))}`;
    if (sem.length) f += `, sem leitura válida dos pluviômetros nas últimas ${juntar(sem.map((c) => `${c.horas} h`))}`;
    frases.push(`${f}.`);
    const longo = com.at(-1)!;
    frases.push(
      longo.maior
        ? `O maior acumulado em ${longo.horas} h foi de ${mm(longo.maior.mm)} em ${longo.maior.cidade} (${localDoPosto(longo.maior.nome)}).`
        : `Nenhum dos ${longo.postos} postos com leitura registrou chuva nas últimas ${longo.horas} h.`,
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

// ---------------------------------------------------------------- 2. reservatórios e evolução em 7 dias

function reservatorios(d: DadosSumario): string {
  if (!d.estruturas) return 'Os reservatórios e as usinas não foram consultados neste sumário (sem dado do ONS).';
  const rs = principais(d);
  const dataOns = rs
    .map((l) => l.dia)
    .filter((x): x is string => !!x)
    .sort()
    .at(-1);
  if (!dataOns) return `Sem dado do ONS para os reservatórios ${juntar(rs.map((l) => l.nome))} nos ${DIAS_VARIACAO} dias até a data da referência.`;
  const doDia = (l: LinhaEstrutura) => (l.dia && l.dia !== dataOns ? ` (dado de ${dia(l.dia)})` : '');
  const frases: string[] = [];

  const vol = rs.filter((l) => l.volume !== null);
  const semVol = rs.filter((l) => l.volume === null);
  if (vol.length) {
    let f = `Segundo o ONS (médias diárias de ${dia(dataOns)}), o volume útil está em ${juntar(vol.map((l) => `${pct(l.volume!)} em ${l.nome}${doDia(l)}`))}`;
    if (semVol.length) f += `, sem dado de volume em ${juntar(semVol.map((l) => l.nome))}`;
    frases.push(`${f}.`);
  } else frases.push(`Sem dado de volume útil no ONS para ${juntar(rs.map((l) => l.nome))}.`);

  const comVar = rs.filter((l) => l.variacao7d !== null);
  const item = (l: LinhaEstrutura) => `${l.nome} (${sinal(l.variacao7d!, 2)} p.p.)`;
  const sobe = comVar.filter((l) => l.variacao7d! > 0);
  const desce = comVar.filter((l) => l.variacao7d! < 0);
  const igual = comVar.filter((l) => l.variacao7d === 0);
  const semVar = rs.filter((l) => l.variacao7d === null);
  const partes = [
    sobe.length ? `subiu em ${juntar(sobe.map(item))}` : '',
    desce.length ? `caiu em ${juntar(desce.map(item))}` : '',
    igual.length ? `manteve-se em ${juntar(igual.map((l) => l.nome))}` : '',
  ].filter(Boolean);
  if (partes.length) {
    let f = `Em ${DIAS_VARIACAO} dias, o armazenamento ${juntarItens(partes)}`;
    if (semVar.length) f += ` (sem dado para a variação em ${juntar(semVar.map((l) => l.nome))})`;
    frases.push(`${f}.`);
  } else frases.push(`Sem dado para a variação do armazenamento em ${DIAS_VARIACAO} dias.`);
  return frases.join(' ');
}

// ---------------------------------------------------------------- 3. afluência, defluência, Santa Cecília e transposição

function vazoes(d: DadosSumario): string {
  const frases: string[] = [];
  const rs = principais(d).filter((l) => l.dia);
  if (rs.length) {
    frases.push(`Vazões médias (afluência / defluência): ${rs.map((l) => `${l.nome} ${vazao(l.afluencia)} / ${vazao(l.defluencia)} m³/s`).join('; ')}.`);
    const ambos = rs.filter((l) => l.afluencia !== null && l.defluencia !== null);
    const nomes = (ls: LinhaEstrutura[]) => juntar(ls.map((l) => l.nome));
    const maiorAflu = ambos.filter((l) => l.afluencia! > l.defluencia!);
    const maiorDeflu = ambos.filter((l) => l.defluencia! > l.afluencia!);
    const iguais = ambos.filter((l) => l.defluencia === l.afluencia);
    const partes = [
      maiorAflu.length ? `a afluência superou a defluência em ${nomes(maiorAflu)}` : '',
      maiorDeflu.length ? `a defluência superou a afluência em ${nomes(maiorDeflu)}` : '',
      iguais.length ? `as duas foram iguais em ${nomes(iguais)}` : '',
    ].filter(Boolean);
    if (partes.length) {
      const f = juntarItens(partes);
      frases.push(`${f[0]!.toUpperCase()}${f.slice(1)}.`);
    }
  }

  const sc = d.estruturas?.linhas.find((l) => l.ons === 'PBSTAC');
  if (d.estruturas) {
    if (!sc?.dia) frases.push('Sem dado do ONS para Santa Cecília.');
    else {
      const bomb = sc.transferida !== null ? `a vazão bombeada para o Guandu foi de ${nf(sc.transferida, 1)} m³/s` : 'sem dado da vazão bombeada para o Guandu';
      const def = sc.defluencia !== null ? `a defluência para o Rio Paraíba do Sul, de ${nf(sc.defluencia, 1)} m³/s` : 'sem dado da defluência para o Rio Paraíba do Sul';
      frases.push(`Em Santa Cecília, ${bomb}, e ${def}.`);
    }
  }

  // transposição Jaguari → Atibainha (SSD 44): sem dado não é "parada"
  if (!d.diagrama) frases.push('A transposição Jaguari → Atibainha não foi consultada neste sumário (sem dado).');
  else {
    const t = d.diagrama.valores['44:3'] ?? null;
    frases.push(
      t === null
        ? 'Sem dado do SSD para a transposição Jaguari → Atibainha (o que não quer dizer que esteja parada).'
        : t.valor > 0
          ? `A transposição Jaguari → Atibainha registrou média de ${nf(t.valor, 2)} m³/s em ${dia(t.data)} (SSD).`
          : `A transposição Jaguari → Atibainha está parada (0 m³/s no SSD em ${dia(t.data)}).`,
    );
  }
  return frases.join(' ');
}

// ---------------------------------------------------------------- 4. pontos acima das cotas de referência

const nomePosto = (p: LinhaPonto) => `${localDoPosto(p.nome)} (${p.prefixo}, ${p.cidade})`;

function itemPonto(p: LinhaPonto): string {
  const tend = p.tendencia ? TENDENCIA[p.tendencia] : 'sem tendência (sem a leitura de 1 h antes)';
  const atraso = p.atrasado && p.lidoEm ? `, última leitura ${as(Date.parse(p.lidoEm))}` : '';
  return `${nomePosto(p)}, ${tend}${atraso}`;
}

function pontos(d: DadosSumario): string {
  const p = d.pontos;
  if (!p) return 'Os postos fluviométricos com cotas de referência não foram consultados neste sumário (sem dado).';
  if (!p.ok) return `Sem dados dos postos fluviométricos do SIBH na coleta: não é possível dizer se há pontos acima das cotas de referência.`;
  if (!p.comCota) return 'Nenhum posto fluviométrico telemétrico da UGRHI 02 tem cotas de referência no SIBH.';
  const base = `Dos ${p.comCota} postos fluviométricos da UGRHI 02 com cotas de referência no SIBH (${p.comLeitura} com leitura até a referência)`;
  const frases: string[] = [];
  if (!p.linhas.length) frases.push(`${base}, nenhum está acima das cotas de referência.`);
  else {
    const n = p.linhas.length;
    frases.push(`${base}, ${n} ${n > 1 ? 'estão' : 'está'} acima das cotas de referência.`);
    for (const s of ORDEM) {
      const ps = p.linhas.filter((l) => l.situacao === s);
      if (ps.length) frases.push(`Em ${ROTULO[s]}: ${ps.map(itemPonto).join('; ')}.`);
    }
  }
  if (p.semLeitura.length) frases.push(`Sem leitura nas 12 h antes da referência, e por isso sem classificação: ${juntar(p.semLeitura)}.`);
  return frases.join(' ');
}

// ---------------------------------------------------------------- 5. atenção operacional

function atencao(d: DadosSumario): string {
  const pts = d.pontos?.ok ? d.pontos.linhas : [];
  const graves = pts.filter((p) => p.situacao === 'EXTRAVASAMENTO' || p.situacao === 'EMERGÊNCIA');
  const subindo = pts.filter((p) => p.tendencia === 'subida' && !graves.includes(p));
  const rs = principais(d);
  const comVolume = rs.filter((l) => l.volume !== null);
  const cheios = comVolume.filter((l) => l.volume! >= 100);

  const itens = [
    ...graves.map((p) => `${nomePosto(p)} em ${ROTULO[p.situacao!]}${p.tendencia === 'subida' ? ', com nível em subida' : ''}`),
    ...(subindo.length ? [`nível em subida em ${juntar(subindo.map((p) => `${nomePosto(p)}, em ${ROTULO[p.situacao!]}`))}`] : []),
    ...cheios.map((l) => `${l.nome} com ${pct(l.volume!)} do volume útil`),
  ];
  const frases: string[] = [];
  if (itens.length) frases.push(`${itens.length > 1 ? 'Pedem' : 'Pede'} atenção operacional: ${itens.join('; ')}.`);

  // o que não aparece acima só é dito "não há" sobre o que foi consultado
  const nada: string[] = [];
  if (d.pontos?.ok && !graves.length && !subindo.length) {
    const semTend = pts.some((p) => p.tendencia === null);
    nada.push(`entre os postos com leitura, nenhum está em emergência ou extravasamento nem acima das cotas com nível em subida${semTend ? ' (fora os sem a leitura de 1 h antes, citados acima)' : ''}`);
  }
  if (comVolume.length && !cheios.length) nada.push(`nenhum dos reservatórios ${juntar(comVolume.map((l) => l.nome))} está com 100% ou mais do volume útil`);
  if (nada.length) {
    const f = nada.join('; ');
    frases.push(`${f[0]!.toUpperCase()}${f.slice(1)}.`);
  }
  const falta = [!d.pontos?.ok ? 'os postos fluviométricos' : '', !comVolume.length ? 'o volume dos reservatórios' : ''].filter(Boolean);
  if (falta.length) frases.push(`Sem dado para avaliar ${juntar(falta)}.`);
  return frases.join(' ');
}

// ---------------------------------------------------------------- texto

/** O texto do diagnóstico executivo (situação atual): um parágrafo por linha. */
export function textosDiagnostico(d: DadosSumario, referenciaMs: number): { situacao: string } {
  return {
    situacao: [
      chuva(d, referenciaMs),
      reservatorios(d),
      vazoes(d),
      pontos(d),
      atencao(d),
      'As condições de chuva, dos reservatórios e dos cursos d’água da bacia do Rio Paraíba do Sul seguem sendo monitoradas continuamente pela Sala de Situação Vale do Paraíba.',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

const ESTAGIO = ['', '1º', '2º', '3º'];

/**
 * Texto abaixo da tabela de referências operacionais (Resolução Conjunta nº
 * 1.382/2015): a cota de Paraibuna e o nível mínimo operacional normal (Art. 2º),
 * o volume útil abaixo do mínimo do 1º estágio (Art. 1º, V) e a defluência média
 * do dia abaixo da vazão mínima (Art. 1º, I). Sem dado não vira atendimento nem
 * descumprimento: sai como sem dado. `diaParaibuna`: dia do dado do ONS (AAAA-MM-DD).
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
  return frases.join(' ');
}
