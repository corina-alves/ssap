'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import type { PostoJusante, ReferenciaPae } from '@/conteudo/sumario-cantareira';
import type { DadosSumario } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { observacaoDescargas } from '@/lib/boletins-sala/sumario-cantareira-textos';
import { atualizarAcao, diagramaAcao, referenciaAcao, salvarEdicoesAcao, type Resultado } from './actions';
import { DocumentoSumario } from './documento';

/**
 * Editor do Sumário Executivo do Sistema Cantareira, no jeito dos sumários da
 * Sala (o do Tietê–Pinheiros): barra no topo (Atualizar dados da API, Salvar
 * alterações, Gerar PDF, Desfazer edições) e o documento todo editável. O que
 * o operador mudou é recolhido pelas chaves (data-k) e gravado no sumário; o
 * que veio das APIs fica gravado à parte. Gerar PDF salva antes (se preciso) e
 * imprime só as folhas, em A4.
 */

type Props = {
  id: number;
  referenciaMs: number;
  /** muda a cada gravação: o documento é montado de novo com o que está no banco */
  versao: number;
  dados: DadosSumario;
  edicoes: Record<string, string>;
  editavel: boolean;
  postosAtuais: PostoJusante[];
  postosDisponiveis: PostoJusante[];
  /** referências do PAE configuradas (o formulário de configuração) */
  paeAtual: ReferenciaPae[];
};

const paraCampo = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);

/** O que difere das APIs em cada trecho editável (vazio = volta ao valor das APIs). */
function recolher(raiz: HTMLElement): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-k]')) {
    const k = el.dataset.k!;
    const texto = el.innerText
      .replace(/ /g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (texto && texto !== (el.dataset.auto ?? '').trim()) saida[k] = texto;
  }
  return saida;
}

/**
 * Observação das descargas ao digitar a vazão programada (ou o nome da represa):
 * refaz o texto pronto com o que está na tabela. Se o operador não mexeu na
 * observação, ela acompanha; se mexeu, fica a dele (só o valor de referência muda).
 */
function refazerObsDescargas(raiz: HTMLElement) {
  const obs = raiz.querySelector<HTMLElement>('[data-k="obs:descargas"]');
  if (!obs) return;
  const linhas = [...raiz.querySelectorAll<HTMLElement>('[data-k^="desc:"][data-k$=":prog"]')].map((el) => {
    const k = el.dataset.k!.slice(0, -':prog'.length);
    const nome = raiz.querySelector<HTMLElement>(`[data-k="${k}:nome"]`);
    // nome apagado volta ao das APIs ao salvar: a observação já usa ele
    return { nome: nome?.innerText.trim() || nome?.dataset.auto || '', prog: el.innerText };
  });
  const novo = observacaoDescargas(linhas);
  if (obs.innerText.trim() === (obs.dataset.auto ?? '').trim()) obs.innerText = novo;
  obs.dataset.auto = novo;
}

