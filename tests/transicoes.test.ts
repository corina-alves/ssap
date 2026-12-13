import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Situacao } from '../src/lib/hidrologia/mensagem-zap';
import { detectarTransicoes, mensagemTransicao, nomePosto, textoWhatsappTransicoes, tipoTransicao, type EstadoPosto, type LeituraPosto } from '../src/lib/hidrologia/transicoes';

const T0 = Date.parse('2026-12-10T11:00:00Z') / 1000; // 08h00 em São Paulo
const AGORA = T0 + 3600;

function leitura(id: string, situacao: Situacao, medido_em: number | null, nivel = 1): LeituraPosto {
  return { id, prefixo: `P${id}`, nome: `Posto ${id}`, cidade: 'Mogi das Cruzes', ugrhi: 6, situacao, nivel, cota_ref: null, medido_em };
}
const estado = (situacao: Situacao, medido_em: number, nivel = 1): EstadoPosto => ({ situacao, nivel, medido_em });

test('primeira leitura do posto: grava o estado e não notifica', () => {
  const r = detectarTransicoes(new Map(), [leitura('1', 'alerta', T0)], AGORA);
  assert.equal(r.transicoes.length, 0);
  assert.equal(r.estados.length, 1);
});

test('mesmo estado: atualiza a referência sem notificação repetida', () => {
  const r = detectarTransicoes(new Map([['1', estado('alerta', T0)]]), [leitura('1', 'alerta', T0 + 600)], AGORA);
  assert.equal(r.transicoes.length, 0);
  assert.equal(r.estados.length, 1);
});

test('mudança de estado, inclusive não consecutiva: agravamento e recuo', () => {
  const ant = new Map([
    ['1', estado('normal', T0)],
    ['2', estado('extravasamento', T0)],
    ['3', estado('atencao', T0)],
  ]);
  const r = detectarTransicoes(ant, [leitura('1', 'emergencia', T0 + 600), leitura('2', 'emergencia', T0 + 600), leitura('3', 'normal', T0 + 600)], AGORA);
  assert.deepEqual(
    r.transicoes.map((t) => [t.posto.id, t.anterior.situacao, t.posto.situacao, t.tipo]),
    [
      ['1', 'normal', 'emergencia', 'agravamento'],
      ['2', 'extravasamento', 'emergencia', 'recuo'],
      ['3', 'atencao', 'normal', 'recuo'],
    ],
  );
});

test('dado atrasado ou repetido (medição não mais nova que a guardada) é ignorado', () => {
  const ant = new Map([['1', estado('alerta', T0)]]);
  assert.deepEqual(detectarTransicoes(ant, [leitura('1', 'normal', T0)], AGORA), { estados: [], transicoes: [] });
  assert.deepEqual(detectarTransicoes(ant, [leitura('1', 'normal', T0 - 600)], AGORA), { estados: [], transicoes: [] });
});

test('sem transmissão ou dado inválido não vira retorno à normalidade', () => {
  const ant = new Map([['1', estado('alerta', T0)]]);
  // posto ausente da lista: nada muda
  assert.deepEqual(detectarTransicoes(ant, [], AGORA), { estados: [], transicoes: [] });
  // sem horário confiável (leitura detalhada falhou), nível inválido ou medição no futuro
  for (const l of [leitura('1', 'normal', null), leitura('1', 'normal', T0 + 600, Number.NaN), leitura('1', 'normal', AGORA + 3600)]) {
    assert.deepEqual(detectarTransicoes(ant, [l], AGORA), { estados: [], transicoes: [] });
  }
});

test('tipo da transição pela gravidade', () => {
  assert.equal(tipoTransicao('atencao', 'alerta'), 'agravamento');
  assert.equal(tipoTransicao('normal', 'extravasamento'), 'agravamento');
  assert.equal(tipoTransicao('emergencia', 'alerta'), 'recuo');
});

