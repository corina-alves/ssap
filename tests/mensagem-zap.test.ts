import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montarZap } from '../src/lib/hidrologia/mensagem-zap';
import { partesWhatsapp, partesWhatsappEstado, textoWhatsapp, type Situacao } from '../src/lib/hidrologia/situacao-rios';

// Filtros da mensagem de WhatsApp da Defesa Civil (botões por situação na tela).

const cotas = { atencao: 1, alerta: 2, emergencia: 3, extravasamento: 4 };
const ponto = (id: string, ugrhi: number, situacao: Situacao) => ({
  id, prefixo: `P-${id}`, nome: `Posto ${id}`, cidade: 'Cidade', ugrhi, piscinao: false, cotas,
  nivel: 3.456, hora: null, tendencia: null, variacao_1h: null, situacao, cota_ref: 3, acima: 0.456,
});
const postos = [ponto('1', 6, 'extravasamento'), ponto('2', 6, 'emergencia'), ponto('3', 6, 'alerta'), ponto('4', 6, 'normal'), ponto('5', 6, 'normal')];
const FORA = ['extravasamento', 'emergencia', 'alerta', 'atencao'] as const;
const partes = partesWhatsapp(postos, 'UGRHI 6 — Alto Tietê', 1765190000, '', 'rios');

test('sem mexer nos filtros, a mensagem é a de sempre', () => {
  assert.equal(montarZap(partes, FORA), textoWhatsapp(postos, 'UGRHI 6 — Alto Tietê', 1765190000, '', 'rios'));
  assert.match(montarZap(partes, FORA), /✅ Demais pontos em condição normal\./);
});

test('só extravasamento e emergência: lista só esses, sem frase no fim', () => {
  const t = montarZap(partes, ['extravasamento', 'emergencia']);
  assert.match(t, /\*EXTRAVASAMENTO\*/);
  assert.match(t, /\*EMERGÊNCIA\*/);
  assert.doesNotMatch(t, /\*ALERTA\*/);
  assert.doesNotMatch(t, /Listados só|ℹ️/);
  assert.doesNotMatch(t, /Demais pontos em condição normal/); // seria falso: há ponto em alerta
  assert.match(t, /🟠 1 em alerta/); // o resumo continua com todas as situações
});

test('com "normal" marcado, lista os pontos normais e tira a frase dos demais', () => {
  const t = montarZap(partes, [...FORA, 'normal']);
  assert.match(t, /\*CONDIÇÃO NORMAL\*\n▪️ Posto 4 \(P-4\) — 3,46 m/);
  assert.doesNotMatch(t, /Demais pontos em condição normal/);
});

test('nada marcado: fica só o resumo', () => {
  const t = montarZap(partes, []);
  assert.match(t, /📊 \*Resumo\*/);
  assert.doesNotMatch(t, /▪️/);
  assert.doesNotMatch(t, /Demais pontos/);
});

test('estado: pontos agrupados por UGRHI dentro de cada situação', () => {
  const p = partesWhatsappEstado([...postos, ponto('9', 5, 'alerta')], 1765190000, '', false);
  const b = p.blocos.alerta!;
  assert.equal(b[0], '🟠 *ALERTA*');
  assert.equal(b[1], '📍 _UGRHI 5 — Piracicaba, Capivari e Jundiaí_');
  assert.ok(b.indexOf('📍 _UGRHI 6 — Alto Tietê_') > 1);
  assert.equal(p.contagem.alerta, 2);
});