export function EditorSumario({ id, referenciaMs, versao, dados, edicoes, editavel, postosAtuais, postosDisponiveis, paeAtual }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [sujo, setSujo] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const [referencia, setReferencia] = useState(() => paraCampo(referenciaMs));

  // documento montado de novo (gravou): nada pendente
  useEffect(() => setSujo(false), [versao]);
  useEffect(() => {
    if (!sujo) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sujo]);

  async function rodar(rotulo: string, acao: () => Promise<Resultado>): Promise<boolean> {
    setOcupado(rotulo);
    setAviso(null);
    try {
      const r = await acao();
      setAviso(r.erros.length ? { erro: true, texto: r.erros.join(' ') } : { erro: false, texto: r.mensagem ?? '' });
      return !r.erros.length;
    } catch {
      setAviso({
        erro: true,
        texto: 'Não foi possível concluir agora. Tente de novo em instantes.',
      });
      return false;
    } finally {
      setOcupado(null);
    }
  }

  const salvar = () => rodar('Salvando…', () => salvarEdicoesAcao(id, recolher(caixa.current!)));
  /** Antes de buscar nas APIs ou imprimir: grava o que foi digitado. */
  const salvarSePreciso = async () => !editavel || !sujo || (await salvar());

  async function atualizar(secao: string) {
    if (!(await salvarSePreciso())) return;
    await rodar('Buscando nas APIs…', () => atualizarAcao(id, secao));
  }
  async function trocarReferencia() {
    if (!(await salvarSePreciso())) return;
    await rodar('Buscando nas APIs…', () => referenciaAcao(id, referencia));
  }
  /** Diagrama em outra data e hora ("Ver situação em"): grava o que foi digitado e busca o diagrama nela. */
  async function verDiagrama(campo: string) {
    if (!(await salvarSePreciso())) return;
    await rodar('Buscando nas APIs…', () => diagramaAcao(id, campo));
  }
  async function gerarPdf() {
    if (!(await salvarSePreciso())) return;
    window.print();
  }
  async function desfazer() {
    if (!window.confirm('Desfazer todas as edições deste sumário e voltar aos valores das APIs?')) return;
    await rodar('Desfazendo…', () => salvarEdicoesAcao(id, {}));
  }

  function aoDigitar(e: FormEvent<HTMLDivElement>) {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k;
    if (!k) return;
    setSujo(true);
    if (/^desc:.+:(prog|nome)$/.test(k)) refazerObsDescargas(caixa.current!);
  }

  /** Colar só o texto (sem a formatação de onde veio). */
  function colar(e: ClipboardEvent<HTMLDivElement>) {
    if (!(e.target as HTMLElement).closest('[contenteditable="true"]')) return;
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  }

  return (
    <div className="sc-area">
      <div className="sc-barra sem-imprimir">
        {editavel && (
          <>
            <label className="sc-barra-ref">
              Referência
              <input type="datetime-local" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
            </label>
            <button
              type="button"
              className="sc-b sc-b--neutro"
              onClick={trocarReferencia}
              disabled={!!ocupado || referencia === paraCampo(referenciaMs)}
              title="Troca a referência e busca todos os dados de novo nela"
            >
              Trocar referência
            </button>
            <button
              type="button"
              className="sc-b sc-b--api"
              onClick={() => atualizar('todas')}
              disabled={!!ocupado}
              title="Busca de novo nas APIs todas as seções; o que você editou fica"
            >
              <i className="bi bi-arrow-repeat" /> Atualizar dados da API
            </button>
            <button type="button" className="sc-b sc-b--salvar" onClick={salvar} disabled={!!ocupado}>
              <i className="bi bi-save" /> Salvar alterações
            </button>
          </>
        )}
        <button type="button" className="sc-b sc-b--pdf" onClick={gerarPdf} disabled={!!ocupado}>
          <i className="bi bi-file-earmark-pdf" /> Gerar PDF
        </button>
        {editavel && (
          <button
            type="button"
            className="sc-b sc-b--limpar"
            onClick={desfazer}
            disabled={!!ocupado || !Object.keys(edicoes).length}
            title="Volta todos os campos aos valores das APIs"
          >
            Desfazer edições
          </button>
        )}
        <span className={`sc-barra-status${aviso?.erro ? ' is-erro' : ''}`} role="status">
          {ocupado ?? (aviso?.texto || (sujo ? 'Alterações não salvas.' : editavel ? 'Clique em qualquer campo do documento para editar.' : 'Sumário emitido: só leitura.'))}
        </span>
      </div>
      <div ref={caixa} key={versao} onInput={aoDigitar} onPaste={colar}>
        <DocumentoSumario
          referenciaMs={referenciaMs}
          dados={dados}
          edicoes={edicoes}
          editavel={editavel}
          acoes={{
            aoAtualizar: editavel ? (s) => void atualizar(s) : undefined,
            aoVerDiagrama: editavel ? (c) => void verDiagrama(c) : undefined,
            ocupado: !!ocupado,
          }}
          config={{ id, postosAtuais, postosDisponiveis, paeAtual }}
        />
      </div>
    </div>
  );
}
