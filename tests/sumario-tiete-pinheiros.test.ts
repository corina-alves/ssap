import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diaTexto, horaTexto, operacionaisDe, textoOperacionais, textoTransferencia, textoVazaoVertida, textoVertimento, textoVertimentoParaitinga } from '../src/lib/boletins-sala/sumario-tiete-pinheiros-textos';
import { leiturasCota, situacaoVertimento, vazaoVertida, vazaoVertidaTaiacupeba, VERTEDOR_PARAITINGA, type LeituraCota } from '../src/lib/hidrologia/vertimento-taiacupeba';
import type { Medicao } from '../src/lib/integracoes/sibh-medicoes';

const brt = (s: string) => Date.parse(`${s}:00-03:00`);
const MIN10 = 600_000;
const REF = brt('2026-12-18T07:00');

/** Leituras a cada 10 min de `de` até `ate`, com a cota em linha reta entre `c0` e `c1`. */
function serie(de: string, ate: string, c0: number, c1: number): LeituraCota[] {
  const t0 = brt(de);
  const t1 = brt(ate);
  const n = Math.round((t1 - t0) / MIN10);
  return Array.from({ length: n + 1 }, (_, i) => ({ t: t0 + i * MIN10, cota: Math.round((c0 + ((c1 - c0) * i) / n) * 1000) / 1000 }));
}

test('Qvert de Taiaçupeba: a fórmula da planilha (B11), zero na soleira e abaixo', () => {
  assert.equal(vazaoVertidaTaiacupeba(747.21), 0);
  assert.equal(vazaoVertidaTaiacupeba(746.9), 0);
  // o valor que a planilha guarda em B11 para NA = 747,332 m
  assert.ok(Math.abs(vazaoVertidaTaiacupeba(747.332) - 0.72186029059108958) < 1e-12);
  // 18/12/2026 às 07h, posto 1000019: 747,420 m → 1,63 m³/s (o do modelo da Sala)
  assert.equal(Math.round(vazaoVertidaTaiacupeba(747.42) * 100) / 100, 1.63);
});

test('leituras do posto 1000019: nível em cm → m arredondado na 2ª casa, só o posto pedido, sem nulos, em ordem', () => {
  const med: Medicao[] = [
    ['33211', '2026/12/18 10:00', 74742, null],
    ['33211', '2026/12/18 09:50', 74741.8, null],
    ['33211', '2026/12/18 09:30', 74741.4, null],
    ['33211', '2026/12/18 09:20', 74741.49999999999, null], // 74741,5 com o erro de ponto flutuante do SIBH: sobe
    ['157', '2026/12/18 10:00', 74742, null], // o 1000934 (Sabesp): fora do cálculo
    ['33211', '2026/12/18 09:40', null, null],
  ];
  assert.deepEqual(leiturasCota(med), [
    { t: brt('2026-12-18T06:20'), cota: 747.42 },
    { t: brt('2026-12-18T06:30'), cota: 747.41 },
    { t: brt('2026-12-18T06:50'), cota: 747.42 },
    { t: brt('2026-12-18T07:00'), cota: 747.42 },
  ]);
});

test('Paraitinga: 76887,9 cm (12h50 de 20/12) entra como 768,88 m, arredondada (pedido de 22/12), e dá 1,70 m³/s', () => {
  const [l] = leiturasCota([['33190', '2026/12/20 15:50', 76887.90000000001, null]], 33190);
  assert.equal(l!.cota, 768.88);
  assert.equal(Math.round(vazaoVertida(l!.cota, VERTEDOR_PARAITINGA) * 100) / 100, 1.7);
  // abaixo do meio centímetro, desce: 76887,4 cm → 768,87 m → 1,53 m³/s (o valor da planilha)
  const [b] = leiturasCota([['33190', '2026/12/20 15:50', 76887.4, null]], 33190);
  assert.equal(b!.cota, 768.87);
  assert.equal(Math.round(vazaoVertida(b!.cota, VERTEDOR_PARAITINGA) * 100) / 100, 1.53);
});

