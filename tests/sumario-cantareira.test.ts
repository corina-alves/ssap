import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  emControleDeCheias,
  estadoDoSistema,
  gradePrevisao,
  linhasPae,
  NIVEL_MAXIMO_NORMAL,
  PAE_PADRAO,
  periodoCheiaDoMes,
  periodoCheiaEm,
  POSTOS_JUSANTE_PADRAO,
  REFERENCIAS_CHEIA,
  situacaoOperacao,
} from '../src/conteudo/sumario-cantareira';
import {
  cotaReferencia,
  dataHoraBr,
  diaSp,
  lerReferencia,
  linhaPosto,
  mediaRadares,
  paraCampo,
  somaChuva,
  variacaoVolume,
} from '../src/lib/boletins-sala/sumario-cantareira-regras';
import { type LinhaPosto } from '../src/lib/boletins-sala/sumario-cantareira-regras';
import { statusDescarga, textosDiagnostico } from '../src/lib/boletins-sala/sumario-cantareira-textos';
import { somarDias } from '../src/lib/integracoes/comum';
import type { Medicao } from '../src/lib/integracoes/sibh-medicoes';

const REF = Date.parse('2026-12-14T07:00:00-03:00');
/** Posto da lista padrão pelo prefixo (a ordem da lista muda com a Sala). */
const doPrefixo = (prefixo: string) => POSTOS_JUSANTE_PADRAO.find((p) => p.prefixo.split(' / ').some((x) => x.replace(/R?T$/, '') === prefixo))!;
const H = 3_600_000;
/** Instante → data do SIBH ("2026/12/14 10:20", UTC). */
const sibh = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '/');
const med = (id: number, ms: number, cm: number | null, vazao: number | null = null): Medicao => [String(id), sibh(ms), cm, vazao];

test('chuva 24 h: soma só o posto e o período (ref − 24 h, ref], com a última leitura', () => {
  const m = [med(1, REF - 25 * H, 9), med(1, REF - 24 * H, 9), med(1, REF - 23 * H, 2.4), med(1, REF - H, 1.1), med(1, REF, 0.5), med(1, REF + 600_000, 7), med(2, REF - H, 30)];
  assert.deepEqual(somaChuva(m, 1, REF - 24 * H, REF), { mm: 4, ultima: REF });
  assert.equal(somaChuva(m, 3, REF - 24 * H, REF), null, 'radar sem leitura: sem dado (não zero)');
});

test('chuva por vários pontos de radar: média dos que têm leitura (sem leitura não conta como zero)', () => {
  const pontos = [
    { id: 1, prefixo: 'a', nome: 'A' },
    { id: 2, prefixo: 'b', nome: 'B' },
    { id: 3, prefixo: 'c', nome: 'C' },
  ];
  const m = [med(1, REF - 2 * H, 4), med(1, REF - H, 1), med(2, REF - 3 * H, 0), med(2, REF - 30 * H, 50)];
  const r = mediaRadares(m, pontos, REF - 24 * H, REF);
  assert.equal(r.mm, 2.5, '(5 + 0) / 2');
  assert.equal(r.ultima, REF - H);
  assert.deepEqual(
    r.pontos.map((p) => p.mm),
    [5, 0, null],
  );
  assert.equal(mediaRadares([], pontos, REF - 24 * H, REF).mm, null);
});

test('posto a jusante: nível, variação em 24 h, tendência, classificação e cota de referência', () => {
  const p = doPrefixo('3E-063'); // Atibaia
  const cotas = {
    atencao: 2.4,
    alerta: 2.61,
    emergencia: 2.8,
    extravasamento: 3.01,
  };
  const m = [med(p.id, REF - 24 * H - 10 * 60_000, 210), med(p.id, REF - 20 * 60_000, 265.4, 21.69), med(p.id, REF - 10 * 60_000, 266.6, 21.7)];
  const l = linhaPosto(p, m, cotas, REF);
  assert.equal(l.nivel, 2.67);
  assert.equal(l.vazao, 21.7);
  assert.equal(l.atrasado, false);
  assert.equal(l.variacao24h, 0.57, 'contra a leitura mais próxima de 24 h antes da leitura atual');
  assert.equal(l.tendencia, 'subida');
  assert.equal(l.situacao, 'ALERTA');
  assert.deepEqual(l.cotaRef, { rotulo: 'alerta', valor: 2.61 });
});

