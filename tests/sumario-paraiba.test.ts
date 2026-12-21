import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplica, ESTRUTURAS, SECOES, ehSecao } from '../src/conteudo/sumario-paraiba';
import { DIAGRAMA_PARAIBA, LOCAIS_ONS } from '../src/conteudo/diagrama-paraiba';
import { DIAGRAMA_PARAIBA_SUMARIO } from '../src/conteudo/diagrama-paraiba-sumario';
import { textoReferencias, textosDiagnostico } from '../src/lib/boletins-sala/sumario-paraiba-textos';
import type { DadosSumario, Estruturas, LinhaEstrutura, LinhaPonto } from '../src/lib/boletins-sala/sumario-paraiba-regras';
import { acimaDaCota, chuvaPeriodo, corpoHidrico, linhaEstrutura, linhaPonto, ordenarPontos, referenciasOperacionais, type PostoChuva } from '../src/lib/boletins-sala/sumario-paraiba-regras';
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
  assert.ok(ehSecao('pontos') && ehSecao('diagrama') && !ehSecao('diagnostico'));
  assert.equal(Object.keys(SECOES).length, 4);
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
  // tabela com os postos do diagrama: normal depois da atenção (o mais perto da cota primeiro) e sem classificação por último
  const todos = [
    ...ls,
    { ...base, prefixo: 'F', situacao: null, diferenca: null },
    { ...base, prefixo: 'G', situacao: 'NORMAL' as const, diferenca: -1.2 },
    { ...base, prefixo: 'H', situacao: 'NORMAL' as const, diferenca: -0.3 },
  ];
  assert.deepEqual(
    ordenarPontos(todos).map((l) => l.prefixo),
    ['E', 'D', 'C', 'B', 'H', 'G', 'F'],
  );
});

test('diagrama simplificado: só ligações, estruturas e postos que existem no diagrama da bacia', () => {
  const d = DIAGRAMA_PARAIBA_SUMARIO;
  const valores = (x: typeof DIAGRAMA_PARAIBA) => new Set(x.ligacoes.flatMap((l) => (l.valor ? [`${l.tipo}:${l.valor.space}:${l.valor.v}`] : [])));
  const daBacia = valores(DIAGRAMA_PARAIBA);
  for (const v of valores(d)) assert.ok(daBacia.has(v), `ligação ${v} fora do diagrama da bacia`);
  const nos = (x: typeof DIAGRAMA_PARAIBA) => new Set(x.nos.map((n) => `${n.tipo}:${n.nome}`));
  const nosBacia = nos(DIAGRAMA_PARAIBA);
  for (const n of nos(d)) if (n !== 'reservatorio:Paraibuna/Paraitinga') assert.ok(nosBacia.has(n), `${n} fora do diagrama da bacia`);
  // transposição só Jaguari → Atibainha (local 44 do SSD), sem retorno
  assert.equal(d.ligacoes.filter((l) => l.tipo === 'tunel' && l.valor?.space === 44).length, 1);
  assert.ok(d.cotas && d.semMapa);
});

// ---------------------------------------------------------------- diagnóstico executivo

