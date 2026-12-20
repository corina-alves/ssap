import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIAGRAMA_ALTO_TIETE, ehEstruturaEmae, ESTRUTURAS_EMAE } from '../src/conteudo/diagrama-alto-tiete';
import { DIAGRAMA_PARAIBA } from '../src/conteudo/diagrama-paraiba';
import { DIAGRAMA_PIRACICABA } from '../src/conteudo/diagrama-piracicaba';
import { chaveComporta, DIAGRAMAS_UNIFILARES, ehPostoSibh, extensaoComportas, paresDoDiagrama, pluviometrosDe, VD } from '../src/conteudo/diagramas-unifilares';
import { statusBomba, statusRetiro, statusUsinaSaoPaulo } from '../src/conteudo/operacao-emae';
import { BARRAGEM_MOVEL, BARRAGEM_PENHA, MAPA_PLANILHA } from '../src/conteudo/sumario-automatico-tp';
import { estadosComportas } from '../src/app/acesso/painel_interativo/simbolos-unifilar';
import { noSentido, semVazao, type ValoresSsd } from '../src/app/acesso/painel_interativo/valores-ssd';
import { variacaoNivel, type Leitura } from '../src/lib/hidrologia/cantareira-operacao';
import { comportasNoInstante, comportasValendoEm, filtrarAltoTiete, valoresComportas, valoresPlanilhaEmae } from '../src/lib/hidrologia/alto-tiete';
import { tendenciaDe } from '../src/lib/hidrologia/situacao-rios';

const d = DIAGRAMA_ALTO_TIETE;
const pontos = d.nos.filter((n) => n.tipo !== 'reservatorio');
const MIN = 60_000;

// ---------------------------------------------------------------- catálogo

test('alto tietê: tudo dentro do desenho', () => {
  for (const n of d.nos) assert.ok(n.x >= 0 && n.x <= d.largura && n.y >= 0 && n.y <= d.altura, `${n.nome} fora do desenho`);
  for (const l of d.ligacoes) for (const [x, y] of l.pontos) assert.ok(x >= 0 && x <= d.largura && y >= 0 && y <= d.altura, `ligação fora do desenho em ${x},${y}`);
});

test('alto tietê: postos do SIBH e estruturas da EMAE sem repetição', () => {
  const ids = d.nos.filter(ehPostoSibh).map((n) => n.sibh.id);
  assert.equal(new Set(ids).size, ids.length);
  const emae = pontos.flatMap((n) => (n.emae ? [n.emae.space] : []));
  assert.equal(new Set(emae).size, emae.length);
  const res = d.nos.flatMap((n) => (n.tipo === 'reservatorio' ? [n.space] : []));
  assert.equal(new Set(res).size, res.length);
});

test('alto tietê: só locais do SSD que já estão nos diagramas dos sistemas (sem ligação inventada)', () => {
  const doSsd = new Set(['alto-tiete', 'guarapiranga', 'rio-grande'].flatMap((k) => paresDoDiagrama(DIAGRAMAS_UNIFILARES[k]!)));
  const pares = paresDoDiagrama(d).filter((p) => !ehEstruturaEmae(Number(p.split(':')[0])));
  const fora = pares.filter((p) => !doSsd.has(p));
  assert.deepEqual(fora, []);
});

test('alto tietê: códigos da EMAE próprios, na planilha e sem colidir com o SSD nem com o ONS', () => {
  const nomes = new Set(MAPA_PLANILHA.map((m) => m.nome));
  for (const e of ESTRUTURAS_EMAE) {
    assert.ok(nomes.has(e.nome), `${e.nome} não está na planilha da EMAE`);
    assert.ok(e.space >= 9201 && e.space < 9300);
  }
  assert.equal(new Set(ESTRUTURAS_EMAE.map((e) => e.space)).size, ESTRUTURAS_EMAE.length);
  const outros = [...Object.values(DIAGRAMAS_UNIFILARES), DIAGRAMA_PARAIBA, DIAGRAMA_PIRACICABA].flatMap((x) => paresDoDiagrama(x).map((p) => Number(p.split(':')[0])));
  for (const s of outros) assert.ok(!ehEstruturaEmae(s), `código ${s} já usado em outro diagrama`);
  // tudo o que o desenho usa da EMAE está na lista
  for (const n of pontos) if (n.emae) for (const c of [n.emae, ...(n.emae.cotas ?? [])]) assert.ok(ehEstruturaEmae(c.space));
  for (const l of d.ligacoes) for (const s of l.sentido ?? []) assert.ok(ehEstruturaEmae(s.space));
});