test('posto a jusante: leitura atrasada, sem cota e sem leitura', () => {
  const p = doPrefixo('3E-116');
  const atrasada = linhaPosto(p, [med(p.id, REF - 3 * H, 120)], null, REF);
  assert.equal(atrasada.nivel, 1.2);
  assert.equal(atrasada.atrasado, true);
  assert.equal(atrasada.situacao, null, 'sem cota de referência: sem classificação (não "normal")');
  assert.equal(atrasada.cotaRef, null);
  assert.equal(atrasada.tendencia, null, 'sem leitura de 24 h antes');
  const sem = linhaPosto(p, [med(p.id, REF - 13 * H, 120)], { atencao: 1, alerta: null, emergencia: null, extravasamento: null }, REF);
  assert.equal(sem.nivel, null, 'leitura de mais de 12 h antes não vale como atual');
  assert.equal(sem.situacao, null);
});

test('cota de referência: a da situação; no normal, a próxima acima do nível', () => {
  const c = { atencao: 2, alerta: null, emergencia: 4, extravasamento: 5 };
  assert.deepEqual(cotaReferencia(1.5, c, 'NORMAL'), {
    rotulo: 'atenção',
    valor: 2,
  });
  assert.deepEqual(cotaReferencia(3.1, c, 'ATENÇÃO'), {
    rotulo: 'atenção',
    valor: 2,
  });
  assert.deepEqual(cotaReferencia(4.2, c, 'EMERGÊNCIA'), {
    rotulo: 'emergência',
    valor: 4,
  });
  assert.deepEqual(cotaReferencia(null, c, null), {
    rotulo: 'atenção',
    valor: 2,
  });
  assert.equal(cotaReferencia(1, { atencao: null, alerta: null, emergencia: null, extravasamento: null }, null), null);
});

test('variação do volume: o dia do último volume menos o dia anterior a ele', () => {
  const ps = [
    { data: '2026-12-12', valor: 82.9 },
    { data: '2026-12-13', valor: 83.1 },
    { data: '2026-12-14', valor: 83.36 },
  ];
  assert.deepEqual(
    variacaoVolume(ps, '2026-12-14', (d) => somarDias(d, -1)),
    { valor: 0.26, data: '2026-12-14' },
  );
  assert.deepEqual(
    variacaoVolume(ps, '2026-12-13', (d) => somarDias(d, -1)),
    { valor: 0.2, data: '2026-12-13' },
  );
  assert.equal(
    variacaoVolume([{ data: '2026-12-14', valor: 50 }], '2026-12-14', (d) => somarDias(d, -1)),
    null,
    'sem o dia anterior',
  );
});

test('referência em Brasília: campo ↔ instante', () => {
  assert.equal(lerReferencia('2026-12-14T07:00'), REF);
  assert.equal(lerReferencia('14/12/2026 07:00'), null);
  assert.equal(paraCampo(REF), '2026-12-14T07:00');
  assert.equal(diaSp(REF - 8 * H), '2026-12-13');
  assert.equal(dataHoraBr(REF), '14/12/2026 07:00');
});

test('grade de previsão: 9 pontos em torno do centro da bacia', () => {
  const g = gradePrevisao([-23.0823, -46.5259]);
  assert.equal(g.length, 9);
  assert.deepEqual(g[4], [-23.082, -46.526]);
  assert.deepEqual(g[0], [-23.182, -46.626]);
});

// ---------------------------------------------------------------- pré-textos (sumario-cantareira-textos.ts)

const dia = (valor: number, data = '2026-12-13') => ({ valor, data });
const coleta = {
  fonte: 'teste',
  coletadoEm: '2026-12-14T10:00:00.000Z',
  ok: true,
};

