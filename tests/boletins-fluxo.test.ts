import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acoesPermitidas, type BoletimFluxo } from '../src/lib/boletins-fluxo';

const SALA = 1;
/** Usuário com estas permissões na sala 1 (e nenhuma em outra sala). */
const com = (...permissoes: string[]) => (p: string, sala?: number) => sala === SALA && permissoes.includes(p);
const boletim = (b: Partial<BoletimFluxo>): BoletimFluxo => ({ sala_id: SALA, status: 'rascunho', periodicidade: 'eventual', exige_revisao: true, ...b });
const OPERADOR = ['editar_boletim', 'aprovar_boletim', 'publicar_boletim'];

test('sem a permissão de publicar direto: tipo que exige revisão não publica do rascunho (como antes)', () => {
  assert.deepEqual(acoesPermitidas(boletim({}), com(...OPERADOR)), ['enviar_revisao', 'arquivar']);
  // tipo sem revisão obrigatória (o boletim diário da Sala) publica do rascunho
  assert.ok(acoesPermitidas(boletim({ periodicidade: 'diario', exige_revisao: false }), com(...OPERADOR)).includes('publicar'));
  // aprovado publica pelo fluxo normal
  assert.ok(acoesPermitidas(boletim({ status: 'aprovado' }), com(...OPERADOR)).includes('publicar'));
});

test('publicar direto: sumário, mensal e diário publicam do rascunho e da revisão, cada um com a sua permissão', () => {
  const casos: [string, string][] = [
    ['eventual', 'publicar_sumario'],
    ['mensal', 'publicar_boletim_mensal'],
    ['diario', 'publicar_boletim_diario'],
  ];
  for (const [periodicidade, permissao] of casos) {
    for (const status of ['rascunho', 'em_revisao', 'aprovado'] as const) {
      assert.ok(acoesPermitidas(boletim({ periodicidade, status }), com(...OPERADOR, permissao)).includes('publicar'), `${periodicidade} ${status}`);
    }
    // a permissão de um tipo não vale para os outros
    const outro = casos.find(([p]) => p !== periodicidade)![0];
    assert.ok(!acoesPermitidas(boletim({ periodicidade: outro }), com(...OPERADOR, permissao)).includes('publicar'), `${permissao} em ${outro}`);
  }
});

test('publicar direto não publica de novo, não tira do arquivo, não vale em outra sala nem no tipo semanal', () => {
  const tudo = com(...OPERADOR, 'publicar_sumario', 'publicar_boletim_mensal', 'publicar_boletim_diario');
  assert.deepEqual(acoesPermitidas(boletim({ status: 'publicado' }), tudo), ['despublicar', 'arquivar']);
  assert.deepEqual(acoesPermitidas(boletim({ status: 'arquivado' }), tudo), ['reabrir']);
  assert.deepEqual(acoesPermitidas(boletim({ sala_id: 2 }), tudo), []);
  assert.ok(!acoesPermitidas(boletim({ periodicidade: 'semanal' }), tudo).includes('publicar'));
  // só a permissão de publicar direto (sem publicar_boletim) também publica
  assert.deepEqual(acoesPermitidas(boletim({}), com('publicar_sumario')), ['publicar']);
});
