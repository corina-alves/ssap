import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  diasEmaeDoPeriodo,
  linhasPorHora,
  manobrasNoPeriodo,
  mudancasBombeamento,
  numerosComportas,
  paragrafosBarragens,
  paragrafosUsinas,
  textoBombeamento,
  USINAS_DIAGNOSTICO,
  type LeituraUsina,
} from '../src/lib/boletins-sala/sumario-tiete-pinheiros-operacoes';
import type { EventoBarragem } from '../src/lib/integracoes/sibh-medicoes';

const brt = (s: string) => Date.parse(`${s}:00-03:00`);
/** O texto com o espaço que não quebra (entre "nº" e o número) como espaço comum, para comparar. */
const comum = (t: string | undefined) => (t ?? '').replace(/\u00a0/g, ' ');

/** Registro do SIBH (/events) com o status de cada comporta: "1:t 2:f F-1:t". */
function evento(id: number, inicioUtc: string, comportas: string): EventoBarragem {
  return {
    id,
    inicio: inicioUtc,
    comportas: comportas.split(' ').map((c) => {
      const [g, s] = c.split(':');
      return { id: g!, status: s === 't' ? 'true' : s === 'f' ? 'false' : s! };
    }),
  };
}

// Barragem da Penha (1) de 16/12 a 21/12/2026, como estão no SIBH (start_date em UTC)
const PENHA = [
  evento(1, '2026-12-16T15:13:42.530Z', '1:t 2:f 3:f 4:f 5:f 6:f'),
  evento(1, '2026-12-16T20:10:44.382Z', '1:f 2:f 3:f 4:f 5:f 6:f'),
  evento(1, '2026-12-20T14:55:29.107Z', '1:t 2:t 3:t 4:t 5:t 6:t'),
  evento(1, '2026-12-20T14:58:47.350Z', '1:f 2:f 3:f 4:f 5:t 6:t'),
  evento(1, '2026-12-20T15:08:27.484Z', '1:t 2:t 3:f 4:f 5:f 6:f'),
  evento(1, '2026-12-20T19:50:13.685Z', '1:f 2:f 3:f 4:f 5:t 6:t'),
  evento(1, '2026-12-21T06:33:37.457Z', '1:f 2:f 3:t 4:t 5:t 6:t'),
  evento(1, '2026-12-21T07:04:40.646Z', '1:t 2:t 3:t 4:t 5:t 6:t'),
];
const SUP_MOVEL = '1:t 2:t 3:t 4:t 5:t 6:t 7:t 8:t 9:t';
// Barragem Móvel (2): dois registros iguais em seguida (09/12), como no SIBH
const MOVEL = [
  evento(2, '2026-12-08T15:07:38.739Z', `${SUP_MOVEL} F-1:f F-2:f`),
  evento(2, '2026-12-09T20:56:27.327Z', `${SUP_MOVEL} F-1:t F-2:t`),
  evento(2, '2026-12-09T20:56:39.560Z', `${SUP_MOVEL} F-1:t F-2:t`),
  evento(2, '2026-12-14T09:29:51.222Z', `${SUP_MOVEL} F-1:f F-2:f`),
];

test('comportas: números das comportas em lista e em sequência', () => {
  assert.equal(comum(numerosComportas(['5'])), 'nº 5');
  assert.equal(comum(numerosComportas(['5', '6'])), 'nº 5 e nº 6');
  assert.equal(comum(numerosComportas(['1', '2', '3', '4'])), 'nº 1 a nº 4');
  assert.equal(comum(numerosComportas(['1', '2', '3', '5', '6'])), 'nº 1 a nº 3, nº 5 e nº 6');
  assert.equal(comum(numerosComportas(['F-1', 'F-2'])), 'nº 1 e nº 2');
});

test('comportas: uma manobra no período, no texto do modelo (comportas de fundo da Barragem Móvel)', () => {
  const p = paragrafosBarragens(MOVEL, brt('2026-12-14T00:00'), brt('2026-12-14T12:00'));
  assert.deepEqual(
    p.map((x) => comum(x.texto)),
    ['Na Barragem Móvel, foi realizado o fechamento das comportas de fundo nº 1 e nº 2, às 06h29 do dia 14/12/2026.'],
  );
  // a mesma, aberta: "foi realizada a abertura"
  const a = paragrafosBarragens(MOVEL, brt('2026-12-09T07:00'), brt('2026-12-10T07:00'));
  assert.deepEqual(
    a.map((x) => comum(x.texto)),
    ['Na Barragem Móvel, foi realizada a abertura das comportas de fundo nº 1 e nº 2, às 17h56 do dia 09/12/2026.'],
  );
});

