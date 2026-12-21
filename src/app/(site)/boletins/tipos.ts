/**
 * Páginas públicas de cada tipo de boletim (textos das páginas do site PHP:
 * boletim-diario.php etc.). `tipos` = slugs de tipos_boletim listados na página.
 */
export const TIPOS_PUBLICOS = {
  diario: {
    titulo: 'Boletim Diário',
    descricao: 'Acompanhamento diário das condições hidrológicas e meteorológicas monitoradas pela Sala de Situação.',
    tipos: ['diario'],
  },
  mensal: {
    titulo: 'Boletim de Chuvas Mensal',
    descricao: 'Síntese mensal da precipitação observada no Estado de São Paulo, com apoio à análise hidrológica do período.',
    tipos: ['mensal'],
  },
  spi: {
    titulo: 'Boletim Índice Padronizado de Chuvas (SPI)',
    descricao: 'Publicações de acompanhamento do Índice Padronizado de Precipitação para avaliação de condições de seca e umidade.',
    tipos: ['spi'],
  },
  integrado: {
    titulo: 'Boletim Integrado',
    descricao:
      'O Boletim Integrado é uma publicação conjunta da ARSESP e da SP-ÁGUAS, elaborado no âmbito do Comitê de Integração das Agências para a Segurança Hídrica, criado pela Portaria Conjunta nº 01/2025. Seu objetivo é divulgar informações atualizadas sobre a situação hidrológica e operação do abastecimento urbano na Região Metropolitana de São Paulo (RMSP).',
    // Só o boletim da SP Águas com a ARSESP (Comitê de Integração das Agências para Segurança Hídrica).
    tipos: ['integrado-arsesp'],
  },
  // No PHP estes dois links do menu não tinham página (404); aqui listam os tipos correspondentes.
  'alto-tiete-pinheiros': {
    titulo: 'Sumário Executivo Alto Tietê',
    descricao: 'Boletins Sumário Executivo Controle de cheias no Alto Tietê e Pinheiros',
    tipos: ['integrado-ugrhi6', 'sumario-tiete-pinheiros', 'integrado-diario', 'integrado-mensal'],
    // Botão para a versão automática (a lista de PDFs continua como está).
    // Comentado até a EMAE liberar o acesso à planilha: basta descomentar a linha abaixo.
    // acao: { href: '/boletins/automatico/tiete-pinheiros', rotulo: 'Acessar Sumário Automático', icone: 'bi-broadcast', texto: 'Situação do sistema Tietê-Pinheiros atualizada automaticamente com dados do SIBH e da EMAE.' },
  },
  ribeira: {
    titulo: 'Sumário Executivo Vale do Ribeira',
    descricao: 'Sumários executivos de cheias da bacia do Ribeira de Iguape e Litoral Sul.',
    tipos: ['sumario-ribeira', 'sumario-cheias'],
    // Botão para a versão automática, acima da lista de PDFs publicados.
    acao: {
      href: '/boletins/automatico/vale-do-ribeira',
      rotulo: 'Sumário Ribeira',
      icone: 'bi-broadcast',
      texto: 'Sumário Executivo do dia, fechado das 07h às 07h e gerado automaticamente com dados do SIBH, da Open-Meteo e da Copel.',
    },
  },
  // Feito em /acesso/sumario_cantareira; o PDF é cadastrado e publicado como os outros sumários.
  cantareira: {
    titulo: 'Sumário Executivo Sistema Cantareira',
    descricao: 'Sumários executivos do Sistema Cantareira: operação dos reservatórios, descargas e condições dos postos a jusante nas bacias PCJ.',
    tipos: ['sumario-cantareira'],
  },
  // Feito em /acesso/sumario_paraiba (Sala Vale do Paraíba); o PDF é cadastrado e publicado como os outros sumários.
  'paraiba-do-sul': {
    titulo: 'Sumário Executivo Rio Paraíba do Sul',
    descricao: 'Sumários executivos do Rio Paraíba do Sul: chuva e previsão na UGRHI 02, reservatórios e usinas da bacia e pontos acima das cotas de referência.',
    tipos: ['sumario-paraiba'],
  },
} as const;

export type TipoPublico = keyof typeof TIPOS_PUBLICOS;