const ok = { fonte: 'teste', coletadoEm: '2026-12-21T15:15:00.000Z', ok: true };
const estrutura = (ons: string, nome: string, tipo: LinhaEstrutura['tipo'], v: Partial<LinhaEstrutura>): LinhaEstrutura => ({
  ons, nome, tipo, dia: '2026-12-20', cota: null, volume: null, variacao7d: null, afluencia: null, defluencia: null, transferida: null, ...v,
});
const ponto = (prefixo: string, v: Partial<LinhaPonto>): LinhaPonto => ({
  id: 1, prefixo, nome: `Cidade (Rio X ${prefixo})`, cidade: 'Cidade', corpo: 'Rio X', nivel: 3, lidoEm: '2026-12-21T15:00:00.000Z', atrasado: false,
  situacao: 'ALERTA', cotaRef: { rotulo: 'alerta', valor: 2.9 }, diferenca: 0.1, variacao1h: 0, tendencia: 'estavel', ...v,
});
const comReferencias = (e: Omit<Estruturas, 'referencias'>): Estruturas => ({ ...e, referencias: referenciasOperacionais(e.linhas) });
const completo = (): DadosSumario => ({
  hidromet: {
    ...ok,
    chuva: [
      { horas: 24, media: 3.1, postos: 102, zeros: 38, semLeitura: 0, maior: { prefixo: 'P1', nome: 'Guaratinguetá (Jd. Benedito)', cidade: 'Guaratinguetá', mm: 31.3 } },
      { horas: 3, media: null, postos: 0, zeros: 0, semLeitura: 90, maior: null },
    ],
    previsao: [{ horas: 24, media: 2.4, pontos: 12 }, { horas: 72, media: null, pontos: 0 }],
  },
  estruturas: comReferencias({
    ...ok,
    data: '2026-12-21',
    linhas: [
      estrutura('PBPARA', 'Paraibuna/Paraitinga', 'usina_reservatorio', { volume: 62.49, variacao7d: 4.37, afluencia: 223.9, defluencia: 32 }),
      estrutura('PBSBRA', 'Santa Branca', 'usina_reservatorio', { volume: null, variacao7d: null, afluencia: null, defluencia: 31 }),
      estrutura('PBJAGU', 'Jaguari', 'usina_reservatorio', { volume: 100, variacao7d: 0, afluencia: 64.3, defluencia: 26 }),
      estrutura('PBFUNI', 'Funil', 'usina_reservatorio', { volume: 67.71, variacao7d: -3.11, afluencia: 423.1, defluencia: 589 }),
      estrutura('PBSTAC', 'Santa Cecília', 'bombeamento', { volume: 90.98, afluencia: 742, defluencia: 611, transferida: null }),
    ],
  }),
  pontos: {
    ...ok,
    linhas: [ponto('A1', { situacao: 'EMERGÊNCIA', tendencia: 'subida' }), ponto('B2', { tendencia: 'subida' }), ponto('C3', { tendencia: null, atrasado: true, lidoEm: '2026-12-21T12:00:00.000Z' })],
    tabela: [],
    comCota: 29,
    comLeitura: 28,
    normais: 25,
    semLeitura: ['2E-053'],
  },
  diagrama: { ...ok, data: '2026-12-21', instante: '2026-12-21T15:10:00.000Z', valores: { '44:3': null } },
});

test('diagnóstico: um parágrafo por assunto, só com os dados (sem dado não vira zero, normal nem parado)', () => {
  const t = textosDiagnostico(completo(), REF + 10 * 60_000).situacao.split('\n');
  assert.equal(t.length, 6);
  assert.match(t[0]!, /^Às 11h10 do dia 21\/12\/2026, a chuva média observada na UGRHI 02 foi de 3,1 mm nas últimas 24 h \(102 postos com leitura\), sem leitura válida dos pluviômetros nas últimas 3 h\./);
  assert.match(t[0]!, /maior acumulado em 24 h foi de 31,3 mm em Guaratinguetá \(Jd\. Benedito\)/);
  assert.match(t[0]!, /2,4 mm nas próximas 24 h \(previsão indisponível para as próximas 72 h\)/);
  assert.match(t[1]!, /médias diárias de 20\/12\/2026\), o volume útil está em 62,49% em Paraibuna\/Paraitinga, 100,00% em Jaguari e 67,71% em Funil, sem dado de volume em Santa Branca\./);
  assert.match(t[1]!, /subiu em Paraibuna\/Paraitinga \(\+4,37 p\.p\.\), caiu em Funil \(−3,11 p\.p\.\), e manteve-se em Jaguari \(sem dado para a variação em Santa Branca\)/);
  assert.match(t[2]!, /Santa Branca s\/d \/ 31,0 m³\/s/);
  assert.match(t[2]!, /Em Santa Cecília, sem dado da vazão bombeada para o Guandu, e a defluência para o Rio Paraíba do Sul, de 611,0 m³\/s\./);
  assert.match(t[2]!, /Sem dado do SSD para a transposição Jaguari → Atibainha \(o que não quer dizer que esteja parada\)/);
  assert.match(t[3]!, /^Dos 29 postos .* \(28 com leitura até a referência\), 3 estão acima das cotas de referência\. Em emergência: Rio X A1 \(A1, Cidade\), nível em subida\. Em alerta: .*Rio X C3 \(C3, Cidade\), sem tendência \(sem a leitura de 1 h antes\), última leitura às 09h do dia 21\/12\/2026\./);
  assert.match(t[3]!, /sem classificação: 2E-053\.$/);
  assert.match(t[4]!, /^Pedem atenção operacional: Rio X A1 \(A1, Cidade\) em emergência, com nível em subida; nível em subida em Rio X B2 \(B2, Cidade\), em alerta; Jaguari com 100,00% do volume útil\.$/);
});

