/**
 * Homenagem na página de Monitoramento Hidrológico (/monitoramento_hidrologico)
 * a quem colaborou com a Rede Hidrológica Básica do Estado de São Paulo
 * (pedido da Sala em 15/12/2026: Gré de Araújo Lobo e Alfredo Pisani).
 *
 * Só sai na página quem estiver nesta lista, com textos aprovados pela equipe:
 * nada de dado inventado. O de Gré de Araújo Lobo é o texto enviado pela Sala
 * em 15/12/2026; os de Alfredo Pisani vêm da homenagem já aprovada
 * (conteudo/homenagem-alfredo-pisani.ts). Fotos em public/.
 *
 * Nos textos, trechos entre ** saem em negrito e entre * em itálico.
 *
 * Na página de monitoramento (reorganizada em 15/12/2026): o trecho de Gré com
 * foto e a linha do tempo logo depois da abertura; Alfredo Pisani no fim da
 * página. O texto completo de Gré fica na página dele
 * (/institucional/gre-de-araujo-lobo).
 */

/** Bloco do texto completo: parágrafo (texto) ou lista (itens). */
export type Bloco = string | string[];
export type Secao = { titulo: string; blocos: Bloco[] };

/** Marco da linha do tempo (texto enviado pela Sala em 15/12/2026, com a fonte de cada um). */
export type Marco = { ano: string; icone: string; titulo: string; data?: string; texto: string; fonte?: string };

export type Homenageado = {
  /** onde o cartão entra na página de monitoramento */
  lugar: 'inicio' | 'fim';
  nome: string;
  /** iniciais no lugar da foto, enquanto ela não chega */
  iniciais?: string;
  /** frase sob o nome (lema ou título da homenagem) */
  lema?: string;
  /** cargo ou atuação, numa linha */
  atuacao: string;
  /** "Em memória († 2025)", se for o caso */
  memoria?: string;
  /** parágrafos sempre à mostra */
  texto: string[];
  /** texto completo, em seções (página própria) */
  secoes?: Secao[];
  /** linha do tempo, abaixo do cartão e na página própria */
  marcos?: Marco[];
  /** posicao: o ponto da foto que fica no recorte (object-position), para o rosto não sair cortado */
  foto?: { src: string; alt: string; posicao?: string };
  /** página com a homenagem completa */
  link?: { href: string; rotulo: string };
};

export const TITULO = 'Homenagem';
export const SUBTITULO = 'A quem dedicou sua trajetória à Rede Hidrológica Básica do Estado de São Paulo.';

