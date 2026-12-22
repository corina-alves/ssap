/**
 * Sumário Executivo do Sistema Cantareira — operação de controle de cheias
 * (modelo "Boletim Diário Cantareira — Descargas"): as linhas fixas de cada
 * tabela do modelo e de onde vem cada dado.
 */

/**
 * Áreas da tabela "Condições hidrometeorológicas", na ordem do modelo.
 * Chuva 24 h: posto "Precipitação Radar" da bacia no SIBH (o "dado do radar na
 * bacia de contribuição" do modelo). Bacia do Rio Piracicaba (`radares`): média
 * dos pontos de radar ao longo do percurso do rio, os que tiverem leitura
 * (pedido da Sala em 14/12/2026; o ponto da Bacia Piracicaba, 35810, não
 * transmite).
 * Previsão: Open-Meteo, média numa grade de 3 × 3 pontos (0,1°) em torno do
 * ponto da bacia no SIBH (o mesmo do posto de radar).
 */
export const AREAS_CHUVA = [
  {
    chave: 'atibaia',
    rotulo: 'Bacia de contribuição – Posto Atibaia',
    radar: { id: 35808, prefixo: '1000971' },
    centro: [-23.0823, -46.5259],
  },
  {
    chave: 'valinhos',
    rotulo: 'Bacia de contribuição – Posto Valinhos',
    radar: { id: 35839, prefixo: '1000969' },
    centro: [-22.9167, -46.9466],
  },
  {
    chave: 'piracicaba',
    rotulo: 'Bacia do Rio Piracicaba',
    radar: { id: 35810, prefixo: '10002724' },
    radares: 'piracicaba',
    centro: [-22.7423, -47.5741],
  },
] as const;

/**
 * Pontos "Precipitação Radar" do SIBH ao longo do percurso do Rio Piracicaba
 * (UGRHI 5, sem o Capivari e o Jundiaí), de montante para jusante: formadores
 * do Jaguari, Camanducaia, Atibaia (com Cachoeira e Atibainha), Corumbataí e o
 * próprio Piracicaba. Cadastro do SIBH conferido em 14/12/2026: Camanducaia,
 * Corumbataí e Piracicaba ainda "pendentes" (sem leitura): entram na média
 * quando passarem a transmitir.
 */
export const RADARES_PIRACICABA = [
  { id: 35834, prefixo: '1000909', nome: 'Bacia Jaguari/Jacareí' },
  { id: 35809, prefixo: '1002723', nome: 'Bacia Jaguari' },
  { id: 35837, prefixo: '1000972', nome: 'Bacia Jaguari – CESP' },
  { id: 35838, prefixo: '1000970', nome: 'Bacia Buenópolis' },
  { id: 35811, prefixo: '10002725', nome: 'Bacia Camanducaia' },
  { id: 35833, prefixo: '1000910', nome: 'Bacia do Cachoeira' },
  { id: 35832, prefixo: '1000911', nome: 'Bacia do Atibainha' },
  { id: 35808, prefixo: '1000971', nome: 'Bacia Atibaia' },
  { id: 35839, prefixo: '1000969', nome: 'Bacia Valinhos' },
  { id: 35813, prefixo: '10002727', nome: 'Bacia Corumbataí' },
  { id: 35810, prefixo: '10002724', nome: 'Bacia Piracicaba' },
] as const;

/** Grade de previsão de uma área: 3 × 3 pontos espaçados de 0,1° em torno do centro. */
export const gradePrevisao = (centro: readonly [number, number]): [number, number][] =>
  [-0.1, 0, 0.1].flatMap((dl) => [-0.1, 0, 0.1].map((dg): [number, number] => [Math.round((centro[0] + dl) * 1000) / 1000, Math.round((centro[1] + dg) * 1000) / 1000]));

/** Represas da tabela "Situação dos reservatórios e estruturas" (locais do SSD, os do diagrama do Cantareira). */
export const RESERVATORIOS = [
  { nome: 'Jaguari/Jacareí', space: 20 },
  { nome: 'Cachoeira', space: 15 },
  { nome: 'Atibainha', space: 12 },
  { nome: 'Paiva Castro', space: 22 },
] as const;

