import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { FONTE_CLIMATOLOGIA, FONTE_TELEMETRIA } from '@/conteudo/climatologia-metodologia';
import { limpar } from '../boletins-sala/boletim-ribeira-pdf';
import { UGRHIS } from '../hidrologia/situacao-rios';
import type { HistoricaMeses } from './chuva-mes';
import type { Atualizacao, EstadoMensal } from './painel';
import { ANOS_NORMAL, type Estatistica } from './regras';
import { faixaDesvio, MESES, MESES_LONGOS, ROTULO_FONTE, ROTULO_TIPO, type Comparacao, type Fonte, type Selecao } from './selecao';

/**
 * Relatório em PDF do Painel de Climatologia: o estado de São Paulo mês a mês
 * (chuva do ano, média histórica e média climatológica), a UGRHI escolhida
 * (indicadores, climatologia mensal com a chuva do ano), comparação entre
 * UGRHIs, resumo do mês (estado e UGRHIs) e fontes. Gerado no servidor com os
 * dados já processados (pdf-lib).
 */

/**
 * Chuva de um mês numa UGRHI; `baixa` = cobertura abaixo do mínimo (entra marcada,
 * como na comparação entre UGRHIs); `ateDia` = mês em andamento (chuva até esse dia).
 */
export type ChuvaMesUgrhi = { chuva: number | null; baixa: boolean; ateDia?: number | null };
/** Uma UGRHI no resumo do mês: chuva do mês e a média climatológica do mês (a histórica vem de `historica`). */
export type ResumoMesUgrhi = ChuvaMesUgrhi & { ugrhi: number; climatologia: number | null };

export type ConteudoRelatorio = {
  s: Selecao & { ano: number; mes: number };
  /** De onde veio a chuva observada (a climatologia é sempre do acervo). */
  fonte: Fonte;
  atual: Comparacao;
  comparacao: Comparacao[];
  est: Estatistica[];
  /** Chuva do ano na UGRHI, só meses com cobertura suficiente (gráfico mensal). */
  observadoMeses: (number | null)[];
  /** Chuva do ano na UGRHI para a tabela mensal: também os meses de cobertura baixa, marcados. */
  mesesUgrhi: ChuvaMesUgrhi[];
  /** Estado inteiro, mês a mês (média simples dos postos). */
  estado: EstadoMensal;
  /** Média histórica de cada mês (2015 em diante, como na aba "Chuva do mês"): estado (0) e UGRHIs. */
  historica: HistoricaMeses;
  /** Resumo do mês `s.mes` em cada UGRHI. */
  resumo: ResumoMesUgrhi[];
  atualizacao: Atualizacao;
  endereco: string;
};

const A4: [number, number] = [595.28, 841.89];
const M = 40;
const AZUL = rgb(0.043, 0.18, 0.31);
const CINZA = rgb(0.39, 0.46, 0.5);
const CLARO = rgb(0.48, 0.61, 0.78);
const ESCURO = rgb(0.043, 0.33, 0.58);

const HISTORICA = rgb(0.91, 0.58, 0.27);