test('vertimento: início constatado (primeira leitura acima da soleira depois de uma na soleira ou abaixo)', () => {
  const ls = [...serie('2026-12-16T16:00', '2026-12-16T17:00', 747.188, 747.211), ...serie('2026-12-16T17:10', '2026-12-18T07:00', 747.217, 747.42)];
  const s = situacaoVertimento(ls, REF);
  assert.equal(s.estado, 'vertendo');
  if (s.estado !== 'vertendo') return;
  assert.equal(s.desde, 'inicio');
  assert.equal(s.inicio.t, brt('2026-12-16T17:00'));
  assert.equal(s.atual.t, REF);
  assert.equal(
    textoVertimento(s, REF),
    'Às 17h do dia 16/12, foi constatado o início do vertimento da represa Taiaçupeba pelo vertedor livre, com vazão estimada inferior a 0,01 m³/s. ' +
      'Às 07h do dia 18/12, a vazão vertida nesta represa é de 1,63 m³/s.',
  );
  // só a vazão vertida: a página a junta ao início constatado pela equipe de campo
  assert.equal(textoVazaoVertida(s), 'Às 07h do dia 18/12, a vazão vertida nesta represa é de 1,63 m³/s.');
});

test('vertimento: um mergulho na soleira reinicia o trecho (a condição da planilha, leitura a leitura)', () => {
  const ls = serie('2026-12-17T05:00', '2026-12-18T07:00', 747.3, 747.42);
  const i = ls.findIndex((l) => l.t === brt('2026-12-17T06:00'));
  ls[i] = { ...ls[i]!, cota: 747.21 };
  const s = situacaoVertimento(ls, REF);
  assert.ok(s.estado === 'vertendo' && s.desde === 'inicio' && s.inicio.t === brt('2026-12-17T06:10'));
  assert.match(textoVertimento(s, REF), /^Às 06h10 do dia 17\/12, foi constatado o início do vertimento .* com vazão estimada de 0,\d\d m³\/s\./);
});

test('vertimento: falha de leituras antes do trecho ou trecho que começa antes da janela', () => {
  const comLacuna = [...serie('2026-12-17T00:00', '2026-12-17T02:00', 747.2, 747.205), ...serie('2026-12-17T04:00', '2026-12-18T07:00', 747.3, 747.42)];
  const a = situacaoVertimento(comLacuna, REF);
  assert.ok(a.estado === 'vertendo' && a.desde === 'lacuna' && a.inicio.t === brt('2026-12-17T04:00'));
  assert.match(textoVertimento(a, REF), /^A represa Taiaçupeba verte pelo vertedor livre desde pelo menos as 04h do dia 17\/12/);
  const sempreAcima = serie('2026-12-15T07:00', '2026-12-18T07:00', 747.3, 747.42);
  const b = situacaoVertimento(sempreAcima, REF);
  assert.ok(b.estado === 'vertendo' && b.desde === 'janela');
  assert.match(textoVertimento(b, REF), /desde antes das 07h do dia 15\/12 \(início anterior ao período consultado\)/);
});

test('sem leitura até a referência (mais de 1 h): não afirma vertimento nem a falta dele', () => {
  const ls = serie('2026-12-17T07:00', '2026-12-18T05:50', 747.3, 747.4);
  const s = situacaoVertimento(ls, REF);
  assert.equal(s.estado, 'sem-dado');
  assert.equal(
    textoVertimento(s, REF),
    'Sem leitura da cota da represa Taiaçupeba (posto 1000019 do SIBH) até as 07h do dia 18/12: não é possível confirmar se há vertimento.',
  );
  // leitura depois da referência não conta
  assert.equal(situacaoVertimento(serie('2026-12-18T07:10', '2026-12-18T09:00', 747.4, 747.41), REF).estado, 'sem-dado');
});