export const HOMENAGEADOS: Homenageado[] = [
  {
    lugar: 'inicio',
    nome: 'Gré de Araújo Lobo',
    iniciais: 'GL',
    lema: 'Um legado para a hidrologia paulista',
    atuacao: 'Engenheiro do DAEE (atual SP Águas) e do CTH, responsável pela Rede Hidrológica Básica do Estado de São Paulo',
    texto: [
      '*Uma trajetória de dedicação à ciência, à engenharia e ao monitoramento dos recursos hídricos do Estado de São Paulo.*',
      'O engenheiro **Gré de Araújo Lobo** é uma das importantes referências na história da hidrologia paulista. Sua trajetória profissional no Departamento de Águas e Energia Elétrica (DAEE), atual SP Águas, e no Centro Tecnológico de Hidráulica e Recursos Hídricos (CTH) foi marcada pela dedicação ao desenvolvimento, à modernização e ao fortalecimento da Rede Hidrológica Básica do Estado de São Paulo.',
      'Ao longo de décadas, sua atuação contribuiu para a consolidação das bases técnicas e operacionais do monitoramento hidrológico estadual, aproximando o conhecimento científico das necessidades práticas da gestão dos recursos hídricos.',
    ],
    secoes: [
      {
        titulo: 'Formação acadêmica e contribuição científica',
        blocos: [
          'Engenheiro civil formado pela Universidade Presbiteriana Mackenzie, Gré de Araújo Lobo obteve os títulos de mestre e doutor em Engenharia Hidráulica pela Escola Politécnica da Universidade de São Paulo (EPUSP).',
          "Em 3 de dezembro de 1987, defendeu sua dissertação de mestrado, intitulada *Vertedores e calhas para medição de vazão em pequenas bacias*, dedicada ao estudo de estruturas hidráulicas destinadas à medição contínua de vazões em cursos d'água, considerando as necessidades operacionais e de manutenção da rede hidrométrica paulista.",
          'Em 7 de junho de 2002, defendeu sua tese de doutorado, intitulada *Medição de vazão em cheias de bacias urbanas e rurais com molinetes hidrométricos e flutuadores superficiais*.',
          'Sua pesquisa abordou metodologias para a medição de vazões durante eventos de cheia, buscando alternativas para situações em que os procedimentos convencionais de hidrometria apresentam limitações.',
          'Esses trabalhos demonstram a estreita relação entre sua produção científica e os desafios enfrentados diariamente pelas equipes de monitoramento hidrológico.',
        ],
      },
      {
        titulo: 'Atuação na Rede Hidrológica Básica do Estado de São Paulo',
        blocos: [
          'A Rede Hidrológica Básica do Estado de São Paulo teve origem em 1886 e passou a ser operada pelo DAEE em 1951. Ao longo de sua história, tornou-se um dos principais instrumentos de conhecimento, planejamento e gerenciamento dos recursos hídricos do território paulista.',
          'Gré de Araújo Lobo desempenhou um importante papel na continuidade e no aprimoramento dessa estrutura.',
          'Em 2003, já ocupava o cargo de diretor da Divisão de Hidrologia do CTH/DAEE. Naquele período, defendia a necessidade de investimentos na atualização e na manutenção da rede de monitoramento, reconhecendo que o conhecimento da disponibilidade hídrica é indispensável ao planejamento e à gestão das águas.',
          'Em 2005, integrou a equipe técnica responsável por trabalhos de monitoramento telemétrico nas bacias dos rios Piracicaba, Capivari e Jundiaí (PCJ), atuando ao lado do engenheiro Alfredo Pisani e de outros profissionais do CTH.',
          'Em 2014, documentos técnicos do DAEE/CTH registravam sua atuação como responsável pela Rede Hidrológica Básica do Estado de São Paulo.',
          'Entre 2015 e 2016, participou da articulação técnica com o Comitê da Bacia Hidrográfica do Rio Mogi Guaçu, contribuindo para o planejamento de melhorias na rede de monitoramento daquela região.',
          'Sua atuação esteve diretamente relacionada ao fortalecimento da infraestrutura necessária à obtenção de informações hidrológicas, fundamentais para o acompanhamento das condições dos rios, das precipitações e da disponibilidade de água nas diferentes bacias hidrográficas do Estado.',
        ],
      },
      {
        titulo: 'Modernização e evolução do monitoramento hidrológico',
        blocos: [
          'A evolução da hidrologia paulista, dos métodos convencionais de observação em campo à utilização de estações automáticas e sistemas de transmissão telemétrica, representa uma importante transformação na gestão dos recursos hídricos.',
          'Nesse processo, Gré de Araújo Lobo integrou a equipe técnica da Rede Básica do DAEE vinculada ao monitoramento telemétrico do Sistema de Alerta a Inundações do Estado de São Paulo (SAISP).',
          'Sua contribuição para o fortalecimento da rede está associada a atividades que sustentam importantes instrumentos da gestão hídrica, entre eles:',
          [
            'Monitoramento pluviométrico, fluviométrico e hidrométrico;',
            'Modernização das redes de monitoramento;',
            'Transmissão telemétrica de dados hidrológicos;',
            'Produção e preservação de séries históricas;',
            'Avaliação da disponibilidade hídrica;',
            'Acompanhamento de eventos hidrológicos extremos;',
            'Subsídio técnico ao planejamento e à gestão dos recursos hídricos.',
          ],
          'Em 2018, também participou da publicação de um estudo científico sobre os impactos da urbanização na disponibilidade hídrica de pequenas bacias hidrográficas, reforçando sua contribuição para a integração entre pesquisa e monitoramento.',
          'Em janeiro de 2020, foi oficialmente autorizado a representar o DAEE em um workshop promovido pela Agência Nacional de Águas (ANA), com consultores do Serviço Geológico dos Estados Unidos (USGS), destinado à discussão do monitoramento hidrológico brasileiro e paulista.',
          'Em julho de 2024, registros do Programa de Consolidação do Pacto Nacional pela Gestão das Águas (Progestão) documentam sua atuação em questões relacionadas à transmissão de dados das estações e à definição de cotas de referência para o monitoramento hidrológico.',
        ],
      },
      {
        titulo: 'Um legado presente no monitoramento atual',
        blocos: [
          'O trabalho desenvolvido por Gré de Araújo Lobo integra a base histórica e técnica sobre a qual se apoia o atual monitoramento hidrológico do Estado de São Paulo.',
          'As informações utilizadas diariamente pelas equipes das Salas de Situação, os dados disponibilizados pelo Sistema Integrado de Bacias Hidrográficas (SIBH), as séries históricas e o acompanhamento de cheias, estiagens e situações críticas são frutos de um processo contínuo de construção institucional, realizado por diversas gerações de profissionais.',
          'Nesse contexto, sua trajetória ocupa um lugar de destaque.',
          'Seu legado representa a importância da qualidade da informação hidrológica, da continuidade das observações, da manutenção das estações e do constante aprimoramento dos métodos de monitoramento.',
        ],
      },
      {
        titulo: 'Reconhecimento e memória institucional',
        blocos: [
          'A Sala de Situação Alfredo Pisani reconhece e valoriza a contribuição do engenheiro Gré de Araújo Lobo para o desenvolvimento da hidrologia paulista.',
          'Preservar sua história é reconhecer a dedicação dos profissionais que contribuíram para transformar o conhecimento sobre as águas em um instrumento de planejamento, segurança hídrica, prevenção de desastres e proteção da sociedade.',
          'Mais do que equipamentos, tecnologias e sistemas, a Rede Hidrológica Básica do Estado de São Paulo carrega a história de profissionais que dedicaram suas trajetórias ao conhecimento das águas.',
          '**Gré de Araújo Lobo é parte fundamental dessa história. Seu legado permanece presente na hidrologia paulista e no trabalho das gerações que dão continuidade ao monitoramento dos recursos hídricos do Estado de São Paulo.**',
        ],
      },
    ],
    marcos: [
      {
        ano: '1987',
        icone: 'bi-mortarboard',
        titulo: 'Mestrado em Engenharia Hidráulica',
        data: '3 de dezembro de 1987',
        texto: 'Pesquisa sobre estruturas hidráulicas para medição contínua de vazões em pequenas bacias.',
        fonte: 'teses.usp.br',
      },
      {
        ano: '2002',
        icone: 'bi-mortarboard-fill',
        titulo: 'Doutorado em Engenharia Hidráulica',
        data: '7 de junho de 2002',
        texto: 'Desenvolvimento de pesquisa sobre métodos de medição de vazões durante eventos de cheia.',
        fonte: 'teses.usp.br',
      },
      {
        ano: '2003',
        icone: 'bi-building',
        titulo: 'Direção da Divisão de Hidrologia do CTH/DAEE',
        texto: 'Defesa de investimentos na modernização e manutenção da Rede Hidrológica Básica.',
        fonte: 'Jaboticabal, 19/10/2003',
      },
      {
        ano: '2005',
        icone: 'bi-broadcast',
        titulo: 'Monitoramento telemétrico das bacias PCJ',
        texto: 'Atuação na equipe técnica do CTH, juntamente com Alfredo Pisani.',
        fonte: 'comitespcj.org.br',
      },
      {
        ano: '2014',
        icone: 'bi-diagram-3',
        titulo: 'Responsável pela Rede Hidrológica Básica',
        texto: 'Atuação registrada em documentação oficial do DAEE/CTH.',
        fonte: 'comiteat.sp.gov.br',
      },
      {
        ano: '2015–2016',
        icone: 'bi-people',
        titulo: 'Planejamento do monitoramento regional',
        texto: 'Articulação técnica com o Comitê da Bacia Hidrográfica do Rio Mogi Guaçu.',
        fonte: 'sigrh.sp.gov.br',
      },
      {
        ano: '2018',
        icone: 'bi-journal-text',
        titulo: 'Contribuição científica',
        texto: 'Publicação de estudo sobre os efeitos da urbanização nas vazões de pequenas bacias hidrográficas.',
        fonte: 'revistadae.com.br',
      },
      {
        ano: '2020',
        icone: 'bi-globe-americas',
        titulo: 'Cooperação técnica nacional e internacional',
        texto: 'Designação para representar o DAEE em workshop da ANA com especialistas do USGS.',
        fonte: 'São Paulo, 130 (19)',
      },
      {
        ano: '2024',
        icone: 'bi-sliders',
        titulo: 'Monitoramento hidrológico e Progestão',
        texto: 'Atuação técnica envolvendo cotas de referência e transmissão de dados das estações hidrológicas.',
        fonte: 'progestao.ana.gov.br',
      },
    ],
    link: { href: '/institucional/gre-de-araujo-lobo', rotulo: 'Leia a homenagem completa' },
  },
  {
    lugar: 'fim',
    nome: 'Alfredo Pisani',
    atuacao: 'Engenheiro do DAEE-SP, precursor da Sala de Situação São Paulo',
    memoria: 'Em memória († 2025)',
    texto: [
      'Pioneiro em pesquisas como sensoriamento remoto, uso de satélites em bacias hidrográficas, **medição de chuvas por radar e sistemas de alerta de inundações**.',
      'Ao longo de sua atuação como coordenador, acompanhou a evolução dos instrumentos de monitoramento e a **integração de informações provenientes de estações hidrológicas**, radares meteorológicos e sistemas de alerta.',
    ],
    foto: { src: '/legado/img/pisani.jpg', alt: 'Alfredo Pisani falando ao microfone, com as bandeiras do Brasil e de São Paulo ao fundo', posicao: '68% 30%' },
    link: { href: '/institucional/alfredo-pisani', rotulo: 'Conheça a homenagem completa' },
  },
];
