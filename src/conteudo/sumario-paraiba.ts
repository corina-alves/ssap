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

/** Local do posto como no SIBH, sem o município na frente ("São Luiz do Paraitinga (Rio Paraitinga - Passarela)" → "Rio Paraitinga - Passarela"). (na tela e no diagnóstico; aqui, e não nas regras, que levam o acesso ao banco) */
export const localDoPosto = (nome: string) => nome.match(/\(([^()]*)\)\s*$/)?.[1]?.trim() || nome;

/** Dias da variação de volume da tabela (o volume do dia menos o de 7 dias antes). */
export const DIAS_VARIACAO = 7;

/**
 * Vazão da transposição Jaguari–Atibainha (m³/s, média do dia) abaixo da qual
 * ela conta como sem operação no diagnóstico: leitura residual, como os 0,01 de
 * 09 e 10/12/2026, depois de parada desde 16/11 (a Sala, 21/12/2026: "sem
 * operação desde 16/11/2026"). Na operação, de 4 a 8 m³/s.
 */
export const TRANSPOSICAO_MINIMA = 0.1;

/** Até quanto antes da data procurar a última operação da transposição (12 meses, como no Sumário Executivo — Situação Hídrica). */
export const DIAS_ULTIMA_TRANSPOSICAO = 365;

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