test('encerramento: cota de volta à soleira nas últimas 24 h; mais antigo que isso, só a situação atual', () => {
  const desceu = [...serie('2026-12-17T07:00', '2026-12-17T20:00', 747.3, 747.215), ...serie('2026-12-17T20:10', '2026-12-18T07:00', 747.21, 747.15)];
  const s = situacaoVertimento(desceu, REF);
  assert.ok(s.estado === 'sem-vertimento' && s.fim?.t === brt('2026-12-17T20:10'));
  assert.equal(
    textoVertimento(s, REF),
    'Às 20h10 do dia 17/12, a cota da represa Taiaçupeba voltou à soleira do vertedor livre (747,21 m) ou abaixo dela, encerrando o vertimento. ' +
      'Às 07h do dia 18/12, a cota é de 747,15 m, sem vertimento.',
  );
  const antigo = [...serie('2026-12-16T07:00', '2026-12-16T20:00', 747.3, 747.215), ...serie('2026-12-16T20:10', '2026-12-18T07:00', 747.21, 747.15)];
  const t = situacaoVertimento(antigo, REF);
  assert.ok(t.estado === 'sem-vertimento' && t.fim === null);
  assert.equal(textoVertimento(t, REF), 'Às 07h do dia 18/12, a represa Taiaçupeba registra cota de 747,15 m, sem vertimento pelo vertedor livre (soleira em 747,21 m).');
  // sem vertimento não há vazão vertida para juntar ao início informado pela equipe de campo
  assert.equal(textoVazaoVertida(s), null);
  assert.equal(textoVazaoVertida(t), null);
});

test('hora e dia no formato do modelo (Brasília)', () => {
  assert.equal(horaTexto(brt('2026-12-18T07:00')), '07h');
  assert.equal(horaTexto(brt('2026-12-17T06:10')), '06h10');
  assert.equal(diaTexto(brt('2026-12-17T23:50')), '17/12');
  assert.equal(diaTexto('2026-12-18'), '18/12');
});

// Dias da Sabesp (sistema 65) como chegam do cache: afluência de Taiaçupeba (14:691), ETA (24:687) e a estação da transferência (360:3).
const DIAS = [
  { data: '2026-12-16', valores: { '14:691': 17.85553, '24:687': 14.133, '360:3': 0 } },
  { data: '2026-12-17', valores: { '14:691': 76.26645, '24:687': 14.313, '360:3': 0 } },
  { data: '2026-12-18', valores: { '14:691': 28.77276, '24:687': 14.313, '360:3': 0 } },
];

test('dados operacionais: o dia da Sabesp da referência e a transferência no dia anterior', () => {
  const op = operacionaisDe(DIAS, '2026-12-18');
  assert.deepEqual(op, { data: '2026-12-18', afluente: 28.77276, eta: 14.313, transferencia: 0, transferenciaAntes: 0 });
  assert.equal(
    textoOperacionais(op, '2026-12-18'),
    'Os dados operacionais do dia anterior indicam vazão média afluente de 28,77 m³/s e vazão de saída pela ETA de 14,31 m³/s. A transferência Jundiaí–Taiaçupeba permanece fechada.',
  );
  // dia da referência ainda não publicado: o último anterior, com a data
  const semHoje = operacionaisDe(DIAS.slice(0, 2), '2026-12-18');
  assert.equal(semHoje?.data, '2026-12-17');
  assert.match(textoOperacionais(semHoje, '2026-12-18'), /^Os dados operacionais mais recentes da Sabesp \(até as 07h do dia 17\/12\) indicam vazão média afluente de 76,27 m³\/s/);
});

