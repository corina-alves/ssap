import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { definirDiretorio } from '../src/lib/integracoes/cache';
import { diaOperacional, emaeSaisp, instanteDaPosicao, lerTabelaCanal, linhaPreenchida, linhasDoDia, slotsHorarios } from '../src/lib/integracoes/emae-saisp';

// Página do processo.jsp do SAISP, resumida: cada valor numa tabela aninhada, célula sem dado só com ícone.
const valor = (v: string) =>
  `<td bgcolor=""><table class="preta8" align="center"><tr><td width="80%" align="right"><font size="2" face="Verdana">${v}</font></td><td><img alt="Est&aacute;vel" src="/estaticos/icones/estavel.gif"></td></tr></table></td>`;
const semDado = `<td bgcolor=""><table class="preta8"><tr align="left" colspan="2"><td><div align="center"><img alt="N&atilde;o h&aacute; varia&ccedil;&atilde;o" src="naotemdado.gif"></div></td></tr></table></td>`;
const cabecalho = (nomes: string[]) =>
  `<tr bgcolor="#e7e7e7"><td align="center"><strong>Data</strong></td>${nomes.map((n) => `<td align="center"><font face="Verdana" size="2"><strong>${n}</strong></font></td>`).join('')}</tr>`;
const linha = (quando: string, celulas: string[]) =>
  `<tr class="ln" onmouseout="javascript:this.setAttribute('bgColor','#ffffff');"><td align="center">${quando}</td>${celulas.join('')}</tr>`;
const pagina = (nomes: string[], linhas: string[]) =>
  `<html><body><table><tr><td><strong>Data</strong></td><td>outra tabela</td></tr></table>
<table id="tbDadosTelem"><thead>${cabecalho(nomes)}</thead><tbody id="tbTelemBody">
<tr><td colspan="6">&nbsp;<strong>Pedreira - </strong></td></tr>${linhas.join('\n')}</tbody></table></body></html>`;

test('lerTabelaCanal: tabelas aninhadas, colunas repetidas (#2) e células sem dado', () => {
  const html = pagina(
    ['FLU(m) - EPUSP', 'FLU(m) - EPUSP', 'Vaz. Descarg(m3/s)', 'Vaz. Bombeada(m3/s)'],
    [linha('11 NOV 2026 08:00', [valor('744.95'), valor('719.70'), semDado, valor('12.5')]), linha('11 NOV 2026 07:00', [valor('744.94'), valor('719,68'), valor('3'), semDado])],
  );
  const t = lerTabelaCanal(html);
  assert.deepEqual([...t.keys()], ['2026-11-11 08:00', '2026-11-11 07:00']);
  assert.deepEqual(t.get('2026-11-11 08:00'), { 'flu(m)-epusp': 744.95, 'flu(m)-epusp#2': 719.7, 'vaz.bombeada(m3/s)': 12.5 });
  assert.deepEqual(t.get('2026-11-11 07:00'), { 'flu(m)-epusp': 744.94, 'flu(m)-epusp#2': 719.68, 'vaz.descarg(m3/s)': 3 });
  assert.equal(lerTabelaCanal('<html>sem tabela</html>').size, 0);
});