test('alto tietê: Billings → Taiaçupeba só pelo Res. Rio Grande (EEAB Rio Pequeno e EEAB Rio Grande)', () => {
  const valores = new Set(d.ligacoes.flatMap((l) => (l.valor ? [`${l.valor.space}:${l.valor.v}`] : [])));
  assert.ok(valores.has('39:3'), 'EEAB Rio Pequeno (Billings → Rio Grande)');
  assert.ok(valores.has('38:3'), 'EEAB Rio Grande (Rio Grande → Taiaçupeba)');
  assert.ok(valores.has(`31:${VD.descarregada}`), 'Rio Grande → Billings');
});

test('alto tietê: os postos do diagrama não estão em outro diagrama (gráficos sem radar de outra bacia)', () => {
  const outros = new Set([...Object.values(DIAGRAMAS_UNIFILARES), DIAGRAMA_PARAIBA, DIAGRAMA_PIRACICABA].flatMap((x) => x.nos.filter(ehPostoSibh).map((n) => n.sibh.id)));
  assert.deepEqual(d.nos.filter(ehPostoSibh).filter((n) => outros.has(n.sibh.id)).map((n) => n.sibh.id), []);
});

test('alto tietê: a API só consulta o que está no diagrama', () => {
  const posto = d.nos.find(ehPostoSibh)!.sibh.id;
  const pluvio = pluviometrosDe(d)[0]!;
  const q = filtrarAltoTiete(['26:5', '9201:12', '999:5', '9205:3'], [posto, 123456], [pluvio, 1]);
  assert.deepEqual(q.pares, [[26, 5]]); // os códigos da EMAE não vão ao SSD
  assert.equal(q.emae, true);
  assert.deepEqual(q.sibh, [posto]);
  assert.deepEqual(q.pluvio, [pluvio]);
  assert.equal(filtrarAltoTiete(['26:5'], [], []).emae, false);
});

// ---------------------------------------------------------------- Rio Pinheiros: sentido pelo bombeamento

test('pinheiros: com bombeamento o trecho corre ao contrário e a vazão conta pelo módulo', () => {
  const l = d.ligacoes.find((x) => x.sentido && x.valor && x.valor.space === x.sentido[0]!.space)!; // canal → Billings (Pedreira)
  const v = (q: number): ValoresSsd => ({ [`${l.sentido![0]!.space}:${VD.vazao}`]: { valor: q, data: '2026-12-17', hora: '10:00' } });
  const bombeando = noSentido(l, v(-45));
  assert.equal(bombeando.inverso, true);
  assert.deepEqual(bombeando.l.pontos, [...l.pontos].reverse());
  assert.equal(bombeando.q, 45);
  assert.equal(semVazao(bombeando.l, bombeando.q), false);
  const parado = noSentido(l, v(0));
  assert.equal(parado.inverso, false);
  assert.equal(semVazao(parado.l, parado.q), true);
  // sem dado: fica no sentido dos pontos (nunca interpretado como bombeando)
  const semDado = noSentido(l, {});
  assert.equal(semDado.inverso, false);
  assert.deepEqual(semDado.l.pontos, l.pontos);
});

test('pinheiros: setas viradas no mesmo lugar', () => {
  const l = { pontos: [[0, 0], [100, 0]] as [number, number][], setas: [0.25], sentido: [{ space: 9203, v: 3 }] };
  const r = noSentido(l, { '9203:3': { valor: -10, data: '2026-12-17' } });
  assert.deepEqual(r.l.setas, [0.75]);
});

