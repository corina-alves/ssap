'use client';

import { Fragment } from 'react';
import {
  Aviso,
  Cabecalho,
  classeSituacao,
  dataHoraBr,
  diaBr,
  Ed,
  Edicao,
  fmt,
  fmtSinal,
  Observacao,
  quando,
  SITUACAO,
  TENDENCIA,
  TituloSecao,
  type Acoes,
  type Edicoes,
} from '@/components/acesso/sumario-documento';
import { DiagramaSumario } from '@/app/acesso/(app)/sumario_cantareira/diagrama';
import { aplica, DIAS_VARIACAO, ESQUEMA_IMAGEM, ESTRUTURAS, localDoPosto, TIPOS_ESTRUTURA, type ColunaEstrutura, type TipoEstrutura } from '@/conteudo/sumario-paraiba';
import type { ChuvaPeriodo, DadosSumario, LinhaEstrutura, LinhaPonto, PrevisaoPeriodo, Situacao } from '@/lib/boletins-sala/sumario-paraiba-regras';
import { textoReferencias, textosDiagnostico } from '@/lib/boletins-sala/sumario-paraiba-textos';

/**
 * O documento do Sumário Executivo do Rio Paraíba do Sul, no visual dos
 * sumários executivos da Sala (o do Sistema Cantareira, com as mesmas peças:
 * components/acesso/sumario-documento.tsx). Tudo é editável, mesmo o que vem
 * das APIs; os botões e as marcas de etapa não vão para o PDF. Falta de dado
 * sai como "—" nas tabelas e nos cartões (pedido da Sala, 21/12: tracinhos,
 * como no diagrama) e "sem dado" nos textos, nunca como zero ou normal; nas
 * tabelas o "—" também marca o que não se aplica, e as notas dizem isso.
 */

const SEM = '—';

/** Tendência em 1 h com as palavras do modelo da Sala (as da Defesa Civil). */
const TENDENCIA_1H = { subida: 'Subindo', queda: 'Descendo', estavel: 'Estável' } as const;
/** Classe da célula de situação pelo texto (o do operador, se ele mudou); "Extravas." é extravasamento. */
const classeEstado = (texto: string) => (/extravas/i.test(texto) ? 'extravasamento' : classeSituacao(texto));

const linhaVazia = (tipo: TipoEstrutura, nome: string, ons: string): LinhaEstrutura => ({
  ons,
  nome,
  tipo,
  dia: null,
  cota: null,
  volume: null,
  variacao7d: null,
  afluencia: null,
  defluencia: null,
  transferida: null,
});

function textoChuvaPostos(c: ChuvaPeriodo): string {
  if (!c.postos) return c.semLeitura === null ? 'nenhum posto com leitura' : `nenhum posto com leitura (${c.semLeitura} transmitindo sem leitura)`;
  const extras = [`${c.zeros} com 0,0 mm`, c.semLeitura ? `${c.semLeitura} sem leitura` : ''].filter(Boolean).join('; ');
  return `${c.postos} posto${c.postos === 1 ? '' : 's'} (${extras})`;
}

const textoMaior = (c: ChuvaPeriodo) => (c.maior ? `${fmt(c.maior.mm, 1)} mm — ${c.maior.cidade} (${localDoPosto(c.maior.nome)})` : c.postos ? 'nenhum posto com chuva' : SEM);

type Props = {
  referenciaMs: number;
  dados: DadosSumario;
  edicoes: Edicoes;
  editavel: boolean;
  acoes: Acoes;
  /** seções esperando as APIs (só na tela: "Buscando nas APIs…" na caixa delas) */
  carregando?: readonly string[];
};

/** Só na tela: a seção esperando as APIs (o resto da página já está pronto). */
function Buscando({ ativo }: { ativo: boolean }) {
  if (!ativo) return null;
  return (
    <p className="sc-etapa sem-imprimir" role="status">
      <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> Buscando nas APIs…
    </p>
  );
}