test('linhasDoDia: layout da planilha da EMAE, hora só com a rede observada, bombeamento negativo', () => {
  const series = new Map<number, Map<string, Record<string, number>>>([
    // Pedreira (rede observada, produto 70): bombeando às 07h
    [217, new Map([['2026-11-11 07:00', { 'flu(m)-epusp': 744.94, 'flu(m)-epusp#2': 719.7, 'vaz.bombeada(m3/s)': 12 }]])],
    // Rasgão (telemétrica): tem 07h e 08h, mas 08h ainda não tem a rede observada
    [
      559,
      new Map([
        ['2026-11-11 07:00', { 'flu(m)-epusp': 661.26, 'q(m3/s)': 100 }],
        ['2026-11-11 08:00', { 'flu(m)-epusp': 661.27, 'q(m3/s)': 100 }],
      ]),
    ],
  ]);
  const { linhas, ultimo } = linhasDoDia(series, '2026-11-11');
  assert.equal(linhas.length, 2 + 25);
  assert.deepEqual(linhas[0]!.slice(0, 2), ['h', 'PEDREIRA']);
  const l07 = linhas[2]!;
  assert.equal(l07[0], '7');
  assert.equal(l07[1], '744.94'); // B  Billings
  assert.equal(l07[2], '719.7'); // C  Pedreira CPS
  assert.equal(l07[3], '-12'); // D  bombeando: negativo
  assert.equal(l07[16], '661.26'); // Q  Rasgão
  assert.equal(l07[17], '100'); // R
  assert.equal(l07[20], ''); // U  Guarapiranga sem leitura
  assert.deepEqual(linhas[3], ['8']); // sem a rede observada, a hora fica em branco
  assert.equal(linhas[19]![0], '24');
  assert.equal(linhas[26]![0], '7'); // 07h do dia seguinte
  assert.equal(ultimo, Date.parse('2026-11-11T07:00:00Z')); // instante local
  const slots = slotsHorarios(linhas);
  assert.equal(slots.length, 25);
  assert.deepEqual(slots.map(linhaPreenchida).lastIndexOf(true), 0);
});

test('dia operacional (07h → 07h) e instante de cada posição', () => {
  assert.equal(diaOperacional(Date.parse('2026-11-11T09:59:00Z')), '2026-11-10'); // 06h59 em Brasília
  assert.equal(diaOperacional(Date.parse('2026-11-11T10:00:00Z')), '2026-11-11'); // 07h00
  assert.equal(diaOperacional(Date.parse('2026-11-12T02:30:00Z')), '2026-11-11'); // 23h30
  assert.equal(instanteDaPosicao('11/11/2026', 0), Date.parse('2026-11-11T10:00:00Z'));
  assert.equal(instanteDaPosicao('11/11/2026', 24), Date.parse('2026-11-12T10:00:00Z'));
  assert.ok(Number.isNaN(instanteDaPosicao('31/02/2026', 0)));
});

// ---------------------------------------------------------------- download (SAISP simulado)

const HORA = 3_600_000;
const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const dois = (n: number) => String(n).padStart(2, '0');
/** "dd/mm/aaaa HH:MM" (Brasília) → instante local (o horário de Brasília guardado como UTC). */
const instanteDmy = (t: string) => {
  const [d, m, a, h, mi] = t.match(/\d+/g)!.map(Number);
  return Date.UTC(a!, m! - 1, d!, h!, mi!);
};
const rotuloSaisp = (l: number) => {
  const d = new Date(l);
  return `${dois(d.getUTCDate())} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()} ${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}`;
};

/**
 * processo.jsp com leituras até `ultima` (instante local), valor = dia × 100 + hora. A rede
 * observada (70) devolve o período deslocado em 3 h; as telemétricas, de 10 em 10 min
 * (ou de hora em hora com STEP=60). `cortar`: só as 6 leituras mais recentes do período.
 */
function saispSimulado(ultima: number, cortar: boolean) {
  const chamadas: string[] = [];
  let abertas = 0;
  let maxAbertas = 0;
  const responder = async (entrada: string | URL | Request) => {
    const q = new URL(entrada instanceof Request ? entrada.url : String(entrada)).searchParams;
    chamadas.push(`${q.get('WHICHCHANNEL')} ${q.get('DI')} → ${q.get('DF')} ${q.get('STEP')}`);
    maxAbertas = Math.max(maxAbertas, ++abertas);
    await new Promise((ok) => setTimeout(ok, 2));
    abertas--;
    const observada = q.get('PRODUTO') === '70';
    const passo = observada || q.get('STEP') === '60' ? HORA : 10 * 60_000;
    const desloc = observada ? 3 * HORA : 0;
    const di = instanteDmy(q.get('DI')!) + desloc;
    const df = Math.min(instanteDmy(q.get('DF')!) + desloc, ultima);
    const linhas: string[] = [];
    for (let t = df - (df % passo); t >= di; t -= passo) {
      const d = new Date(t);
      linhas.push(linha(rotuloSaisp(t), [valor(String(d.getUTCDate() * 100 + d.getUTCHours()))]));
    }
    return new Response(pagina(['FLU(m) - EPUSP'], cortar ? linhas.slice(0, 6) : linhas));
  };
  return { responder, chamadas, maxAbertas: () => maxAbertas };
}

