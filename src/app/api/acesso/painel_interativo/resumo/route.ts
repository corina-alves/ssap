import { NextResponse, type NextRequest } from 'next/server';
import { dataValida, resumoSistemas } from '@/lib/hidrologia/painel-interativo';
import { hojeSp } from '@/lib/integracoes/comum';

export const maxDuration = 120;

/** GET ?data=AAAA-MM-DD — indicadores do SIM e dos sistemas produtores (SSD). */
export async function GET(req: NextRequest) {
  const pedida = req.nextUrl.searchParams.get('data');
  const data = dataValida(pedida) && pedida <= hojeSp() ? pedida : hojeSp();
  return NextResponse.json({ data, sistemas: await resumoSistemas(data) }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}