export function DocumentoSumario({ referenciaMs, dados, edicoes, editavel, acoes, carregando = [] }: Props) {
  const buscando = (secao: string) => carregando.includes(secao);
  const { hidromet, estruturas, pontos, diagrama } = dados;
  const chuva: ChuvaPeriodo[] = hidromet?.chuva ?? [];
  const previsao: PrevisaoPeriodo[] = hidromet?.previsao ?? [];
  const c3 = chuva.find((c) => c.horas === 3);
  const c24 = chuva.find((c) => c.horas === 24);
  const p24 = previsao.find((p) => p.horas === 24);
  /** Célula da chuva: "0,1 mm"; sem leitura válida ou previsão indisponível, "—" (nunca 0); seção ainda não buscada, vazia. */
  const mmCelula = (media: number | null | undefined) => (!hidromet ? '' : media == null ? SEM : `${fmt(media, 1)} mm`);

  // estruturas: as da coleta (ou as do modelo, ainda sem dado), agrupadas pelo tipo da tabela
  const linhas: LinhaEstrutura[] = estruturas?.linhas.length ? estruturas.linhas : ESTRUTURAS.map((e) => linhaVazia(e.tipo, e.nome, e.ons));
  const grupos = (Object.keys(TIPOS_ESTRUTURA) as TipoEstrutura[]).map((tipo) => ({ tipo, linhas: linhas.filter((l) => l.tipo === tipo) })).filter((g) => g.linhas.length);
  const dataOns = linhas
    .map((l) => l.dia)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  const santaCecilia = linhas.find((l) => l.ons === 'PBSTAC');
  // referências operacionais (Resolução 1.382/2015): os mesmos valores do ONS da seção 2
  const referencias = estruturas?.referencias;
  const textoRef = textoReferencias(referencias, linhas.find((l) => l.ons === 'PBPARA')?.dia ?? null);
  // a caixa do texto fica laranja quando algo está abaixo da resolução (as mesmas contas do vermelho da tabela), azul quando não; sem dado não pinta
  const refAtencao =
    !!referencias &&
    ((referencias.paraibuna.folga !== null && referencias.paraibuna.folga < 0) ||
      referencias.linhas.some((r) => (r.defluencia !== null && r.defluencia < r.minima) || (r.volume !== null && (r.faixa ?? 0) > 0)));

  /** Célula de valor: "—" quando a coluna não se aplica ao tipo e também quando se aplica e o ONS não informou; o dia entre parênteses quando é de antes do cabeçalho. */
  const valor = (l: LinhaEstrutura, coluna: ColunaEstrutura, casas: number) => {
    if (!aplica(l.tipo, coluna)) return '—';
    const v = l[coluna];
    if (v === null) return estruturas ? SEM : '';
    const texto = coluna === 'variacao7d' ? `${v > 0 ? '▲' : v < 0 ? '▼' : '▬'} ${fmtSinal(v, casas)}` : fmt(v, casas);
    return `${texto}${l.dia && dataOns && l.dia < dataOns ? ` (${diaBr(l.dia).slice(0, 5)})` : ''}`;
  };

  const linhasPontos: LinhaPonto[] = pontos?.linhas ?? [];
  /** tabela da seção 3: todos os postos do diagrama (seção 4), em qualquer situação, e os demais acima das cotas */
  const linhasTabela: LinhaPonto[] = pontos?.tabela ?? [];
  /**
   * Cartões da seção 3: monitorados = postos com cota e com leitura até a referência, e quantos estão em cada
   * situação (somam os monitorados). Posto sem leitura não conta como normal: tem cartão à parte quando há.
   * Seção ainda não buscada: vazio; SIBH sem resposta: "—" (nunca zero).
   */
  const numPontos = (n: number | undefined) => (!pontos ? '' : pontos.ok && n !== undefined ? String(n) : SEM);
  const conta = (s: Situacao) => linhasPontos.filter((p) => p.situacao === s).length;
  const cartoesPontos = [
    { k: 'total', rotulo: 'MONITORADOS', n: numPontos(pontos?.comLeitura), titulo: pontos ? `${pontos.comCota} postos com cota de referência no SIBH, ${pontos.comLeitura} com leitura até a referência` : undefined },
    { k: 'normal', rotulo: 'NORMAL', n: numPontos(pontos?.normais), titulo: 'Com leitura e abaixo da cota de atenção' },
    { k: 'atencao', rotulo: 'ATENÇÃO', n: numPontos(conta('ATENÇÃO')) },
    { k: 'alerta', rotulo: 'ALERTA', n: numPontos(conta('ALERTA')) },
    { k: 'emergencia', rotulo: 'EMERGÊNCIA', n: numPontos(conta('EMERGÊNCIA')) },
    { k: 'extravasamento', rotulo: 'EXTRAVAS.', n: numPontos(conta('EXTRAVASAMENTO')), titulo: 'Extravasamento' },
    ...(pontos?.ok && pontos.semLeitura.length
      ? [{ k: 'sem', rotulo: 'SEM LEITURA', n: String(pontos.semLeitura.length), titulo: `Sem leitura nas 12 h antes da referência: ${pontos.semLeitura.join(', ')}` }]
      : []),
  ];
  const diag = textosDiagnostico(dados, referenciaMs);

  // transposição Jaguari → Atibainha (chave 44:3): a Sabesp e, na falta dela, o SSD (coleta sem a fonte: de antes de 21/12/2026, só SSD).
  // Sem dado não é "parada" (o traço apagado do desenho só quer dizer que não há vazão informada).
  const transposicao = diagrama?.valores['44:3'] ?? null;
  const daSabesp = diagrama?.fonteTransposicao === 'Sabesp';
  const textoTransposicao = !diagrama
    ? ''
    : transposicao === null
      ? 'transposição Jaguari → Atibainha sem dado da Sabesp nem do SSD na data (o traço apagado não quer dizer túnel fechado)'
      : transposicao.valor > 0
        ? `transposição Jaguari → Atibainha com ${fmt(transposicao.valor, 2)} m³/s (${daSabesp ? `Sabesp, média das 24 h até as 07h de ${diaBr(transposicao.data)}` : `SSD, média de ${diaBr(transposicao.data)}`})`
        : `transposição Jaguari → Atibainha parada (0 m³/s ${daSabesp ? `na Sabesp nas 24 h até as 07h de ${diaBr(transposicao.data)}` : `no SSD em ${diaBr(transposicao.data)}`})`;
  const fonteTransposicao = !diagrama?.fonteTransposicao
    ? 'Sabesp - API Mananciais (EEAB Jaguari) e, na falta dela, SSD - SP Águas'
    : daSabesp
      ? 'Sabesp - API Mananciais, EEAB Jaguari (média das 24 h até as 07h)'
      : 'SSD - SP Águas (média diária), na falta do dado da Sabesp';
  const legendaDiagrama = `Diagrama unifilar simplificado (sentido do escoamento pelas setas)${diagrama ? ` na situação de ${dataHoraBr(Date.parse(diagrama.instante))}` : ''}: reservatórios e usinas pelo ONS, médias diárias, com a afluência e a defluência junto de cada estrutura (* dado do dia anterior: o ONS publica até ontem; Paraibuna/Paraitinga é um reservatório só no ONS; ▲▼ sob a represa: variação do volume útil em relação ao dia anterior, em p.p., e a de ${DIAS_VARIACAO} dias está na tabela); ${textoTransposicao || 'transposição Jaguari → Atibainha pela Sabesp (na falta, pelo SSD)'}; postos do SIBH com a última leitura de até 12 h antes (no modo Vazão, a vazão do posto que a mede; nos outros, o nível) e a cor do estado pelas cotas de referência (posto sem cota fica sem cor, o que não quer dizer normal). "—": sem dado. O Complexo de Lajes e o trecho fluminense não entram no desenho: a água bombeada em Santa Cecília segue para o Rio Piraí (Santana) e o Guandu.`;

  return (
    <Edicao.Provider value={{ edicoes, editavel }}>
      <div className="sc-documento">
        {/* ------------------------------------------------------------ página 1: esquema, chuva e estruturas */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" />

          <TituloSecao k="titulo.sistema" texto="SISTEMA HIDRÁULICO DO RIO PARAÍBA DO SUL" acoes={acoes} />
          {ESQUEMA_IMAGEM ? (
            <figure className="sc-esquema">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ESQUEMA_IMAGEM} alt="Esquema hidráulico do sistema do Rio Paraíba do Sul: reservatórios, usinas e transferências" />
            </figure>
          ) : (
            editavel && (
              <p className="sc-etapa sem-imprimir">
                <i className="bi bi-image" /> O esquema hidráulico do sistema (imagem) entra aqui quando a Sala mandar a imagem.
              </p>
            )
          )}

          <TituloSecao k="titulo.hidromet" texto="1. PREVISÃO E CHUVA ACUMULADA" secao="hidromet" acoes={acoes} />
          <Buscando ativo={buscando('hidromet')} />
          {/* como a do Sumário Executivo de Cheias do Tietê–Pinheiros: uma linha, observada em 3 h e 24 h e prevista em 24 h */}
          <table className="sc-tabela sp-tabela-chuva">
            <thead>
              <tr>
                <th>Últimas 3hrs</th>
                <th>Últimas 24hrs</th>
                <th>Previsão 24hrs</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <Ed k="chuva:3:media" tag="td" auto={mmCelula(c3?.media)} titulo={c3 ? `${textoChuvaPostos(c3)} · maior: ${textoMaior(c3)}` : undefined} />
                <Ed k="chuva:24:media" tag="td" auto={mmCelula(c24?.media)} titulo={c24 ? `${textoChuvaPostos(c24)} · maior: ${textoMaior(c24)}` : undefined} />
                <Ed k="prev:24:media" tag="td" auto={mmCelula(p24?.media)} titulo={p24?.pontos ? `Média de ${p24.pontos} pontos nos municípios da UGRHI 02 (Open-Meteo)` : undefined} />
              </tr>
            </tbody>
          </table>
          <Ed
            k="hidromet.fonte"
            tag="p"
            className="sc-nota"
            auto={`Fontes: Previsão - Open-Meteo (média de ${p24?.pontos || 12} pontos nos municípios da UGRHI 02, a partir da referência) | Chuva observada - rede telemétrica SP Águas (SIBH), média dos pluviômetros da UGRHI 02 com leitura válida${c3 && c24 ? ` (${c3.postos} postos em 3 h e ${c24.postos} em 24 h)` : ''}; posto sem leitura não conta como zero | Atualizado em ${quando(hidromet?.coletadoEm)}`}
          />
          {!buscando('hidromet') && <Aviso k="hidromet.aviso" mensagem={hidromet?.mensagem} coletada={!!hidromet} />}
          <Observacao k="obs:hidromet" />

          <TituloSecao k="titulo.estruturas" texto="2. SITUAÇÃO DAS ESTRUTURAS" secao="estruturas" acoes={acoes} />
          <Buscando ativo={buscando('estruturas')} />
          <table className="sc-tabela sc-tabela--estruturas">
            <thead>
              {/* data do dado: o ONS só dá o dia (médias diárias, sem hora) */}
              {dataOns && (
                <tr>
                  <th rowSpan={2}>Tipo</th>
                  <th rowSpan={2}>Estrutura</th>
                  <th colSpan={5}>Dados de {diaBr(dataOns)} (médias diárias)</th>
                </tr>
              )}
              <tr>
                {!dataOns && (
                  <>
                    <th>Tipo</th>
                    <th>Estrutura</th>
                  </>
                )}
                <th>
                  Cota
                  <br />
                  <span className="sc-th-leve">(m)</span>
                </th>
                <th>
                  Volume
                  <br />
                  <span className="sc-th-leve">(%)</span>
                </th>
                <th>
                  Variação em {DIAS_VARIACAO} dias
                  <br />
                  <span className="sc-th-leve">(p.p.)</span>
                </th>
                <th>
                  Afluência
                  <br />
                  <span className="sc-th-leve">(m³/s)</span>
                </th>
                <th>
                  Defluência
                  <br />
                  <span className="sc-th-leve">(m³/s)</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <Fragment key={g.tipo}>
                  {g.linhas.map((l, i) => {
                    const k = `est:${l.ons.toLowerCase()}`;
                    const v = l.variacao7d;
                    return (
                      <tr key={l.ons} className={i === 0 ? 'sp-grupo-inicio' : undefined}>
                        {i === 0 && (
                          <td rowSpan={g.linhas.length} className="sc-esq sp-tipo">
                            <Ed k={`tipo:${g.tipo}`} auto={TIPOS_ESTRUTURA[g.tipo]} />
                          </td>
                        )}
                        <Ed k={`${k}:nome`} tag="td" className="sc-esq" auto={l.nome} />
                        <Ed k={`${k}:cota`} tag="td" auto={valor(l, 'cota', 2)} />
                        <Ed k={`${k}:volume`} tag="td" auto={valor(l, 'volume', 2)} />
                        <Ed
                          k={`${k}:var`}
                          tag="td"
                          className={aplica(l.tipo, 'variacao7d') && v !== null ? (v > 0 ? 'sc-sobe' : v < 0 ? 'sc-desce' : '') || undefined : undefined}
                          auto={valor(l, 'variacao7d', 2)}
                        />
                        <Ed k={`${k}:aflu`} tag="td" auto={valor(l, 'afluencia', 1)} />
                        <Ed k={`${k}:deflu`} tag="td" auto={valor(l, 'defluencia', 1)} />
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
          <Ed
            k="estruturas.fonte"
            tag="p"
            className="sc-nota"
            auto={`Fonte: ONS — Dados abertos (dados hidrológicos dos reservatórios, médias diárias${dataOns ? `; dado de ${diaBr(dataOns)}` : ''}; o ONS publica até o dia anterior e ainda pode revisar os valores). Paraibuna/Paraitinga: um reservatório só no ONS, interligado por canal. Variação em ${DIAS_VARIACAO} dias: volume útil do dia menos o de ${DIAS_VARIACAO} dias antes, em pontos percentuais. "—": sem dado no ONS ou não se aplica (usina a fio d'água sem volume útil; usinas de bombeamento sem variação de volume).${santaCecilia?.transferida != null ? ` Vazão bombeada em Santa Cecília para o Guandu: ${fmt(santaCecilia.transferida, 1)} m³/s.` : ''}`}
          />
          {!buscando('estruturas') && <Aviso k="estruturas.aviso" mensagem={estruturas?.mensagem} coletada={!!estruturas} />}
          <Observacao k="obs:estruturas" />
        </section>

        {/* ------------------------------------------------------------ página 2: os pontos de monitoramento */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" copia />

          {/* referências operacionais: logo depois da seção 2 (a folha 1 fica cheia com ela), no modelo da Sala */}
          <TituloSecao k="titulo.referencias" texto="REFERÊNCIAS OPERACIONAIS - RESOLUÇÃO CONJUNTA Nº 1.382/2015" acoes={acoes} />
          <Buscando ativo={buscando('estruturas')} />
          <table className="sc-tabela sp-tabela-referencias">
            <thead>
              <tr>
                <th>Estrutura</th>
                <th>Vazão mínima (m³/s)</th>
                <th>Defluência média (m³/s)</th>
                <th>VU mín. 1º estágio (%)</th>
                <th>VU atual (%)</th>
              </tr>
            </thead>
            <tbody>
              {(referencias?.linhas ?? []).map((r) => {
                const k = `ref:${r.nome}`;
                const vazaoAbaixo = r.defluencia !== null && r.defluencia < r.minima;
                const volumeAbaixo = r.volume !== null && (r.faixa ?? 0) > 0;
                return (
                  <tr key={k}>
                    <Ed k={`${k}:nome`} tag="td" className="sc-esq" auto={r.nome} />
                    <Ed k={`${k}:minima`} tag="td" auto={String(r.minima)} titulo={`Vazão mínima ${r.tipoMinima}`} />
                    <Ed
                      k={`${k}:defluencia`}
                      tag="td"
                      className={vazaoAbaixo ? 'sp-abaixo' : undefined}
                      auto={r.defluencia === null ? SEM : fmt(r.defluencia, 1)}
                      titulo={r.nome === 'Bombeamento Guandu' ? 'Vazão bombeada em Santa Cecília para o Guandu (média do dia no ONS)' : vazaoAbaixo ? 'Média do dia abaixo da vazão mínima' : undefined}
                    />
                    <Ed k={`${k}:vumin`} tag="td" auto={r.vuMinimo1 === null ? '—' : String(r.vuMinimo1)} />
                    <Ed
                      k={`${k}:vu`}
                      tag="td"
                      className={volumeAbaixo ? 'sp-abaixo' : undefined}
                      auto={!r.temVolume ? '—' : r.volume === null ? SEM : fmt(r.volume, 2)}
                      titulo={volumeAbaixo ? 'Abaixo do mínimo do 1º estágio' : undefined}
                    />
                  </tr>
                );
              })}
            </tbody>
          </table>
          {textoRef && (
            <div className={`sp-callout ${refAtencao ? 'is-atencao' : 'is-info'}`} role="note">
              <i className={`bi ${refAtencao ? 'bi-exclamation-triangle-fill' : 'bi-info-circle-fill'}`} aria-hidden="true" />
              <Ed k="ref.texto" tag="p" className="sp-ref-texto" auto={textoRef} />
            </div>
          )}
          <Ed
            k="ref.fonte"
            tag="p"
            className="sc-nota"
            auto={`As vazões mínimas da resolução são instantâneas, exceto o bombeamento para o Guandu (média diária); as defluências do ONS são médias diárias${dataOns ? ` (dado de ${diaBr(dataOns)})` : ''} e não comprovam atendimento instantâneo. Valores do ONS, os mesmos da seção 2; VU: volume útil; "—": sem dado ou não se aplica. Fonte: Resolução Conjunta ANA/DAEE/IGAM/INEA nº 1.382/2015 (Art. 1º, I e V, e Art. 2º).`}
          />

          <TituloSecao k="titulo.pontos" texto="3. SITUAÇÃO DOS PONTOS DE MONITORAMENTO" secao="pontos" acoes={acoes} />
          <Buscando ativo={buscando('pontos')} />
          <div className="sp-cartoes" aria-label="Pontos de monitoramento por situação">
            {cartoesPontos.map((c) => (
              <div key={c.k} className={`sp-cartao is-${c.k}`} title={c.titulo}>
                <Ed k={`pontos.cartao:${c.k}`} tag="div" className="sp-cartao__num" auto={c.n} />
                <Ed k={`pontos.cartao:${c.k}:rotulo`} tag="div" className="sp-cartao__rotulo" auto={c.rotulo} />
              </div>
            ))}
          </div>
          <Ed k="pontos.subtitulo" tag="p" className="sp-subtitulo" auto="PONTOS ACIMA DAS COTAS DE REFERÊNCIA" />
          {/* no modelo da Sala (21/12): posto e município numa coluna, nível, cota, situação (depois da cota, a pedido), quanto acima e tendência em 1 h; sem a coluna Hora */}
          <table className="sc-tabela sp-tabela-pontos">
            <thead>
              <tr>
                <th>Posto / município</th>
                <th>Nível (m)</th>
                <th>Cota (m)</th>
                <th>Situação</th>
                <th>Acima (m)</th>
                <th>Tendência 1 h</th>
              </tr>
            </thead>
            <tbody>
              {linhasTabela.map((p) => {
                const k = `ponto:${p.id}`;
                // sem classificação não é normal: sem leitura sai como sem dado; com leitura e sem cota no SIBH, "sem cota"
                const estado = p.situacao ? (p.situacao === 'EXTRAVASAMENTO' ? 'Extravas.' : SITUACAO[p.situacao]!) : p.nivel === null ? SEM : 'sem cota';
                const efetivo = edicoes[`${k}:estado`] ?? estado;
                const lido = p.lidoEm ? quando(p.lidoEm) : null;
                return (
                  <tr key={k}>
                    <Ed k={`${k}:posto`} tag="td" className="sc-esq" auto={`${p.prefixo} | ${p.cidade} - ${localDoPosto(p.nome).replace(/ - /g, ' / ')}`} />
                    {/* sem a coluna Hora (pedido da Sala): leitura de mais de 1 h antes da referência fica com o nível em laranja */}
                    <Ed
                      k={`${k}:nivel`}
                      tag="td"
                      className={p.atrasado ? 'sp-atrasado' : undefined}
                      auto={fmt(p.nivel)}
                      titulo={lido ? `Leitura de ${lido}${p.atrasado ? ' (mais de 1 h antes da referência)' : ''}` : undefined}
                    />
                    <Ed k={`${k}:cota`} tag="td" auto={p.cotaRef ? fmt(p.cotaRef.valor) : '—'} titulo={p.cotaRef ? `Cota de ${p.cotaRef.rotulo}` : 'Sem cota de referência no SIBH'} />
                    <Ed k={`${k}:estado`} tag="td" className={`sc-classe is-${classeEstado(efetivo)}`} auto={estado} />
                    <Ed k={`${k}:acima`} tag="td" auto={fmtSinal(p.diferenca)} />
                    <Ed
                      k={`${k}:tend`}
                      tag="td"
                      auto={p.tendencia ? TENDENCIA_1H[p.tendencia] : SEM}
                      titulo={p.variacao1h === null ? 'Sem a leitura de 1 h antes' : `Variação em 1 h: ${fmtSinal(p.variacao1h)} m`}
                    />
                  </tr>
                );
              })}
              {pontos && !linhasTabela.length && pontos.ok && (
                <tr>
                  <Ed
                    k="pontos.nenhum"
                    tag="td"
                    className="sc-esq"
                    auto={`Nenhum posto acima das cotas de referência até ${dataHoraBr(referenciaMs)}${pontos.comLeitura ? ` (${pontos.comLeitura} postos com cota monitorados)` : ''}.`}
                  />
                </tr>
              )}
            </tbody>
          </table>
          <Ed
            k="pontos.fonte"
            tag="p"
            className="sc-nota"
            auto={`Postos fluviométricos telemétricos da UGRHI 02 no SIBH — SP Águas com cotas de referência (atenção, alerta, emergência e extravasamento; as mesmas do Chuva Agora)${pontos ? `: ${pontos.comCota} postos, ${pontos.comLeitura} com leitura${pontos.semLeitura.length ? ` (sem leitura nas 12 h antes da referência: ${pontos.semLeitura.join(', ')})` : ''}` : ''}. Na tabela: todos os postos do diagrama unifilar (seção 4), em qualquer situação, e os demais acima das cotas, na ordem extravasamento, emergência, alerta, atenção e normal; por último os sem classificação ("sem cota" no SIBH ou "—": sem leitura), que não quer dizer normal. Nível: última leitura até a referência (de até 12 h antes; em laranja, leitura de mais de 1 h antes da referência); Cota: a da situação atual (no normal, a próxima cota); Acima: nível menos a cota (no normal, negativo: o quanto falta para a cota); tendência 1 h: variação do nível na última hora.`}
          />
          {!buscando('pontos') && <Aviso k="pontos.aviso" mensagem={pontos?.mensagem} coletada={!!pontos} />}
          <Observacao k="obs:pontos" />
        </section>

        {/* ------------------------------------------------------------ página 3, em paisagem: só o diagrama */}
        <section className="sc-page sc-page--paisagem sp-folha-diagrama">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" copia />
          <TituloSecao k="titulo.diagrama" texto="4. DIAGRAMA UNIFILAR SIMPLIFICADO — TRECHO PAULISTA, FUNIL E SANTA CECÍLIA" secao="diagrama" acoes={acoes} />
          <Buscando ativo={buscando('diagrama')} />
          {diagrama && (
            <DiagramaSumario chave="paraiba" data={diagrama.data} valores={diagrama.valores} instanteMs={Date.parse(diagrama.instante)} ocupado={acoes.ocupado} />
          )}
          <Ed k="diagrama.legenda" tag="p" className="sc-nota" auto={legendaDiagrama} />
          {!buscando('diagrama') && <Aviso k="diagrama.aviso" mensagem={diagrama?.mensagem} coletada={!!diagrama} />}
        </section>

        {/* ------------------------------------------------------------ página 4, em retrato: diagnóstico e fontes */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" copia />
          <div className="sc-bloco-final">
            <TituloSecao k="titulo.diagnostico" texto="5. DIAGNÓSTICO EXECUTIVO" acoes={acoes} />
            <div className="sc-diagnostico">
              <Ed k="diag.situacao.rotulo" tag="p" className="sc-diag-rotulo" auto="SITUAÇÃO ATUAL:" />
              <Ed k="diag:situacao" tag="div" className="sc-diag-texto" auto={diag.situacao} dica="Texto objetivo sobre a chuva, os reservatórios e usinas, os pontos acima das cotas e o que pede atenção." />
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
                auto={`Chuva observada e postos fluviométricos: SP Águas / SIBH - rede telemétrica e cotas de referência dos postos, API pública.`}
              />
              <Ed
                k="fontes:2"
                tag="li"
                auto={`Reservatórios e usinas: ONS - Dados abertos, dados hidrológicos dos reservatórios (médias diárias)${dataOns ? `, dado de ${diaBr(dataOns)}` : ''}.`}
              />
              <Ed k="fontes:3" tag="li" auto="Previsão do tempo: Open-Meteo (modelo de melhor ajuste para a região), média de 12 pontos nos municípios da UGRHI 02, horizonte de 24 h e 72 h a partir da referência." />
              <Ed
                k="fontes:4"
                tag="li"
                auto={`Transposição Jaguari → Atibainha: ${fonteTransposicao}.`}
              />
            </ul>
          </div>
        </section>
      </div>
    </Edicao.Provider>
  );
}
