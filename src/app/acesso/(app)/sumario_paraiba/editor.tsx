'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { recolher, type Edicoes } from '@/components/acesso/sumario-documento';
import { ehSecao, SECOES, type Secao } from '@/conteudo/sumario-paraiba';
import type { DadosSumario } from '@/lib/boletins-sala/sumario-paraiba-regras';
import { DocumentoSumario } from './documento';

/**
 * Editor do Sumário Executivo do Rio Paraíba do Sul, como os sumários do
 * Tietê–Pinheiros e do Ribeira: nada é guardado. Ao abrir, cada seção busca
 * os dados da referência nas APIs (rota api/acesso/sumario_paraiba/secao, as
 * quatro ao mesmo tempo, cada caixa no seu tempo); o operador edita na tela,
 * gera o PDF e o cadastra como boletim. As edições ficam só nesta tela: quem
 * sai ou recarrega a página é avisado.
 */

const TODAS = Object.keys(SECOES) as Secao[];
const paraCampo = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 16);

/** Uma seção na referência; null + mensagem quando a rota falha (sessão expirada, sem permissão…). */
async function buscarSecao(secao: Secao, ref: number, sinal: AbortSignal): Promise<{ dado: DadosSumario[Secao] | null; erro?: string }> {
  try {
    const r = await fetch(`/api/acesso/sumario_paraiba/secao?s=${secao}&ref=${ref}`, { cache: 'no-store', signal: sinal });
    const corpo = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
    if (r.ok && corpo) return { dado: corpo };
    return { dado: null, erro: corpo?.erro ?? 'Sessão expirada? Recarregue a página.' };
  } catch (e) {
    if (sinal.aborted) throw e;
    return { dado: null, erro: 'Sem resposta do servidor.' };
  }
}

export function EditorSumario({ referenciaMs }: { referenciaMs: number }) {
  const router = useRouter();
  const caixa = useRef<HTMLDivElement>(null);
  const cancelar = useRef<AbortController | null>(null);
  const [dados, setDados] = useState<DadosSumario>({});
  const [edicoes, setEdicoes] = useState<Edicoes>({});
  // muda a cada dado novo: o documento é montado de novo com as edições recolhidas (o que foi digitado fica)
  const [versao, setVersao] = useState(0);
  const [carregando, setCarregando] = useState<Secao[]>([]);
  const [falhas, setFalhas] = useState<Partial<Record<Secao, string>>>({});
  const [sujo, setSujo] = useState(false);
  const [referencia, setReferencia] = useState(() => paraCampo(referenciaMs));

  async function buscar(secoes: Secao[]) {
    const ctl = (cancelar.current ??= new AbortController());
    setCarregando((c) => [...new Set([...c, ...secoes])]);
    await Promise.all(
      secoes.map(async (s) => {
        let r: Awaited<ReturnType<typeof buscarSecao>>;
        try {
          r = await buscarSecao(s, referenciaMs, ctl.signal);
        } catch {
          return; // página saiu (ou montou de novo): nada a fazer
        }
        if (caixa.current) setEdicoes(recolher(caixa.current));
        if (r.dado) setDados((d) => ({ ...d, [s]: r.dado }));
        setFalhas((f) => {
          const { [s]: _antiga, ...resto } = f;
          return r.erro ? { ...resto, [s]: r.erro } : resto;
        });
        setVersao((v) => v + 1);
        setCarregando((c) => c.filter((x) => x !== s));
      }),
    );
  }

  // ao abrir: todas as seções, ao mesmo tempo
  useEffect(() => {
    void buscar(TODAS);
    return () => {
      cancelar.current?.abort();
      cancelar.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma vez por referência (a página monta de novo ao trocar)
  }, []);

  useEffect(() => {
    if (!sujo) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sujo]);

  const perder = () => !sujo || window.confirm('As edições desta tela não ficam guardadas e vão se perder. Continuar?');

  function trocarReferencia() {
    if (!perder()) return;
    setSujo(false);
    router.push(`/acesso/sumario_paraiba?ref=${encodeURIComponent(referencia)}`);
  }
  function desfazer() {
    if (!window.confirm('Desfazer todas as edições e voltar aos valores das APIs?')) return;
    setEdicoes({});
    setSujo(false);
    setVersao((v) => v + 1);
  }

  /** Colar só o texto (sem a formatação de onde veio). */
  function colar(e: ClipboardEvent<HTMLDivElement>) {
    if (!(e.target as HTMLElement).closest('[contenteditable="true"]')) return;
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  }

  const ocupado = carregando.length > 0;
  const erros = Object.entries(falhas).map(([s, m]) => `${SECOES[s as Secao]}: ${m}`);
  return (
    <div className="sc-area">
      <div className="sc-barra sem-imprimir">
        <label className="sc-barra-ref">
          Referência
          <input type="datetime-local" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
        </label>
        <button
          type="button"
          className="sc-b sc-b--neutro"
          onClick={trocarReferencia}
          disabled={ocupado || referencia === paraCampo(referenciaMs)}
          title="Busca todos os dados de novo na data e hora escolhidas"
        >
          Trocar referência
        </button>
        <button type="button" className="sc-b sc-b--api" onClick={() => void buscar(TODAS)} disabled={ocupado} title="Busca de novo nas APIs todas as seções; o que você editou fica">
          <i className="bi bi-arrow-repeat" /> Atualizar dados da API
        </button>
        <button type="button" className="sc-b sc-b--pdf" onClick={() => window.print()} disabled={ocupado} title="Imprime as folhas em A4: salve como PDF e cadastre como boletim">
          <i className="bi bi-file-earmark-pdf" /> Gerar PDF
        </button>
        <button type="button" className="sc-b sc-b--limpar" onClick={desfazer} disabled={ocupado || (!sujo && !Object.keys(edicoes).length)} title="Volta todos os campos aos valores das APIs">
          Desfazer edições
        </button>
        <span className={`sc-barra-status${erros.length ? ' is-erro' : ''}`} role="status">
          {ocupado
            ? 'Buscando nas APIs…'
            : erros.length
              ? erros.join(' ')
              : sujo
                ? 'As edições ficam só nesta tela: gere o PDF antes de sair.'
                : 'Clique em qualquer campo do documento para editar. Nada é guardado: gere o PDF e cadastre-o como boletim.'}
        </span>
      </div>
      <div ref={caixa} key={versao} onInput={(e) => (e.target as HTMLElement).closest('[data-k]') && setSujo(true)} onPaste={colar}>
        <DocumentoSumario
          referenciaMs={referenciaMs}
          dados={dados}
          edicoes={edicoes}
          editavel
          carregando={carregando}
          acoes={{ aoAtualizar: (s) => ehSecao(s) && void buscar([s]), ocupado }}
        />
      </div>
    </div>
  );
}
