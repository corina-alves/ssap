import Image from 'next/image';
import Link from 'next/link';
import { TextoRico } from '@/components/site/texto-rico';
import { HOMENAGEADOS, type Homenageado } from '@/conteudo/homenagem-rede-hidrologica';

function Cartao({ h }: { h: Homenageado }) {
  return (
    <article className="hr-pessoa">
      {h.foto ? (
        <div className="hr-foto" style={h.foto.posicao ? { ['--hr-posicao' as string]: h.foto.posicao } : undefined}>
          <Image src={h.foto.src} alt={h.foto.alt} fill sizes="(max-width: 575px) 100vw, 200px" />
        </div>
      ) : (
        // enquanto a foto não chega: as iniciais no mesmo lugar
        <div className="hr-foto hr-foto--iniciais" aria-hidden>
          <span>{h.iniciais ?? h.nome.slice(0, 1)}</span>
        </div>
      )}
      <div className="hr-texto">
        {h.memoria && (
          <p className="hr-memoria">
            <i className="bi bi-flower1" aria-hidden /> {h.memoria}
          </p>
        )}
        <h3>{h.nome}</h3>
        {h.lema && <p className="hr-lema">{h.lema}</p>}
        <p className="hr-atuacao">{h.atuacao}</p>
        {h.texto.map((t, i) => (
          <p key={i}>
            <TextoRico texto={t} />
          </p>
        ))}
        {h.link && (
          <Link href={h.link.href} className="hr-link">
            {h.link.rotulo} <i className="bi bi-arrow-right" aria-hidden />
          </Link>
        )}
      </div>
    </article>
  );
}

/** Cartão de homenagem no visual dos cartões da página (sssp-section-card). */
function Bloco({ lista, titulo, subtitulo }: { lista: Homenageado[]; titulo: string; subtitulo: string }) {
  if (!lista.length) return null;
  return (
    <section className="sssp-section-card hr-homenagem" aria-label={titulo}>
      <div className="sssp-section-card__head">
        <div className="sssp-section-card__title">
          <span>
            <i className="bi bi-award" aria-hidden />
          </span>
          <div>
            <h2>{titulo}</h2>
            <p>{subtitulo}</p>
          </div>
        </div>
      </div>
      <div className="sssp-section-card__body">
        <div className="hr-pessoas">
          {lista.map((h) => (
            <Cartao key={h.nome} h={h} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** No fim da página. */
export function HomenagemFim() {
  return <Bloco lista={HOMENAGEADOS.filter((h) => h.lugar === 'fim')} titulo="Em memória" subtitulo="A quem ajudou a construir o monitoramento hidrológico do Estado." />;
}
