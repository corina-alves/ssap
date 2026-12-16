'use client';

import { createContext, createElement, useContext } from 'react';
import {
  emControleDeCheias,
  ESQUEMA_IMAGEM,
  localDoPosto,
  estadoDoSistema,
  linhasPae as linhasPaeDe,
  NIVEL_MAXIMO_NORMAL,
  RES_614,
  RESERVATORIOS,
  ROTULO_OPERACAO,
  situacaoOperacao,
  type PostoJusante,
  type ReferenciaPae,
} from '@/conteudo/sumario-cantareira';
import type { AreaChuva, DadosSumario, LinhaDescarga, LinhaPosto, ValorDia } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { observacaoDescargas, statusDescarga, textosDiagnostico } from '@/lib/boletins-sala/sumario-cantareira-textos';
import { ConfigurarPae, ConfigurarPostos } from './componentes';
import { DiagramaSumario } from './diagrama';

/**
 * O documento do Sumário Executivo do Sistema Cantareira: as seções, tabelas e
 * notas do modelo ("Boletim Diário Cantareira — Descargas"), no visual dos
 * sumários executivos da Sala (o do Tietê–Pinheiros). Tudo é editável, mesmo o
 * que vem das APIs: cada célula ou texto tem uma chave (data-k) e o valor das
 * APIs (data-auto); o editor (editor.tsx) recolhe o que o operador mudou. Os
 * botões, as marcas de etapa e a configuração dos postos não vão para o PDF.
 */

type Edicoes = Record<string, string>;
const Edicao = createContext<{ edicoes: Edicoes; editavel: boolean }>({
  edicoes: {},
  editavel: false,
});

type Tag = 'td' | 'span' | 'div' | 'p' | 'li' | 'h1' | 'h2';

/**
 * Trecho editável: mostra a edição do operador (se houver) ou o valor das APIs.
 * Célula vazia no rascunho mostra a `dica` (só na tela).
 */
