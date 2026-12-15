/**
 * Conteúdo da página Monitoramento Hidrológico (/monitoramento_hidrologico),
 * refeita em Next em 15/12/2026 (pedido da Sala: reorganizar a página). Os
 * textos, imagens e links são os do site antigo (monitoramento_hidrologico.php,
 * capturado em conteudo/legado/monitoramento_hidrologico.ts), só em outra ordem.
 */

export const EQUIPAMENTOS = [
  {
    chave: 'plu',
    titulo: 'Pluviômetros',
    icone: 'bi-cloud-rain',
    foto: { src: '/legado/img/plu.jpg', alt: 'Pluviômetro' },
    texto:
      'Os pluviômetros registram o volume de chuva acumulado em determinado período, auxiliando na identificação de áreas com precipitação intensa, acumulados críticos e distribuição espacial das chuvas.',
    itens: ['Chuva acumulada em 10 min, 1h, 24h e mensal.', 'Apoio ao acompanhamento de eventos extremos.', 'Integração com boletins, mapas e sistemas hidrológicos.'],
  },
  {
    chave: 'flu',
    titulo: 'Fluviômetros',
    icone: 'bi-water',
    foto: { src: '/legado/img/flu.jpg', alt: 'Fluviômetro' },
    texto:
      'Os fluviômetros acompanham o nível dos rios e, quando associados a curvas-chave, permitem estimar vazões, identificar elevações rápidas e apoiar ações de alerta e gestão.',
    itens: ['Monitoramento de cota dos rios.', 'Acompanhamento de vazões e tendências.', 'Identificação de atenção, alerta e extravasamento.'],
  },
] as const;

export const CHUVA_AGORA = 'https://apps.spaguas.sp.gov.br/sibh/chuva_agora/';

export const INFORMACOES = [
  { icone: 'bi-cloud-rain-heavy', titulo: 'Chuva', texto: 'Acumulados horários, diários e mensais por estação e município.' },
  { icone: 'bi-water', titulo: 'Níveis', texto: 'Cotas dos rios e acompanhamento de pontos críticos e sistema de alerta.' },
  { icone: 'bi-graph-up-arrow', titulo: 'Vazões', texto: 'Estimativas e tendências hidrológicas nos postos fluviométricos.' },
  { icone: 'bi-database', titulo: 'Reservatórios', texto: 'Volume útil, chuva, afluência, vazão e outros.' },
  { icone: 'bi-droplet-half', titulo: 'Águas Subterrâneas', texto: 'Acompanhamento dos níveis piezométricos e condições dos aquíferos.' },
  { icone: 'bi-radar', titulo: 'Radar Meteorológico', texto: 'Observação espacial da chuva e suporte ao monitoramento de eventos severos.' },
  { icone: 'bi-cloud-sun', titulo: 'Satélite', texto: 'Apoio à análise de nebulosidade, sistemas meteorológicos e áreas de instabilidade.' },
  { icone: 'bi-clipboard-data', titulo: 'Indicadores', texto: 'Organização dos dados em boletins, rankings, mapas e painéis operacionais.' },
] as const;

export const COBERTURA_TEXTO =
  'Distribuição espacial das redes pluviométrica, fluviométrica e piezométrica da SP Águas e parceiros, utilizadas no acompanhamento das chuvas, níveis dos rios, vazões e águas subterrâneas em todo o Estado de São Paulo.';

export const MAPAS = [
  {
    chave: 'chuva',
    aba: 'Chuva',
    icone: 'bi-cloud-rain-heavy',
    titulo: 'Rede Pluviométrica',
    imagem: { src: '/legado/img/monitoramento/Pluvimetrica.png', alt: 'Mapa da Rede Pluviométrica SP Águas', largura: 2942, altura: 1957 },
    texto: 'Mapa da distribuição dos postos de chuva no Estado, permitindo visualizar a cobertura espacial das medições pluviométricas por UGRHI.',
  },
  {
    chave: 'rios',
    aba: 'Rios',
    icone: 'bi-water',
    titulo: 'Rede Fluviométrica',
    imagem: { src: '/legado/img/monitoramento/Fluviomerica.png', alt: 'Mapa da Rede Fluviométrica SP Águas', largura: 2961, altura: 1978 },
    texto: 'Mapa com a rede de monitoramento de rios, utilizada para acompanhar cotas, vazões, tendências de elevação e pontos críticos.',
  },
  {
    chave: 'aquiferos',
    aba: 'Aquíferos',
    icone: 'bi-droplet-half',
    titulo: 'Rede Piezométrica',
    imagem: { src: '/legado/img/monitoramento/Piziometrica.png', alt: 'Mapa da Rede Piezométrica SP Águas', largura: 3017, altura: 2000 },
    texto: 'Mapa dos pontos de acompanhamento das águas subterrâneas, apoiando a avaliação dos aquíferos e da disponibilidade hídrica subterrânea.',
  },
] as const;

export const INDICADORES_MAPA = [
  { icone: 'bi-cloud-rain-heavy', titulo: 'Pluviometria', texto: 'Chuva observada e acumulados' },
  { icone: 'bi-water', titulo: 'Fluviometria', texto: 'Cotas, vazões e tendências' },
  { icone: 'bi-droplet-half', titulo: 'Piezometria', texto: 'Águas subterrâneas' },
  { icone: 'bi-diagram-3', titulo: 'UGRHIs', texto: 'Organização por bacias' },
] as const;

