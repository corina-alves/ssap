import { LOCAIS_ONS } from './diagrama-paraiba';

/**
 * Sumário Executivo do Rio Paraíba do Sul (Sala de Situação Vale do Paraíba):
 * as linhas fixas das tabelas e de onde vem cada dado. Pedido da Sala em
 * 21/12/2026, no molde do Sumário Executivo do Sistema Cantareira.
 */

/** UGRHI do sumário (Paraíba do Sul, trecho paulista). */
export const UGRHI_PARAIBA = 2;

/** Tipos da tabela "Reservatórios e usinas", na ordem da tabela. */
export const TIPOS_ESTRUTURA = {
  usina_reservatorio: 'Usinas com reservatórios',
  reservatorio: 'Reservatórios',
  fio: "Usinas a fio d'água",
  bombeamento: 'Usinas de bombeamento',
} as const;
export type TipoEstrutura = keyof typeof TIPOS_ESTRUTURA;

/** Colunas de valor da tabela (as de cota, volume e vazões). */
export type ColunaEstrutura = 'cota' | 'volume' | 'variacao7d' | 'afluencia' | 'defluencia';

/**
 * Se a coluna se aplica ao tipo: fora dela, a célula leva "—" (não se aplica;
 * desde 21/12 o sem dado do ONS também sai como "—", a pedido da Sala). Usina a fio d'água:
 * o ONS manda um "volume útil" sem sentido (pode passar de 100%), sem volume
 * nem variação; usina de bombeamento: volume mínimo, a variação não diz nada
 * (as mesmas regras do diagrama do painel, valoresOns).
 */
export function aplica(tipo: TipoEstrutura, coluna: ColunaEstrutura): boolean {
  if (coluna === 'volume') return tipo !== 'fio';
  if (coluna === 'variacao7d') return tipo === 'usina_reservatorio' || tipo === 'reservatorio';
  return true;
}

export type Estrutura = { ons: string; nome: string; tipo: TipoEstrutura };

const nomeOns = (ons: string) => LOCAIS_ONS.find((l) => l.ons === ons)?.nome ?? ons;

/**
 * As 18 estruturas da bacia no ONS (as do diagrama do Paraíba do Sul no painel,
 * LOCAIS_ONS), agrupadas pelo tipo da tabela (classificação aprovada pela Sala
 * em 21/12/2026), de montante para jusante em cada grupo. Paraibuna e
 * Paraitinga: um reservatório só no ONS (PBPARA), interligado por canal.
 */
export const ESTRUTURAS: Estrutura[] = [
  { ons: 'PBPARA', nome: 'Paraibuna/Paraitinga', tipo: 'usina_reservatorio' },
  { ons: 'PBSTAB', nome: nomeOns('PBSTAB'), tipo: 'usina_reservatorio' },
  { ons: 'PBJAGU', nome: nomeOns('PBJAGU'), tipo: 'usina_reservatorio' },
  { ons: 'PBFUNI', nome: nomeOns('PBFUNI'), tipo: 'usina_reservatorio' },
  { ons: 'RPTOCO', nome: nomeOns('RPTOCO'), tipo: 'reservatorio' },
  { ons: 'RLLAJE', nome: nomeOns('RLLAJE'), tipo: 'reservatorio' },
  { ons: 'PBANTA', nome: nomeOns('PBANTA'), tipo: 'reservatorio' },
  { ons: 'PBUSSI', nome: nomeOns('PBUSSI'), tipo: 'fio' },
  { ons: 'PBILHP', nome: nomeOns('PBILHP'), tipo: 'fio' },
  { ons: 'PBPCDA', nome: nomeOns('PBPCDA'), tipo: 'fio' },
  { ons: 'PUSOBR', nome: nomeOns('PUSOBR'), tipo: 'fio' },
  { ons: 'PBBBRA', nome: nomeOns('PBBBRA'), tipo: 'fio' },
  { ons: 'RLFONT', nome: nomeOns('RLFONT'), tipo: 'fio' },
  { ons: 'RLNPEC', nome: nomeOns('RLNPEC'), tipo: 'fio' },
  { ons: 'RLPPAS', nome: nomeOns('RLPPAS'), tipo: 'fio' },
  { ons: 'PBSTAC', nome: nomeOns('PBSTAC'), tipo: 'bombeamento' },
  { ons: 'RPSANT', nome: nomeOns('RPSANT'), tipo: 'bombeamento' },
  { ons: 'PBVIG', nome: nomeOns('PBVIG'), tipo: 'bombeamento' },
];

