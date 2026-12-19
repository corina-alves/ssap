'use client';

import { DIAGRAMA_PIRACICABA } from '@/conteudo/diagrama-piracicaba';
import { DiagramaBacia } from './diagrama-bacia';

/**
 * Diagrama unifilar da Bacia do Piracicaba (aba Diagramas Hidrológicos): postos
 * do SIBH com nível, vazão, chuva e a cor da situação pelas cotas de
 * referência; ao clicar num posto ou pluviômetro, os gráficos dele.
 */
export function DiagramaPiracicaba({ data, hoje }: { data: string; hoje: string }) {
  return <DiagramaBacia d={DIAGRAMA_PIRACICABA} data={data} hoje={hoje} />;
}