function Ed({ k, auto = '', tag = 'span', className, dica, titulo }: { k: string; auto?: string; tag?: Tag; className?: string; dica?: string; titulo?: string }) {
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

// ---------------------------------------------------------------- formato

const HORA = 3_600_000;
const nf = (n: number, casas: number) =>
  n.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
const fmt = (n: number | null | undefined, casas = 2, sufixo = '') => (n == null ? '—' : `${nf(n, casas)}${sufixo}`);
const fmtSinal = (n: number | null | undefined, casas = 2, sufixo = '') => (n == null ? '—' : `${n > 0 ? '+' : ''}${nf(n, casas)}${sufixo}`);
const dataHoraBr = (ms: number) => {
  const c = new Date(ms - 3 * HORA).toISOString();
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)} ${c.slice(11, 16)}`;
};
const quando = (iso: string | null | undefined) => (iso ? dataHoraBr(Date.parse(iso)) : '—');
const diaBr = (d: string) => d.split('-').reverse().join('/');

const TENDENCIA = {
  subida: '↑ Subida',
  queda: '↓ Queda',
  estavel: '→ Estável',
} as const;
const SITUACAO: Record<string, string> = {
  NORMAL: 'Normal',
  ATENÇÃO: 'Atenção',
  ALERTA: 'Alerta',
  EMERGÊNCIA: 'Emergência',
  EXTRAVASAMENTO: 'Extravasamento',
};

/** Classe da célula de classificação pelo texto (o do operador, se ele mudou). */
const classeSituacao = (texto: string) => {
  const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return ['extravasamento', 'emergencia', 'alerta', 'atencao', 'normal'].find((s) => t.includes(s)) ?? 'sem';
};

const classificacao = (p: LinhaPosto) => (p.nivel === null ? 'Sem dado' : p.situacao ? SITUACAO[p.situacao]! : 'Sem cota de referência');

/** Ordem da tabela de postos (pedido de 15/12/2026): extravasamento, emergência, alerta, atenção e normal; depois sem cota e sem dado. */
const ORDEM_CLASSE = ['EXTRAVASAMENTO', 'EMERGÊNCIA', 'ALERTA', 'ATENÇÃO', 'NORMAL'];
const pesoClasse = (p: LinhaPosto) => (p.situacao ? ORDEM_CLASSE.indexOf(p.situacao) : p.nivel === null ? ORDEM_CLASSE.length + 1 : ORDEM_CLASSE.length);

/** Pedaço de chave sem acento nem barra ("Jaguari/Jacareí" → "jaguari-jacarei"). */
const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const seta = (n: number) => (n > 0 ? '▲' : n < 0 ? '▼' : '▬');

/** Local do SSD de Atibainha (defluência com o Túnel 5, marcada com asterisco). */
const ATIBAINHA = 12;

/** Primeiro número de um texto em pt-BR ("76,0% (acima)" → 76); null sem número. */
const numeroDe = (t: string) => {
  const m = t.match(/-?\d+(?:,\d+)?/);
  return m ? Number(m[0].replace(',', '.')) : null;
};

/** "Jaguari/Jacareí 0,0 mm, … (8 de 11 com leitura; sem leitura: Camanducaia, …)" */
function pontosRadarTexto(a: AreaChuva): string {
  const ps = a.pontosRadar ?? [];
  const nome = (n: string) => n.replace(/^Bacia (do |da )?/, '');
  const com = ps.filter((p) => p.mm !== null);
  const sem = ps.filter((p) => p.mm === null);
  return `${com.map((p) => `${nome(p.nome)} ${fmt(p.mm, 1, ' mm')}`).join(', ') || 'nenhum com leitura'} (${com.length} de ${ps.length} com leitura${sem.length ? `; sem leitura: ${sem.map((p) => nome(p.nome)).join(', ')}` : ''})`;
}

// ---------------------------------------------------------------- peças

type Acoes = { aoAtualizar?: (secao: string) => void; aoVerDiagrama?: (campo: string) => void; ocupado: boolean };

/** Título de seção (editável) com o botão de atualizar a seção, só na tela. */
function TituloSecao({ k, texto, secao, acoes, leve }: { k: string; texto: string; secao?: string; acoes: Acoes; leve?: string }) {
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
function Repete({ k, auto, tag = 'span', className }: { k: string; auto: string; tag?: Tag; className?: string }) {
  const { edicoes } = useContext(Edicao);
  return createElement(tag, { className }, Object.hasOwn(edicoes, k) ? edicoes[k] : auto);
}

/**
 * Cabeçalho do sumário (título, operação, situação geral com a referência e o
 * logo), em todas as folhas. Edita-se o da primeira; as outras repetem o texto
 * dele (aparecem atualizadas ao salvar).
 */
function Cabecalho({ referenciaMs, copia }: { referenciaMs: number; copia?: boolean }) {
  const T = copia ? Repete : Ed;
  return (
    <header className="sc-header">
      <div>
        <T k="cab.titulo" tag="h1" auto="SUMÁRIO EXECUTIVO" />
        <T k="cab.sub" tag="div" className="sc-subtitulo" auto="OPERAÇÃO DE CONTROLE DE CHEIAS" />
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

/** Observação livre do operador, logo abaixo da tabela (vazia não sai no PDF); `auto`: o texto pronto, quando a seção tem um. */
const Observacao = ({ k, auto }: { k: string; auto?: string }) => <Ed k={k} auto={auto} tag="div" className="sc-obs" dica="Clique para escrever uma observação (opcional)" />;

/** Aviso de seção indisponível ou parcial (fica no documento: indisponibilidade também é informação). */
function Aviso({ k, mensagem, coletada }: { k: string; mensagem?: string; coletada: boolean }) {
  if (coletada && !mensagem) return null;
  return <Ed k={k} tag="p" className="sc-aviso" auto={coletada ? mensagem : 'Seção ainda não coletada: use Atualizar dados da API.'} />;
}

// ---------------------------------------------------------------- documento

type Props = {
  referenciaMs: number;
  dados: DadosSumario;
  edicoes: Edicoes;
  editavel: boolean;
  acoes: Acoes;
  config?: {
    id: number;
    postosAtuais: PostoJusante[];
    postosDisponiveis: PostoJusante[];
    paeAtual: ReferenciaPae[];
  };
};

export function DocumentoSumario({ referenciaMs, dados, edicoes, editavel, acoes, config }: Props) {
  const { hidromet, reservatorios, postos, descargas, diagrama, pae } = dados;
  // descargas: as represas da coleta (ou as do modelo, ainda sem dado)
  const linhasDescarga: LinhaDescarga[] = descargas?.linhas.length
    ? descargas.linhas
    : RESERVATORIOS.map((r) => ({
        nome: r.nome,
        space: r.space,
        atual: null,
        variacao: null,
      }));
  const dataDescarga = descargas?.linhas
    .map((l) => l.atual?.data)
    .filter(Boolean)
    .sort()
    .at(-1);
  const diag = textosDiagnostico(dados, referenciaMs);
  // observação das descargas: o texto da Sala com as vazões digitadas em "Vazão programada" (o editor refaz ao digitar)
  const obsDescargas = observacaoDescargas(
    linhasDescarga.map((l) => {
      const k = `desc:${slug(l.nome)}`;
      return { nome: edicoes[`${k}:nome`] ?? l.nome, prog: edicoes[`${k}:prog`] ?? '' };
    }),
  );
  // situação de operação para controle de cheias (Res. ANA/DAEE 614/2010) com os valores que valem na tabela
  // (os do operador, se ele mudou a cota atual ou a cota-alvo); fora de outubro a junho a resolução não se aplica
  const noPeriodo = emControleDeCheias(Number(new Date(referenciaMs - 3 * HORA).toISOString().slice(5, 7)));
  const valeNumero = (k: string, auto: number | null) => (Object.hasOwn(edicoes, k) ? numeroDe(edicoes[k]!) : auto);
  const situacaoDe = (p: ReferenciaPae) => {
    const k = `pae:${slug(p.nome)}`;
    const l = reservatorios?.linhas.find((r) => r.space === p.space);
    return situacaoOperacao(valeNumero(`${k}:cota-atual`, l?.cota?.valor ?? null), valeNumero(`${k}:alvo`, p.cotaAlvo), NIVEL_MAXIMO_NORMAL[p.space] ?? null);
  };
  // referências do PAE: as 4 barragens, com os valores gravados no sumário (a que o sumário não gravou sai com os valores padrão)
  const linhasPae: ReferenciaPae[] = linhasPaeDe(pae?.linhas);
  // Jaguari/Jacareí: a Res. 614/2010 não fixa cota máxima operacional para ele; cota-alvo igual ao nível máximo normal (nota abaixo da tabela)
  const jaguariSemEspera = linhasPae.find((p) => p.space === 20 && p.cotaAlvo === NIVEL_MAXIMO_NORMAL[20]);
  // estado do Sistema: o do reservatório mais grave; sem cota-alvo, a barragem entra só pelo nível máximo normal
  const estadoSistema = noPeriodo ? estadoDoSistema(linhasPae.map(situacaoDe)) : null;
  const autoEstado = `Estado de Operação do Sistema Cantareira para Controle de Cheias: ${estadoSistema ? ROTULO_OPERACAO[estadoSistema] : 'sem dados para definir'}`;
  const dataArmazenamento = reservatorios?.linhas
    .filter((l) => linhasPae.some((p) => p.space === l.space))
    .map((l) => l.volume?.data)
    .filter(Boolean)
    .sort()
    .at(-1);
  const dataSsd = reservatorios?.linhas
    .map((l) => l.volume?.data ?? l.cota?.data)
    .filter(Boolean)
    .sort()
    .at(-1);
  // valor do Sistema Produtor com o dia entre parênteses quando é de antes da data do cabeçalho da tabela
  const vDia = (x: ValorDia, casas = 2) => (x ? `${fmt(x.valor, casas)}${dataSsd && x.data < dataSsd ? ` (${diaBr(x.data).slice(0, 5)})` : ''}` : '—');
  // leitura do posto em outro horário que não o do boletim: " (às 06:50)" no mesmo dia, " (14/12 às 23:50)" em outro
  const outraHora = (lidoEm: string | null) => {
    if (!lidoEm || Math.floor(Date.parse(lidoEm) / 60_000) === Math.floor(referenciaMs / 60_000)) return '';
    const [dia, hora] = quando(lidoEm).split(' ');
    return dia === dataHoraBr(referenciaMs).split(' ')[0] ? ` (às ${hora})` : ` (${dia!.slice(0, 5)} às ${hora})`;
  };

  return (
    <Edicao.Provider value={{ edicoes, editavel }}>
      <div className="sc-documento">
        {/* ------------------------------------------------------------ página 1 */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} />

          <TituloSecao k="titulo.sistema" texto="SISTEMA CANTAREIRA – SITUAÇÃO HIDROLÓGICA E VAZÕES DESCARREGADAS" acoes={acoes} />
          <figure className="sc-esquema">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ESQUEMA_IMAGEM}
              alt="Esquema das represas e descargas do Sistema Cantareira (trecho paulista): conexões fluviais, barragens, túneis e postos de monitoramento"
            />
          </figure>

          <TituloSecao k="titulo.hidromet" texto="CONDIÇÕES HIDROMETEOROLÓGICAS" secao="hidromet" acoes={acoes} />
          <table className="sc-tabela sc-tabela--hidromet">
            <thead>
              <tr>
                <th>Área</th>
                <th>Chuva acumulada 24h (mm)</th>
                <th>Previsão 24h (mm)</th>
                <th>Previsão 72h (mm)</th>
              </tr>
            </thead>
            <tbody>
              {(hidromet?.areas ?? []).map((a) => (
                <tr key={a.chave}>
                  <Ed k={`chuva:${a.chave}:area`} tag="td" className="sc-esq" auto={a.rotulo} />
                  <Ed
                    k={`chuva:${a.chave}:24h`}
                    tag="td"
                    auto={a.chuva24h !== null ? fmt(a.chuva24h, 1) : 'sem dado do radar'}
                    titulo={
                      a.origem === 'radares'
                        ? `Média dos pontos de radar ao longo do Rio Piracicaba (24 h até a referência): ${pontosRadarTexto(a)}`
                        : a.ultimaLeitura
                          ? `Radar ${a.radar.prefixo}: última leitura em ${quando(a.ultimaLeitura)}`
                          : `Radar ${a.radar.prefixo}: sem leitura no SIBH nas 24 h`
                    }
                  />
                  <Ed k={`chuva:${a.chave}:p24`} tag="td" auto={fmt(a.previsao24h, 1)} />
                  <Ed k={`chuva:${a.chave}:p72`} tag="td" auto={fmt(a.previsao72h, 1)} />
                </tr>
              ))}
            </tbody>
          </table>
          <Ed
            k="hidromet.fonte"
            tag="p"
            className="sc-nota"
            auto={`Fontes: rede telemétrica do SIBH — SP Águas (24 h até a referência: dado do radar na bacia de contribuição${(hidromet?.areas ?? [])
              .filter((a) => a.origem === 'radares')
              .map((a) => `; ${a.rotulo}: média dos pontos de radar ao longo do rio — ${pontosRadarTexto(a)}`)
              .join('')}) · previsão meteorológica: Open-Meteo (média de 9 pontos em cada bacia, a partir da referência). Atualização: ${quando(hidromet?.coletadoEm)}.`}
          />
          <Aviso k="hidromet.aviso" mensagem={hidromet?.mensagem} coletada={!!hidromet} />
          <Observacao k="obs:hidromet" />

          <TituloSecao k="titulo.reservatorios" texto="SITUAÇÃO DAS REPRESAS E ESTRUTURAS" secao="reservatorios" acoes={acoes} />
          <table className="sc-tabela">
            <thead>
              {/* data do dado: o Sistema Produtor só dá o dia (médias diárias, sem hora) */}
              {dataSsd && (
                <tr>
                  <th rowSpan={2}>Represa</th>
                  <th colSpan={5}>Dados de {diaBr(dataSsd)} (médias diárias)</th>
                </tr>
              )}
              <tr>
                {!dataSsd && <th>Represa</th>}
                <th>Cota atual (m)</th>
                <th>Volume (%)</th>
                <th>Afluência (m³/s)</th>
                <th>Defluência (m³/s)</th>
                <th>Variação de volume (24h, p.p.)</th>
              </tr>
            </thead>
            <tbody>
              {(reservatorios?.linhas ?? []).map((l) => (
                <tr key={l.space}>
                  <Ed k={`res:${l.space}:nome`} tag="td" className="sc-esq" auto={l.nome} />
                  <Ed k={`res:${l.space}:cota`} tag="td" auto={vDia(l.cota)} />
                  <Ed k={`res:${l.space}:volume`} tag="td" auto={vDia(l.volume, 1)} />
                  <Ed k={`res:${l.space}:aflu`} tag="td" auto={vDia(l.afluencia)} />
                  {/* Atibainha: a defluência soma a vazão descarregada e a transferida pelo Túnel 5 (o asterisco é do CSS: não entra na edição) */}
                  <Ed k={`res:${l.space}:deflu`} tag="td" className={l.space === ATIBAINHA ? 'sc-asterisco' : undefined} auto={vDia(l.defluencia)} />
                  <Ed
                    k={`res:${l.space}:var`}
                    tag="td"
                    className={l.variacao ? (l.variacao.valor > 0 ? 'sc-sobe' : l.variacao.valor < 0 ? 'sc-desce' : '') : undefined}
                    auto={l.variacao ? `${l.variacao.valor > 0 ? '▲' : l.variacao.valor < 0 ? '▼' : '▬'} ${fmtSinal(l.variacao.valor, 2)}` : '—'}
                  />
                </tr>
              ))}
            </tbody>
          </table>
          {reservatorios?.linhas.some((l) => l.space === ATIBAINHA) && (
            <Ed k="reservatorios.asterisco" tag="p" className="sc-nota sc-nota-asterisco" auto="Vazão descarregada na represa somada à vazão transferida pelo Túnel 5." />
          )}
          <Ed
            k="reservatorios.fonte"
            tag="p"
            className="sc-nota"
            auto={`Fonte: Sistema Produtor/Sabesp (médias diárias)${dataSsd ? `; dado de ${diaBr(dataSsd)}` : ''}. Variação de volume (24h): volume útil do dia menos o do dia anterior, em pontos percentuais. Atualização: ${quando(reservatorios?.coletadoEm)}.`}
          />
          <Aviso k="reservatorios.aviso" mensagem={reservatorios?.mensagem} coletada={!!reservatorios} />
          <Observacao k="obs:reservatorios" />

          <TituloSecao k="titulo.pae" texto="REFERÊNCIAS OPERACIONAIS PARA CONTROLE DE CHEIAS" secao="pae" acoes={acoes} />
          <table className="sc-tabela sc-tabela--pae">
            <thead>
              <tr>
                <th>Represas</th>
                <th>Vazão de Descarga Atual (m³/s)</th>
                <th>
                  Armazenamento Atual
                  {dataArmazenamento ? ` – ${diaBr(dataArmazenamento)}` : ''} (%)
                </th>
                <th>
                  Meta de Armazenamento Máximo (%) – <span className="sc-th-leve">Volumes de espera</span>
                </th>
                <th>Cota-Atual (m)</th>
                <th>Cota-Alvo (m)</th>
                <th>
                  Situação <span className="sc-th-leve">({RES_614.replace('Res. Conjunta ', '')})</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhasPae.map((p) => {
                const l = reservatorios?.linhas.find((r) => r.space === p.space);
                const d = descargas?.linhas.find((r) => r.space === p.space);
                const k = `pae:${slug(p.nome)}`;
                // armazenamento acima da meta (volume de espera): as duas células em amarelo, como no modelo da Sala
                const autoMeta = p.meta === null ? '' : fmt(p.meta, 1);
                const meta = numeroDe(edicoes[`${k}:meta`] ?? autoMeta);
                const autoArmaz = l?.volume ? `${fmt(l.volume.valor, 1)}${meta !== null && l.volume.valor > meta ? ' (acima)' : ''}` : '';
                const armaz = numeroDe(edicoes[`${k}:armaz`] ?? autoArmaz);
                const faixa = armaz !== null && meta !== null && armaz > meta ? 'sc-pae-acima' : 'sc-pae-faixa';
                const sit = situacaoDe(p);
                const autoSit = !noPeriodo ? 'Fora do período de controle de cheias' : sit ? ROTULO_OPERACAO[sit] : '';
                const maxNormal = NIVEL_MAXIMO_NORMAL[p.space];
                return (
                  <tr key={p.space}>
                    <Ed k={`${k}:nome`} tag="td" className="sc-esq" auto={p.nome} />
                    <Ed k={`${k}:descarga`} tag="td" auto={d?.atual ? fmt(d.atual.valor) : ''} />
                    <Ed k={`${k}:armaz`} tag="td" className={faixa} auto={autoArmaz} />
                    <Ed k={`${k}:meta`} tag="td" className={faixa} auto={autoMeta} dica="informar" />
                    <Ed k={`${k}:cota-atual`} tag="td" auto={l?.cota ? fmt(l.cota.valor) : ''} />
                    <Ed k={`${k}:alvo`} tag="td" auto={p.cotaAlvo === null ? '' : fmt(p.cotaAlvo)} dica="informar" />
                    <Ed
                      k={`${k}:situacao`}
                      tag="td"
                      className={`sc-op is-${classeSituacao(edicoes[`${k}:situacao`] ?? autoSit)}`}
                      auto={autoSit}
                      dica="informar"
                      titulo={
                        maxNormal
                          ? `Normal: cota até a cota-alvo; Atenção: entre a cota-alvo e o nível máximo normal (${fmt(maxNormal)} m); Emergência: acima dele (${RES_614}).`
                          : undefined
                      }
                    />
                  </tr>
                );
              })}
            </tbody>
          </table>
          {noPeriodo && <Ed k="pae.estado" tag="p" className={`sc-estado is-${classeSituacao(edicoes['pae.estado'] ?? autoEstado)}`} auto={autoEstado} />}
          <Ed
            k="pae.fonte"
            tag="p"
            className="sc-nota"
            auto={`${noPeriodo ? `Situação (${RES_614}, arts. 3º a 5º): Operação Normal, cota atual igual ou abaixo da cota-alvo (nível de água máximo operacional do mês, definido pelo antigo DAEE); em Atenção, entre a cota-alvo e o nível máximo normal; em Emergência, acima do nível máximo normal (Anexo 1: ${linhasPae.map((p) => `${p.nome} ${fmt(NIVEL_MAXIMO_NORMAL[p.space] ?? null)} m`).join('; ')})` : `Fora do período de controle de cheias (outubro a junho, ${RES_614}, art. 1º)`}. Em amarelo: armazenamento atual acima da meta (volume de espera). Vazão descarregada, armazenamento e cota atual: Sistema Produtor/Sabesp${dataArmazenamento ? ` (dado de ${diaBr(dataArmazenamento)})` : ''}; meta e cota-alvo: referências configuradas no sumário.${jaguariSemEspera ? ` ${jaguariSemEspera.nome}: cota-alvo igual ao nível máximo normal (${fmt(jaguariSemEspera.cotaAlvo)} m, Anexo 1, item 2), pois a ${RES_614} não fixa cota máxima operacional para ele (art. 1º, § 3º, e Anexo 1, item 3, que tratam só de Cachoeira, Atibainha e Paiva Castro).` : ''}`}
          />
          {/* <Aviso k="pae.aviso" mensagem={pae?.mensagem} coletada={!!pae} />
          <Ed
            k="pae.nota"
            tag="p"
            className="sc-nota-caixa"
            auto="A tabela deve reproduzir os parâmetros da versão vigente do PAE, identificando sua origem. Metas adicionais de armazenamento ou premissas operacionais informadas pelo empreendedor devem ser apresentadas em campo separado, sem serem confundidas com gatilhos formalizados."
          /> */}
          {editavel && config && (
            <details className="sc-config sem-imprimir">
              <summary>
                <i className="bi bi-sliders" /> Configurar as referências do PAE (meta de armazenamento e cota-alvo)
              </summary>
              <ConfigurarPae id={config.id} atuais={config.paeAtual} />
            </details>
          )}
        </section>

        {/* ------------------------------------------------------------ página 2 */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} copia />
          <TituloSecao k="titulo.descargas" texto="EXECUÇÃO E PROGRAMAÇÃO DAS DESCARGAS" leve="– Vazões atuais e programadas" secao="descargas" acoes={acoes} />
          <table className="sc-tabela sc-tabela--op">
            <thead>
              <tr>
                <th>Represas</th>
                <th>Vazão atual{dataDescarga ? ` – ${diaBr(dataDescarga)}` : ''} (m³/s)</th>
                <th className="sc-prog">Vazão programada (m³/s)</th>
                {/* <th className="sc-prog">Duração estimada para a vazão programada (horas)</th> */}
                <th>Variação 24h (m³/s)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {linhasDescarga.map((l) => {
                const k = `desc:${slug(l.nome)}`;
                const atrasado = l.atual && dataDescarga && l.atual.data < dataDescarga;
                return (
                  <tr key={l.space}>
                    <Ed k={`${k}:nome`} tag="td" className="sc-esq" auto={l.nome} />
                    <Ed
                      k={`${k}:atual`}
                      tag="td"
                      auto={l.atual ? `${fmt(l.atual.valor)}${atrasado ? ` (${diaBr(l.atual.data).slice(0, 5)})` : ''}` : descargas ? 'sem dado' : ''}
                    />
                    <Ed k={`${k}:prog`} tag="td" className="sc-prog" dica="informar" />
                    {/* <Ed k={`${k}:duracao`} tag="td" className="sc-prog" dica="informar" /> */}
                    <Ed
                      k={`${k}:var`}
                      tag="td"
                      className={l.variacao ? (l.variacao.valor > 0 ? 'sc-sobe' : l.variacao.valor < 0 ? 'sc-desce' : '') : undefined}
                      auto={l.variacao ? `${seta(l.variacao.valor)} ${fmtSinal(l.variacao.valor, 2)}` : l.atual ? '—' : ''}
                    />
                    <Ed k={`${k}:status`} tag="td" auto={descargas ? statusDescarga(l) : ''} />
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Ed
            k="descargas.fonte"
            tag="p"
            className="sc-nota"
            auto={`Vazão atual: vazão descarregada, média diária do Sistema Produtor/Sabesp${dataDescarga ? ` (dado de ${diaBr(dataDescarga)})` : ''}; variação 24h: vazão descarregada do dia menos a do dia anterior (a mesma variável da vazão atual), e o status, pela mesma comparação. Em itálico, a programação informada pelo operador. Atualização: ${quando(descargas?.coletadoEm)}.`}
          />
          <Aviso k="descargas.aviso" mensagem={descargas?.mensagem} coletada={!!descargas} />
          <Observacao k="obs:descargas" auto={obsDescargas} />

          <TituloSecao k="titulo.postos" texto="CONDIÇÕES EM POSTOS DE MONITORAMENTO A JUSANTE" secao="postos" acoes={acoes} />
          <table className="sc-tabela sc-tabela--postos">
            <thead>
              <tr>
                <th>Posto / Município (prefixo)</th>
                {/* data e hora do boletim (a referência): a leitura de outro horário leva a hora na célula */}
                <th>
                  Nível atual (m)
                  <br />
                  <span className="sc-th-leve">{dataHoraBr(referenciaMs)}</span>
                </th>
                <th>
                  Vazão atual (m³/s)
                  <br />
                  <span className="sc-th-leve">{dataHoraBr(referenciaMs)}</span>
                </th>
                <th>Cota de referência / alerta (m)</th>
                <th>Classificação</th>
                <th>Variação 24h (m)</th>
                <th>Tendência 24h</th>
                <th>Variação 72h (m)</th>
                <th>Tendência 72h</th>
              </tr>
            </thead>
            <tbody>
              {(postos?.linhas ?? [])
                .map((p, i) => ({ p, i }))
                .sort((a, b) => pesoClasse(a.p) - pesoClasse(b.p) || a.i - b.i)
                .map(({ p, i }) => {
                  const k = `posto:${i}:${p.id}`;
                  const classe = classificacao(p);
                  const efetiva = edicoes[`${k}:classe`] ?? classe;
                  return (
                    <tr key={k} className={p.nivel === null ? 'is-indisp' : p.situacao && p.situacao !== 'NORMAL' ? 'is-critico' : undefined}>
                      <td className="sc-esq sc-posto">
                        <Ed k={`${k}:ponto`} auto={localDoPosto(p)} />
                        <Ed k={`${k}:prefixo`} className="sc-prefixo" auto={p.prefixo} />
                      </td>
                      <Ed
                        k={`${k}:nivel`}
                        tag="td"
                        auto={p.nivel === null ? 'sem dado' : `${fmt(p.nivel)}${outraHora(p.lidoEm)}`}
                        titulo={p.lidoEm ? `Leitura de ${quando(p.lidoEm)}` : 'Sem leitura nas 12 h antes da referência'}
                      />
                      <Ed k={`${k}:vazao`} tag="td" auto={p.vazao === null ? fmt(p.vazao) : `${fmt(p.vazao)}${outraHora(p.lidoEm)}`} />
                      <Ed k={`${k}:cota`} tag="td" auto={p.cotaRef ? `${fmt(p.cotaRef.valor)} (${p.cotaRef.rotulo})` : '—'} />
                      <Ed k={`${k}:classe`} tag="td" className={`sc-classe is-${classeSituacao(efetiva)}`} auto={classe} />
                      <Ed k={`${k}:var`} tag="td" auto={fmtSinal(p.variacao24h, 2)} />
                      <Ed k={`${k}:tend`} tag="td" auto={p.tendencia ? TENDENCIA[p.tendencia] : '—'} />
                      <Ed k={`${k}:var72`} tag="td" auto={fmtSinal(p.variacao72h ?? null, 2)} />
                      <Ed k={`${k}:tend72`} tag="td" auto={p.tendencia72h ? TENDENCIA[p.tendencia72h] : '—'} />
                    </tr>
                  );
                })}
            </tbody>
          </table>
          <Ed
            k="postos.fonte"
            tag="p"
            className="sc-nota"
            auto={`Classificação pelas cotas de referência dos postos no SIBH — SP Águas (as mesmas do Chuva Agora). Nível e vazão: leitura no horário do boletim ou, sem ela, a mais recente antes dele (com a data e a hora entre parênteses); variação e tendência: em relação às leituras de 24 h e de 72 h antes (± 30 min). Atualização: ${quando(postos?.coletadoEm)}.`}
          />
          <Aviso k="postos.aviso" mensagem={postos?.mensagem} coletada={!!postos} />
          <Observacao k="obs:postos" />
          {editavel && config && (
            <details className="sc-config sem-imprimir">
              <summary>
                <i className="bi bi-sliders" /> Configurar os postos a jusante
              </summary>
              <ConfigurarPostos id={config.id} atuais={config.postosAtuais} disponiveis={config.postosDisponiveis} />
            </details>
          )}
        </section>

        {/* ------------------------------------------------------------ página 3: o diagrama, numa folha só e em paisagem (com 30 postos, a tabela ocupa a 2ª) */}
        <section className="sc-page sc-page--paisagem">
          <Cabecalho referenciaMs={referenciaMs} copia />
          <TituloSecao k="titulo.diagrama" texto="DIAGRAMA UNIFILAR E SITUAÇÃO GERAL DA BACIA DO RIO PIRACICABA" secao="diagrama" acoes={acoes} />
          {diagrama ? (
            <DiagramaSumario
              chave={diagrama.chave ?? 'cantareira'}
              data={diagrama.data}
              valores={diagrama.valores}
              instanteMs={diagrama.instante ? Date.parse(diagrama.instante) : null}
              aoVer={acoes.aoVerDiagrama}
              ocupado={acoes.ocupado}
            />
          ) : null}
          <Ed
            k="diagrama.legenda"
            tag="p"
            className="sc-nota"
            auto={
              diagrama?.chave === 'piracicaba' || !diagrama
                ? `Diagrama unifilar da Bacia do Piracicaba (o do Painel de Segurança Hídrica)${diagrama ? ` na situação de ${diagrama.instante ? dataHoraBr(Date.parse(diagrama.instante)) : diaBr(diagrama.data)}` : ''}: represas e túneis do Cantareira pelo Sistema Produtor/Sabesp (médias diárias; em laranja, a vazão descarregada; * dado de dia anterior); postos do SIBH com nível, vazão e a cor da situação pelas cotas de referência (as do Chuva Agora); chuva acumulada pelos pluviômetros do SIBH. Atualização: ${quando(diagrama?.coletadoEm)}.`
                : `Diagrama unifilar do Sistema Cantareira (o do Painel de Segurança Hídrica)${` na situação de ${diagrama.instante ? dataHoraBr(Date.parse(diagrama.instante)) : diaBr(diagrama.data)}`}: vazões, volumes e níveis do Sistema Produtor/Sabesp (médias diárias; em laranja, a vazão descarregada por cada represa, no canal de descarga; * dado de dia anterior), nível e vazão dos postos e chuva por radar do SIBH. Atualização: ${quando(diagrama.coletadoEm)}.`
            }
          />
          <Aviso k="diagrama.aviso" mensagem={diagrama?.mensagem} coletada={!!diagrama} />
          {editavel && diagrama && diagrama.chave !== 'piracicaba' && (
            <p className="sc-etapa sem-imprimir">
              <i className="bi bi-arrow-repeat" /> Este rascunho ainda tem o diagrama do Sistema Cantareira, gravado antes da troca. Clique em “Atualizar dados da API” nesta seção
              para trazer o da Bacia do Piracicaba.
            </p>
          )}
        </section>

        {/* ------------------------------------------------------------ página 4: do diagnóstico às notas, numa folha só */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} copia />
          <div className="sc-bloco-final">
            <TituloSecao k="titulo.diagnostico" texto="DIAGNÓSTICO EXECUTIVO E ENCAMINHAMENTOS" acoes={acoes} />
            <div className="sc-diagnostico">
              <Ed k="diag.situacao.rotulo" tag="p" className="sc-diag-rotulo" auto="SITUAÇÃO ATUAL:" />
              <Ed k="diag:situacao" tag="div" className="sc-diag-texto" auto={diag.situacao} dica="Texto objetivo sobre as represas, as descargas e as condições dos rios." />
              {editavel && (
                <p className="sc-etapa sem-imprimir">
                  <i className="bi bi-magic" /> Texto montado com os dados deste sumário: edite à vontade (apagar tudo volta ao texto automático).
                </p>
              )}
            </div>

            <TituloSecao k="titulo.fontes" texto="FONTES DOS DADOS" acoes={acoes} />
            <ul className="sc-fontes">
              <Ed
                k="fontes:1"
                tag="li"
                auto={`Represas e operação: Sistema Produtor/Sabesp (médias diárias)${dataSsd ? `, dado de ${diaBr(dataSsd)}` : ''} - consultado em ${quando(reservatorios?.coletadoEm)}.`}
              />
              <Ed
                k="fontes:2"
                tag="li"
                auto={`Monitoramento hidrológico: SP Águas / SIBH - postos fluviométricos, pluviômetros e radar por bacia, API pública - consultado em ${quando(postos?.coletadoEm)}.`}
              />
              <Ed k="fontes:3" tag="li" auto="Previsão meteorológica: Open-Meteo (modelo de melhor ajuste para a região), horizonte de 24 h e 72 h a partir da referência." />
              <Ed k="fontes:4" tag="li" auto="Referência operacional: Plano de operação dos reservatórios durante o período de cheias (SABESP)" />
              <Ed k="fontes:5" tag="li" auto="Classificação dos pontos: cotas de referência (atenção, alerta, emergência e extravasamento) dos postos no SIBH - SP Águas." />
            </ul>
            {/* <div className="sc-notas">
              <Ed k="notas:titulo" tag="p" auto="NOTAS IMPORTANTES" />
              <Ed k="notas:1" tag="p" auto="1. Dados observados, previsões e programação operacional devem estar visualmente diferenciados." />
              <Ed k="notas:2" tag="p" auto="2. Valores e gatilhos dos PAEs devem ser reproduzidos da versão vigente, com referência documental." />
              <Ed k="notas:3" tag="p" auto="3. Metas operacionais adicionais informadas pelo empreendedor devem ser identificadas como tais." />
              <Ed
                k="notas:4"
                tag="p"
                auto="4. O boletim é instrumento de informação e acompanhamento; não substitui os PAEs, os atos regulatórios, as ordens operacionais ou os alertas oficiais da Defesa Civil."
              />
            </div> */}
          </div>
        </section>
      </div>
    </Edicao.Provider>
  );
}
