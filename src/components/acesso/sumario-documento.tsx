'use client';

import { createContext, createElement, useContext } from 'react';

/**
 * Peças dos documentos editáveis dos sumários executivos feitos na área
 * restrita (o do Sistema Cantareira e o do Rio Paraíba do Sul), no visual dos
 * sumários da Sala (classes sc-*, styles/acesso/sumario-cantareira.css). Tudo
 * no documento é editável, mesmo o que vem das APIs: cada trecho tem uma chave
 * (data-k) e o valor das APIs (data-auto); o editor recolhe (recolher) o que o
 * operador mudou.
 */

export type Edicoes = Record<string, string>;
export const Edicao = createContext<{ edicoes: Edicoes; editavel: boolean }>({
  edicoes: {},
  editavel: false,
});

type Tag = 'td' | 'span' | 'div' | 'p' | 'li' | 'h1' | 'h2';

/**
 * Trecho editável: mostra a edição do operador (se houver) ou o valor das APIs.
 * Célula vazia no rascunho mostra a `dica` (só na tela).
 */
export function Ed({ k, auto = '', tag = 'span', className, dica, titulo }: { k: string; auto?: string; tag?: Tag; className?: string; dica?: string; titulo?: string }) {
  const { edicoes, editavel } = useContext(Edicao);
  const editado = Object.hasOwn(edicoes, k);
  return createElement(
    tag,
    {
      'data-k': k,
      'data-auto': auto,
      'data-dica': editavel ? dica : undefined,
      contentEditable: editavel || undefined,
      suppressContentEditableWarning: true,
      className: [className, editado && 'is-editado'].filter(Boolean).join(' ') || undefined,
      title: editado ? `Editado (valor das APIs: ${auto || 'vazio'}). Apague o texto para voltar a ele.` : titulo,
    },
    editado ? edicoes[k] : auto,
  );
}

/** O que difere das APIs em cada trecho editável (vazio = volta ao valor das APIs). */
export function recolher(raiz: HTMLElement): Record<string, string> {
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

// ---------------------------------------------------------------- formato

const HORA = 3_600_000;
const nf = (n: number, casas: number) =>
  n.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
export const fmt = (n: number | null | undefined, casas = 2, sufixo = '') => (n == null ? '—' : `${nf(n, casas)}${sufixo}`);
export const fmtSinal = (n: number | null | undefined, casas = 2, sufixo = '') => (n == null ? '—' : `${n > 0 ? '+' : ''}${nf(n, casas)}${sufixo}`);
export const dataHoraBr = (ms: number) => {
  const c = new Date(ms - 3 * HORA).toISOString();
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)} ${c.slice(11, 16)}`;
};
export const quando = (iso: string | null | undefined) => (iso ? dataHoraBr(Date.parse(iso)) : '—');
export const diaBr = (d: string) => d.split('-').reverse().join('/');

export const TENDENCIA = {
  subida: '↑ Subida',
  queda: '↓ Queda',
  estavel: '→ Estável',
} as const;
export const SITUACAO: Record<string, string> = {
  NORMAL: 'Normal',
  ATENÇÃO: 'Atenção',
  ALERTA: 'Alerta',
  EMERGÊNCIA: 'Emergência',
  EXTRAVASAMENTO: 'Extravasamento',
};

/** Classe da célula de classificação pelo texto (o do operador, se ele mudou). */
export const classeSituacao = (texto: string) => {
  const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return ['extravasamento', 'emergencia', 'alerta', 'atencao', 'normal'].find((s) => t.includes(s)) ?? 'sem';
};

// ---------------------------------------------------------------- peças

export type Acoes = { aoAtualizar?: (secao: string) => void; aoVerDiagrama?: (campo: string) => void; ocupado: boolean };

/** Título de seção (editável) com o botão de atualizar a seção, só na tela. */
export function TituloSecao({ k, texto, secao, acoes, leve }: { k: string; texto: string; secao?: string; acoes: Acoes; leve?: string }) {
  return (
    <div className="sc-sec-linha">
      <h2 className="sc-sec">
        <Ed k={k} auto={texto} />
        {leve && (
          <>
            {' '}
            <Ed k={`${k}.leve`} auto={leve} className="sc-sec-leve" />
          </>
        )}
      </h2>
      {secao && acoes.aoAtualizar && (
        <button
          type="button"
          className="sc-btn-secao sem-imprimir"
          onClick={() => acoes.aoAtualizar!(secao)}
          disabled={acoes.ocupado}
          title="Busca de novo nas APIs só esta seção; o que você editou fica"
        >
          <i className="bi bi-arrow-repeat" /> Atualizar dados da API
        </button>
      )}
    </div>
  );
}

/** O texto que vale num trecho (o do operador ou o das APIs), sem edição: as cópias do cabeçalho nas outras folhas. */
export function Repete({ k, auto, tag = 'span', className }: { k: string; auto: string; tag?: Tag; className?: string }) {
  const { edicoes } = useContext(Edicao);
  return createElement(tag, { className }, Object.hasOwn(edicoes, k) ? edicoes[k] : auto);
}

/**
 * Cabeçalho do sumário (título, subtítulo, situação geral com a referência e o
 * logo), em todas as folhas. Edita-se o da primeira; as outras repetem o texto
 * dele (aparecem atualizadas ao salvar).
 */
export function Cabecalho({ referenciaMs, copia, subtitulo = 'OPERAÇÃO DE CONTROLE DE CHEIAS' }: { referenciaMs: number; copia?: boolean; subtitulo?: string }) {
  const T = copia ? Repete : Ed;
  return (
    <header className="sc-header">
      <div>
        <T k="cab.titulo" tag="h1" auto="SUMÁRIO EXECUTIVO" />
        <T k="cab.sub" tag="div" className="sc-subtitulo" auto={subtitulo} />
        <div className="sc-situacao-geral">
          SITUAÇÃO GERAL | <T k="cab.data" auto={`${dataHoraBr(referenciaMs).replace(' ', ' – ')} horas`} className="sc-data" />
        </div>
      </div>
      <div className="sc-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/legado/logo/spaguas.png" alt="SP ÁGUAS" />
      </div>
    </header>
  );
}

/** Observação livre do operador, logo abaixo da tabela (vazia não sai no PDF); `auto`: o texto padrão, quando a seção tem um. */
export const Observacao = ({ k, auto }: { k: string; auto?: string }) => <Ed k={k} auto={auto} tag="div" className="sc-obs" dica="Clique para escrever uma observação (opcional)" />;

/** Aviso de seção indisponível ou parcial (fica no documento: indisponibilidade também é informação). */
export function Aviso({ k, mensagem, coletada }: { k: string; mensagem?: string; coletada: boolean }) {
  if (coletada && !mensagem) return null;
  return <Ed k={k} tag="p" className="sc-aviso" auto={coletada ? mensagem : 'Seção ainda não coletada: use Atualizar dados da API.'} />;
}
