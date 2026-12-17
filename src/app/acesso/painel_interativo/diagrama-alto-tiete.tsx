'use client';

import { DIAGRAMA_ALTO_TIETE } from '@/conteudo/diagrama-alto-tiete';
import { DiagramaBacia } from './diagrama-bacia';

/**
 * Diagrama unifilar da Bacia do Alto Tietê (aba Diagramas Hidrológicos): o
 * Sistema Produtor Alto Tietê e o Tietê–Pinheiros num desenho só, com as
 * represas (SSD), os postos e pluviômetros do SIBH (nível, situação pelas cotas
 * e tendência) e a Billings e as estruturas da EMAE; ao clicar num posto, os
 * gráficos dele. Só monitoramento: nada aqui aciona comporta ou usina.
 */
export function DiagramaAltoTiete({ data, hoje }: { data: string; hoje: string }) {
  return <DiagramaBacia d={DIAGRAMA_ALTO_TIETE} data={data} hoje={hoje} />;
}
