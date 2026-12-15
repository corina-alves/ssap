import Image from 'next/image';
import Link from 'next/link';
import { HOMENAGEADOS } from '@/conteudo/homenagem-rede-hidrologica';

/** Atalhos para as seções da página. */
const ATALHOS = [
  { href: '#rede', icone: 'bi-broadcast-pin', rotulo: 'Rede' },
  { href: '#cobertura', icone: 'bi-map', rotulo: 'Mapas' },
  { href: '#fluxo', icone: 'bi-diagram-2', rotulo: 'Fluxo' },
  { href: '#dados', icone: 'bi-clock-history', rotulo: 'Séries históricas' },
  { href: '#publicacoes', icone: 'bi-journal-text', rotulo: 'Publicações' },
];

/**
 * Abertura da página (o mesmo texto do site antigo) com, à direita, o cartão
 * da homenagem a quem colaborou com a Rede Hidrológica Básica (o primeiro
 * homenageado do início da página: Gré de Araújo Lobo).
 */
export function TopoMonitoramento() {
  const h = HOMENAGEADOS.find((x) => x.lugar === 'inicio');
  return (
    <section className="sssp-page-hero mh-hero">
      <div className="container">
        <div className="mh-hero__grade">
          <div>
            <div className="sssp-breadcrumb">
              <Link href="/">Início</Link>
              <i className="bi bi-chevron-right" />
              <span>Monitoramento Hidrológico</span>
            </div>
            <span className="sssp-page-kicker">
              <i className="bi bi-broadcast-pin" />
              Rede Hidrológica
            </span>
            <h1>Monitoramento Hidrológico</h1>
            <p>
              A Rede Hidrológica Básica do Estado de São Paulo, iniciada na década de 1880 e operada pela SP Águas desde 1951, é a maior fonte de dados hidrológicos básicos
              quantitativos do Estado — mede chuvas, vazões e níveis de rios e de águas subterrâneas. Seu objetivo é monitorar a ocorrência e a disponibilidade de água em todo o
              Estado de São Paulo. Contato: <a href="mailto:hidrologia@spaguas.sp.gov.br">hidrologia@spaguas.sp.gov.br</a>
            </p>
            <nav className="mh-atalhos" aria-label="Nesta página">
              {ATALHOS.map((a) => (
                <a key={a.href} href={a.href}>
                  <i className={`bi ${a.icone}`} aria-hidden /> {a.rotulo}
                </a>
              ))}
            </nav>
          </div>
          {h && (
            <aside className="mh-hero__cartao" aria-label={`Homenagem a ${h.nome}`}>
              <span className="mh-hero__selo">
                <i className="bi bi-award" aria-hidden /> Homenagem
              </span>
              <div className="mh-hero__pessoa">
                {h.foto ? (
                  <div className="mh-hero__foto" style={h.foto.posicao ? { ['--hr-posicao' as string]: h.foto.posicao } : undefined}>
                    <Image src={h.foto.src} alt={h.foto.alt} fill sizes="72px" priority />
                  </div>
                ) : (
                  <div className="mh-hero__foto mh-hero__foto--iniciais" aria-hidden>
                    {h.iniciais ?? h.nome.slice(0, 1)}
                  </div>
                )}
                <div>
                  <strong>{h.nome}</strong>
                  {h.lema && <span>{h.lema}</span>}
                </div>
              </div>
              <p>Uma trajetória de dedicação à ciência, à engenharia e ao monitoramento dos recursos hídricos do Estado de São Paulo.</p>
              <div className="mh-hero__botoes">
                {h.link && (
                  <Link href={h.link.href} className="mh-hero__botao">
                    Conheça a homenagem <i className="bi bi-arrow-right" aria-hidden />
                  </Link>
                )}
                {h.marcos?.length && h.link ? (
                  <a href={`${h.link.href}#linha-do-tempo`} className="mh-hero__botao mh-hero__botao--claro">
                    <i className="bi bi-clock-history" aria-hidden /> Linha do tempo
                  </a>
                ) : null}
              </div>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