/**
 * Posto da tabela "Condições em postos de monitoramento a jusante": rio, posto
 * do SIBH (station_prefix_id), prefixo e o local como aparece no documento.
 * Desde 15/12/2026 o local é o "Posto / Município" da lista da Sala, que já traz
 * o rio ("Rio Atibaia em Atibaia / Atibaia"), e o prefixo vem com o código antigo
 * e o novo ("E3-111T / 3E-063T"). Listas gravadas antes trazem só o local
 * ("Bragança – Guaripocaba"): aí o rio vai na frente (localDoPosto).
 */
export type PostoJusante = {
  rio: string;
  id: number;
  prefixo: string;
  nome: string;
};

/** Como o posto aparece: o local da Sala, que já começa pelo rio, ou "Rio — local" nas listas antigas. */
export const localDoPosto = (p: Pick<PostoJusante, 'rio' | 'nome'>) => (/^(Rio|Ribeirão|Córrego)\b/.test(p.nome) || !p.rio ? p.nome : `${p.rio} — ${p.nome}`);

/**
 * Postos a jusante padrão: a lista da Sala de 15/12/2026 (30 postos das bacias
 * PCJ, na ordem dela), todos do diagrama da Bacia do Piracicaba. O operador pode
 * trocar a lista (fica em configuracoes, chave CHAVE_POSTOS).
 */
export const POSTOS_JUSANTE_PADRAO: PostoJusante[] = [
  { rio: "Rio Atibaia", id: 29652, prefixo: "E3-121 / 3E-089", nome: "Rio Atibaia – Mascate / Nazaré Paulista" },
  { rio: "Rio Cachoeira", id: 30862, prefixo: "E3-110T / 3E-116T", nome: "Rio Cachoeira – Captação Piracaia / Piracaia" },
  { rio: "Rio Cachoeira", id: 832, prefixo: "E3-296 / 3E-145", nome: "Rio Cachoeira – Piracaia Centro / Piracaia" },
  { rio: "Rio Atibaia", id: 30863, prefixo: "E3-111T / 3E-063T", nome: "Rio Atibaia em Atibaia / Atibaia" },
  { rio: "Rio Atibaia", id: 29591, prefixo: "D3-048T / 3D-006T", nome: "Rio Atibaia no Bairro da Ponte / Itatiba" },
  { rio: "Rio Atibaia", id: 30846, prefixo: "D3-051T / 3D-007T", nome: "Rio Atibaia – Captação Valinhos / Valinhos" },
  { rio: "Rio Atibaia", id: 29590, prefixo: "D3-055T / 3D-003T", nome: "Rio Atibaia em Desembargador Furtado / Campinas" },
  { rio: "Ribeirão Anhumas", id: 30918, prefixo: "D4-132 / 4D-041", nome: "Ribeirão Anhumas Foz / Campinas" },
  { rio: "Rio Atibaia", id: 29694, prefixo: "D4-120T / 4D-009RT", nome: "Rio Atibaia acima de Paulínia / Paulínia" },
  { rio: "Rio Jaguari", id: 15314, prefixo: "D3-047T / 3D-015T", nome: "Rio Jaguari em Guaripocaba / Bragança Paulista" },
  { rio: "Rio Jaguari", id: 29592, prefixo: "D3-040T / 3D-009T", nome: "Rio Jaguari em Buenópolis / Morungaba" },
  { rio: "Rio Jaguari", id: 30864, prefixo: "D3-045T / 3D-008T", nome: "Rio Jaguari em Jaguariúna / Jaguariúna" },
  { rio: "Rio Camanducaia", id: 793, prefixo: "D3-078 / 3D-028", nome: "Rio Camanducaia em Amparo / Amparo" },
  { rio: "Rio Camanducaia", id: 29588, prefixo: "D3-044T / 3D-001T", nome: "Rio Camanducaia em Dal Bo / Jaguariúna" },
  { rio: "Rio Jaguari", id: 29692, prefixo: "D4-052RT / 4D-001T", nome: "Rio Jaguari em Usina Ester / Cosmópolis" },
  { rio: "Ribeirão Quilombo", id: 838, prefixo: "D4-138 / 4D-046", nome: "Ribeirão Quilombo em Americana / Americana" },
  { rio: "Rio Piracicaba", id: 29695, prefixo: "D4-097T / 4D-010T", nome: "Rio Piracicaba em Carioba / Americana" },
  { rio: "Rio Piracicaba", id: 814, prefixo: "D4-139 / 4D-047", nome: "Rio Piracicaba em Santa Bárbara d'Oeste" },
  { rio: "Rio Piracicaba", id: 30181, prefixo: "D4-095T / 4D-015T", nome: "Rio Piracicaba em Piracicaba / Piracicaba" },
  { rio: "Rio Corumbataí", id: 812, prefixo: "D4-140 / 4D-048", nome: "Rio Corumbataí em Rio Claro / Rio Claro" },
  { rio: "Rio Corumbataí", id: 30917, prefixo: "D4-131 / 4D-042", nome: "Rio Corumbataí – Novo Batovi / Rio Claro" },
  { rio: "Rio Corumbataí", id: 841, prefixo: "D4-141 / 4D-049", nome: "Rio Corumbataí Cap. SEMAE Piracicaba / Piracicaba" },
  { rio: "Rio Piracicaba", id: 26242, prefixo: "D4-061T / 4D-007T", nome: "Rio Piracicaba em Artemis / Piracicaba" },
  { rio: "Rio Capivari", id: 30913, prefixo: "E4-063 / 4E-027", nome: "Rio Capivari – Reforma Agrária / Campinas" },
  { rio: "Rio Capivari", id: 845, prefixo: "D4-142 / 4D-050", nome: "Rio Capivari Sabesp Monte Mor / Monte Mor" },
  { rio: "Rio Capivari Mirim", id: 843, prefixo: "D4-143 / 4D-051", nome: "Rio Capivari Mirim em Monte Mor / Monte Mor" },
  { rio: "Rio Jundiaí", id: 816, prefixo: "E3-297 / 3E-146", nome: "Rio Jundiaí em Campo Limpo Paulista" },
  { rio: "Rio Jundiaí", id: 29709, prefixo: "E4-864AN / 4E-017", nome: "Rio Jundiaí – Itatã / Indaiatuba" },
  { rio: "Rio Piraí", id: 815, prefixo: "E4-142 / 4E-034", nome: "Rio Piraí – Captação DAE Salto / Salto" },
  { rio: "Rio Jundiaí", id: 850, prefixo: "E4-143 / 4E-035", nome: "Rio Jundiaí em Salto / Salto" },
];

