import { NextResponse, type NextRequest } from 'next/server';
import { DIAGRAMA_ALTO_TIETE } from '@/conteudo/diagrama-alto-tiete';
import { postoDoAltoTiete } from '@/lib/hidrologia/alto-tiete';
import { graficosPosto } from '@/lib/hidrologia/cantareira-operacao';
import { dataValida } from '@/lib/hidrologia/painel-interativo';
import { graficosPluviometro } from '@/lib/hidrologia/paraiba-do-sul';
import { hojeSp } from '@/lib/integracoes/comum';

export const maxDuration = 120;

/**
 * GET ?id=<station_prefix_id>&data= — gráficos de um posto do SIBH do diagrama
 * da Bacia do Alto Tietê (só desses): vazão e nível médios por dia nos 30 dias
 * até a data. ?pluvio=<station_prefix_id>: pluviômetro do diagrama (chuva de
 * cada dia). Mesmo formato dos gráficos dos outros diagramas.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const pedida = p.get('data');
  const data = dataValida(pedida) && pedida <= hojeSp() ? pedida : hojeSp();
  const cache = { headers: { 'Cache-Control': 'private, max-age=60' } };
  try {
    if (p.has('pluvio')) {
      const g = await graficosPluviometro(Number(p.get('pluvio')), data, DIAGRAMA_ALTO_TIETE);
      return g ? NextResponse.json(g, cache) : NextResponse.json({ erro: 'Pluviômetro fora do diagrama.' }, { status: 404 });
    }
    const id = Number(p.get('id'));
    if (!postoDoAltoTiete(id)) return NextResponse.json({ erro: 'Posto fora do diagrama.' }, { status: 404 });
    const g = await graficosPosto(id, data);
    return g ? NextResponse.json(g, cache) : NextResponse.json({ erro: 'Posto fora do diagrama.' }, { status: 404 });
  } catch {
    return NextResponse.json({ erro: 'Não foi possível buscar os dados do posto agora.' }, { status: 502 });
  }
}