// ---------------------------------------------------------------- EMAE

test('emae: de cada estrutura, a última hora com valor (célula vazia na linha mais recente não vira "—")', () => {
  // planilha de teste (não operacional), no layout da EMAE: 2 linhas de cabeçalho e as horas
  const linha = (hora: string, c: Record<number, string>) => Array.from({ length: 26 }, (_, k) => (k === 0 ? hora : (c[k] ?? '')));
  const linhas = [
    ['cab'],
    ['cab'],
    linha('7', { 1: '744.9', 2: '719.83', 3: '-50' }), // B Billings, C Pedreira (cota), D Pedreira (vazão)
    linha('8', { 2: '719.78', 3: '-50' }), // Billings vazia às 08h
    linha('9', {}), // hora ainda não lançada
  ];
  const v = valoresPlanilhaEmae('17/12/2026', linhas);
  const billings = MAPA_PLANILHA.find((m) => m.nome === 'Billings')!;
  const pedreira = MAPA_PLANILHA.find((m) => m.nome === 'Pedreira')!;
  assert.deepEqual(v['9201:12'], { valor: Math.round((744.9 + billings.igg) * 100) / 100, data: '2026-12-17', hora: '07:00' });
  assert.equal(v['9201:10']?.hora, '07:00'); // volume útil pela cota da mesma hora
  assert.deepEqual(v['9205:12'], { valor: Math.round((719.78 + pedreira.igg) * 100) / 100, data: '2026-12-17', hora: '08:00' });
  assert.deepEqual(v['9205:3'], { valor: -50, data: '2026-12-17', hora: '08:00' });
  // sem leitura no dia: sem chave (o diagrama mostra "—"), nunca zero
  assert.equal('9210:12' in v, false);
  assert.equal('9202:3' in v, false);
  assert.equal('9205:10' in v, false);
  assert.deepEqual(valoresPlanilhaEmae('17/12/2026', [['cab'], ['cab']]), {});
});

test('emae no instante (Sumário do Tietê–Pinheiros): só as horas até ele; depois dele não conta', () => {
  // planilha de teste (não operacional): Pedreira (cota e vazão) às 07h e às 08h
  const linha = (hora: string, c: Record<number, string>) => Array.from({ length: 26 }, (_, k) => (k === 0 ? hora : (c[k] ?? '')));
  const linhas = [['cab'], ['cab'], linha('7', { 2: '719.83', 3: '-50' }), linha('8', { 2: '719.78', 3: '-40' })];
  assert.deepEqual(valoresPlanilhaEmae('17/12/2026', linhas, 0)['9205:3'], { valor: -50, data: '2026-12-17', hora: '07:00' });
  assert.deepEqual(valoresPlanilhaEmae('17/12/2026', linhas, 1)['9205:3'], { valor: -40, data: '2026-12-17', hora: '08:00' });
  // depois da última hora do dia: o dia todo; antes das 07h: nada do dia (nunca zero)
  assert.deepEqual(valoresPlanilhaEmae('17/12/2026', linhas, 99), valoresPlanilhaEmae('17/12/2026', linhas));
  assert.deepEqual(valoresPlanilhaEmae('17/12/2026', linhas, -1), {});
});

test('emae: sem vazão não há situação (nunca "desligado" ou "fechada" por falta de dado)', () => {
  assert.equal(statusBomba(null), null);
  assert.equal(statusUsinaSaoPaulo(null), null);
  assert.equal(statusRetiro(null), null);
  assert.equal(statusBomba(-10), 'Bombeamento ligado');
  assert.equal(statusBomba(0), 'Bombeamento desligado');
  assert.equal(statusUsinaSaoPaulo(-1), 'Bombeamento ligado');
  assert.equal(statusRetiro(0), 'Totalmente fechada');
  assert.equal(statusRetiro(30), 'Parcialmente aberta');
});

// ---------------------------------------------------------------- tendência do nível

