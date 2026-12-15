'use client';

import Image from 'next/image';
import { useState } from 'react';
import { MAPAS } from '@/conteudo/monitoramento-hidrologico';

/**
 * Cobertura da rede: um mapa grande por vez, com abas Chuva, Rios e Aquíferos
 * (no lugar dos três cartões pequenos do site antigo). "Ampliar" abre a imagem
 * inteira numa aba nova.
 */
export function MapasCobertura() {
  const [ativo, setAtivo] = useState<string>(MAPAS[0].chave);
  const m = MAPAS.find((x) => x.chave === ativo) ?? MAPAS[0];
  return (
    <div className="mh-mapas">
      <div className="mh-abas" role="tablist" aria-label="Redes de monitoramento">
        {MAPAS.map((x) => (
          <button
            key={x.chave}
            type="button"
            role="tab"
            id={`mh-aba-${x.chave}`}
            aria-selected={x.chave === ativo}
            aria-controls="mh-mapa-painel"
            className={x.chave === ativo ? 'is-ativo' : undefined}
            onClick={() => setAtivo(x.chave)}
          >
            <i className={`bi ${x.icone}`} aria-hidden /> {x.aba}
          </button>
        ))}
      </div>
      <div className="mh-mapa" role="tabpanel" id="mh-mapa-painel" aria-labelledby={`mh-aba-${m.chave}`}>
        <a className="mh-mapa__imagem" href={m.imagem.src} target="_blank" rel="noopener" title="Abrir o mapa inteiro numa aba nova">
          <Image key={m.chave} src={m.imagem.src} alt={m.imagem.alt} width={m.imagem.largura} height={m.imagem.altura} sizes="(max-width: 991px) 100vw, 760px" />
        </a>
        <div className="mh-mapa__texto">
          <h3>{m.titulo}</h3>
          <p>{m.texto}</p>
          <a className="mh-botao" href={m.imagem.src} target="_blank" rel="noopener">
            <i className="bi bi-zoom-in" aria-hidden /> Ampliar mapa
          </a>
        </div>
      </div>
    </div>
  );
}