test('diagnóstico: transposição parada só com 0 no SSD; seções não consultadas saem como sem dado', () => {
  const d = completo();
  d.diagrama!.valores['44:3'] = { valor: 0, data: '2026-12-21' };
  assert.match(textosDiagnostico(d, REF).situacao, /transposição Jaguari → Atibainha está parada \(0 m³\/s no SSD em 21\/12\/2026\)/);
  const vazio = textosDiagnostico({}, REF).situacao;
  assert.match(vazio, /a chuva na UGRHI 02 não foi consultada neste sumário \(sem dado\)/);
  assert.match(vazio, /transposição Jaguari → Atibainha não foi consultada/);
  assert.match(vazio, /Sem dado para avaliar os postos fluviométricos e o volume dos reservatórios\./);
  assert.doesNotMatch(vazio, /nenhum está|Nenhum dos|parada|fechad|normal/);
  // SIBH sem resposta: não diz que os pluviômetros estavam sem leitura
  d.hidromet = { ...ok, ok: false, chuva: [{ horas: 3, media: null, postos: 0, zeros: 0, semLeitura: null, maior: null }], previsao: [] };
  d.pontos = { ...ok, ok: false, linhas: [], tabela: [], comCota: 0, comLeitura: 0, normais: 0, semLeitura: [] };
  const t = textosDiagnostico(d, REF).situacao;
  assert.match(t, /não estava disponível no SIBH na coleta \(sem dado\)\. Previsão do tempo indisponível/);
  assert.match(t, /Sem dados dos postos fluviométricos do SIBH na coleta: não é possível dizer/);
  assert.match(t, /Pede atenção operacional: Jaguari com 100,00% do volume útil\. Sem dado para avaliar os postos fluviométricos\./);
});

test('diagnóstico: sem nada acima das cotas e sem reservatório cheio, diz só sobre o que foi consultado', () => {
  const d = completo();
  d.pontos = { ...ok, linhas: [], tabela: [], comCota: 29, comLeitura: 29, normais: 29, semLeitura: [] };
  d.estruturas!.linhas = d.estruturas!.linhas.map((l) => (l.ons === 'PBJAGU' ? { ...l, volume: 99.5 } : l));
  const t = textosDiagnostico(d, REF).situacao.split('\n');
  assert.match(t[3]!, /\(29 com leitura até a referência\), nenhum está acima das cotas de referência\.$/);
  assert.equal(t[4], 'Entre os postos com leitura, nenhum está em emergência ou extravasamento nem acima das cotas com nível em subida; nenhum dos reservatórios Paraibuna/Paraitinga, Jaguari e Funil está com 100% ou mais do volume útil.');
});