const txt = (t: string) => limpar(t.replace(/Σ\s*/g, 'soma de ').replace(/≥/g, '>=').replace(/≤/g, '<='));
const num = (v: number | null, casas = 1) => (v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
const pct = (v: number | null, sinal = false) => (v === null ? '—' : `${sinal && v > 0 ? '+' : ''}${num(v)}%`);
/** Chuva ÷ média × 100, inteiro ("85%"); "—" sem um dos dois. */
const doMedia = (chuva: number | null | undefined, media: number | null | undefined) => (chuva == null || !media ? '—' : `${Math.round((100 * chuva) / media)}%`);
const anosTexto = (a: [number, number] | null) => (a ? (a[0] === a[1] ? String(a[0]) : `${a[0]}–${a[1]}`) : '—');
/** "146,0*" quando a cobertura é baixa; "41,4¹" no mês em andamento. */
const numMarcado = (c: ChuvaMesUgrhi) => (c.chuva === null ? '—' : `${num(c.chuva)}${c.baixa ? '*' : ''}${c.ateDia ? '¹' : ''}`);
const NOTA_COBERTURA = '* cobertura baixa: menos de 70% da área da UGRHI perto de um posto com o mês válido; valor só indicativo.';

class Folha {
  pagina!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    readonly fonte: PDFFont,
    readonly negrito: PDFFont,
  ) {
    this.nova();
  }
  nova() {
    this.pagina = this.doc.addPage(A4);
    this.y = A4[1] - M;
  }
  espaco(h: number) {
    if (this.y - h < M + 20) this.nova();
  }
  linhas(t: string, tamanho: number, largura: number, f = this.fonte): string[] {
    const saida: string[] = [];
    let linha = '';
    for (const p of txt(t).split(/\s+/)) {
      const tentativa = linha ? `${linha} ${p}` : p;
      if (f.widthOfTextAtSize(tentativa, tamanho) > largura && linha) {
        saida.push(linha);
        linha = p;
      } else linha = tentativa;
    }
    if (linha) saida.push(linha);
    return saida;
  }
  paragrafo(t: string, { tamanho = 9, f = this.fonte, cor = rgb(0.15, 0.2, 0.24), recuo = 0, depois = 4, margemDireita = 0 } = {}) {
    const ls = this.linhas(t, tamanho, A4[0] - 2 * M - recuo - margemDireita, f);
    this.espaco(Math.min(ls.length, 3) * (tamanho + 3));
    for (const l of ls) {
      this.espaco(tamanho + 3);
      this.pagina.drawText(l, { x: M + recuo, y: this.y - tamanho, size: tamanho, font: f, color: cor });
      this.y -= tamanho + 3;
    }
    this.y -= depois;
  }
  secao(t: string) {
    this.espaco(40);
    this.y -= 6;
    this.pagina.drawText(txt(t.toUpperCase()), { x: M, y: this.y - 11, size: 10.5, font: this.negrito, color: AZUL });
    this.y -= 15;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.8, color: CLARO });
    this.y -= 6;
  }
  /** Tabela simples: larguras em fração da largura útil; colunas depois da primeira alinhadas à direita. */
  tabela(cab: string[], linhas: string[][], larguras: number[], tamanho = 8) {
    const util = A4[0] - 2 * M;
    const xs = larguras.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? 0) + w * util], [0]);
    const desenhar = (cols: string[], f: PDFFont, fundo?: boolean) => {
      this.espaco(tamanho + 6);
      if (fundo) this.pagina.drawRectangle({ x: M, y: this.y - tamanho - 4, width: util, height: tamanho + 6, color: rgb(0.92, 0.95, 0.98) });
      cols.forEach((c, i) => {
        const t = txt(c);
        const w = f.widthOfTextAtSize(t, tamanho);
        const x = i === 0 ? M + xs[i]! + 2 : M + xs[i + 1]! - w - 3;
        this.pagina.drawText(t, { x, y: this.y - tamanho - 1, size: tamanho, font: f, color: rgb(0.15, 0.2, 0.24) });
      });
      this.y -= tamanho + 6;
    };
    desenhar(cab, this.negrito, true);
    for (const l of linhas) {
      if (this.y - tamanho - 6 < M + 20) {
        this.nova();
        desenhar(cab, this.negrito, true);
      }
      desenhar(l, this.fonte);
    }
    this.y -= 6;
  }
}

