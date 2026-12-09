import type { NextConfig } from 'next';

const cabecalhosSeguranca = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  // Pacote mínimo para produção/Docker (.next/standalone + server.js).
  output: 'standalone',
  poweredByHeader: false,
  // Só no `next dev`: o Docker publica o site em 127.0.0.1:3000, e o Next bloqueia
  // os recursos de desenvolvimento (scripts, recarga) para qualquer host além de localhost.
  allowedDevOrigins: ['127.0.0.1'],
  // Só no contêiner de desenvolvimento (compose.dev.yaml define WATCHPACK_POLLING): a pasta
  // montada do Windows não avisa mudanças de arquivo, e o Turbopack (padrão do `next dev`)
  // não lê o WATCHPACK_POLLING, que só vale para o webpack. Sem isto, o código alterado não
  // aparecia no contêiner. Fora dele (npm run dev no Windows) não há polling.
  ...(process.env.WATCHPACK_POLLING === 'true' ? { watchOptions: { pollIntervalMs: 1000 } } : {}),
  // pg e argon2 (módulo nativo) rodam só no Node, fora do bundle.
  serverExternalPackages: ['pg', '@node-rs/argon2'],
  // next/image (/_next/image): AVIF para quem aceita, senão WebP, qualidade padrão (75).
  // Quem converte é o sharp, que já vem na imagem de produção.
  images: {
    formats: ['image/avif', 'image/webp'],
    // Larguras padrão do Next + 2560: sem esse degrau, o celular de 360 px com tela de
    // densidade 3 pulava de 2048 para 3840 nas fotos da Rede de Salas (precisa de ~2400 px).
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 2560, 3840],
  },
  experimental: {
    // Upload de PDF de boletim (até 30 MB) + folga do multipart.
    serverActions: { bodySizeLimit: '31mb' },
    // O proxy (src/proxy.ts) guarda o corpo da requisição em memória e corta em 10 MB
    // por padrão: sem isto, PDF entre 10 e 30 MB chegava truncado ("Unexpected end of form").
    proxyClientMaxBodySize: '31mb',
    // Página já visitada há menos de 30 s abre direto do cache do navegador, sem
    // nova ida ao servidor (os dados das fontes mudam em 10 min ou mais).
    staleTimes: { dynamic: 30 },
  },
  // Endereços do site antigo (PHP) → páginas novas, para não quebrar links salvos.
  async redirects() {
    return [
      { source: '/boletim-diario.php', destination: '/boletins/diario', permanent: true },
      { source: '/boletim-chuvas-mensal.php', destination: '/boletins/mensal', permanent: true },
      { source: '/boletim-spi.php', destination: '/boletins/spi', permanent: true },
      { source: '/boletim-integrado.php', destination: '/boletins/integrado', permanent: true },
      { source: '/boletins.php', destination: '/boletins', permanent: true },
      { source: '/reservatorios.php', destination: '/reservatorios', permanent: true },
      { source: '/precipitacao.php', destination: '/precipitacao', permanent: true },
      { source: '/vazao.php', destination: '/vazao', permanent: true },
      { source: '/previsao.php', destination: '/previsao', permanent: true },
      { source: '/index.php', destination: '/', permanent: true },
      { source: '/boletim-integrado-mensal.php', destination: '/boletins/integrado', permanent: true },
      { source: '/protocolo-escassez.php', destination: '/protocolo_escassez', permanent: true },
      { source: '/resolucao-regulatorio-ana-spaguas.php', destination: '/resolucao_regulatorio_ana_spaguas', permanent: true },
      { source: '/documentos/:categoria(resolucoes-cantareira|deliberacoes|atos-administrativos|outros-documentos).php', destination: '/documentos/:categoria', permanent: true },
      {
        source:
          '/:pagina(monitoramento_hidrologico|protocolo_escassez|protocolo|curva_contingencia|evolucao-sim-cant|nota_informativa|nota_informativa_conjunta|nota_informativa_conjunta2|resolucao_regulatorio_ana_spaguas|deliberacao_dss|situacao-outorgas|vazoes-outorgadas|atos-administrativos-outorga).php',
        destination: '/:pagina',
        permanent: true,
      },
      { source: '/previsao-reservatorios.php', destination: '/previsao-reservatorios', permanent: true },
      { source: '/painel/index.php', destination: '/painel', permanent: true },
      // Notas informativas conjuntas: em vez de página, abrem o PDF assinado.
      { source: '/nota_informativa_conjunta', destination: '/legado/nota_tecnica_arsesp_spaguas/SEI_0100243788_Informacao.pdf', permanent: false },
      { source: '/nota_informativa_conjunta2', destination: '/legado/nota_tecnica_arsesp_spaguas/Nota_Informativa_Conjunta2026-2027.pdf', permanent: false },
      // Endereços da área /acesso do PHP → páginas equivalentes no Next.
      { source: '/acesso/:pagina(login|trocar-senha|redefinir-senha|esqueci-senha).php', destination: '/acesso/:pagina', permanent: true },
      { source: '/acesso/:pagina(painel|index)(\\.php)?', destination: '/acesso', permanent: true },
      { source: '/acesso/admin/logs(\\.php)?', destination: '/acesso/auditoria', permanent: true },
      { source: '/acesso/admin/:pagina(salas|perfis|tipos-boletim)(\\.php)?', destination: '/acesso/:pagina', permanent: true },
      { source: '/acesso/salas/sala.php', destination: '/acesso/salas/sala', permanent: true },
      // Sumário Executivo — Situação Hídrica: endereço novo desde 09/12/2026 (o antigo vinha do PHP).
      { source: '/acesso/sumario/sumario_novo_c_descargas(\\.php)?', destination: '/acesso/sumario/sumario_executivo_hidrica', permanent: true },
      // Rotas da primeira versão em Next, antes de seguir os nomes do PHP.
      { source: '/chuvas', destination: '/precipitacao', permanent: true },
      { source: '/vazoes', destination: '/vazao', permanent: true },
      { source: '/previsao/sistemas', destination: '/previsao-reservatorios', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: cabecalhosSeguranca },
      // Sumários de cheias: abrem num quadro da própria área (/acesso/sumarios_cheias).
      { source: '/acesso/sumario_executivo_cheias/:arquivo', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
      // Service worker dos arquivos estáticos (public/sw.js): o navegador confere a
      // versão a cada visita e o script só pode carregar coisas do próprio site.
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