test('emaeSaisp: dia atual, anterior e 01h–07h de dois dias antes; resposta cortada em 6 leituras é lida em blocos de 6 h', async (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'emae-saisp-'));
  const original = { fetch: globalThis.fetch, usuario: process.env.SAISP_USUARIO, senha: process.env.SAISP_SENHA };
  process.env.SAISP_USUARIO = 'teste';
  process.env.SAISP_SENHA = 'teste';
  t.after(() => {
    globalThis.fetch = original.fetch;
    if (original.usuario === undefined) delete process.env.SAISP_USUARIO;
    else process.env.SAISP_USUARIO = original.usuario;
    if (original.senha === undefined) delete process.env.SAISP_SENHA;
    else process.env.SAISP_SENHA = original.senha;
    definirDiretorio(null);
    rmSync(pasta, { recursive: true, force: true });
  });

  const ultima = Date.UTC(2026, 11, 1, 12); // 12h de 01/12 em Brasília
  const agora = Date.UTC(2026, 11, 1, 15, 30); // 12h30 em Brasília
  const retiro = (linhas: string[][], posicao: number) => slotsHorarios(linhas)[posicao]?.[7] ?? ''; // H: Retiro CPI (canal 215)

  for (const cortar of [false, true]) {
    definirDiretorio(join(pasta, String(cortar))); // cache vazio a cada rodada
    const saisp = saispSimulado(ultima, cortar);
    globalThis.fetch = saisp.responder as typeof fetch;
    const r = await emaeSaisp('', agora);
    if (!r.ok) assert.fail(`${r.erro} ${r.detalhe}`);
    const caso = cortar ? 'cortada' : 'inteira';

    assert.equal(r.aba, '01/12/2026', caso);
    assert.equal(r.salva_em, '01/12/2026 12:00', caso);
    assert.equal(r.aviso, undefined, caso);
    assert.equal(retiro(r.linhas, 0), '107', caso); // 07h de 01/12
    assert.equal(retiro(r.linhas, 5), '112', caso); // 12h
    assert.equal(retiro(r.linhas, 6), '', caso); // 13h: ainda não lançada
    assert.equal(slotsHorarios(r.linhas)[5]![16], '112', caso); // Q: Rasgão (telemétrica) às 12h
    assert.equal(retiro(r.linhas_anterior, 0), '3007', caso); // 07h de 30/11
    assert.equal(retiro(r.linhas_anterior, 24), '107', caso); // 07h de 01/12
    assert.equal(retiro(r.linhas_anterior2, 0), '', caso); // 07h de 29/11: fora do período
    assert.equal(retiro(r.linhas_anterior2, 18), '3001', caso); // 01h de 30/11
    assert.equal(retiro(r.linhas_anterior2, 24), '3007', caso); // 07h de 30/11

    // Inteira: uma consulta por canal. Cortada: mais 6 blocos (01h de 30/11 → 12h de 01/12) por canal.
    assert.equal(saisp.chamadas.length, cortar ? 10 + 10 * 6 : 10, caso);
    assert.ok(saisp.maxAbertas() <= 10, `${caso}: ${saisp.maxAbertas()} consultas abertas ao mesmo tempo`);
  }
});
