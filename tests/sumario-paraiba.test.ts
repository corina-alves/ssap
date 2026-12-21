import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplica, ESTRUTURAS, SECOES, ehSecao } from '../src/conteudo/sumario-paraiba';
import { LOCAIS_ONS } from '../src/conteudo/diagrama-paraiba';
import { acimaDaCota, chuvaPeriodo, corpoHidrico, linhaEstrutura, linhaPonto, ordenarPontos, type PostoChuva } from '../src/lib/boletins-sala/sumario-paraiba-regras';
import type { DiaOns } from '../src/lib/integracoes/ons';
import type { Medicao } from '../src/lib/integracoes/sibh-medicoes';

const REF = Date.parse('2026-12-21T11:00:00-03:00');
const H = 3_600_000;
/** Instante → data do SIBH ("2026/12/21 14:00", UTC). */
const sibh = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '/');
const med = (id: number, ms: number, cm: number | null): Medicao => [String(id), sibh(ms), cm, null];

test('estruturas: as 18 do ONS no diagrama do Paraíba do Sul, cada uma uma vez', () => {
  assert.equal(ESTRUTURAS.length, 18);
  assert.deepEqual(new Set(ESTRUTURAS.map((e) => e.ons)), new Set(LOCAIS_ONS.map((l) => l.ons)));
  assert.equal(ESTRUTURAS.find((e) => e.ons === 'PBPARA')?.nome, 'Paraibuna/Paraitinga');
  assert.ok(ehSecao('pontos') && !ehSecao('diagrama'));
  assert.equal(Object.keys(SECOES).length, 3);
});

test('colunas que se aplicam: fio sem volume nem variação; bombeamento sem variação', () => {
  assert.equal(aplica('fio', 'volume'), false);
  assert.equal(aplica('fio', 'variacao7d'), false);
  assert.equal(aplica('fio', 'cota'), true);
  assert.equal(aplica('bombeamento', 'volume'), true);
  assert.equal(aplica('bombeamento', 'variacao7d'), false);
  assert.equal(aplica('usina_reservatorio', 'variacao7d'), true);
  assert.equal(aplica('reservatorio', 'variacao7d'), true);
});

const dia = (v: Partial<DiaOns>): DiaOns => ({ nivel: null, volumePct: null, afluente: null, defluente: null, turbinada: null, vertida: null, transferida: null, natural: null, ...v });

test('estrutura: último dia do ONS até a data e variação de 7 dias', () => {
  const dias = {
    '2026-12-13': dia({ volumePct: 58.12 }),
    '2026-12-20': dia({ nivel: 707.98, volumePct: 62.49, afluente: 223.866, defluente: 32 }),
  };
  const l = linhaEstrutura({ ons: 'PBPARA', nome: 'Paraibuna/Paraitinga', tipo: 'usina_reservatorio' }, dias, '2026-12-21');
  assert.equal(l.dia, '2026-12-20', 'o ONS publica até ontem');
  assert.equal(l.cota, 707.98);
  assert.equal(l.volume, 62.49);
  assert.equal(l.variacao7d, 4.37);
  assert.equal(l.afluencia, 223.866);
  assert.equal(l.defluencia, 32);
  // sem o dia de 7 dias antes: sem variação (não zero)
  const s = linhaEstrutura({ ons: 'PBPARA', nome: 'P', tipo: 'usina_reservatorio' }, { '2026-12-20': dias['2026-12-20'] }, '2026-12-21');
  assert.equal(s.variacao7d, null);
});