test('transferência Jundiaí–Taiaçupeba: aberta, fechada agora, sem dado; nada vira zero', () => {
  const base = { data: '2026-12-18', afluente: null, eta: 14.31, transferencia: 2.44, transferenciaAntes: 0 };
  assert.equal(
    textoOperacionais(base, '2026-12-18'),
    'Os dados operacionais do dia anterior indicam vazão de saída pela ETA de 14,31 m³/s. A transferência Jundiaí–Taiaçupeba registrou vazão média de 2,44 m³/s.',
  );
  assert.match(textoOperacionais({ ...base, transferencia: 0, transferenciaAntes: 10.58 }, '2026-12-18'), /A transferência Jundiaí–Taiaçupeba está fechada\.$/);
  assert.match(textoOperacionais({ ...base, transferencia: 0, transferenciaAntes: null }, '2026-12-18'), /está fechada\.$/);
  // sem o dado da transferência: a frase sai do texto (pedido da Sala em 20/12/2026)
  assert.doesNotMatch(textoOperacionais({ ...base, transferencia: null }, '2026-12-18'), /transferência/);
  assert.equal(textoOperacionais({ ...base, eta: null, transferencia: null }, '2026-12-18'), 'Sem dados de vazão afluente e de saída pela ETA de Taiaçupeba na Sabesp.');
  assert.equal(textoOperacionais(null, '2026-12-18'), 'Sem dados operacionais de Taiaçupeba na Sabesp.');
  assert.equal(operacionaisDe([], '2026-12-18'), null);
  // só a transferência (o diagnóstico desde 21/12/2026): sem as vazões; sem o dado, nada
  assert.equal(textoTransferencia(base), 'A transferência Jundiaí–Taiaçupeba registrou vazão média de 2,44 m³/s.');
  assert.equal(textoTransferencia({ ...base, transferencia: 0, transferenciaAntes: 0 }), 'A transferência Jundiaí–Taiaçupeba permanece fechada.');
  assert.equal(textoTransferencia({ ...base, transferencia: null }), null);
  assert.equal(textoTransferencia(null), null);
});

test('Paraitinga: a fórmula da planilha (N11) na cota instantânea do posto 1000281', () => {
  // a planilha: NA 768,87 m → 1,53 m³/s
  assert.equal(Math.round(vazaoVertida(768.87, VERTEDOR_PARAITINGA) * 100) / 100, 1.53);
  assert.equal(vazaoVertida(768.73, VERTEDOR_PARAITINGA), 0);
  // posto 1000281 às 07h de 20/12/2026: 768,874 m
  const ref = brt('2026-12-20T07:00');
  const ls = [...serie('2026-12-18T18:00', '2026-12-18T22:00', 768.7, 768.73), ...serie('2026-12-18T22:10', '2026-12-20T07:00', 768.735, 768.874)];
  const s = situacaoVertimento(ls, ref, { vertedor: VERTEDOR_PARAITINGA });
  assert.ok(s.estado === 'vertendo' && s.desde === 'inicio' && s.inicio.t === brt('2026-12-18T22:10'));
  assert.equal(textoVazaoVertida(s), 'Às 07h do dia 20/12, a vazão vertida nesta represa é de 1,60 m³/s.');
  assert.match(textoVertimentoParaitinga(s, ref)!, /^Às 22h10 do dia 18\/12, foi constatado o início do vertimento da represa Paraitinga pelo vertedor livre/);
  // sem vertimento: Paraitinga fica fora do diagnóstico
  const abaixo = situacaoVertimento(serie('2026-12-17T07:00', '2026-12-18T07:00', 768.6, 768.7), brt('2026-12-18T07:00'), { vertedor: VERTEDOR_PARAITINGA });
  assert.equal(textoVertimentoParaitinga(abaixo, brt('2026-12-18T07:00')), null);
  // sem leitura: avisa, não diz que não verte
  assert.match(textoVertimentoParaitinga({ estado: 'sem-dado' }, ref)!, /^Sem leitura da cota da represa Paraitinga \(posto 1000281 do SIBH\)/);
});