test('tendência: a regra do Chuva Agora (limiar de 1 cm em ~1 h)', () => {
  assert.equal(tendenciaDe(0.011), 'elevacao');
  assert.equal(tendenciaDe(-0.011), 'reducao');
  assert.equal(tendenciaDe(0.01), 'estavel');
  assert.equal(tendenciaDe(0), 'estavel');
});

test('tendência: variação contra a leitura de ~1 h antes; sem ela, nada', () => {
  const t0 = Date.parse('2026-12-17T13:00:00-03:00');
  const l = (min: number, nivel: number | null): Leitura => ({ t: t0 + min * MIN, nivel, vazao: null });
  // a de "1 h antes" é a mais recente com pelo menos 50 min (13h10), como no Chuva Agora
  const v = variacaoNivel([l(0, 2.0), l(10, 2.01), l(30, 2.03), l(60, 2.05)], 33209);
  assert.deepEqual(v['sibh-var1h:33209'], { valor: 0.04, data: '2026-12-17', hora: '14:00' });
  assert.equal(v['sibh-tend:33209']!.valor, 1);
  // 50 min é o mínimo (a mesma janela do Chuva Agora)
  assert.equal(variacaoNivel([l(10, 2.0), l(60, 1.9)], 1)['sibh-tend:1']!.valor, -1);
  assert.equal(variacaoNivel([l(0, 2.0), l(60, 2.005)], 1)['sibh-tend:1']!.valor, 0);
  // só 30 min de leituras: sem variação nem tendência
  assert.deepEqual(variacaoNivel([l(30, 2.0), l(60, 2.2)], 1), {});
  assert.deepEqual(variacaoNivel([], 1), {});
  assert.deepEqual(variacaoNivel([l(0, null), l(60, null)], 1), {});
});

// ---------------------------------------------------------------- comportas (SIBH, API v1 /dams)

const barragens = () => DIAGRAMA_ALTO_TIETE.nos.flatMap((n) => (n.tipo !== 'reservatorio' && n.comportas ? [{ nome: n.nome, ...n.comportas }] : []));

test('comportas: Penha com 6 e Móvel com 9 de superfície e 2 de fundo, nos ids do SIBH', () => {
  const bs = barragens();
  assert.deepEqual(
    bs.map((b) => [b.nome, b.barragem, b.superficie.length, b.fundo?.length ?? 0]),
    [
      ['Penha', BARRAGEM_PENHA, 6, 0],
      ['Móvel', BARRAGEM_MOVEL, 9, 2],
    ],
  );
  assert.deepEqual(bs[1]!.fundo, ['F-1', 'F-2']);
  // a barra cabe no desenho e a das de fundo fica embaixo das de superfície
  for (const n of DIAGRAMA_ALTO_TIETE.nos) {
    if (n.tipo === 'reservatorio' || !n.comportas) continue;
    const e = extensaoComportas(n.comportas);
    assert.ok(n.y - e.acima > 0 && n.y + e.abaixo < DIAGRAMA_ALTO_TIETE.altura, n.nome);
    assert.ok(n.comportas.fundo?.length ? e.abaixo > e.acima : e.abaixo === e.acima, n.nome);
  }
});

test('comportas: "true" aberta, "false" fechada, com a data e a hora da manobra em Brasília', () => {
  const v = valoresComportas([
    { id: 1, inicio: '2026-12-16T20:10:44.382Z', comportas: [{ id: '1', status: 'false' }, { id: '2', status: 'true' }] },
    { id: 2, inicio: '2026-12-17T02:30:00.000Z', comportas: [{ id: 'F-1', status: 'true' }] },
  ]);
  assert.deepEqual(v[chaveComporta(1, '1')], { valor: 0, data: '2026-12-16', hora: '17:10' });
  assert.deepEqual(v[chaveComporta(1, '2')], { valor: 1, data: '2026-12-16', hora: '17:10' });
  // manobra depois da meia-noite UTC e antes da de Brasília: o dia é o de Brasília
  assert.deepEqual(v[chaveComporta(2, 'F-1')], { valor: 1, data: '2026-12-16', hora: '23:30' });
});