/** Níveis máximos (m) de uma estrutura no cadastro do ONS; null: o cadastro não traz. */
export type NiveisCadastro = { maxOperativo: number | null; maxMaximorum: number | null };

/** Fonte dos níveis máximos da tabela de estruturas. */
export const FONTE_NIVEIS_CADASTRO = 'ONS — Cadastro de Informações Operacionais Hidráulicas da Bacia do rio Paraíba do Sul (CD-OR.AE.PBS, item 2.3, 31/10/2026), dados atemporais dos reservatórios';

/**
 * Nível máximo operativo e nível máximo maximorum (m) de cada estrutura, do
 * cadastro do ONS (FONTE_NIVEIS_CADASTRO; tabelas mandadas pela Sala em
 * 22/12/2026). Valores fixos do cadastro, não do dado do dia. Anta, Picada,
 * Barra do Braúna e Fontes: valores passados pela Sala no mesmo dia (não
 * estavam nas tabelas); de Barra do Braúna veio um valor só (152,00), posto
 * como máximo operativo, e o maximorum fica sem valor até a Sala informar.
 * Simplício: o cadastro traz máximo maximorum de 524 m, com máximo operativo
 * de 251,5 m (erro de digitação no documento, ao que parece): fica sem valor
 * até a Sala confirmar, para não pôr um número presumido. Sem valor: "—".
 */
export const NIVEIS_CADASTRO: Record<string, NiveisCadastro> = {
  PBPARA: { maxOperativo: 714.0, maxMaximorum: 716.5 },
  PBSTAB: { maxOperativo: 622.0, maxMaximorum: 623.4 },
  PBJAGU: { maxOperativo: 623.0, maxMaximorum: 625.8 },
  PBFUNI: { maxOperativo: 466.5, maxMaximorum: 466.5 },
  RPTOCO: { maxOperativo: 448.0, maxMaximorum: 452.0 },
  RLLAJE: { maxOperativo: 415.0, maxMaximorum: 416.54 },
  PBANTA: { maxOperativo: 251.5, maxMaximorum: 253.7 },
  PBUSSI: { maxOperativo: 251.5, maxMaximorum: null },
  PBILHP: { maxOperativo: 140.0, maxMaximorum: 140.0 },
  PBPCDA: { maxOperativo: 659.2, maxMaximorum: 660.3 },
  PUSOBR: { maxOperativo: 437.3, maxMaximorum: 439.78 },
  PBBBRA: { maxOperativo: 152.0, maxMaximorum: null },
  RLFONT: { maxOperativo: 415.0, maxMaximorum: 416.54 },
  RLNPEC: { maxOperativo: 399.0, maxMaximorum: 399.2 },
  RLPPAS: { maxOperativo: 86.5, maxMaximorum: 86.5 },
  PBSTAC: { maxOperativo: 353.0, maxMaximorum: 353.0 },
  RPSANT: { maxOperativo: 363.6, maxMaximorum: 363.6 },
  PBVIG: { maxOperativo: 399.0, maxMaximorum: 399.2 },
};

/** Local do posto como no SIBH, sem o município na frente ("São Luiz do Paraitinga (Rio Paraitinga - Passarela)" → "Rio Paraitinga - Passarela"). (na tela e no diagnóstico; aqui, e não nas regras, que levam o acesso ao banco) */
export const localDoPosto = (nome: string) => nome.match(/\(([^()]*)\)\s*$/)?.[1]?.trim() || nome;

/** Dias da variação de volume da tabela (o volume do dia menos o de 7 dias antes). */
export const DIAS_VARIACAO = 7;

/**
 * Imagem do esquema hidráulico do sistema (folha 1), em public/: a que a Sala
 * mandou (esquema_paraiba_do_sul.png), em webp para a página ficar leve.
 * null: sem imagem (o rascunho avisa; o PDF sai sem ela).
 */
export const ESQUEMA_IMAGEM: string | null = '/acesso/sumario_paraiba/esquema-hidraulico.webp';

/** Seções do sumário que a coleta atualiza (cada uma à parte, pelo botão da seção). */
export const SECOES = {
  hidromet: 'Condições hidrológicas — UGRHI 02',
  estruturas: 'Reservatórios e usinas',
  pontos: 'Pontos acima das cotas de referência',
  diagrama: 'Diagrama unifilar simplificado',
} as const;
export type Secao = keyof typeof SECOES;
export const ehSecao = (s: string): s is Secao => Object.hasOwn(SECOES, s);
