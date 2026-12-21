import type { Metadata } from 'next';
import Link from 'next/link';
// o diagrama unifilar usa os estilos do painel (classes un-*); o visual dos sumários executivos (classes sc-*) e o que é só deste
import '@/styles/acesso/painel-interativo.css';
import '@/styles/acesso/sumario-cantareira.css';
import '@/styles/acesso/sumario-paraiba.css';
import { Cabecalho } from '@/components/acesso/pecas';
import { idTipoBoletim } from '@/lib/acesso/api';
import { PERMISSAO_SUMARIO_PARAIBA, SALA_SUMARIO_PARAIBA, TIPO_SUMARIO_PARAIBA } from '@/lib/acesso/sumario-paraiba';
import { exigirSala } from '@/lib/auth/acl';
import { lerReferencia } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { EditorSumario } from './editor';

export const metadata: Metadata = {
  title: 'Sumário Executivo — Rio Paraíba do Sul',
};

const HORA = 3_600_000;

/**
 * Sumário Executivo do Rio Paraíba do Sul (Sala de Situação Vale do Paraíba),
 * como os do Tietê–Pinheiros e do Ribeira: nada é guardado. A página abre na
 * última hora cheia (ou na referência de ?ref=AAAA-MM-DDTHH:MM, Brasília), cada
 * seção busca os dados nas APIs, o operador edita, gera o PDF e o cadastra como
 * boletim (Cadastrar PDF como boletim).
 */
export default async function SumarioParaiba({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const sala = await exigirSala(SALA_SUMARIO_PARAIBA, PERMISSAO_SUMARIO_PARAIBA);
  const [{ ref: campo }, idTipo] = await Promise.all([searchParams, idTipoBoletim(sala.id, TIPO_SUMARIO_PARAIBA)]);
  const agora = Date.now();
  const pedida = typeof campo === 'string' ? lerReferencia(campo) : null;
  // referência no futuro (ou inválida) volta para a última hora cheia
  const ref = pedida !== null && pedida <= agora + 5 * 60_000 ? pedida : Math.floor(agora / HORA) * HORA;
  const hrefSala = `/acesso/salas/sala?s=${sala.slug}`;
  return (
    <>
      <Cabecalho
        titulo="Sumário Executivo — Rio Paraíba do Sul"
        subtitulo="Chuva e previsão na UGRHI 02, reservatórios e usinas da bacia, pontos acima das cotas de referência e diagrama. Os dados vêm das APIs na data e hora de referência; nada é guardado: edite, gere o PDF e cadastre-o como boletim."
        trilha={[
          ['Início', '/acesso'],
          [sala.sigla || sala.nome, hrefSala],
          ['Boletins', `/acesso/boletins?sala=${sala.id}`],
          ['Sumário Paraíba do Sul', null],
        ]}
        acoes={
          <>
            <Link className="btn btn-outline-secondary" href={hrefSala}>
              <i className="bi bi-arrow-left me-1" /> Voltar para a sala
            </Link>
            <Link className="btn btn-outline-secondary" href={`/acesso/boletins?sala=${sala.id}`}>
              <i className="bi bi-journal-text me-1" /> Boletins da sala
            </Link>
            {idTipo > 0 && (
              <Link className="btn btn-outline-secondary" href={`/acesso/boletins/novo?tipo=${idTipo}`}>
                <i className="bi bi-upload me-1" /> Cadastrar PDF como boletim
              </Link>
            )}
            <a className="btn btn-outline-secondary" href="/boletins/paraiba-do-sul" target="_blank" rel="noopener">
              <i className="bi bi-box-arrow-up-right me-1" /> Publicados no site
            </a>
          </>
        }
      />
      {/* key: outra referência monta o editor de novo (dados e edições do zero) */}
      <EditorSumario key={ref} referenciaMs={ref} />
    </>
  );
}