test('comportas: status estranho, comporta fora do evento ou SIBH sem resposta = sem informação (nunca fechada)', () => {
  const v = valoresComportas([
    { id: 1, inicio: null, comportas: [{ id: '1', status: 'undefined' }, { id: '2', status: 'false' }] },
    { id: undefined, inicio: '2026-12-16T20:10:44.382Z', comportas: [{ id: '1', status: 'true' }] },
  ]);
  assert.equal(v[chaveComporta(1, '1')], undefined);
  assert.deepEqual(v[chaveComporta(1, '2')], { valor: 0, data: '' });
  assert.equal(Object.keys(v).length, 1);
  // no desenho: a que tem valor fecha; as outras ficam sem informação (null), não fechadas
  const penha = barragens()[0]!;
  const estados = estadosComportas(penha, v as ValoresSsd);
  assert.equal(estados.length, 6);
  assert.deepEqual(
    estados.map((g) => g.aberta),
    [null, false, null, null, null, null],
  );
  assert.ok(estadosComportas(penha, {}).every((g) => g.aberta === null));
});

test('comportas pelo histórico do SIBH: a última manobra de cada barragem até o instante (Penha, 16 e 20/12/2026)', () => {
  const g = (...abertas: number[]) => [1, 2, 3, 4, 5, 6].map((i) => ({ id: String(i), status: String(abertas.includes(i)) }));
  const eventos = [
    { id: 1, inicio: '2026-12-16T20:10:44.382Z', comportas: g() }, // 17:10 de 16/12: todas fechadas
    { id: 2, inicio: '2026-12-15T10:55:57.367Z', comportas: [{ id: 'F-1', status: 'true' }] },
    { id: 1, inicio: '2026-12-20T15:08:27.484Z', comportas: g(1, 2) }, // 12:08 de 20/12
    { id: 1, inicio: '2026-12-20T19:50:13.685Z', comportas: g(5, 6) }, // 16:50 de 20/12
  ];
  const em = (iso: string) => comportasNoInstante(eventos, Date.parse(iso));
  // às 07h de 20/12 (antes das manobras do dia): vale a de 16/12, as 6 com informação
  const manha = em('2026-12-20T07:00:00-03:00');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => manha[chaveComporta(1, String(i))]?.valor), [0, 0, 0, 0, 0, 0]);
  assert.equal(manha[chaveComporta(1, '1')]!.data, '2026-12-16');
  assert.equal(manha[chaveComporta(2, 'F-1')]!.valor, 1);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => em('2026-12-20T13:00:00-03:00')[chaveComporta(1, String(i))]?.valor), [1, 1, 0, 0, 0, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((i) => em('2026-12-20T17:00:00-03:00')[chaveComporta(1, String(i))]?.valor), [0, 0, 0, 0, 1, 1]);
  // antes da primeira manobra conhecida: sem informação
  assert.deepEqual(em('2026-12-14T00:00:00-03:00'), {});
});

test('comportas num instante passado: vale a manobra até ele; depois dele ou sem data, sem informação', () => {
  const todas = valoresComportas([
    { id: 1, inicio: '2026-12-16T20:10:44.382Z', comportas: [{ id: '1', status: 'false' }] }, // 17:10 em Brasília
    { id: 2, inicio: null, comportas: [{ id: 'F-1', status: 'true' }] },
  ]);
  const em = (iso: string) => comportasValendoEm(todas, Date.parse(iso));
  assert.deepEqual(em('2026-12-16T17:09:00-03:00'), {}); // a manobra ainda não tinha acontecido
  assert.deepEqual(em('2026-12-16T17:10:00-03:00'), { [chaveComporta(1, '1')]: { valor: 0, data: '2026-12-16', hora: '17:10' } });
  assert.deepEqual(Object.keys(em('2026-12-17T07:00:00-03:00')), [chaveComporta(1, '1')]);
  // a que ficou sem valor sai cinza no desenho, não fechada
  const penha = barragens()[0]!;
  assert.ok(estadosComportas(penha, em('2026-12-16T17:09:00-03:00') as ValoresSsd).every((g) => g.aberta === null));
});
