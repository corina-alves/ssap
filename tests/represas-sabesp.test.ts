import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALTO_TIETE_SABESP, CANTAREIRA_SABESP, FONTES_SABESP, temNaSabesp, type DiaSabesp } from '../src/lib/hidrologia/represas-sabesp';
import { VAR } from '../src/lib/hidrologia/painel-interativo';
import { normalizarElementos } from '../src/lib/integracoes/sabesp';

// Trecho da resposta de sistemas/64/elementos/dados/resumo-diario/2026-12-18 (o SSD trouxe os mesmos números depois das 09h).
const RESPOSTA = {
  data: [
    { idElemento: 1, idParametro: 2, date: '2026-12-18T00:00:00', value: 839.21, isValid: false },
    { idElemento: 1, idParametro: 684, date: '2026-12-18T00:00:00', value: 72.34575, isValid: false },
    { idElemento: 1, idParametro: 689, date: '2026-12-18T00:00:00', value: 0.25, isValid: false },
    { idElemento: 1, idParametro: 691, date: '2026-12-18T00:00:00', value: 36.50169, isValid: false },
    { idElemento: 4, idParametro: 2, date: '2026-12-18T00:00:00', value: 784.89, isValid: false },
    { idElemento: 4, idParametro: 684, date: '2026-12-18T00:00:00', value: 59.92286, isValid: false },
    { idElemento: 4, idParametro: 689, date: '2026-12-18T00:00:00', value: 2.55, isValid: false },
    { idElemento: 4, idParametro: 690, date: '2026-12-18T00:00:00', value: 16.46428, isValid: false },
    { idElemento: 4, idParametro: 691, date: '2026-12-18T00:00:00', value: 22.28328, isValid: false },
    { idElemento: 5, idParametro: 689, date: '2026-12-18T00:00:00', value: 0.1, isValid: false },
    { idElemento: 7, idParametro: 3, date: '2026-12-18T00:00:00', value: 3.274, isValid: true },
    { idElemento: 9, idParametro: 3, date: '2026-12-18T00:00:00', value: 0, isValid: true },
    { idElemento: 36, idParametro: 3, date: '2026-12-18T00:00:00', value: 31.2, isValid: true },
    // fora da lista pedida: não entra
    { idElemento: 64, idParametro: 684, date: '2026-12-18T00:00:00', value: 72.37712, isValid: false },
    { idElemento: 313, idParametro: 2, date: '2026-12-18T00:00:00', value: 839.143, isValid: true },
    { idElemento: 4, idParametro: 1, date: '2026-12-18T00:00:00', value: null, isValid: false },
  ],
  succeeded: true,
  errors: [],
  message: '',
};
const ELEMENTOS = [1, 3, 4, 5, 6, 7, 8, 9, 36];

test('Sabesp: só os elementos pedidos e sem nulos; dia vazio = não publicado', () => {
  const v = normalizarElementos(RESPOSTA, ELEMENTOS)!;
  assert.equal(v['1:2'], 839.21);
  assert.equal(v['64:684'], undefined);
  assert.equal(v['313:2'], undefined);
  assert.equal('4:1' in v, false);
  assert.equal(normalizarElementos({ data: [], succeeded: true }, ELEMENTOS), null);
  assert.equal(normalizarElementos({ data: null }, ELEMENTOS), null);
  assert.throws(() => normalizarElementos({ data: [{ idElemento: 'x' }] }, ELEMENTOS));
});

test('Sabesp: locais e variáveis do SSD nos parâmetros da Sabesp (números do SSD de 18/12)', () => {
  const v = normalizarElementos(RESPOSTA, ELEMENTOS)!;
  // Jaguari/Jacareí (space 20)
  assert.equal(CANTAREIRA_SABESP.valor(v, 20, VAR.nivel), 839.21);
  assert.equal(CANTAREIRA_SABESP.valor(v, 20, VAR.volumePct), 72.34575);
  assert.equal(CANTAREIRA_SABESP.valor(v, 20, VAR.afluente), 36.50169);
  assert.equal(CANTAREIRA_SABESP.valor(v, 20, VAR.descarregada), 0.25);
  // Atibainha (12): natural e afluente são diferentes (recebe o Túnel 6)
  assert.equal(CANTAREIRA_SABESP.valor(v, 12, VAR.natural), 16.46428);
  assert.equal(CANTAREIRA_SABESP.valor(v, 12, VAR.afluente), 22.28328);
  // túneis e a EEAB Santa Inês: vazão
  assert.equal(CANTAREIRA_SABESP.valor(v, 45, VAR.vazao), 3.274);
  assert.equal(CANTAREIRA_SABESP.valor(v, 40, VAR.vazao), 31.2);
  // sem o dado: null (nunca zero)
  assert.equal(CANTAREIRA_SABESP.valor(v, 15, VAR.nivel), null);
  assert.equal(CANTAREIRA_SABESP.valor(v, 12, VAR.chuva), null);
  // local que a Sabesp não tem
  assert.equal(CANTAREIRA_SABESP.valor(v, 1, VAR.volumePct), null);
});

