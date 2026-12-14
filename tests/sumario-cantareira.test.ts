import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emControleDeCheias, estadoDoSistema, gradePrevisao, PAE_PADRAO, POSTOS_JUSANTE_PADRAO, situacaoOperacao } from '../src/conteudo/sumario-cantareira';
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
const doPrefixo = (prefixo: string) => POSTOS_JUSANTE_PADRAO.find((p) => p.prefixo === prefixo)!;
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
const postoTexto = (prefixo: string, m: Partial<LinhaPosto>): LinhaPosto => ({
  ...doPrefixo(prefixo),
  nivel: 1,
  vazao: null,
  lidoEm: '2026-12-14T09:50:00.000Z',
  atrasado: false,
  variacao24h: 0,
  tendencia: 'estavel',
  situacao: 'NORMAL',
  cotaRef: null,
  cotas: null,
  ...m,
});

test('status da descarga: só o que o SSD mostra', () => {
  assert.equal(statusDescarga({ atual: null, variacao: null }), 'Sem dado');
  assert.equal(statusDescarga({ atual: dia(0), variacao: dia(-0.5) }), 'Sem descarga');
  assert.equal(statusDescarga({ atual: dia(0.25), variacao: dia(0) }), 'Mantida');
  assert.equal(statusDescarga({ atual: dia(0.25), variacao: null }), 'Mantida');
  assert.equal(statusDescarga({ atual: dia(3), variacao: dia(2.75) }), 'Aumentada');
  assert.equal(statusDescarga({ atual: dia(1), variacao: dia(-2) }), 'Reduzida');
});

test('diagnóstico: situação atual, próximas 72 h e encaminhamentos a partir dos dados', () => {
  const t = textosDiagnostico({
    reservatorios: {
      ...coleta,
      linhas: [
        {
          nome: 'Jaguari/Jacareí',
          space: 20,
          cota: dia(840.12),
          volume: dia(45.2),
          afluencia: null,
          defluencia: null,
          variacao: dia(-0.1),
        },
        {
          nome: 'Cachoeira',
          space: 15,
          cota: dia(815.5),
          volume: dia(60.1),
          afluencia: null,
          defluencia: null,
          variacao: dia(0),
        },
      ],
    },
    descargas: {
      ...coleta,
      linhas: [
        {
          nome: 'Jaguari/Jacareí',
          space: 20,
          atual: dia(0.25),
          variacao: dia(0),
        },
        { nome: 'Cachoeira', space: 15, atual: dia(3), variacao: dia(2.87) },
      ],
    },
    hidromet: {
      ...coleta,
      areas: [
        {
          chave: 'atibaia',
          rotulo: 'Bacia de contribuição – Posto Atibaia',
          radar: { id: 35808, prefixo: '1000971' },
          chuva24h: 12.3,
          ultimaLeitura: null,
          previsao24h: 5,
          previsao72h: 25,
          pontosPrevisao: 9,
        },
        {
          chave: 'valinhos',
          rotulo: 'Bacia de contribuição – Posto Valinhos',
          radar: { id: 35839, prefixo: '1000969' },
          chuva24h: null,
          ultimaLeitura: null,
          previsao24h: 2,
          previsao72h: 8,
          pontosPrevisao: 9,
        },
        {
          chave: 'piracicaba',
          rotulo: 'Bacia do Rio Piracicaba',
          radar: { id: 35810, prefixo: '10002724' },
          origem: 'radares',
          pontosRadar: [
            {
              id: 35834,
              prefixo: '1000909',
              nome: 'Bacia Jaguari/Jacareí',
              mm: 3,
            },
            { id: 35808, prefixo: '1000971', nome: 'Bacia Atibaia', mm: 0 },
            {
              id: 35810,
              prefixo: '10002724',
              nome: 'Bacia Piracicaba',
              mm: null,
            },
          ],
          chuva24h: 1.5,
          ultimaLeitura: null,
          previsao24h: 1,
          previsao72h: 10.5,
          pontosPrevisao: 9,
        },
      ],
    },
    postos: {
      ...coleta,
      linhas: [
        postoTexto('3E-063', {
          nivel: 3.21,
          situacao: 'EXTRAVASAMENTO',
          tendencia: 'subida',
          variacao24h: 0.35,
        }),
        postoTexto('3D-007', {}),
        postoTexto('3E-116', { situacao: null }),
        postoTexto('4D-015', {
          nivel: null,
          situacao: null,
          variacao24h: null,
          tendencia: null,
        }),
      ],
    },
  });
  assert.equal(
    t.situacao,
    [
      'Volume útil das represas (Sistema Produtor/Sabesp, 13/12): Jaguari/Jacareí 45,2% (cota 840,12 m, −0,10 p.p. no dia) e Cachoeira 60,1% (cota 815,50 m, estável no dia).',
      'Vazões descarregadas (média diária, Sistema Produtor/Sabesp, 13/12): Jaguari/Jacareí 0,25 m³/s e Cachoeira 3,00 m³/s, com aumento em Cachoeira (+2,87 m³/s) em relação ao dia anterior.',
      'Chuva acumulada nas últimas 24 h (SIBH): 12,3 mm na bacia do posto Atibaia e 1,5 mm na Bacia do Rio Piracicaba (média de 2 pontos de radar ao longo do rio; máximo de 3,0 mm na bacia Jaguari/Jacareí); sem dado do radar: bacia do posto Valinhos.',
      'Postos a jusante: 3E-063 Atibaia – Centro (Rio Atibaia) em extravasamento, nível 3,21 m e em subida; demais postos com cota de referência (1) em situação normal; sem cota de referência no SIBH: 3E-116 Captação Piracaia (Rio Cachoeira); sem leitura: 4D-015 Piracicaba – Parque da Rua do Porto (Rio Piracicaba).',
    ].join('\n'),
  );
  assert.equal(
    t.proximas,
    [
      'Previsão de chuva acumulada em 72 h (Open-Meteo): 25,0 mm na bacia do posto Atibaia, 8,0 mm na bacia do posto Valinhos e 10,5 mm na Bacia do Rio Piracicaba; nas próximas 24 h: 5,0 mm, 2,0 mm e 1,0 mm, respectivamente.',
      'Tendência dos níveis nas últimas 24 h: em subida em 3E-063 Atibaia – Centro (+0,35 m); estável nos demais.',
      'Programação das descargas: conforme a tabela de execução e programação, a confirmar com o empreendedor.',
    ].join('\n'),
  );
  assert.match(t.encaminhamentos, /^Acompanhamento contínuo de 3E-063 Atibaia – Centro \(extravasamento\), com informação à Defesa Civil/);
  assert.match(
    t.encaminhamentos,
    /Verificação da transmissão de dados: radar 1000969 \(Bacia de contribuição – Posto Valinhos\) e posto 4D-015 Piracicaba – Parque da Rua do Porto \(sem leitura/,
  );
});

test('diagnóstico: sem dados coletados, sem texto inventado', () => {
  const t = textosDiagnostico({});
  assert.equal(t.situacao, '');
  assert.equal(t.proximas, 'Programação das descargas: conforme a tabela de execução e programação, a confirmar com o empreendedor.');
  assert.doesNotMatch(t.encaminhamentos, /Defesa Civil|Verificação/);
});

// ---------------------------------------------------------------- Res. Conjunta ANA/DAEE 614/2010

test('situação de operação (Res. 614/2010): normal até a cota-alvo, atenção até o máximo normal, emergência acima dele', () => {
  assert.equal(situacaoOperacao(819.0, 819.23, 821.88), 'normal');
  assert.equal(situacaoOperacao(819.23, 819.23, 821.88), 'normal', 'igual à cota-alvo (nível máximo operacional): normal');
  assert.equal(situacaoOperacao(820.51, 819.23, 821.88), 'atencao');
  assert.equal(situacaoOperacao(821.88, 819.23, 821.88), 'atencao', 'igual ao nível máximo normal: ainda atenção');
  assert.equal(situacaoOperacao(822.0, 819.23, 821.88), 'emergencia');
  assert.equal(situacaoOperacao(822.0, null, 821.88), 'emergencia', 'acima do máximo normal não depende da cota-alvo');
  assert.equal(situacaoOperacao(820.0, null, 821.88), null, 'sem cota-alvo não decide entre normal e atenção');
  assert.equal(situacaoOperacao(null, 819.23, 821.88), null);
  assert.equal(estadoDoSistema(['normal', 'atencao', null]), 'atencao', 'o Sistema fica na situação do reservatório mais grave');
  assert.equal(estadoDoSistema(['normal', 'emergencia', 'atencao']), 'emergencia');
  assert.equal(estadoDoSistema([null, null]), null);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(emControleDeCheias), [1, 2, 3, 4, 5, 6, 10, 11, 12], 'controle de cheias de outubro a junho (art. 1º)');
});

