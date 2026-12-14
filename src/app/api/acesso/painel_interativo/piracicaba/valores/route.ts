import { NextResponse, type NextRequest } from 'next/server';
import { dataValida } from '@/lib/hidrologia/painel-interativo';
import { filtrarPiracicaba, valoresPostosPiracicaba, valoresSsdPiracicaba } from '@/lib/hidrologia/piracicaba';
import { hojeSp } from '@/lib/integracoes/comum';

export const maxDuration = 120;

const lista = (t: string | null) => (t ?? '').split(',').filter(Boolean).slice(0, 120);
const numeros = (t: string | null) => lista(t).map(Number).filter(Number.isInteger);

/**
 * GET ?data= — valores do diagrama unifilar da Bacia do Piracicaba.
 *   p= (local:variável do SSD): represas, túneis e vazões do Cantareira;
 *   f= (postos do SIBH) e c= (pluviômetros do SIBH): nível, vazão, cotas,
 *   situação e chuva. Só o que está no diagrama; o resto é ignorado.
 * Público: atende o painel do site e o da área restrita.
 */
export async function GET(req: NextRequest) {
  const busca = req.nextUrl.searchParams;
  const pedida = busca.get('data');
  const data = dataValida(pedida) && pedida <= hojeSp() ? pedida : hojeSp();
  const q = filtrarPiracicaba(lista(busca.get('p')), numeros(busca.get('f')), numeros(busca.get('c')));
  // SIBH fora do ar não derruba os valores do SSD (e vice-versa): ficam sem valor ("—")
  const [ssd, postos] = await Promise.all([
    valoresSsdPiracicaba(q.pares, data).catch(() => ({})),
    q.sibh.length + q.pluvio.length ? valoresPostosPiracicaba(data, q) : Promise.resolve({}),
  ]);
  return NextResponse.json({ data, valores: { ...ssd, ...postos } }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}