/** Postos que podem entrar na lista além dos do diagrama da Bacia do Piracicaba (o Juqueri, abaixo de Paiva Castro). */
export const POSTOS_JUSANTE_EXTRAS: PostoJusante[] = [
  {
    rio: 'Rio Juqueri',
    id: 29,
    prefixo: '534',
    nome: 'Franco da Rocha – F-38',
  },
];

export const CHAVE_POSTOS = 'sumario-cantareira.postos';
/** Mais postos que isto não cabem na tabela do documento. */
export const MAX_POSTOS = 40;

/**
 * Esquema dos reservatórios e descargas (imagem fornecida pela Sala de
 * Situação em 14/12/2026), no alto da primeira folha.
 */
export const ESQUEMA_IMAGEM = '/acesso/sumario_cantareira/esquema-reservatorios-descargas.webp';

/**
 * Linha da tabela "Referências operacionais para controle de cheias" (modelo
 * da Sala de 14/12/2026): a meta de armazenamento máximo (volume de espera, %)
 * e a cota de cheia (m) de cada barragem (até 21/12/2026, a cota-alvo). Desde
 * 22/12/2026 os valores são os da Sala por período (REFERENCIAS_CHEIA); o
 * operador pode mudar os do período em configuracoes (CHAVE_PAE_CHEIA), e cada
 * sumário guarda os valores do momento. Não vêm de API. Vazão, armazenamento e
 * cota atuais vêm do Sistema Produtor (SSD).
 */
export type ReferenciaPae = {
  nome: string;
  space: number;
  meta: number | null;
  /** Cota de cheia (m) desde 22/12/2026; antes, a cota-alvo. O nome do campo ficou: é o que os sumários gravados guardam. */
  cotaAlvo: number | null;
};
/**
 * Referências do operador por período ({ 'dez-mai': [...], 'jun-nov': [...] }), no lugar das da Sala. A chave
 * antiga (sumario-cantareira.pae, uma meta e uma cota-alvo por barragem, até 21/12/2026) não é mais lida.
 */