test('estrutura: fio sem volume (mesmo com o "volume" do ONS); sem dado nos 7 dias, tudo nulo', () => {
  const fio = linhaEstrutura({ ons: 'PBUSSI', nome: 'Simplício', tipo: 'fio' }, { '2026-12-20': dia({ nivel: 247.19, volumePct: 140, afluente: 314, defluente: 314 }) }, '2026-12-21');
  assert.equal(fio.volume, null);
  assert.equal(fio.variacao7d, null);
  assert.equal(fio.cota, 247.19);
  const bomb = linhaEstrutura(
    { ons: 'PBSTAC', nome: 'Santa Cecília', tipo: 'bombeamento' },
    { '2026-12-13': dia({ volumePct: 80 }), '2026-12-20': dia({ volumePct: 90.98, transferida: 131 }) },
    '2026-12-21',
  );
  assert.equal(bomb.volume, 90.98);
  assert.equal(bomb.variacao7d, null);
  assert.equal(bomb.transferida, 131);
  const velho = linhaEstrutura({ ons: 'PBFUNI', nome: 'Funil', tipo: 'usina_reservatorio' }, { '2026-12-10': dia({ nivel: 461 }) }, '2026-12-21');
  assert.equal(velho.dia, null);
  assert.equal(velho.cota, null);
  assert.equal(linhaEstrutura({ ons: 'PBFUNI', nome: 'Funil', tipo: 'usina_reservatorio' }, undefined, '2026-12-21').dia, null);
});

const plu = (id: string, u: number, v: number, c = 'Taubaté'): PostoChuva => ({ id, p: `P${id}`, n: `${c} (Posto ${id})`, c, u, v });

test('chuva da UGRHI: média só dos postos com leitura válida; sem nenhum, sem dado (não zero)', () => {
  const postos = [plu('1', 2, 0), plu('2', 2, 4), plu('3', 2, 11, 'Cunha'), plu('4', 6, 50), plu('5', 2, -1), plu('6', 2, Number.NaN)];
  const c = chuvaPeriodo(24, postos, 2, ['1', '2', '3', '7', '8']);
  assert.equal(c.media, 5, '(0 + 4 + 11) / 3; o da UGRHI 6 e os inválidos fora');
  assert.equal(c.postos, 3);
  assert.equal(c.zeros, 1);
  assert.equal(c.semLeitura, 2, 'transmitindo sem leitura: 7 e 8');
  assert.deepEqual(c.maior, { prefixo: 'P3', nome: 'Cunha (Posto 3)', cidade: 'Cunha', mm: 11 });
  const nada = chuvaPeriodo(3, [], 2, ['1']);
  assert.equal(nada.media, null);
  assert.equal(nada.maior, null);
  assert.equal(nada.semLeitura, 1);
  const fora = chuvaPeriodo(3, null, 2, ['1']);
  assert.equal(fora.media, null);
  assert.equal(fora.semLeitura, null, 'SIBH fora: não dá para dizer quantos ficaram sem leitura');
  const seco = chuvaPeriodo(3, [plu('1', 2, 0), plu('2', 2, 0)], 2, null);
  assert.equal(seco.media, 0, 'todos com 0,0 mm: zero de verdade');
  assert.equal(seco.maior, null);
  assert.equal(seco.semLeitura, null);
});

test('corpo hídrico pelo nome do posto no SIBH', () => {
  const casos: [string, string, string][] = [
    ['São Luiz do Paraitinga (Rio Paraitinga)', 'São Luís do Paraitinga', 'Rio Paraitinga'],
    ['São Luiz do Paraitinga (Rio Paraitinga - Passarela)', 'São Luís do Paraitinga', 'Rio Paraitinga'],
    ['São José dos Campos (Rio Paraíba do Sul - Jardim Telespark)', 'São José dos Campos', 'Rio Paraíba do Sul'],
    ['São Luiz do Paraitinga (Rio Paraibuna - Ponte Alta 1 E2-027)', 'São Luís do Paraitinga', 'Rio Paraibuna'],
    ['São Luiz do Paraitinga (Rio Paraitinga Estrada do Ribeira)', 'São Luís do Paraitinga', 'Rio Paraitinga'],
    ['São Luiz do Paraitinga (Ribeirão do Chapéu)', 'São Luís do Paraitinga', 'Ribeirão do Chapéu'],
    ['Cunha (Rio Jacuí - Foz)', 'Cunha', 'Rio Jacuí'],
    ['Guaratinguetá (PCH Lavrinhas Rio Piagui)', 'Guaratinguetá', 'Rio Piagui'],
    ['Taubaté (Captação Rio Una)', 'Taubaté', 'Rio Una'],
    ['São José dos Campos (Captação Rio Paraíba)', 'São José dos Campos', 'Rio Paraíba do Sul'],
    ['Jacarei (UHE Santa Branca Jusante)', 'Jacareí', 'Rio Paraíba do Sul'],
    ['São José dos Campos (UHE Jaguari Jusante)', 'São José dos Campos', 'Rio Jaguari'],
    ['Queluz (UHE Funil Montante 1)', 'Queluz', 'Rio Paraíba do Sul'],
    ['Queluz (PCH Jusante)', 'Queluz', 'Rio Paraíba do Sul'],
    ['Paraibuna (UHE Jusante)', 'Paraibuna', 'Rio Paraibuna'],
    // sem o rio no nome: fica para o operador (nunca um rio presumido)
    ['São Luiz do Paraitinga (UHE Paraibuna)', 'São Luís do Paraitinga', ''],
    ['São José dos Campos (UHE Jaguari Fazenda Santana)', 'São José dos Campos', ''],
    ['Pindamonhangaba (Rod. Dr. Caio Gomes Figueiredo)', 'Pindamonhangaba', ''],
    ['Caçapava (Parque Moçota)', 'Caçapava', ''],
    ['Fulano (UHE Jusante)', 'Jacareí', ''],
  ];
  for (const [nome, cidade, rio] of casos) assert.equal(corpoHidrico(nome, cidade), rio, nome);
});

