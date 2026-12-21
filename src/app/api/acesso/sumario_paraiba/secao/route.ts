import { NextResponse, type NextRequest } from 'next/server';
import { ehSecao } from '@/conteudo/sumario-paraiba';
import { exigirApi } from '@/lib/acesso/api';
import { PERMISSAO_SUMARIO_PARAIBA, SALA_SUMARIO_PARAIBA } from '@/lib/acesso/sumario-paraiba';
import { coletarSecao } from '@/lib/boletins-sala/sumario-paraiba';

export const maxDuration = 120;

/**
 * GET ?s=<seção>&ref=<instante em ms> — uma seção do Sumário Executivo do Rio
 * Paraíba do Sul na referência, das APIs (com o cache de cada uma). Nada é
 * gravado: a página monta o documento e o operador gera o PDF. Uma rota, e não
 * uma ação do servidor, para as seções chegarem cada uma no seu tempo (o
 * navegador manda as ações uma por vez).
 */
export async function GET(req: NextRequest) {
  const acesso = await exigirApi(SALA_SUMARIO_PARAIBA, PERMISSAO_SUMARIO_PARAIBA);
  if (acesso instanceof NextResponse) return acesso;
  const p = req.nextUrl.searchParams;
  const secao = p.get('s') ?? '';
  const ref = Number(p.get('ref'));
  if (!ehSecao(secao)) return NextResponse.json({ erro: 'Seção desconhecida.' }, { status: 400 });
  if (!Number.isInteger(ref) || ref <= 0 || ref > Date.now() + 5 * 60_000) return NextResponse.json({ erro: 'Referência inválida: informe uma data e hora que não esteja no futuro.' }, { status: 400 });
  return NextResponse.json(await coletarSecao(secao, ref));
}