export const CHAVE_PAE_CHEIA = 'sumario-cantareira.pae-cheia';

/** Período das referências de cheia (Sala, 22/12/2026): dezembro a maio e junho a novembro. */
export type PeriodoCheia = 'dez-mai' | 'jun-nov';
export const PERIODOS_CHEIA: readonly PeriodoCheia[] = ['dez-mai', 'jun-nov'];
export const ehPeriodoCheia = (s: unknown): s is PeriodoCheia => s === 'dez-mai' || s === 'jun-nov';
export const ROTULO_PERIODO_CHEIA: Record<PeriodoCheia, string> = { 'dez-mai': 'dezembro a maio', 'jun-nov': 'junho a novembro' };
/** Período do mês (1–12). */
export const periodoCheiaDoMes = (mes: number): PeriodoCheia => (mes === 12 || mes <= 5 ? 'dez-mai' : 'jun-nov');
/** Período do instante (mês em Brasília). */
export const periodoCheiaEm = (ms: number): PeriodoCheia => periodoCheiaDoMes(Number(new Date(ms - 3 * 3_600_000).toISOString().slice(5, 7)));

/**
 * Referências operacionais para controle de cheias passadas pela Sala em 22/12/2026: meta de armazenamento
 * máximo (%) e cota de cheia (m) de cada barragem. Cachoeira e Atibainha mudam de dezembro a maio para junho
 * a novembro (a Sala escreveu "jun-jan"; vale o resto do ano); Jaguari/Jacareí e Paiva Castro, o ano todo. O
 * nível máximo normal (NMN, 100%) de cada uma é o de NIVEL_MAXIMO_NORMAL (os mesmos da Sala: 844,00; 821,88;
 * 786,72; 745,61 m).
 */
export const REFERENCIAS_CHEIA: Record<PeriodoCheia, ReferenciaPae[]> = {
  'dez-mai': [
    { nome: 'Jaguari/Jacareí', space: 20, meta: 95.7, cotaAlvo: 843.3 },
    { nome: 'Cachoeira', space: 15, meta: 69.7, cotaAlvo: 819.33 },
    { nome: 'Atibainha', space: 12, meta: 81.7, cotaAlvo: 785.9 },
    { nome: 'Paiva Castro', space: 22, meta: 87.5, cotaAlvo: 745.4 },
  ],
  'jun-nov': [
    { nome: 'Jaguari/Jacareí', space: 20, meta: 95.7, cotaAlvo: 843.3 },
    { nome: 'Cachoeira', space: 15, meta: 83.6, cotaAlvo: 820.253 },
    { nome: 'Atibainha', space: 12, meta: 87.0, cotaAlvo: 786.14 },
    { nome: 'Paiva Castro', space: 22, meta: 87.5, cotaAlvo: 745.4 },
  ],
};
/**
 * As barragens da tabela, nesta ordem. Os valores são os do modelo de 14/12/2026 e só servem aos sumários
 * gravados antes de 15/12/2026 sem Jaguari/Jacareí (linhasPae); os novos usam REFERENCIAS_CHEIA.
 * Valores do modelo enviado pela Sala em 14/12/2026 (tabela de 11/12/2026), até o operador mudar.
 * Jaguari/Jacareí entrou a pedido da Sala em 15/12/2026: meta de 95,1% informada pela Sala;
 * cota-alvo pela Res. 614/2010, que não fixa cota máxima operacional para ele (art. 1º, §3º;
 * Anexo 1, item 3, só Cachoeira, Atibainha e Paiva Castro): o nível máximo normal do
 * Anexo 1 (844,00 m).
 */
export const PAE_PADRAO: ReferenciaPae[] = [
  { nome: 'Jaguari/Jacareí', space: 20, meta: 95.1, cotaAlvo: 844.0 },
  { nome: 'Cachoeira', space: 15, meta: 68.6, cotaAlvo: 819.23 },
  { nome: 'Atibainha', space: 12, meta: 81.7, cotaAlvo: 786.72 },
  { nome: 'Paiva Castro', space: 22, meta: 72.9, cotaAlvo: 744.38 },
];

