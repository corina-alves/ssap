import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import '@/styles/legado/pagina-homenagem.css';
import '@/styles/homenagem-rede-hidrologica.css';
import { LinhaDoTempo } from '@/components/site/linha-do-tempo';
import { TextoRico } from '@/components/site/texto-rico';
import { HOMENAGEADOS } from '@/conteudo/homenagem-rede-hidrologica';

const NOME = 'Gré de Araújo Lobo';

export const metadata: Metadata = {
  title: `Homenagem a ${NOME}`,
  description: 'Uma trajetória de dedicação à ciência, à engenharia e ao monitoramento dos recursos hídricos do Estado de São Paulo.',
};

/**
 * Homenagem a Gré de Araújo Lobo (texto enviado pela Sala em 15/12/2026), no
 * visual da homenagem a Alfredo Pisani (pagina-homenagem.css): abertura, a
 * trajetória, a linha do tempo, as seções do texto e, no fim, o reconhecimento.
 * O resumo dele fica na página de Monitoramento Hidrológico.
 */
export default function Pagina() {
  const h = HOMENAGEADOS.find((x) => x.nome === NOME);
  if (!h) notFound();
  const secoes = h.secoes ?? [];
  // a última seção (reconhecimento) vai para a faixa final; o parágrafo em negrito, para a citação
  const final = secoes.at(-1);
  const meio = secoes.slice(0, -1);
  const paragrafosFinais = (final?.blocos ?? []).filter((b): b is string => typeof b === 'string');
  const citacao = paragrafosFinais.filter((p) => p.startsWith('**'));
  const reconhecimento = paragrafosFinais.filter((p) => !p.startsWith('**'));
  const [chamada, ...introducao] = h.texto;

  return (
    <>
      <section className="hm-hero hm-hero--rede" style={h.foto ? { ['--hm-foto' as string]: `url('${h.foto.src}')` } : undefined}>
        <div className="container">
          <div className="sssp-breadcrumb">
            <Link href="/">Início</Link>
            <i className="bi bi-chevron-right" />
            <Link href="/monitoramento_hidrologico">Monitoramento Hidrológico</Link>
            <i className="bi bi-chevron-right" />
            <span>Homenagem a {h.nome}</span>
          </div>
          <div className="hm-hero__texto">
            <span className="hm-hero__kicker">Homenagem</span>
            <h1>{h.nome}</h1>
            {h.lema && <p className="hm-hero__lema">{h.lema}</p>}
            {chamada && (
              <p>
                <TextoRico texto={chamada} />
              </p>
            )}
            <p className="hm-hero__nota">
              <i className="bi bi-water" /> Rede Hidrológica Básica do Estado de São Paulo
            </p>
          </div>
        </div>
      </section>

      <main className="sssp-main hm-main">
        <div className="container">
          <div className={h.foto ? 'hm-duas' : undefined}>
            <section className="hm-texto">
              <h2 className="hm-titulo">Sua trajetória</h2>
              <p className="hm-sub">{h.atuacao}</p>
              {introducao.map((t) => (
                <p key={t}>
                  <TextoRico texto={t} />
                </p>
              ))}
            </section>
            {h.foto && (
              <figure className="hm-foto">
                <div className="hm-foto__imagem" style={h.foto.posicao ? { ['--hr-posicao' as string]: h.foto.posicao } : undefined}>
                  <Image src={h.foto.src} alt={h.foto.alt} fill sizes="(max-width: 991px) 90vw, 560px" priority />
                </div>
              </figure>
            )}
          </div>

          {h.marcos?.length ? (
            <section id="linha-do-tempo" className="hm-secao">
              <h2 className="hm-titulo">Linha do tempo</h2>
              <p className="hm-sub">Marcos da sua trajetória na hidrologia paulista</p>
              <LinhaDoTempo marcos={h.marcos} rotulo={`Linha do tempo de ${h.nome}`} />
            </section>
          ) : null}

          {meio.map((s) => (
            <section key={s.titulo} className="hm-secao hm-texto">
              <h2 className="hm-titulo">{s.titulo}</h2>
              {s.blocos.map((b, i) =>
                typeof b === 'string' ? (
                  <p key={i}>
                    <TextoRico texto={b} />
                  </p>
                ) : (
                  <ul key={i} className="hr-lista">
                    {b.map((item) => (
                      <li key={item}>
                        <TextoRico texto={item} />
                      </li>
                    ))}
                  </ul>
                ),
              )}
            </section>
          ))}

          <p className="hm-secao">
            <Link href="/monitoramento_hidrologico" className="hr-link">
              <i className="bi bi-arrow-left" aria-hidden /> Voltar para Monitoramento Hidrológico
            </Link>
          </p>
        </div>
      </main>

      {final && (
        <section className="hm-final">
          <div className="container hm-final__grade">
            <i className="bi bi-droplet-fill hm-final__gota" />
            <div>
              <h2>{final.titulo}</h2>
              {reconhecimento.map((t) => (
                <p key={t}>
                  <TextoRico texto={t} />
                </p>
              ))}
            </div>
            {citacao.length > 0 && (
              <blockquote className="hm-final__frase">
                <i className="bi bi-quote" />
                {citacao.map((t) => (
                  <p key={t}>{t.replace(/\*\*/g, '')}</p>
                ))}
                <footer>Sala de Situação Alfredo Pisani — SP Águas</footer>
              </blockquote>
            )}
          </div>
        </section>
      )}
    </>
  );
}
