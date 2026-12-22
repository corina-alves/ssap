import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
// o diagrama unifilar do Cantareira usa os estilos do painel (classes un-*)
import '@/styles/acesso/painel-interativo.css';
import '@/styles/acesso/sumario-cantareira.css';
import { Cabecalho } from '@/components/acesso/pecas';
import { periodoCheiaEm } from '@/conteudo/sumario-cantareira';
import { idTipoBoletim } from '@/lib/acesso/api';
import {
  obterSumario,
  PERMISSAO_SUMARIO_CANTAREIRA,
  POSTOS_DISPONIVEIS,
  postosConfigurados,
  referenciasPae,
  SALA_SUMARIO_CANTAREIRA,
  TIPO_SUMARIO_CANTAREIRA,
} from '@/lib/acesso/sumario-cantareira';
import { exigirSala } from '@/lib/auth/acl';
import { dataHoraBr } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { EditorSumario } from '../editor';

export const metadata: Metadata = {
  title: 'Sumário Executivo — Sistema Cantareira',
};

/**
 * Um sumário: o documento (seções do modelo, visual dos sumários da Sala), com
 * os dados gravados: não muda com as fontes até o operador pedir Atualizar. No
 * rascunho, tudo é editável; Gerar PDF imprime as folhas em A4.
 */
export default async function SumarioCantareira({ params }: { params: Promise<{ id: string }> }) {
  const sala = await exigirSala(SALA_SUMARIO_CANTAREIRA, PERMISSAO_SUMARIO_CANTAREIRA);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [s, postosAtuais, idTipo] = await Promise.all([obterSumario(id, sala.id), postosConfigurados(), idTipoBoletim(sala.id, TIPO_SUMARIO_CANTAREIRA)]);
  if (!s) notFound();
  const editavel = s.status === 'rascunho';
  const ref = s.referencia.getTime();
  // as referências de cheia do período da referência deste sumário (dez–mai ou jun–nov), para o formulário
  const paeAtual = await referenciasPae(periodoCheiaEm(ref));

  return (
    <>
      <Cabecalho
        titulo={`Sumário Cantareira — ${dataHoraBr(ref)}`}
        subtitulo={`${editavel ? 'Rascunho' : s.status} · elaborado por ${s.criadoPor ?? '—'} · última alteração ${dataHoraBr(s.atualizadoEm.getTime())}${s.atualizadoPor ? ` (${s.atualizadoPor})` : ''}`}
        trilha={[
          ['Início', '/acesso'],
          [sala.sigla || sala.nome, `/acesso/salas/sala?s=${sala.slug}`],
          ['Boletins', `/acesso/boletins?sala=${sala.id}`],
          ['Sumário Cantareira', '/acesso/sumario_cantareira'],
          [dataHoraBr(ref), null],
        ]}
        acoes={
          <>
            <Link className="btn btn-outline-secondary" href="/acesso/sumario_cantareira">
              <i className="bi bi-arrow-left me-1" /> Histórico
            </Link>
            <Link className="btn btn-outline-secondary" href={`/acesso/boletins?sala=${sala.id}`}>
              <i className="bi bi-journal-text me-1" /> Boletins da sala
            </Link>
            {idTipo > 0 && (
              <Link className="btn btn-outline-secondary" href={`/acesso/boletins/novo?tipo=${idTipo}`}>
                <i className="bi bi-upload me-1" /> Cadastrar PDF como boletim
              </Link>
            )}
            <a className="btn btn-outline-secondary" href="/boletins/cantareira" target="_blank" rel="noopener">
              <i className="bi bi-box-arrow-up-right me-1" /> Publicados no site
            </a>
          </>
        }
      />
      <EditorSumario
        id={id}
        referenciaMs={ref}
        versao={s.atualizadoEm.getTime()}
        dados={s.dados}
        edicoes={s.edicoes}
        editavel={editavel}
        postosAtuais={postosAtuais}
        postosDisponiveis={POSTOS_DISPONIVEIS}
        paeAtual={paeAtual}
      />
    </>
  );
}