/** Gráfico mensal: barras da climatologia e pontos da chuva do ano. */
function graficoMensal(f: Folha, clima: (number | null)[], obs: (number | null)[], ano: number) {
  const alto = 150;
  f.espaco(alto + 30);
  const util = A4[0] - 2 * M - 30;
  const x0 = M + 30;
  const y0 = f.y - alto;
  const max = Math.max(10, ...clima.map((v) => v ?? 0), ...obs.map((v) => v ?? 0)) * 1.1;
  const passo = max > 400 ? 100 : max > 200 ? 50 : 25;
  for (let v = 0; v <= max; v += passo) {
    const y = y0 + (v / max) * alto;
    f.pagina.drawLine({ start: { x: x0, y }, end: { x: x0 + util, y }, thickness: 0.3, color: rgb(0.88, 0.91, 0.93) });
    f.pagina.drawText(String(v), { x: M, y: y - 3, size: 7, font: f.fonte, color: CINZA });
  }
  const largura = util / 12;
  let anterior: [number, number] | null = null;
  for (let i = 0; i < 12; i++) {
    const xc = x0 + largura * i + largura / 2;
    if (clima[i] !== null) f.pagina.drawRectangle({ x: xc - largura * 0.3, y: y0, width: largura * 0.6, height: (clima[i]! / max) * alto, color: CLARO });
    f.pagina.drawText(MESES[i]!, { x: xc - 8, y: y0 - 10, size: 7, font: f.fonte, color: CINZA });
    if (obs[i] !== null) {
      const p: [number, number] = [xc, y0 + (obs[i]! / max) * alto];
      if (anterior) f.pagina.drawLine({ start: { x: anterior[0], y: anterior[1] }, end: { x: p[0], y: p[1] }, thickness: 1.5, color: ESCURO });
      f.pagina.drawCircle({ x: p[0], y: p[1], size: 2.5, color: ESCURO });
      anterior = p;
    } else anterior = null;
  }
  f.pagina.drawRectangle({ x: x0, y: y0 - 24, width: 10, height: 6, color: CLARO });
  f.pagina.drawText('Média climatológica do mês', { x: x0 + 14, y: y0 - 24, size: 7, font: f.fonte, color: CINZA });
  f.pagina.drawCircle({ x: x0 + 150, y: y0 - 21, size: 2.5, color: ESCURO });
  f.pagina.drawText(`Chuva de ${ano}`, { x: x0 + 156, y: y0 - 24, size: 7, font: f.fonte, color: CINZA });
  f.y = y0 - 34;
}

/**
 * Gráfico mensal do estado, no mesmo desenho do da UGRHI: em cada mês, barra da
 * média climatológica e barra da média histórica, a linha da chuva do ano e,
 * embaixo dos meses, quanto a chuva foi de cada média (%). O mês em andamento
 * tem o ponto vazado.
 */
