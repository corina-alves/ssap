'use client';

import { DIAGRAMA_PARAIBA } from '@/conteudo/diagrama-paraiba';
import { DiagramaBacia } from '../diagrama-bacia';

/**
 * Diagrama unifilar da bacia do Paraíba do Sul na página do painel: ao clicar
 * num nó, os gráficos dele por cima do desenho: posto do SIBH ou da ANA (vazão,
 * nível e chuva), pluviômetro do SIBH (chuva) ou reservatório do ONS (volume e
 * vazões).
 */
export function DiagramaParaiba({ data, hoje }: { data: string; hoje: string }) {
  return <DiagramaBacia d={DIAGRAMA_PARAIBA} data={data} hoje={hoje} reservatorios />;
}