test('diagnóstico: situação de operação pela Res. 614/2010 e os encaminhamentos dela', () => {
  const res = (nome: string, space: number, cota: number) => ({ nome, space, cota: dia(cota), volume: dia(50), afluencia: null, defluencia: null, variacao: null });
  const dados = {
    reservatorios: { ...coleta, linhas: [res('Jaguari/Jacareí', 20, 838.66), res('Cachoeira', 15, 820.51), res('Atibainha', 12, 784.66), res('Paiva Castro', 22, 744.63)] },
    pae: { ...coleta, linhas: PAE_PADRAO },
  };
  const t = textosDiagnostico(dados, Date.parse('2026-12-14T13:00:00-03:00'));
  assert.match(
    t.situacao,
    /Situação de operação para controle de cheias \(Res\. Conjunta ANA\/DAEE nº 614\/2010\): Sistema Cantareira em Operação em Atenção — Cachoeira acima da cota-alvo \(cota 820,51 m; cota-alvo 819,23 m\) e Paiva Castro acima da cota-alvo \(cota 744,63 m; cota-alvo 744,38 m\); Atibainha em Operação Normal\./,
  );
  assert.match(t.encaminhamentos, /^Cachoeira e Paiva Castro em Operação em Atenção: retorno às cotas-alvo/);
  assert.match(t.encaminhamentos, /Declaração de Situação de Operação/);
  const julho = textosDiagnostico(dados, Date.parse('2026-07-14T13:00:00-03:00'));
  assert.match(julho.situacao, /Fora do período de controle de cheias \(outubro a junho/);
  assert.doesNotMatch(julho.encaminhamentos, /Operação em Atenção|Declaração de Situação/);
});