function graficoEstado(f: Folha, clima: (number | null)[], hist: (number | null)[], obs: (number | null)[], ateDia: (number | null)[], ano: number) {
  const alto = 150;
  f.espaco(alto + 62);
  const util = A4[0] - 2 * M - 30;
  const x0 = M + 30;
  const y0 = f.y - alto;
  const max = Math.max(10, ...[...clima, ...hist, ...obs].map((v) => v ?? 0)) * 1.1;
  const passo = max > 400 ? 100 : max > 200 ? 50 : 25;
  for (let v = 0; v <= max; v += passo) {
    const y = y0 + (v / max) * alto;
    f.pagina.drawLine({ start: { x: x0, y }, end: { x: x0 + util, y }, thickness: 0.3, color: rgb(0.88, 0.91, 0.93) });
    f.pagina.drawText(String(v), { x: M, y: y - 3, size: 7, font: f.fonte, color: CINZA });
  }
  const largura = util / 12;
  const barra = largura * 0.3;
  const centro = (t: string, xc: number, y: number, tamanho = 7) =>
    f.pagina.drawText(t, { x: xc - f.fonte.widthOfTextAtSize(t, tamanho) / 2, y, size: tamanho, font: f.fonte, color: rgb(0.15, 0.2, 0.24) });
  f.pagina.drawText('% climat.', { x: M - 4, y: y0 - 21, size: 6.5, font: f.negrito, color: CINZA });
  f.pagina.drawText('% hist.', { x: M - 4, y: y0 - 30, size: 6.5, font: f.negrito, color: CINZA });
  let anterior: [number, number] | null = null;
  for (let i = 0; i < 12; i++) {
    const xc = x0 + largura * i + largura / 2;
    // barras lado a lado, com 1 pt de folga entre elas
    if (clima[i] != null) f.pagina.drawRectangle({ x: xc - barra - 0.5, y: y0, width: barra, height: (clima[i]! / max) * alto, color: CLARO });
    if (hist[i] != null) f.pagina.drawRectangle({ x: xc + 0.5, y: y0, width: barra, height: (hist[i]! / max) * alto, color: HISTORICA });
    centro(MESES[i]!, xc, y0 - 10);
    centro(doMedia(obs[i], clima[i]), xc, y0 - 21, 6.5);
    centro(doMedia(obs[i], hist[i]), xc, y0 - 30, 6.5);
    if (obs[i] != null) {
      const p: [number, number] = [xc, y0 + (obs[i]! / max) * alto];
      if (anterior) f.pagina.drawLine({ start: { x: anterior[0], y: anterior[1] }, end: { x: p[0], y: p[1] }, thickness: 1.5, color: ESCURO });
      if (ateDia[i]) f.pagina.drawCircle({ x: p[0], y: p[1], size: 2.8, color: rgb(1, 1, 1), borderColor: ESCURO, borderWidth: 1.2 });
      else f.pagina.drawCircle({ x: p[0], y: p[1], size: 2.5, color: ESCURO });
      anterior = p;
    } else anterior = null;
  }
  const yl = y0 - 46;
  f.pagina.drawRectangle({ x: x0, y: yl, width: 10, height: 6, color: CLARO });
  f.pagina.drawText('Média climatológica', { x: x0 + 14, y: yl, size: 7, font: f.fonte, color: CINZA });
  f.pagina.drawRectangle({ x: x0 + 110, y: yl, width: 10, height: 6, color: HISTORICA });
  f.pagina.drawText('Média histórica', { x: x0 + 124, y: yl, size: 7, font: f.fonte, color: CINZA });
  f.pagina.drawCircle({ x: x0 + 205, y: yl + 3, size: 2.5, color: ESCURO });
  f.pagina.drawText(`Chuva de ${ano}`, { x: x0 + 211, y: yl, size: 7, font: f.fonte, color: CINZA });
  const andamento = ateDia.findIndex((d) => d);
  if (andamento >= 0) {
    f.pagina.drawCircle({ x: x0 + 275, y: yl + 3, size: 2.8, color: rgb(1, 1, 1), borderColor: ESCURO, borderWidth: 1.2 });
    f.pagina.drawText(txt(`${MESES[andamento]}: até ${String(ateDia[andamento]).padStart(2, '0')}/${String(andamento + 1).padStart(2, '0')} (mês em andamento)`), { x: x0 + 281, y: yl, size: 7, font: f.fonte, color: CINZA });
  }
  f.y = yl - 12;
}

let logo: Uint8Array | null | undefined;
async function bytesLogo(): Promise<Uint8Array | null> {
  if (logo !== undefined) return logo;
  try {
    logo = new Uint8Array(await readFile(/*turbopackIgnore: true*/ join(process.cwd(), 'public', 'boletins', 'automatico', 'spaguas.png')));
  } catch {
    logo = null;
  }
  return logo;
}