test('status da descarga: só o que o SSD mostra', () => {
  assert.equal(statusDescarga({ atual: null, variacao: null }), 'Sem dado');
  assert.equal(statusDescarga({ atual: dia(0), variacao: dia(-0.5) }), 'Sem descarga');
  assert.equal(statusDescarga({ atual: dia(0.25), variacao: dia(0) }), 'Mantida');
  assert.equal(statusDescarga({ atual: dia(0.25), variacao: null }), 'Mantida');
  assert.equal(statusDescarga({ atual: dia(3), variacao: dia(2.75) }), 'Aumentada');
  assert.equal(statusDescarga({ atual: dia(1), variacao: dia(-2) }), 'Reduzida');
});

test('situação de operação (Res. 614/2010): normal até a cota de cheia, atenção até o máximo normal, emergência acima dele', () => {
  assert.equal(situacaoOperacao(819.0, 819.23, 821.88), 'normal');
  assert.equal(situacaoOperacao(819.23, 819.23, 821.88), 'normal', 'igual à cota de cheia (nível máximo operacional): normal');
  assert.equal(situacaoOperacao(820.51, 819.23, 821.88), 'atencao');
  assert.equal(situacaoOperacao(821.88, 819.23, 821.88), 'atencao', 'igual ao nível máximo normal: ainda atenção');
  assert.equal(situacaoOperacao(822.0, 819.23, 821.88), 'emergencia');
  assert.equal(situacaoOperacao(822.0, null, 821.88), 'emergencia', 'acima do máximo normal não depende da cota de cheia');
  assert.equal(situacaoOperacao(820.0, null, 821.88), null, 'sem cota de cheia não decide entre normal e atenção');
  assert.equal(situacaoOperacao(null, 819.23, 821.88), null);
  assert.equal(estadoDoSistema(['normal', 'atencao', null]), 'atencao', 'o Sistema fica na situação do reservatório mais grave');
  assert.equal(estadoDoSistema(['normal', 'emergencia', 'atencao']), 'emergencia');
  assert.equal(estadoDoSistema([null, null]), null);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(emControleDeCheias), [1, 2, 3, 4, 5, 6, 10, 11, 12], 'controle de cheias de outubro a junho (art. 1º)');
});

test('referências de cheia da Sala (22/12/2026): metas e cotas de cheia por período; situação pela regra da Sala', () => {
  const tabela = (p: 'dez-mai' | 'jun-nov') => REFERENCIAS_CHEIA[p].map((r) => [r.nome, r.meta, r.cotaAlvo, NIVEL_MAXIMO_NORMAL[r.space]]);
  assert.deepEqual(tabela('dez-mai'), [
    ['Jaguari/Jacareí', 95.7, 843.3, 844.0],
    ['Cachoeira', 69.7, 819.33, 821.88],
    ['Atibainha', 81.7, 785.9, 786.72],
    ['Paiva Castro', 87.5, 745.4, 745.61],
  ]);
  assert.deepEqual(tabela('jun-nov'), [
    ['Jaguari/Jacareí', 95.7, 843.3, 844.0],
    ['Cachoeira', 83.6, 820.253, 821.88],
    ['Atibainha', 87.0, 786.14, 786.72],
    ['Paiva Castro', 87.5, 745.4, 745.61],
  ]);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(periodoCheiaDoMes),
    ['dez-mai', 'dez-mai', 'dez-mai', 'dez-mai', 'dez-mai', 'jun-nov', 'jun-nov', 'jun-nov', 'jun-nov', 'jun-nov', 'jun-nov', 'dez-mai'],
  );
  assert.equal(periodoCheiaEm(Date.parse('2026-12-01T00:30:00-03:00')), 'dez-mai', 'mês em Brasília (em UTC já seria dezembro também)');
  assert.equal(periodoCheiaEm(Date.parse('2026-11-30T23:30:00-03:00')), 'jun-nov', 'em UTC já é dezembro; em Brasília ainda é novembro');
  assert.equal(periodoCheiaEm(Date.parse('2027-06-01T07:00:00-03:00')), 'jun-nov');
  // regra da Sala: normal abaixo da cota de cheia; atenção acima dela e abaixo do NMN; emergência acima do NMN
  const [jaguari, cachoeira, atibainha, paiva] = REFERENCIAS_CHEIA['dez-mai'];
  const sit = (r: typeof jaguari, cota: number) => situacaoOperacao(cota, r!.cotaAlvo, NIVEL_MAXIMO_NORMAL[r!.space] ?? null);
  assert.equal(sit(jaguari, 843.0), 'normal');
  assert.equal(sit(jaguari, 843.5), 'atencao', 'Jaguari/Jacareí agora tem faixa de atenção (843,30 a 844,00 m)');
  assert.equal(sit(jaguari, 844.1), 'emergencia');
  assert.equal(sit(cachoeira, 820.51), 'atencao');
  assert.equal(sit(atibainha, 784.66), 'normal');
  assert.equal(sit(paiva, 744.63), 'normal', 'com 745,40 m de cota de cheia, 744,63 m é normal (com a cota-alvo antiga, 744,38 m, era atenção)');
  assert.equal(sit(paiva, 745.7), 'emergencia');
});