test('comportas: registro repetido não é manobra; nada no período, nenhum parágrafo', () => {
  // o segundo registro de 09/12 (17h56min39) repete o estado do primeiro
  assert.deepEqual(manobrasNoPeriodo(MOVEL, 2, brt('2026-12-09T17:56'), brt('2026-12-10T07:00')).length, 1);
  assert.deepEqual(manobrasNoPeriodo(MOVEL, 2, brt('2026-12-09T17:56').valueOf() + 30_000, brt('2026-12-10T07:00')), []);
  // período sem registro (as manobras antes e depois dele não contam)
  assert.deepEqual(paragrafosBarragens([...PENHA, ...MOVEL], brt('2026-12-17T07:00'), brt('2026-12-18T07:00')), []);
});

test('comportas: várias manobras no período, em ordem, com o dia só quando muda; abertura e fechamento no mesmo registro', () => {
  const p = paragrafosBarragens([...PENHA, ...MOVEL], brt('2026-12-20T07:00'), brt('2026-12-21T07:00'));
  assert.equal(p.length, 1); // a Barragem Móvel não teve manobra
  assert.equal(
    comum(p[0]!.texto),
    'Na Barragem da Penha, foram realizadas 6 manobras: a abertura das comportas nº 1 a nº 6, às 11h55 do dia 20/12/2026; ' +
      'o fechamento das comportas nº 1 a nº 4, às 11h58; a abertura das comportas nº 1 e nº 2 e o fechamento das comportas nº 5 e nº 6, às 12h08; ' +
      'a abertura das comportas nº 5 e nº 6 e o fechamento das comportas nº 1 e nº 2, às 16h50; a abertura das comportas nº 3 e nº 4, às 03h33 do dia 21/12/2026; ' +
      'e a abertura das comportas nº 1 e nº 2, às 04h04.',
  );
  // uma manobra só, com abertura e fechamento: "foram realizados"
  const um = paragrafosBarragens(PENHA, brt('2026-12-20T12:00'), brt('2026-12-20T13:00'));
  assert.equal(comum(um[0]!.texto), 'Na Barragem da Penha, foram realizados a abertura das comportas nº 1 e nº 2 e o fechamento das comportas nº 5 e nº 6, às 12h08 do dia 20/12/2026.');
});

test('comportas: o estado inicial vem do último registro antes do período; sem ele, o primeiro registro não é manobra', () => {
  // começo do período depois das 11h55: a abertura das 11h55 é a condição inicial, não manobra
  const m = manobrasNoPeriodo(PENHA, 1, brt('2026-12-20T11:56'), brt('2026-12-20T11:59'));
  assert.deepEqual(m, [{ t: Date.parse('2026-12-20T14:58:47.350Z'), abertas: [], fechadas: ['1', '2', '3', '4'] }]);
  // só registros dentro do período: o primeiro estabelece o estado
  const soDentro = PENHA.filter((e) => e.inicio! >= '2026-12-20');
  assert.equal(manobrasNoPeriodo(soDentro, 1, brt('2026-12-20T07:00'), brt('2026-12-20T12:00'))[0]!.fechadas.join(), '1,2,3,4');
});

test('comportas: status sem informação (nem "true" nem "false") não vira fechada nem conta como mudança', () => {
  const ev = [evento(1, '2026-12-20T10:00:00Z', '1:t 2:t'), evento(1, '2026-12-20T11:00:00Z', '1:0 2:t'), evento(1, '2026-12-20T12:00:00Z', '1:t 2:f')];
  assert.deepEqual(manobrasNoPeriodo(ev, 1, brt('2026-12-20T07:30'), brt('2026-12-20T10:00')), [
    { t: Date.parse('2026-12-20T12:00:00Z'), abertas: [], fechadas: ['2'] },
  ]);
});

/** Leituras horárias de uma usina: "16:-12" = 16h com −12 m³/s (bombeando), "17:" = sem vazão. */
const leituras = (dia: string, itens: string, regra: (q: number) => boolean | null): LeituraUsina[] =>
  itens.split(' ').map((i) => {
    const [h, q] = i.split(':');
    return { t: brt(`${dia}T${h!.padStart(2, '0')}:00`), ligado: q === '' ? null : regra(Number(q)) };
  });
const [PEDREIRA, SAO_PAULO] = USINAS_DIAGNOSTICO;

test('usinas: início e fim do bombeamento no período, com o marcador da hora para o operador', () => {
  const ls = [...leituras('2026-12-20', '07:0 15:0 16:0 17:-40 23:-40', PEDREIRA!.ligado), ...leituras('2026-12-21', '04:-35 05:0 06:0', PEDREIRA!.ligado)];
  const ms = mudancasBombeamento(ls, brt('2026-12-20T07:00'), brt('2026-12-21T07:00'));
  assert.deepEqual(ms, [
    { ligado: true, depoisDe: brt('2026-12-20T16:00'), ate: brt('2026-12-20T17:00') },
    { ligado: false, depoisDe: brt('2026-12-21T04:00'), ate: brt('2026-12-21T05:00') },
  ]);
  const p = textoBombeamento(PEDREIRA!.nome, ms)!;
  assert.equal(p.texto, 'Na Usina Elevatória de Pedreira, o bombeamento foi iniciado às XXhXX do dia 20/12/2026 e encerrado às XXhXX do dia 21/12/2026.');
  const marcadores = p.partes.filter((x) => typeof x !== 'string');
  assert.equal(marcadores.length, 2);
  assert.match((marcadores[0] as { dica: string }).dica, /desligado na leitura das 16h de 20\/12 e ligado na das 17h de 20\/12/);
});