test('referências operacionais: valores do ONS ao lado da Resolução 1.382 (Guandu pela vazão bombeada; sem dado não vira zero)', () => {
  const r = referenciasOperacionais([
    estrutura('PBPARA', 'Paraibuna/Paraitinga', 'usina_reservatorio', { cota: 707.98, volume: 62.49, defluencia: 32 }),
    estrutura('PBSTAB', 'Santa Branca', 'usina_reservatorio', { volume: 80.28, defluencia: 31 }),
    estrutura('PBJAGU', 'Jaguari', 'usina_reservatorio', { volume: null, defluencia: 26 }),
    estrutura('PBFUNI', 'Funil', 'usina_reservatorio', { volume: 67.71, defluencia: 589 }),
    estrutura('PBSTAC', 'Santa Cecília', 'bombeamento', { volume: 90.98, defluencia: 611, transferida: 131 }),
    estrutura('RLPPAS', 'Pereira Passos', 'fio', { defluencia: 201 }),
  ]);
  assert.deepEqual(
    r.linhas.map((l) => [l.nome, l.minima, l.defluencia, l.vuMinimo1, l.volume, l.temVolume, l.faixa]),
    [
      ['Paraibuna', 10, 32, 80, 62.49, true, 1],
      ['Santa Branca', 30, 31, 70, 80.28, true, 0],
      ['Jaguari', 4, 26, 80, null, true, null],
      ['Funil', 70, 589, 30, 67.71, true, 0],
      ['Santa Cecília', 71, 611, null, 90.98, true, null],
      ['Pereira Passos', 120, 201, null, null, false, null],
      ['Bombeamento Guandu', 119, 131, null, null, false, null],
    ],
  );
  assert.deepEqual(r.paraibuna, { cota: 707.98, minimo: 694.6, folga: 13.38 });
  assert.equal(
    textoReferencias(r, '2026-12-20'),
    'Paraibuna: cota de 707,98 m (média de 20/12/2026), 13,38 m acima do mínimo operacional normal (694,60 m). Volume útil abaixo do mínimo de referência do 1º estágio: Paraibuna (62,49%; mínimo de 80%). Sem dado de volume útil para comparar com os estágios: Jaguari.',
  );
  // defluência média abaixo da mínima e volume abaixo do 2º estágio
  const baixo = { ...r, linhas: r.linhas.map((l) => (l.nome === 'Funil' ? { ...l, defluencia: 65, volume: 25, faixa: 3 } : l.nome === 'Paraibuna' ? { ...l, volume: 30, faixa: 2 } : l)) };
  assert.match(textoReferencias(baixo, null), /1º estágio: Paraibuna \(30,00%; mínimo de 80%, abaixo também do mínimo do 2º estágio\) e Funil \(25,00%; mínimo de 30%, abaixo também do mínimo do 3º estágio\)\. .*Defluência média do dia abaixo da vazão mínima da resolução: Funil \(65,0 m³\/s; mínima de 70 m³\/s\)\.$/);
  // ONS fora: as referências ficam e os valores saem sem dado (null), nunca zero
  const vazio = referenciasOperacionais([]);
  assert.equal(vazio.linhas.length, 7);
  assert.ok(vazio.linhas.every((l) => l.defluencia === null && l.volume === null && l.faixa === null));
  // sem dado não é "não se aplica": o volume de quem tem volume útil sai como sem dado na tabela
  assert.deepEqual(vazio.linhas.filter((l) => l.temVolume).map((l) => l.nome), ['Paraibuna', 'Santa Branca', 'Jaguari', 'Funil', 'Santa Cecília']);
  assert.deepEqual(vazio.paraibuna, { cota: null, minimo: 694.6, folga: null });
  assert.equal(
    textoReferencias(vazio, null),
    'Paraibuna: sem dado de cota no ONS para comparar com o nível mínimo operacional normal (694,60 m). Sem dado de volume útil para comparar com os estágios: Paraibuna, Santa Branca, Jaguari e Funil.',
  );
});