test('posto a jusante: variação e tendência de 72 h (leitura mais próxima de 72 h antes, ± 30 min)', () => {
  const p = doPrefixo('3E-063');
  const m = [med(p.id, REF - 72 * H - 20 * 60_000, 300), med(p.id, REF - 24 * H, 250), med(p.id, REF - 10 * 60_000, 266)];
  const l = linhaPosto(p, m, null, REF);
  assert.equal(l.variacao24h, 0.16);
  assert.equal(l.variacao72h, -0.34, '2,66 − 3,00');
  assert.equal(l.tendencia72h, 'queda');
  const semAntes = linhaPosto(p, [med(p.id, REF - 10 * 60_000, 266)], null, REF);
  assert.equal(semAntes.variacao72h, null, 'sem leitura perto de 72 h antes: sem variação');
  assert.equal(semAntes.tendencia72h, null);
});

// ---------------------------------------------------------------- situação atual (modelo da Sala, 15/12/2026)

test('diagnóstico: situação atual no modelo da Sala (operação, descargas, uma frase por bacia e o fecho)', () => {
  const res = (nome: string, space: number, cota: number) => ({ nome, space, cota: dia(cota), volume: dia(50), afluencia: null, defluencia: null, variacao: null });
  const desc = (nome: string, space: number, q: number) => ({ nome, space, atual: dia(q, '2026-12-15'), variacao: dia(0, '2026-12-15') });
  const p = (rio: string, nome: string, situacao: LinhaPosto['situacao'], tendencia: LinhaPosto['tendencia']) =>
    ({ rio, id: 0, prefixo: '', nome, nivel: 1, vazao: null, lidoEm: null, atrasado: false, variacao24h: 0, tendencia, situacao, cotaRef: null, cotas: null }) as LinhaPosto;
  const t = textosDiagnostico(
    {
      reservatorios: { ...coleta, linhas: [res('Jaguari/Jacareí', 20, 838.66), res('Cachoeira', 15, 820.51), res('Atibainha', 12, 784.66), res('Paiva Castro', 22, 744.63)] },
      pae: { ...coleta, linhas: PAE_PADRAO },
      descargas: { ...coleta, linhas: [desc('Jaguari/Jacareí', 20, 0.25), desc('Cachoeira', 15, 0.13), desc('Atibainha', 12, 0.12), desc('Paiva Castro', 22, 0.1)] },
      postos: {
        ...coleta,
        linhas: [
          p('Rio Atibaia', 'Atibaia – Centro', 'EXTRAVASAMENTO', 'queda'),
          p('Rio Atibaia', 'Itatiba – Bairro da Ponte', 'EMERGÊNCIA', 'queda'),
          p('Rio Piracicaba', 'Piracicaba – Parque da Rua do Porto', 'EXTRAVASAMENTO', 'subida'),
          p('Rio Jaguari', 'Bragança – Guaripocaba', 'NORMAL', 'subida'),
          p('Rio Capivari', 'Rio Capivari Sabesp Monte Mor / Monte Mor', 'EMERGÊNCIA', 'subida'),
          p('Rio Jundiaí', 'Rio Jundiaí em Salto / Salto', 'ALERTA', 'subida'),
          p('Rio Juqueri', 'Franco da Rocha – F-38', 'EXTRAVASAMENTO', 'queda'),
        ],
      },
    },
    Date.parse('2026-12-15T07:00:00-03:00'),
  );
  assert.deepEqual(t.situacao.split('\n'), [
    'Às 07h do dia 15/12/2026, o Sistema Cantareira encontra-se em Operação em Atenção, com Cachoeira e Paiva Castro acima das respectivas cotas de cheia, enquanto Jaguari/Jacareí e Atibainha permanecem em Operação Normal. As vazões descarregadas permanecem em 0,25 m³/s em Jaguari/Jacareí, 0,13 m³/s em Cachoeira, 0,12 m³/s em Atibainha e 0,10 m³/s em Paiva Castro, sem alteração em relação ao dia anterior.',
    'Na bacia do Piracicaba, 2 postos encontram-se em situação de extravasamento: Atibaia – Centro, com tendência de queda, e Piracicaba – Parque da Rua do Porto, com tendência de subida. Além disso, 1 posto encontra-se em situação de emergência: Itatiba – Bairro da Ponte, com tendência de queda.',
    'Na bacia do Capivari, 1 posto encontra-se em situação de emergência: Rio Capivari Sabesp Monte Mor, com tendência de subida.',
    'Na bacia do Jundiaí, nenhum posto encontra-se em situação de extravasamento ou de emergência.',
    'As condições das represas, das descargas e dos cursos d’água nas bacias do PCJ seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani/SP-Águas.',
  ]);
});