test('mensagens no padrão da Sala de Situação', () => {
  const hoje = new Date(Date.parse('2026-12-10T15:00:00Z'));
  const em = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00-03:00`);
  assert.equal(
    mensagemTransicao({ nome: 'Itaquaquecetuba (Rio Tietê)', estado_anterior: 'extravasamento', estado_atual: 'emergencia', medido_em: em('09:40') }, hoje),
    'O posto Itaquaquecetuba (Rio Tietê) saiu da condição de extravasamento, recuando para o estado de emergência às 09h40.',
  );
  assert.equal(
    mensagemTransicao({ nome: 'Mogi das Cruzes (Rio Tietê - Estaleiro)', estado_anterior: 'emergencia', estado_atual: 'alerta', medido_em: em('09:20') }, hoje),
    'O posto Mogi das Cruzes (Rio Tietê – Estaleiro) recuou da condição de emergência para alerta às 09h20.',
  );
  assert.equal(
    mensagemTransicao({ nome: 'Jardim Romano', estado_anterior: 'atencao', estado_atual: 'alerta', medido_em: em('08:50') }, hoje),
    'O posto Jardim Romano evoluiu da condição de atenção para alerta às 08h50.',
  );
  assert.equal(
    mensagemTransicao({ nome: 'Pariquera-Açu', estado_anterior: 'alerta', estado_atual: 'normal', medido_em: em('08:30') }, hoje),
    'O posto Pariquera-Açu retornou à condição de normalidade às 08h30.',
  );
  assert.equal(
    mensagemTransicao({ nome: 'X', estado_anterior: 'normal', estado_atual: 'atencao', medido_em: new Date('2026-12-09T23:10:00-03:00') }, hoje),
    'O posto X evoluiu da condição de normalidade para atenção às 23h10 de 09/12.',
  );
  assert.equal(nomePosto('  A   (B - C) '), 'A (B – C)');
});

test('mensagem de WhatsApp: agravamentos antes dos recuos, com resumo e níveis', () => {
  const hoje = new Date('2026-12-10T12:00:00-03:00');
  const base = { cidade: 'Mogi das Cruzes', ugrhi: 6, nivel_anterior: 1.1, cota_ref: null };
  const t = textoWhatsappTransicoes(
    [
      { ...base, nome: 'Pariquera-Açu', prefixo: 'A1', estado_anterior: 'alerta', estado_atual: 'normal', tipo: 'recuo', nivel: 0.9, medido_em: new Date('2026-12-10T08:30:00-03:00') },
      { ...base, nome: 'Jardim Romano', prefixo: 'B2', estado_anterior: 'atencao', estado_atual: 'alerta', tipo: 'agravamento', nivel: 1.234, cota_ref: 1.2, medido_em: new Date('2026-12-10T08:50:00-03:00') },
    ],
    { local: 'UGRHI 6 — Alto Tietê', hoje },
  );
  assert.ok(t.includes('🔔 *MUDANÇAS DE ESTADO HIDROLÓGICO*\n📍 *UGRHI 6 — Alto Tietê*'));
  assert.ok(t.includes('📊 *Resumo* (2 mudanças de estado)\n⬆️ 1 agravamento\n⬇️ 1 recuo'));
  assert.ok(t.indexOf('*AGRAVAMENTO*') < t.indexOf('*RECUO*'));
  assert.ok(t.includes('🟡 *Atenção* ➜ 🟠 *Alerta*\nO posto *Jardim Romano* evoluiu da condição de atenção para alerta às 08h50.'));
  assert.match(t, /📏 1,10 ➜ 1,23 m · cota de alerta 1,20 m/);
  assert.ok(t.includes('🟠 *Alerta* ➜ 🟢 *Normal*\nO posto *Pariquera-Açu* retornou à condição de normalidade às 08h30.'));
  // uma notificação só: sem resumo
  const um = textoWhatsappTransicoes([{ ...base, nome: 'X', prefixo: 'C3', estado_anterior: 'normal', estado_atual: 'atencao', tipo: 'agravamento', nivel: 1, medido_em: hoje }], { hoje });
  assert.ok(um.includes('MUDANÇA DE ESTADO HIDROLÓGICO*\n📍 *Estado de São Paulo*'));
  assert.doesNotMatch(um, /Resumo/);
});

test('referência antiga (falha longa de transmissão) não gera notificação, só atualiza o estado', () => {
  const ant = new Map([['1', estado('normal', T0 - 7 * 3600)]]);
  const r = detectarTransicoes(ant, [leitura('1', 'extravasamento', T0)], AGORA);
  assert.equal(r.transicoes.length, 0);
  assert.equal(r.estados.length, 1);
  // dentro de 6 h, notifica normalmente
  assert.equal(detectarTransicoes(new Map([['1', estado('normal', T0 - 5 * 3600)]]), [leitura('1', 'alerta', T0)], AGORA).transicoes.length, 1);
});