/**
 * Linhas da tabela de referências na ordem de PAE_PADRAO: as gravadas no
 * sumário; a barragem que o sumário não gravou (sumário anterior à inclusão
 * dela) sai com os valores padrão; sumário ainda sem a coleta, sem meta nem
 * cota-alvo.
 */
export const linhasPae = (gravadas: ReferenciaPae[] | undefined): ReferenciaPae[] =>
  PAE_PADRAO.map((p) => gravadas?.find((g) => g.space === p.space) ?? (gravadas?.length ? p : { ...p, meta: null, cotaAlvo: null }));

/**
 * Resolução Conjunta ANA/DAEE nº 614, de 09/11/2010 (condições de operação do
 * Sistema Cantareira no período de controle de cheias), conferida no texto
 * publicado pelos Comitês PCJ em 14/12/2026:
 *   art. 1º  período de controle de cheias: outubro a junho;
 *   art. 3º  Operação Normal: cota igual ou inferior ao nível de água máximo
 *            operacional (definido mensalmente pelo DAEE: a cota-alvo);
 *   art. 4º  Operação em Atenção: cota entre o nível máximo operacional e o
 *            nível de água máximo normal (Anexo 1);
 *   art. 5º  Operação Emergencial: cota acima do nível máximo normal.
 *            §2º: em Atenção com previsão de violar a vazão de restrição, pode
 *            ser considerada Emergencial, a critério da Sabesp (não é automático).
 * O estado do Sistema é o do reservatório mais grave ("um ou mais reservatórios").
 * Regra da Sala (22/12/2026), a mesma com a cota de cheia no lugar da cota-alvo:
 * Normal com a cota atual abaixo da cota de cheia (igual a ela também, art. 3º);
 * Atenção acima da cota de cheia e até o nível máximo normal (NMN, 100%);
 * Emergência acima do NMN.
 */
export const RES_614 = 'Res. Conjunta ANA/DAEE nº 614/2010';
/** Níveis de água máximos normais (m), Anexo 1, item 2, por local do SSD. */
export const NIVEL_MAXIMO_NORMAL: Record<number, number> = { 20: 844.0, 15: 821.88, 12: 786.72, 22: 745.61 };
/** Meses do período de controle de cheias (art. 1º): outubro a junho. */
export const emControleDeCheias = (mes: number) => mes >= 10 || mes <= 6;

export type SituacaoOperacao = 'normal' | 'atencao' | 'emergencia';
/** Como a Sala escreve cada situação na tabela (pedido de 14/12/2026). */
export const ROTULO_OPERACAO: Record<SituacaoOperacao, string> = { normal: 'Operação Normal', atencao: 'Operação em Atenção', emergencia: 'Operação em Emergência' };
const GRAVIDADE_OPERACAO: SituacaoOperacao[] = ['normal', 'atencao', 'emergencia'];

/**
 * Situação de um reservatório pela Res. 614/2010 (arts. 3º a 5º). null: sem a
 * cota atual ou sem o nível que decide (a cota de cheia, abaixo do máximo normal).
 */
export function situacaoOperacao(cota: number | null, maxOperacional: number | null, maxNormal: number | null): SituacaoOperacao | null {
  if (cota === null || maxNormal === null) return null;
  if (cota > maxNormal) return 'emergencia';
  if (maxOperacional === null) return null;
  return cota > maxOperacional ? 'atencao' : 'normal';
}

/** Estado do Sistema: o do reservatório mais grave (art. 4º e 5º: "um ou mais reservatórios"). */
export const estadoDoSistema = (ss: (SituacaoOperacao | null)[]): SituacaoOperacao | null =>
  ss.reduce<SituacaoOperacao | null>((m, s) => (s === null ? m : m === null || GRAVIDADE_OPERACAO.indexOf(s) > GRAVIDADE_OPERACAO.indexOf(m) ? s : m), null);

/** Seções que vêm das APIs (atualizadas uma a uma). */
export const SECOES = {
  hidromet: 'Condições hidrometeorológicas',
  reservatorios: 'Situação dos reservatórios',
  postos: 'Postos a jusante',
  descargas: 'Execução das descargas',
  diagrama: 'Diagrama unifilar',
  pae: 'Referências do PAE',
} as const;
export type Secao = keyof typeof SECOES;
export const ehSecao = (s: string): s is Secao => Object.hasOwn(SECOES, s);
