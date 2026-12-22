import { notFound, redirect } from 'next/navigation';
import { podeSumario, proxySibh, SALAS_SUMARIOS, SUMARIOS, type ChaveSumario } from '@/lib/acesso/sumarios-cheias';
import { auditar } from '@/lib/auditoria';
import { leiturasCopelDesde } from '@/lib/boletins-sala/boletim-ribeira';
import { diagramaAltoTieteEm, operacoesNoPeriodo, PERIODO_MAXIMO_OPERACOES_MS, represasAltoTiete } from '@/lib/boletins-sala/sumario-tiete-pinheiros';
import { emaeSaisp } from '@/lib/integracoes/emae-saisp';
import { acl } from '@/lib/auth/acl';
import { usuarioAtual } from '@/lib/auth/sessao';

// O HTML original usa scripts/estilos inline, Bootstrap do CDN, o iframe do
// diagrama do SIBH (o do Ribeira) ou o do painel (o do Tietê–Pinheiros, nesta
// pasta: diagrama-alto-tiete) e o Open-Meteo: política própria, só para estas páginas.
// frame-ancestors 'self': abrem num quadro de /acesso/sumarios_cheias/<chave>.
const CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; " +
  "font-src 'self' data: https://cdn.jsdelivr.net; img-src 'self' data: blob: https:; connect-src 'self' https://api.open-meteo.com; " +
  "frame-src 'self' https://apps.spaguas.sp.gov.br; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";

/** Instante de ?ref= (ms), no máximo agora; sem ele (ou inválido), agora. */
const referencia = (url: URL) => {
  const ref = Number(url.searchParams.get('ref'));
  return Number.isFinite(ref) && ref > 0 ? Math.min(ref, Date.now()) : Date.now();
};

// Captura do diagrama que o "Gerar PDF" dos sumários chama na mesma pasta: desativada
// (sem navegador no servidor), o sumário imprime com o diagrama ao vivo.
const CAPTURAS = ['capturar-diagrama', 'capturar-diagrama-ribeira'];

const json = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Sumários Executivos de Cheias:
 *   sumario_executivo_<chave>.html   o sumário (login + criar_boletim numa das salas dele)
 *   api-sibh                         proxy da API do SIBH
 *   api-copel?inicio=                Ribeira: leituras horárias do Reservatório Capivari na Copel desde o instante (ms)
 *   api-emae                         dados da EMAE no SAISP, no layout da planilha (emae_saisp.php)
 *   api-represas?ref=                Tietê–Pinheiros: represas do Alto Tietê e descargas (Sistema Produtor/Sabesp)
 *   api-diagrama?ref=                Tietê–Pinheiros: valores do diagrama da Bacia do Alto Tietê no instante
 *   api-operacoes?de=&ate=           Tietê–Pinheiros: manobras das comportas e bombeamento das usinas no período (diagnóstico)
 *   capturar-diagrama[-ribeira]      captura do diagrama: sempre recusa (imprime com o ao vivo)
 * O diagrama do Tietê–Pinheiros é a página diagrama-alto-tiete, nesta pasta.
 */
export async function GET(req: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const { arquivo } = await params;
  const url = new URL(req.url);

  const chave = /^sumario_executivo_([a-z_]+)\.html$/.exec(arquivo)?.[1];
  if (chave !== undefined) {
    const a = await acl(); // login primeiro (redireciona para /acesso/login)
    if (!Object.hasOwn(SUMARIOS, chave)) notFound();
    if (!(await podeSumario(a, SUMARIOS[chave as ChaveSumario].salas))) {
      await auditar({ modulo: 'seguranca', acao: 'acesso_negado', descricao: `Sumário ${chave} sem permissão`, usuario: a.usuario });
      redirect('/acesso/sem-acesso');
    }
    const { default: html } = await (chave === 'tiete_pinheiros'
      ? import('@/conteudo/legado/sumario_cheias_tiete_pinheiros')
      : import('@/conteudo/legado/sumario_cheias_ribeira_iguape'));
    // Sem captura, o diagrama do Ribeira (iframe do SIBH) só sai colorido com a opção do navegador.
    const pagina = html.replaceAll('Imprimindo com o diagrama ao vivo.', 'Imprimindo com o diagrama ao vivo: para sair com as cores, marque “Gráficos de plano de fundo” em Mais configurações na janela de impressão.');
    return new Response(pagina, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'X-Frame-Options': 'SAMEORIGIN', 'Cache-Control': 'private, no-store' } });
  }

  if (CAPTURAS.includes(arquivo)) return Response.json({ success: false, error: 'captura do diagrama desativada neste servidor' });
  if (!['api-sibh', 'api-copel', 'api-emae', 'api-represas', 'api-diagrama', 'api-operacoes'].includes(arquivo)) notFound();

  // Proxy: recusa em JSON (o JavaScript do sumário mostra a mensagem).
  const u = await usuarioAtual();
  if (!u || u.deveTrocarSenha) return json('Sessão expirada. Entre novamente no sistema.', 401);
  if (!(await podeSumario(await acl(), SALAS_SUMARIOS))) {
    await auditar({ modulo: 'seguranca', acao: 'acesso_negado', descricao: `Sumário de cheias (API) sem permissão: ${url.pathname}`, usuario: u });
    return json('Sem permissão.', 403);
  }
  if (arquivo === 'api-copel') {
    // Barragem Capivari no sumário do Ribeira: volume útil, nível e vazão vertida de hora em hora, como na
    // tabela do site da Copel (a página escolhe as leituras das Referências 1 e 2). A Copel não libera CORS.
    const inicio = Number(url.searchParams.get('inicio'));
    if (!Number.isFinite(inicio) || inicio <= 0) return json('Parâmetro inicio inválido.', 400);
    const l = await leiturasCopelDesde(inicio);
    if (!l) return json('A Copel não respondeu agora.', 502);
    const leituras = l.map((r) => ({ data: new Date(r.em).toISOString(), nivel: r.nivel, volumeUtil: r.volume, vazaoVertida: r.vertida }));
    return Response.json(leituras, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (arquivo === 'api-represas') {
    return Response.json(await represasAltoTiete(referencia(url)), { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (arquivo === 'api-diagrama') {
    return Response.json(await diagramaAltoTieteEm(referencia(url)), { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (arquivo === 'api-operacoes') {
    // diagnóstico executivo: manobras das comportas e bombeamento das usinas entre as Referências 1 e 2 (ms)
    const de = Number(url.searchParams.get('de'));
    const ate = Number(url.searchParams.get('ate'));
    if (!Number.isFinite(de) || !Number.isFinite(ate) || de <= 0 || ate < de) return json('Período inválido.', 400);
    if (ate - de > PERIODO_MAXIMO_OPERACOES_MS) return json('Período maior que 31 dias: as manobras não são listadas.', 400);
    return Response.json(await operacoesNoPeriodo(de, ate), { headers: { 'Cache-Control': 'private, no-store' } });
  }
  if (arquivo === 'api-emae') {
    // ?aba=dd/mm/aaaa: dia operacional (07h → 07h); sem ela, o atual. Mesmo JSON do emae_saisp.php.
    const r = await emaeSaisp(url.searchParams.get('aba') ?? '');
    const corpo = r.ok ? r : { ok: false, erro: r.erro, detalhe: r.detalhe };
    return Response.json(corpo, { status: r.ok ? 200 : r.status, headers: { 'Cache-Control': 'private, no-store' } });
  }
  return proxySibh(url.searchParams);
}