test('diagnóstico: fora do período de controle de cheias e sem dados, sem texto inventado', () => {
  const julho = textosDiagnostico({}, Date.parse('2026-07-14T07:30:00-03:00'));
  assert.equal(
    julho.situacao,
    'Às 07h30 do dia 14/07/2026, o Sistema Cantareira está fora do período de controle de cheias (outubro a junho, Res. Conjunta ANA/DAEE nº 614/2010).\nAs condições das represas, das descargas e dos cursos d’água nas bacias do PCJ seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani/SP-Águas.',
  );
  assert.equal(
    textosDiagnostico({}).situacao,
    'As condições das represas, das descargas e dos cursos d’água nas bacias do PCJ seguem sendo monitoradas continuamente pela Sala de Situação Alfredo Pisani/SP-Águas.',
  );
});

test('referências do PAE: as 4 barragens na ordem do modelo; Jaguari/Jacareí com meta de 95,1% e cota-alvo pela Res. 614/2010', () => {
  assert.deepEqual(
    PAE_PADRAO.map((p) => p.space),
    [20, 15, 12, 22],
  );
  // sumário gravado antes da inclusão do Jaguari/Jacareí (só as 3 barragens)
  const antigas = PAE_PADRAO.filter((p) => p.space !== 20).map((p) => ({ ...p, meta: 50 }));
  const linhas = linhasPae(antigas);
  assert.deepEqual(linhas[0], { nome: 'Jaguari/Jacareí', space: 20, meta: 95.1, cotaAlvo: 844 });
  assert.deepEqual(
    linhas.slice(1).map((p) => [p.space, p.meta]),
    [
      [15, 50],
      [12, 50],
      [22, 50],
    ],
  );
  // sumário ainda sem a coleta: as 4 linhas, sem meta nem cota-alvo
  assert.deepEqual(
    linhasPae(undefined).map((p) => [p.space, p.meta, p.cotaAlvo]),
    [
      [20, null, null],
      [15, null, null],
      [12, null, null],
      [22, null, null],
    ],
  );
  // cota-alvo = nível máximo normal (844,00 m): Normal até ele, Emergência acima, sem faixa de Atenção
  assert.equal(situacaoOperacao(838.82, 844, 844), 'normal');
  assert.equal(situacaoOperacao(844, 844, 844), 'normal');
  assert.equal(situacaoOperacao(844.2, 844, 844), 'emergencia');
});