export async function gerarRelatorio(c: ConteudoRelatorio): Promise<Uint8Array> {
  const { s, atual } = c;
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const nomeUgrhi = `UGRHI ${s.ugrhi} — ${UGRHIS[s.ugrhi] ?? ''}`;
  const intervalo = s.acumulado === 'mes' ? `${MESES_LONGOS[s.mes - 1]} de ${s.ano}` : s.acumulado === 'ytd' ? `janeiro a ${MESES_LONGOS[s.mes - 1]} de ${s.ano}` : `ano de ${s.ano}`;
  const periodo = `${s.periodo[0]}–${s.periodo[1]}`;
  doc.setTitle(txt(`Climatologia — ${nomeUgrhi} — ${intervalo}`));
  doc.setAuthor('SP Águas — Sala de Situação');
  doc.setSubject('Relatório de climatologia da chuva — estado de São Paulo e UGRHI');
  doc.setLanguage('pt-BR');

  const f = new Folha(doc, fonte, negrito);
  const png = await bytesLogo();
  if (png) {
    const img = await doc.embedPng(png);
    const w = 70;
    f.pagina.drawImage(img, { x: A4[0] - M - w, y: f.y - (w * img.height) / img.width, width: w, height: (w * img.height) / img.width });
  }
  f.pagina.drawText(txt('RELATÓRIO DE CLIMATOLOGIA DA CHUVA'), { x: M, y: f.y - 14, size: 14, font: negrito, color: AZUL });
  f.y -= 22;
  // o texto do cabeçalho não passa por baixo do logo
  f.paragrafo(`Estado de São Paulo e ${nomeUgrhi}`, { tamanho: 12, f: negrito, cor: AZUL, depois: 2, margemDireita: 90 });
  f.paragrafo(`Intervalo analisado: ${intervalo}. Chuva observada: ${ROTULO_FONTE[c.fonte]}. Referência: ${periodo}. Média espacial: ${s.metodo === 'thiessen' ? 'Thiessen (ponderada por área)' : 'média aritmética dos postos'}. Critério de qualidade: ${s.criterio === 'padrao' ? 'padrão' : 'estrito'}.`, { cor: CINZA, margemDireita: 90 });
  f.paragrafo(`Gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`, { tamanho: 8, cor: CINZA, depois: 8 });

  // Estado inteiro, mês a mês
  const histEstado = c.historica.medias.get(0) ?? Array<number | null>(12).fill(null);
  const periodoClimaEstado = c.estado.periodo ? anosTexto(c.estado.periodo) : periodo;
  f.secao(`Estado de São Paulo — chuva de ${s.ano}, média histórica e média climatológica`);
  f.paragrafo(
    `Média simples dos pluviômetros de todo o estado. Média histórica: o mesmo mês de ${anosTexto(c.historica.anos)}, sem ${s.ano} (como na aba "Chuva do mês"). Média climatológica: ${periodoClimaEstado} (média das médias dos postos). Embaixo de cada mês, quanto a chuva de ${s.ano} foi de cada média.`,
    { tamanho: 8, cor: CINZA },
  );
  graficoEstado(f, c.estado.climatologia, histEstado, c.estado.observado, c.estado.ateDia, s.ano);

  f.secao(`Indicadores — ${nomeUgrhi}`);
  f.tabela(
    ['Indicador', 'Valor', 'Observação'],
    [
      ['Precipitação observada', `${num(atual.observado)} mm`, atual.observado === null ? 'sem dado válido em todo o intervalo' : ''],
      ['Média climatológica', `${num(atual.climatologia)} mm`, `${ROTULO_TIPO[atual.tipo]} (${atual.anosClimatologia} anos)`],
      ['Percentual da climatologia', pct(atual.percentual), faixaDesvio(atual.desvio)],
      ['Desvio', pct(atual.desvio, true), atual.desvioMm === null ? '' : `${atual.desvioMm > 0 ? '+' : ''}${num(atual.desvioMm)} mm`],
      ['Estações consideradas', atual.postos === null ? '—' : String(atual.postos), s.acumulado === 'mes' ? 'postos com o mês válido' : 'menor número entre os meses'],
      ['Cobertura espacial', pct(atual.cobertura), 'área perto de um posto válido'],
    ],
    [0.34, 0.2, 0.46],
  );
  if (s.periodo[1] - s.periodo[0] + 1 < ANOS_NORMAL) f.paragrafo(`Período recente (${periodo}): o valor é a média histórica dos anos com dado válido no acervo, não a normal climatológica (que é de 30 anos).`, { tamanho: 8.5, f: negrito, cor: rgb(0.6, 0.35, 0) });
  else if (atual.tipo !== 'normal') f.paragrafo(`Atenção: ${ROTULO_TIPO[atual.tipo].toLowerCase()} — menos de 80% dos anos de ${periodo} têm dado válido neste intervalo; o valor não é a normal climatológica.`, { tamanho: 8.5, f: negrito, cor: rgb(0.6, 0.35, 0) });

  f.secao(`Climatologia mensal e chuva de ${s.ano} — ${nomeUgrhi}`);
  graficoMensal(f, Array.from({ length: 12 }, (_, i) => c.est[i + 1]?.media ?? null), c.observadoMeses, s.ano);
  const histUgrhi = c.historica.medias.get(s.ugrhi) ?? Array<number | null>(12).fill(null);
  const soma = (v: (number | null)[]) => (v.every((x) => x !== null) ? v.reduce<number>((t, x) => t + x!, 0) : null);
  const andamento = c.mesesUgrhi.findIndex((x) => x.ateDia);
  // ano só com os 12 meses fechados (com o mês em andamento, o total seria parcial)
  const obsAno: ChuvaMesUgrhi = { chuva: andamento >= 0 ? null : soma(c.mesesUgrhi.map((x) => x.chuva)), baixa: c.mesesUgrhi.some((x) => x.baixa) };
  const histAno = soma(histUgrhi);
  f.tabela(
    ['Mês', 'Climat. (mm)', 'Anos', 'Tipo', 'Hist. (mm)', `${s.ano} (mm)`, '% climat.', '% hist.', 'Desvio (%)'],
    [
      ...MESES.map((m, i) => {
        const e = c.est[i + 1];
        const o = c.mesesUgrhi[i] ?? { chuva: null, baixa: false };
        const d = o.chuva !== null && e?.media ? Math.round((1000 * o.chuva) / e.media - 1000) / 10 : null;
        return [
          m,
          num(e?.media ?? null),
          String(e?.anosValidos ?? 0),
          e ? (e.tipo === 'normal' ? 'normal' : e.tipo === 'media_historica' ? 'média hist.' : 'insuf.') : '—',
          num(histUgrhi[i] ?? null),
          numMarcado(o),
          doMedia(o.chuva, e?.media),
          doMedia(o.chuva, histUgrhi[i]),
          pct(d, true),
        ];
      }),
      [
        'Ano',
        num(c.est[0]?.media ?? null),
        String(c.est[0]?.anosValidos ?? 0),
        c.est[0]?.tipo === 'normal' ? 'normal' : '—',
        num(histAno),
        numMarcado(obsAno),
        doMedia(obsAno.chuva, c.est[0]?.media),
        doMedia(obsAno.chuva, histAno),
        '',
      ],
    ],
    [0.08, 0.12, 0.07, 0.12, 0.11, 0.12, 0.12, 0.11, 0.15],
  );
  f.paragrafo(
    `Climat.: média climatológica (${periodo}). Hist.: média histórica do mês (${anosTexto(c.historica.anos)}, sem ${s.ano}). % = chuva de ${s.ano} ÷ média × 100.` +
      (c.mesesUgrhi.some((x) => x.baixa) ? ` ${NOTA_COBERTURA} O gráfico mostra só os meses com cobertura suficiente.` : '') +
      (andamento >= 0
        ? ` ¹ Mês em andamento: chuva até ${String(c.mesesUgrhi[andamento]!.ateDia).padStart(2, '0')}/${String(andamento + 1).padStart(2, '0')}, comparada com a média do mês inteiro; por isso o ano fica sem total.`
        : ''),
    { tamanho: 7.5, cor: CINZA },
  );

  f.secao(`Comparação entre UGRHIs — ${intervalo}`);
  f.tabela(
    ['UGRHI', 'Observado (mm)', 'Climatologia (mm)', '% da média', 'Desvio (%)'],
    c.comparacao.map((x) => [`${x.ugrhi} — ${UGRHIS[x.ugrhi] ?? ''}`, num(x.observado), num(x.climatologia), pct(x.percentual), pct(x.desvio, true)]),
    [0.44, 0.14, 0.16, 0.13, 0.13],
    7.5,
  );

  // Resumo do mês (no lugar da metodologia, que continua na página do painel)
  const nomeMes = MESES_LONGOS[s.mes - 1]!;
  const i = s.mes - 1;
  const chuvaEst = c.estado.observado[i] ?? null;
  const histEst = histEstado[i] ?? null;
  const climaEst = c.estado.climatologia[i] ?? null;
  const ateEst = c.estado.ateDia[i];
  f.secao(`Resumo de ${nomeMes} de ${s.ano}`);
  const quando = ateEst ? `De 1º a ${ateEst} de ${nomeMes} de ${s.ano}` : `Em ${nomeMes} de ${s.ano}`;
  f.paragrafo(
    chuvaEst === null
      ? `${quando}, não há chuva válida do estado na fonte escolhida.`
      : `${quando}, choveu em média ${num(chuvaEst)} mm no Estado de São Paulo (${c.estado.postos[i]} pluviômetros), ` +
          `${doMedia(chuvaEst, histEst)} da média histórica do mês (${num(histEst)} mm, ${anosTexto(c.historica.anos)}) ` +
          `e ${doMedia(chuvaEst, climaEst)} da média climatológica (${num(climaEst)} mm, ${periodoClimaEstado}).`,
    { tamanho: 9, depois: 6 },
  );
  const linhaResumo = (rotulo: string, chuva: ChuvaMesUgrhi, hist: number | null, clima: number | null) => [
    rotulo,
    numMarcado(chuva),
    num(hist),
    doMedia(chuva.chuva, hist),
    num(clima),
    doMedia(chuva.chuva, clima),
  ];
  f.tabela(
    ['UGRHI', 'Chuva (mm)', 'Média hist. (mm)', '% hist.', 'Climat. (mm)', '% climat.'],
    [
      linhaResumo('Estado de São Paulo', { chuva: chuvaEst, baixa: false, ateDia: ateEst }, histEst, climaEst),
      ...c.resumo.map((r) => linhaResumo(`${r.ugrhi} — ${UGRHIS[r.ugrhi] ?? ''}`, r, c.historica.medias.get(r.ugrhi)?.[i] ?? null, r.climatologia)),
    ],
    [0.4, 0.12, 0.14, 0.09, 0.13, 0.12],
    7.5,
  );
  f.paragrafo(
    `Chuva das UGRHIs: a mesma da comparação acima (${s.metodo === 'thiessen' ? 'Thiessen' : 'média dos postos'}, critério ${s.criterio === 'padrao' ? 'padrão' : 'estrito'}, ${ROTULO_FONTE[c.fonte]}). ` +
      `Média histórica: média simples dos postos no mesmo mês de ${anosTexto(c.historica.anos)}, sem ${s.ano}, como na aba "Chuva do mês". ` +
      `Média climatológica: ${periodo} nas UGRHIs; no estado, média das médias dos postos (${periodoClimaEstado}).` +
      (ateEst || c.resumo.some((r) => r.ateDia) ? ` ¹ Mês em andamento: chuva até o dia ${ateEst ?? c.resumo.find((r) => r.ateDia)!.ateDia}, comparada com a média do mês inteiro.` : '') +
      (c.resumo.some((r) => r.baixa) ? ` ${NOTA_COBERTURA}` : ''),
    { tamanho: 7.5, cor: CINZA },
  );

  f.secao('Fontes e rastreabilidade');
  const at = c.atualizacao;
  f.paragrafo(`Média climatológica: ${FONTE_CLIMATOLOGIA}.`, { tamanho: 8 });
  if (c.fonte === 'telemetria') f.paragrafo(`Chuva observada: ${FONTE_TELEMETRIA}.`, { tamanho: 8 });
  f.paragrafo(
    `Acervo no banco da Sala: ${at.postos} postos e ${at.meses.toLocaleString('pt-BR')} meses${at.anos ? ` (${at.anos[0]}–${at.anos[1]})` : ''}. Última importação: ${at.importacao ? at.importacao.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'}; último cálculo: ${at.calculo ? at.calculo.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'}.`,
    { tamanho: 8 },
  );
  f.paragrafo(`Consulta: ${c.endereco}`, { tamanho: 7.5, cor: CINZA });

  const paginas = doc.getPages();
  paginas.forEach((p, i) =>
    p.drawText(txt(`SP Águas — Sala de Situação · Climatologia da chuva · página ${i + 1} de ${paginas.length}`), { x: M, y: 22, size: 7, font: fonte, color: CINZA }),
  );
  return doc.save();
}
