'use client';

import { useMemo, useState } from 'react';
import { montarZap, ORDEM, SITUACOES, type PartesZap, type Situacao } from '@/lib/hidrologia/mensagem-zap';

/**
 * Caixa da mensagem de WhatsApp da Defesa Civil, com "Copiar" e "Abrir no WhatsApp".
 * Com `partes`, mostra botões por situação (como os selos da UGRHI) que escolhem
 * quais pontos entram na mensagem; `padrao` são as situações já marcadas.
 * Com `texto`, a mensagem é fixa (consulta por município).
 * O `id` fica na caixa: o "Enviar mapa + mensagem" do mapa lê o texto por ele.
 */
export function MensagemZap({ id, partes, padrao = [], texto }: { id: string; partes?: PartesZap; padrao?: readonly Situacao[]; texto?: string }) {
  const [escolhidas, setEscolhidas] = useState<ReadonlySet<Situacao>>(() => new Set(padrao));
  // texto corrigido à mão na caixa; null = a mensagem gerada pelos filtros
  const [editado, setEditado] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const gerado = useMemo(() => (partes ? montarZap(partes, escolhidas) : (texto ?? '')), [partes, escolhidas, texto]);
  const valor = editado ?? gerado;

  function alternar(k: Situacao) {
    setEscolhidas((atuais) => {
      const novas = new Set(atuais);
      if (novas.has(k)) novas.delete(k);
      else novas.add(k);
      return novas;
    });
    setEditado(null); // o filtro refaz a mensagem
  }

  async function copiar() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(valor);
      } else {
        const caixa = document.getElementById(id) as HTMLTextAreaElement | null;
        caixa?.select();
        document.execCommand('copy');
      }
      setAviso('Copiado!');
    } catch {
      setAviso('Não foi possível copiar. Selecione o texto e use Ctrl+C.');
    }
    setTimeout(() => setAviso(''), 2500);
  }

  const linhas = valor.split('\n').length;
  const situacoes = partes ? ORDEM.filter((k) => partes.contagem[k]) : [];

  return (
    <>
      {situacoes.length > 0 && (
        <div className="dc-filtro-zap" role="group" aria-label="Situações que entram na mensagem">
          <span className="dc-filtro-zap__rotulo">Na mensagem:</span>
          {situacoes.map((k) => {
            const ligado = escolhidas.has(k);
            return (
              <button
                key={k}
                type="button"
                className={`dc-selo dc-selo--${k} dc-filtro-zap__botao${ligado ? '' : ' is-off'}`}
                aria-pressed={ligado}
                title={ligado ? 'Clique para tirar estes pontos da mensagem' : 'Clique para pôr estes pontos na mensagem'}
                onClick={() => alternar(k)}
              >
                <i className={`bi ${ligado ? 'bi-check-lg' : 'bi-plus-lg'}`} aria-hidden /> {partes!.contagem[k]} {SITUACOES[k].toLocaleLowerCase('pt-BR')}
              </button>
            );
          })}
          {editado !== null && <span className="dc-filtro-zap__nota">Trocar o filtro refaz a mensagem e desfaz as edições na caixa.</span>}
        </div>
      )}
      <textarea
        className="form-control dc-texto dc-zap"
        id={id}
        rows={Math.min(24, Math.max(10, linhas))}
        value={valor}
        onChange={(e) => setEditado(e.target.value)}
      />
      <div className="mt-2">
        <button type="button" className="btn btn-sm btn-success" onClick={copiar}>
          <i className="bi bi-clipboard" /> Copiar mensagem
        </button>{' '}
        <button type="button" className="btn btn-sm btn-outline-success" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(valor)}`, '_blank', 'noopener')}>
          <i className="bi bi-whatsapp" /> Abrir no WhatsApp
        </button>
        <span className="small text-success ms-2" role="status">
          {aviso}
        </span>
      </div>
    </>
  );
}