/** Trechos entre ** saem em negrito. */
export const FLUXO = [
  { titulo: 'Coleta dos dados', texto: 'Estações pluviométricas e fluviométricas enviam dados automaticamente para os sistemas.' },
  {
    titulo: 'Validação e consistência',
    texto: 'Os dados são acompanhados junto com a **Sala de Situação Alfredo Pisani - SSAP** para identificação de falhas, ausência de transmissão ou valores atípicos.',
  },
  { titulo: 'Análise hidrológica', texto: 'A equipe avalia chuva, níveis, vazões, radar, satélite e condições dos reservatórios.' },
  { titulo: 'Divulgação', texto: 'As informações são organizadas em boletins, painéis, mapas, sistemas e indicadores para o público de interesse.' },
  {
    titulo: 'Tomada de decisão',
    texto: 'As informações subsidiam a gestão de recursos hídricos, salas de situação, operação de reservatórios, emissão de boletins e acompanhamento de eventos críticos.',
  },
] as const;

export const SIBH = {
  titulo: 'SIBH — Sistema Integrado de Bacias Hidrográficas',
  imagem: { src: '/legado/img/sibh.png', alt: 'Sistema Integrado de Bacias Hidrográficas', largura: 965, altura: 526 },
  itens: [
    'Mapa interativo com postos pluviométricos, fluviométricos e piezométricos.',
    'Dados em tempo real para acompanhamento operacional.',
    'Consulta por UGRHI, município, bacia e tipo de estação.',
  ],
  link: 'https://apps.spaguas.sp.gov.br/sibh',
};

export const PORTAL = {
  texto:
    'Acesse o Portal da Hidrologia da SP Águas e consulte as séries históricas de chuva, vazão e níveis de água subterrânea da Rede Hidrológica Básica do Estado de São Paulo.',
  links: [
    { rotulo: 'Fluviometria', icone: 'bi-water', href: 'https://ph.spaguas.sp.gov.br/Fluviometricos' },
    { rotulo: 'Pluviometria', icone: 'bi-cloud-rain', href: 'https://ph.spaguas.sp.gov.br/Pluviometricos' },
    { rotulo: 'Piezometria', icone: 'bi-droplet-half', href: 'https://ph.spaguas.sp.gov.br/Piezometricos' },
  ],
  recursos: [
    { titulo: 'UGRHIs', texto: 'Consulta por bacias hidrográficas' },
    { titulo: 'CSV', texto: 'Exportação de dados' },
    { titulo: 'Online', texto: 'Consulta rápida e direta' },
  ],
};

export type Estudo = { titulo: string; local: string; data?: string; texto: string[]; href: string };
export const ESTUDOS: Estudo[] = [
  {
    titulo: 'Precipitações Intensas',
    local: 'Bacia do Alto Tietê — AT',
    data: 'Maio de 2018',
    texto: [
      'São realizados estudos mais aprofundados relativos ao comportamento das chuvas intensas na bacia do Alto Tietê. Para tanto foram desenvolvidas 9 equações de chuvas intensas para 7 municípios, comparando-se os resultados obtidos relativamente ao posto do IAG (Instituto Astronômico e Geofísico da Universidade de São Paulo).',
    ],
    href: 'https://drive.google.com/file/d/1T52KH_0nPTZOzGePkVjO_I1Dg_CvzvXS/view',
  },
  {
    titulo: 'Precipitações Intensas',
    local: 'Estado de São Paulo — SP',
    data: 'Maio de 2018',
    texto: [
      'Foram revisados os estudos desenvolvidos para o Estado de São Paulo, publicado em 2016, e os elaborados especificamente para a Bacia do Alto Tietê, publicado em 2015. Com as novas equações de precipitações intensas elaboradas, dispomos de 75 equações de precipitações de chuvas intensas para igual número de municípios.',
    ],
    href: 'https://drive.google.com/file/d/1JHG08Ql21xZM3jBoGZwgzVR4x2224eR2/view',
  },
  {
    titulo: 'Equações de Precipitações Intensas',
    local: 'Estado de São Paulo — SP',
    data: 'Maio de 2018',
    texto: ['Dimensionamento de obras de drenagem a partir de métodos indiretos.', "Utilizadas quando não conhecida a vazão do curso d'água.", 'Modelos chuva-vazão.'],
    href: 'https://drive.google.com/file/d/1oVvmR7vCX_jnHwZZx61zLAvtLw1R8ACK/view',
  },
  {
    titulo: 'Regionalização Hidrológica',
    local: 'Software',
    texto: ['Faça download do software de regionalização.'],
    href: 'https://drive.google.com/file/d/0B_u4kNEXhneaeE5xaHJVUENfZWc/view?resourcekey=0-e5RLhEbAmwHAbrpSW-y6yw',
  },
];

export const ENTIDADES = [
  { sigla: 'SAISP', href: 'https://www.saisp.br/' },
  { sigla: 'ANA', href: 'https://www.gov.br/ana' },
  { sigla: 'CIIAGRO', href: 'http://www.ciiagro.org.br/' },
  { sigla: 'CEMADEN', href: 'https://www.gov.br/cemaden' },
  { sigla: 'INMET', href: 'https://portal.inmet.gov.br/' },
  { sigla: 'INPE', href: 'https://www.gov.br/inpe' },
  { sigla: 'IAC', href: 'https://www.iac.sp.gov.br/' },
] as const;