test('usinas: só o fim; mudança entre 23h e 00h deixa também o dia para o operador', () => {
  const ls = [...leituras('2026-12-20', '21:-30 22:-30 23:-30', SAO_PAULO!.ligado), ...leituras('2026-12-21', '00:5 01:0', SAO_PAULO!.ligado)];
  const p = textoBombeamento(SAO_PAULO!.nome, mudancasBombeamento(ls, brt('2026-12-20T21:00'), brt('2026-12-21T07:00')))!;
  assert.equal(p.texto, 'Na Usina Elevatória São Paulo, o bombeamento foi encerrado às XXhXX do dia XX/XX/XXXX.');
});

test('usinas: hora sem vazão não é desligamento; sem mudança ou só fora do período, nenhum parágrafo', () => {
  // ligada, sem dado das 10h às 12h, ligada de novo: nenhuma mudança
  const lacuna = leituras('2026-12-20', '08:-20 09:-20 10: 11: 12: 13:-20', SAO_PAULO!.ligado);
  assert.deepEqual(mudancasBombeamento(lacuna, brt('2026-12-20T07:00'), brt('2026-12-20T14:00')), []);
  assert.equal(textoBombeamento(SAO_PAULO!.nome, []), null);
  // a mudança das 09h é antes do período; a das 15h, depois
  const fora = leituras('2026-12-20', '08:0 09:-20 10:-20 14:-20 15:0', SAO_PAULO!.ligado);
  assert.deepEqual(mudancasBombeamento(fora, brt('2026-12-20T09:00'), brt('2026-12-20T14:00')), []);
  // Pedreira com vazão positiva (descarga) fica sem estado, como na tabela: não conta como desligada
  const descarga = leituras('2026-12-20', '08:-20 09:15 10:-20', PEDREIRA!.ligado);
  assert.deepEqual(mudancasBombeamento(descarga, brt('2026-12-20T07:00'), brt('2026-12-20T11:00')), []);
});

test('usinas: várias mudanças em ordem; a primeira leitura depois de estado desconhecido não é mudança', () => {
  const ls = leituras('2026-12-20', '08: 09:0 10:-10 11:0 12:-10', SAO_PAULO!.ligado);
  const p = textoBombeamento(SAO_PAULO!.nome, mudancasBombeamento(ls, brt('2026-12-20T07:00'), brt('2026-12-20T13:00')))!;
  assert.equal(
    p.texto,
    'Na Usina Elevatória São Paulo, o bombeamento foi iniciado às XXhXX do dia 20/12/2026, encerrado às XXhXX do dia 20/12/2026 e iniciado às XXhXX do dia 20/12/2026.',
  );
});

test('usinas: horas da planilha da EMAE (07h → 07h) e o dia anterior, colunas D (Pedreira) e G (Traição)', () => {
  const cab = [['h'], ['']];
  const linha = (h: number, pedreira: string, traicao: string) => [String(h), '', '', pedreira, '', '', traicao];
  const horas = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 1, 2, 3, 4, 5, 6, 7];
  // dia 20/12: Pedreira desligada até 16h e ligada das 17h; Traição desligada o dia todo; horas depois das 18h ainda não lançadas
  const dia = [...cab, ...horas.map((h, i) => (i <= 11 ? linha(h, i >= 10 ? '-40' : '0', '0') : [String(h)]))];
  const anterior = [...cab, ...horas.map((h) => linha(h, '0', '0'))];
  const p = paragrafosUsinas([{ aba: '20/12/2026', linhas: dia, linhas_anterior: anterior, linhas_anterior2: [] }], brt('2026-12-20T07:00'), brt('2026-12-21T07:00'));
  assert.deepEqual(
    p.map((x) => comum(x.texto)),
    ['Na Usina Elevatória de Pedreira, o bombeamento foi iniciado às XXhXX do dia 20/12/2026.'],
  );
  assert.equal(linhasPorHora([{ aba: '20/12/2026', linhas: dia, linhas_anterior: anterior, linhas_anterior2: [] }]).size, 12 + 24); // 07h de 20/12 nas duas
});

test('usinas: dias da planilha a pedir (os mesmos da página até 2 dias; período maior, de dois em dois)', () => {
  assert.deepEqual(diasEmaeDoPeriodo('2026-12-21', '2026-12-21'), ['2026-12-21']);
  assert.deepEqual(diasEmaeDoPeriodo('2026-12-20', '2026-12-21'), ['2026-12-21']);
  assert.deepEqual(diasEmaeDoPeriodo('2026-12-19', '2026-12-21'), ['2026-12-21', '2026-12-19']);
  assert.deepEqual(diasEmaeDoPeriodo('2026-12-16', '2026-12-21'), ['2026-12-21', '2026-12-19', '2026-12-17', '2026-12-16']);
});
