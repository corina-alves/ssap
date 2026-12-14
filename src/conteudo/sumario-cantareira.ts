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
 * do SIBH (station_prefix_id), prefixo e o local como aparece no documento
 * ("Rio Jaguari — Bragança – Guaripocaba [3D-015]").
 */
export type PostoJusante = {
  rio: string;
  id: number;
  prefixo: string;
  nome: string;
};

/**
 * Postos a jusante padrão: a lista da Sala de 14/12/2026, de montante para
 * jusante (Jaguari, Cachoeira, Atibainha, Atibaia, Piracicaba e o Juqueri
 * abaixo de Paiva Castro). O operador pode trocar a lista (fica em
 * configuracoes, chave CHAVE_POSTOS).
 */
export const POSTOS_JUSANTE_PADRAO: PostoJusante[] = [
  {
    rio: 'Rio Jaguari',
    id: 15314,
    prefixo: '3D-015',
    nome: 'Bragança – Guaripocaba',
  },
  {
    rio: 'Rio Jaguari',
    id: 29592,
    prefixo: '3D-009',
    nome: 'Morungaba – Buenópolis',
  },
  {
    rio: 'Rio Cachoeira',
    id: 30862,
    prefixo: '3E-116',
    nome: 'Captação Piracaia',
  },
  { rio: 'Rio Cachoeira', id: 832, prefixo: '3E-145', nome: 'Piracaia Centro' },
  {
    rio: 'Rio Atibainha',
    id: 29652,
    prefixo: '3E-089',
    nome: 'Nazaré – Mascate',
  },
  {
    rio: 'Rio Atibaia',
    id: 30863,
    prefixo: '3E-063',
    nome: 'Atibaia – Centro',
  },
  {
    rio: 'Rio Atibaia',
    id: 29591,
    prefixo: '3D-006',
    nome: 'Itatiba – Bairro da Ponte',
  },
  {
    rio: 'Rio Atibaia',
    id: 30846,
    prefixo: '3D-007',
    nome: 'Valinhos – Captação',
  },
  {
    rio: 'Rio Atibaia',
    id: 29590,
    prefixo: '3D-003',
    nome: 'Campinas – Desembargador Furtado',
  },
  {
    rio: 'Rio Atibaia',
    id: 29694,
    prefixo: '4D-009',
    nome: 'Paulínia – Acima de Paulínia',
  },
  {
    rio: 'Rio Piracicaba',
    id: 30181,
    prefixo: '4D-015',
    nome: 'Piracicaba – Parque da Rua do Porto',
  },
  // no SIBH: "Franco da Rocha (F-38 - Rio Juqueri)", Sabesp (conferido em 14/12/2026)
  {
    rio: 'Rio Juqueri',
    id: 29,
    prefixo: '534',
    nome: 'Franco da Rocha – F-38',
  },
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
export const MAX_POSTOS = 12;

/**
 * Esquema dos reservatórios e descargas (imagem fornecida pela Sala de
 * Situação em 14/12/2026), no alto da primeira folha.
 */
export const ESQUEMA_IMAGEM = '/acesso/sumario_cantareira/esquema-reservatorios-descargas.webp';

/**
 * Linha da tabela "Referências operacionais para controle de cheias" (modelo
 * da Sala de 14/12/2026): a meta de armazenamento máximo (volume de espera, %)
 * e a cota-alvo (m) de cada barragem. A cota-alvo é o "nível de água máximo
 * operacional" da Res. ANA/DAEE 614/2010, definido mensalmente pelo DAEE. Não
 * vêm de API: ficam em configuracoes (CHAVE_PAE), o operador atualiza, e cada
 * sumário guarda os valores do momento. Vazão, armazenamento e cota atuais vêm
 * do Sistema Produtor (SSD).
 */
export type ReferenciaPae = { nome: string; space: number; meta: number | null; cotaAlvo: number | null };
export const CHAVE_PAE = 'sumario-cantareira.pae';
/** Valores do modelo enviado pela Sala em 14/12/2026 (tabela de 11/12/2026), até o operador mudar. */
export const PAE_PADRAO: ReferenciaPae[] = [
  { nome: 'Cachoeira', space: 15, meta: 68.6, cotaAlvo: 819.23 },
  { nome: 'Atibainha', space: 12, meta: 81.7, cotaAlvo: 786.72 },
  { nome: 'Paiva Castro', space: 22, meta: 72.9, cotaAlvo: 744.38 },
];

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
 * cota atual ou sem o nível que decide (a cota-alvo, abaixo do máximo normal).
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
