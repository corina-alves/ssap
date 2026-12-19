import Image from 'next/image';
import type { ReactNode } from 'react';
import { TextoRico } from '@/components/site/texto-rico';
import { CHUVA_AGORA, COBERTURA_TEXTO, ENTIDADES, EQUIPAMENTOS, ESTUDOS, FLUXO, INDICADORES_MAPA, INFORMACOES, PORTAL, SIBH } from '@/conteudo/monitoramento-hidrologico';
import { MapasCobertura } from './mapas';

/** Cartão de seção no visual do site (sssp-section-card), com âncora para os atalhos do topo. */
function Secao({ id, icone, titulo, subtitulo, children }: { id: string; icone: string; titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <section id={id} className="sssp-section-card mh-secao" aria-labelledby={`${id}-titulo`}>
      <div className="sssp-section-card__head">
        <div className="sssp-section-card__title">
          <span>
            <i className={`bi ${icone}`} aria-hidden />
          </span>
          <div>
            <h2 id={`${id}-titulo`}>{titulo}</h2>
            {subtitulo && <p>{subtitulo}</p>}
          </div>
        </div>
      </div>
      <div className="sssp-section-card__body">{children}</div>
    </section>
  );
}

/** Rede básica: os equipamentos e o que é monitorado. */
export function ComoMonitoramos() {
  return (
    <Secao id="rede" icone="bi-broadcast-pin" titulo="Como monitoramos" subtitulo="Equipamentos utilizados no acompanhamento das condições hidrológicas e meteorológicas.">
      <div className="mh-equipamentos">
        {EQUIPAMENTOS.map((e) => (
          <article key={e.chave} className={`mh-equip mh-equip--${e.chave}`}>
            <div className="mh-equip__foto">
              <Image src={e.foto.src} alt={e.foto.alt} fill sizes="(max-width: 767px) 100vw, 220px" />
            </div>
            <div>
              <h3>
                <i className={`bi ${e.icone}`} aria-hidden /> {e.titulo}
              </h3>
              <p>{e.texto}</p>
              <ul className="mh-checks">
                {e.itens.map((i) => (
                  <li key={i}>
                    <i className="bi bi-check2-circle" aria-hidden /> {i}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
      <div className="mh-centro">
        <a className="mh-botao mh-botao--forte" href={CHUVA_AGORA} target="_blank" rel="noopener">
          <i className="bi bi-cloud-rain-heavy" aria-hidden /> Acessar Chuva Agora
        </a>
      </div>

      <h3 className="mh-subtitulo">Principais informações monitoradas</h3>
      <div className="mh-informacoes">
        {INFORMACOES.map((i) => (
          <div key={i.titulo} className="mh-info">
            <i className={`bi ${i.icone}`} aria-hidden />
            <div>
              <strong>{i.titulo}</strong>
              <span>{i.texto}</span>
            </div>
          </div>
        ))}
      </div>
    </Secao>
  );
}

export function Cobertura() {
  return (
    <Secao id="cobertura" icone="bi-map" titulo="Cobertura da Rede Hidrológica Estadual" subtitulo={COBERTURA_TEXTO}>
      <MapasCobertura />
      <div className="mh-indicadores">
        {INDICADORES_MAPA.map((i) => (
          <div key={i.titulo} className="mh-indicador">
            <i className={`bi ${i.icone}`} aria-hidden />
            <strong>{i.titulo}</strong>
            <span>{i.texto}</span>
          </div>
        ))}
      </div>
    </Secao>
  );
}

/** Fluxo de monitoramento: as etapas e o SIBH. */
export function DoDadoADecisao() {
  return (
    <Secao id="fluxo" icone="bi-diagram-2" titulo="Fluxo de Monitoramento" subtitulo="Etapas para transformar dados brutos em informação para tomada de decisão.">
      <ol className="mh-etapas">
        {FLUXO.map((f, i) => (
          <li key={f.titulo}>
            <span className="mh-etapas__num">{i + 1}</span>
            <h3>{f.titulo}</h3>
            <p>
              <TextoRico texto={f.texto} />
            </p>
          </li>
        ))}
      </ol>
      <div className="mh-sibh">
        <a className="mh-sibh__imagem" href={SIBH.link} target="_blank" rel="noopener">
          <Image src={SIBH.imagem.src} alt={SIBH.imagem.alt} width={SIBH.imagem.largura} height={SIBH.imagem.altura} sizes="(max-width: 991px) 100vw, 480px" />
        </a>
        <div>
          <h3>{SIBH.titulo}</h3>
          <ul className="mh-checks">
            {SIBH.itens.map((i) => (
              <li key={i}>
                <i className="bi bi-check2-circle" aria-hidden /> {i}
              </li>
            ))}
          </ul>
          <a className="mh-botao mh-botao--forte" href={SIBH.link} target="_blank" rel="noopener">
            <i className="bi bi-box-arrow-up-right" aria-hidden /> Acessar o SIBH
          </a>
        </div>
      </div>
    </Secao>
  );
}

/** Portal da Hidrologia (séries históricas) e Estudos e Publicações. */
export function DadosEPublicacoes() {
  return (
    <Secao id="dados" icone="bi-clock-history" titulo="Dados e publicações" subtitulo="Séries históricas da Rede Hidrológica Básica e estudos da SP Águas.">
      <div className="mh-portal">
        <div>
          <h3>
            <i className="bi bi-clock-history" aria-hidden /> Portal da Hidrologia — Séries Históricas
          </h3>
          <p>{PORTAL.texto}</p>
          <div className="mh-portal__recursos">
            {PORTAL.recursos.map((r) => (
              <span key={r.titulo}>
                <strong>{r.titulo}</strong> {r.texto}
              </span>
            ))}
          </div>
        </div>
        <div className="mh-portal__links">
          {PORTAL.links.map((l) => (
            <a key={l.rotulo} className="mh-botao mh-botao--forte" href={l.href} target="_blank" rel="noopener">
              <i className={`bi ${l.icone}`} aria-hidden /> {l.rotulo}
            </a>
          ))}
        </div>
      </div>

      <h3 id="publicacoes" className="mh-subtitulo">
        Estudos e Publicações
      </h3>
      <div className="mh-estudos">
        {ESTUDOS.map((e) => (
          <a key={e.href} className="mh-estudo" href={e.href} target="_blank" rel="noopener">
            <span className="mh-estudo__local">{e.local}</span>
            <strong>{e.titulo}</strong>
            {e.data && <span className="mh-estudo__data">{e.data}</span>}
            {e.texto.length > 1 ? (
              <ul>
                {e.texto.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : (
              <p>{e.texto[0]}</p>
            )}
            <span className="mh-estudo__baixar">
              <i className="bi bi-download" aria-hidden /> Baixar
            </span>
          </a>
        ))}
      </div>
    </Secao>
  );
}

export function Entidades() {
  return (
    <Secao id="entidades" icone="bi-diagram-3" titulo="Entidades Associadas" subtitulo="Instituições parceiras no monitoramento hidrológico, meteorológico e de recursos hídricos.">
      <div className="mh-entidades">
        {ENTIDADES.map((e) => (
          <a key={e.sigla} className="mh-entidade" href={e.href} target="_blank" rel="noopener">
            {e.sigla}
          </a>
        ))}
      </div>
    </Secao>
  );
}