test('Sabesp: defluência como no SSD (descarregada + estrutura de entrega)', () => {
  const v = normalizarElementos(RESPOSTA, ELEMENTOS)!;
  // SSD 18/12: Atibainha 5,824 (2,55 + Túnel 5); Jaguari/Jacareí 0,25 (+ Túnel 7 = 0); Paiva Castro 31,3 (0,1 + Santa Inês)
  assert.equal(CANTAREIRA_SABESP.valor(v, 12, VAR.defluente), 5.824);
  assert.equal(CANTAREIRA_SABESP.valor(v, 20, VAR.defluente), 0.25);
  assert.equal(CANTAREIRA_SABESP.valor(v, 22, VAR.defluente), 31.3);
  // Cachoeira sem a descarregada (e sem o Túnel 6): sem defluência
  assert.equal(CANTAREIRA_SABESP.valor(v, 15, VAR.defluente), null);
  assert.equal(CANTAREIRA_SABESP.tem(12, VAR.defluente), true);
  assert.equal(CANTAREIRA_SABESP.tem(11, VAR.defluente), false); // Águas Claras: sem estrutura de entrega
  // UHE Jaguari (Paraíba do Sul): a Sabesp publica como "Represa Jaguari (PBS)" (conferido com o SSD em 19/12/2026)
  assert.equal(CANTAREIRA_SABESP.tem(34, VAR.volumePct), true);
  assert.equal(CANTAREIRA_SABESP.tem(41, VAR.vazao), false); // Atibainha → UHE Jaguari: só no SSD
});

test('Sabesp: pontos dos dias publicados, do mais antigo ao mais novo, sem o dia sem dado', () => {
  const ds: DiaSabesp[] = [
    { data: '2026-12-16', valores: { '4:684': 56.342 } },
    { data: '2026-12-17', valores: { '4:684': 58.445 } },
    { data: '2026-12-18', valores: { '1:684': 72.3 } },
  ];
  assert.deepEqual(CANTAREIRA_SABESP.pontosDosDias(ds, 12, VAR.volumePct), [
    { data: '2026-12-16', valor: 56.342 },
    { data: '2026-12-17', valor: 58.445 },
  ]);
});

// Trecho de sistemas/65/elementos/dados/resumo-diario/2026-12-18 (Alto Tietê); a defluência do SSD no dia: Biritiba 1,3; Jundiaí 2,54; Taiaçupeba 16,303.
const AT = {
  '11:689': 1.01, // Ponte Nova: descarga
  '10:689': 2.15, // Paraitinga
  '12:689': 0.4, // Biritiba
  '85:3': 0.9, // Q Biritiba - Dique Biritiba
  '13:689': 0.1, // Jundiaí
  '42:3': 2.44, // Túnel 3
  '14:689': 1.99, // Taiaçupeba
  '14:691': 28.77276,
  '14:2': 747.42,
  '24:687': 14.313, // ETA Taiaçupeba: captada
};

test('Sabesp, Alto Tietê: locais do SSD e a defluência como no SSD', () => {
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 32, VAR.nivel), 747.42);
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 32, VAR.afluente), 28.77276);
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 26, VAR.defluente), 1.01); // só a descarga
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 23, VAR.defluente), 2.15);
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 14, VAR.defluente), 1.3);
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 21, VAR.defluente), 2.54);
  assert.equal(ALTO_TIETE_SABESP.valor(AT, 32, VAR.defluente), 16.303);
  // sem a captação da ETA: sem defluência (nunca a descarga sozinha no lugar)
  const { ['24:687']: _, ...semEta } = AT;
  assert.equal(ALTO_TIETE_SABESP.valor(semEta, 32, VAR.defluente), null);
  // local de outro sistema: não é da Sabesp do Alto Tietê
  assert.equal(ALTO_TIETE_SABESP.tem(20, VAR.volumePct), false);
  assert.equal(ALTO_TIETE_SABESP.tem(32, VAR.defluente), true);
});

test('Sabesp como reserva do SSD: cada local num sistema só, e o que fica só no SSD', () => {
  // um local do SSD nunca está em dois sistemas da Sabesp
  const vistos = new Map<number, number>();
  for (const [i, f] of FONTES_SABESP.entries()) {
    for (const space of [1, 3, 4, 5, 7, 8, 9, 10, 13, 16, 19, 20, 25, 31, 34, 44, 52, 308]) {
      if (!f.tem(space, VAR.volumePct) && !f.tem(space, VAR.vazao) && !f.tem(space, VAR.captada)) continue;
      assert.equal(vistos.has(space), false, `space ${space} em dois sistemas`);
      vistos.set(space, i);
    }
  }
  // os sistemas e as represas de cada um
  assert.equal(temNaSabesp(4, VAR.volumePct), true); // Cotia
  assert.equal(temNaSabesp(25, VAR.nivel), true); // Pedro Beicht
  assert.equal(temNaSabesp(16, VAR.natural), true); // Cachoeira do França (São Lourenço)
  assert.equal(temNaSabesp(44, VAR.vazao), true); // transposição UHE Jaguari → Atibainha (EEAB Jaguari)
  // SIM: a vazão captada do SSD é outra conta
  assert.equal(temNaSabesp(10, VAR.volumePct), true);
  assert.equal(temNaSabesp(10, VAR.captada), false);
  // só no SSD
  assert.equal(temNaSabesp(202, VAR.vazao), false); // Dique → Jundiaí
  assert.equal(temNaSabesp(6, VAR.volumePct), false); // Paraíba do Sul (sistema do SSD)
});
