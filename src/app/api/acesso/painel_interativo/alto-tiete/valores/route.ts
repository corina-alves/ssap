import { NextResponse, type NextRequest } from 'next/server';
import { filtrarAltoTiete, valoresComportasHoje, valoresEmaeHoje, valoresPostosAltoTiete, valoresSsdAltoTiete } from '@/lib/hidrologia/alto-tiete';
import { dataValida } from '@/lib/hidrologia/painel-interativo';
import { hojeSp } from '@/lib/integracoes/comum';

export const maxDuration = 120;

const lista = (t: string | null) => (t ?? '').split(',').filter(Boolean).slice(0, 160);
const numeros = (t: string | null) => lista(t).map(Number).filter(Number.isInteger);

/**
 * GET ?data= — valores do diagrama unifilar da Bacia do Alto Tietê.
 *   p= (local:variável): represas, túneis e vazões do SSD e, com os códigos da
 *   EMAE (92xx), a Billings e as estruturas do Tietê–Pinheiros, e as comportas
 *   da Penha e da Barragem Móvel no SIBH (só hoje);
 *   f= (postos do SIBH) e c= (pluviômetros do SIBH): nível, vazão, cotas,
 *   situação, tendência e chuva. Só o que está no diagrama; o resto é ignorado.
 * Público: atende o painel do site e o da área restrita. Só leitura: nada aqui
 * aciona comporta ou usina.
 */
export async function GET(req: NextRequest) {
  const busca = req.nextUrl.searchParams;
  const pedida = busca.get('data');
  const data = dataValida(pedida) && pedida <= hojeSp() ? pedida : hojeSp();
  const q = filtrarAltoTiete(lista(busca.get('p')), numeros(busca.get('f')), numeros(busca.get('c')));
  // uma fonte fora (SSD, SIBH ou EMAE) não derruba as outras: ficam sem valor ("—")
  const [ssd, emae, comportas, postos] = await Promise.all([
    valoresSsdAltoTiete(q.pares, data).catch(() => ({})),
    q.emae ? valoresEmaeHoje(data).catch(() => ({})) : Promise.resolve({}),
    // as comportas vêm no mesmo pedido das estruturas da EMAE
    q.emae ? valoresComportasHoje(data).catch(() => ({})) : Promise.resolve({}),
    q.sibh.length + q.pluvio.length ? valoresPostosAltoTiete(data, q).catch(() => ({})) : Promise.resolve({}),
  ]);
  return NextResponse.json({ data, valores: { ...ssd, ...emae, ...comportas, ...postos } }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}