test('ponto: leitura até a referência, estado pelas cotas, diferença e tendência em 1 h', () => {
  const p = { id: 664, prefixo: '2E-051', nome: 'São Luiz do Paraitinga (Rio Paraitinga - Passarela)', cidade: 'São Luís do Paraitinga', corpo: 'Rio Paraitinga' };
  const cotas = { atencao: 1.919, alerta: 2.319, emergencia: 2.72, extravasamento: 3.12 };
  const m = [med(664, REF - H - 10 * 60_000, 208), med(664, REF - 10 * 60_000, 205), med(664, REF + 10 * 60_000, 300)];
  const l = linhaPonto(p, m, cotas, REF);
  assert.equal(l.nivel, 2.05);
  assert.equal(l.lidoEm, new Date(REF - 10 * 60_000).toISOString());
  assert.equal(l.atrasado, false);
  assert.equal(l.situacao, 'ATENÇÃO');
  assert.deepEqual(l.cotaRef, { rotulo: 'atenção', valor: 1.919 });
  assert.equal(l.diferenca, 0.13);
  assert.equal(l.variacao1h, -0.03);
  assert.equal(l.tendencia, 'queda');
  assert.ok(acimaDaCota(l));
  // sem leitura nas 12 h: sem dado, fora da lista (nunca "normal")
  const sem = linhaPonto(p, [med(664, REF - 13 * H, 400)], cotas, REF);
  assert.equal(sem.nivel, null);
  assert.equal(sem.situacao, null);
  assert.equal(acimaDaCota(sem), false);
  // leitura de hora em hora, a última 2 h antes: atrasada; sem a de 1 h antes dela, sem tendência
  const atr = linhaPonto(p, [med(664, REF - 2 * H, 250)], cotas, REF);
  assert.equal(atr.atrasado, true);
  assert.equal(atr.tendencia, null);
  assert.equal(atr.situacao, 'ALERTA');
});

test('pontos: ordem por estado (mais grave primeiro) e pela diferença', () => {
  const base = { id: 1, prefixo: 'A', nome: 'n', cidade: 'c', corpo: '', nivel: 1, lidoEm: null, atrasado: false, cotaRef: null, variacao1h: null, tendencia: null };
  const ls = [
    { ...base, prefixo: 'B', situacao: 'ATENÇÃO' as const, diferenca: 0.5 },
    { ...base, prefixo: 'C', situacao: 'ALERTA' as const, diferenca: 0.1 },
    { ...base, prefixo: 'D', situacao: 'ALERTA' as const, diferenca: 0.3 },
    { ...base, prefixo: 'E', situacao: 'EXTRAVASAMENTO' as const, diferenca: 0.01 },
  ];
  assert.deepEqual(
    ordenarPontos(ls).map((l) => l.prefixo),
    ['E', 'D', 'C', 'B'],
  );
});
