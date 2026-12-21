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
import type { ChuvaPeriodo, DadosSumario, LinhaEstrutura, LinhaPonto, PrevisaoPeriodo } from '@/lib/boletins-sala/sumario-paraiba-regras';
import { textosDiagnostico } from '@/lib/boletins-sala/sumario-paraiba-textos';

/**
 * O documento do Sumário Executivo do Rio Paraíba do Sul, no visual dos
 * sumários executivos da Sala (o do Sistema Cantareira, com as mesmas peças:
 * components/acesso/sumario-documento.tsx). Tudo é editável, mesmo o que vem
 * das APIs; os botões e as marcas de etapa não vão para o PDF. Falta de dado
 * sai como "sem dado" ("s/d" nas tabelas), nunca como zero ou normal; "—" é
 * só para o que não se aplica.
 */

const SEM = 's/d';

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

  // estruturas: as da coleta (ou as do modelo, ainda sem dado), agrupadas pelo tipo da tabela
  const linhas: LinhaEstrutura[] = estruturas?.linhas.length ? estruturas.linhas : ESTRUTURAS.map((e) => linhaVazia(e.tipo, e.nome, e.ons));
  const grupos = (Object.keys(TIPOS_ESTRUTURA) as TipoEstrutura[]).map((tipo) => ({ tipo, linhas: linhas.filter((l) => l.tipo === tipo) })).filter((g) => g.linhas.length);
  const dataOns = linhas
    .map((l) => l.dia)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  const santaCecilia = linhas.find((l) => l.ons === 'PBSTAC');

  /** Célula de valor: "—" quando a coluna não se aplica ao tipo; "s/d" quando se aplica e o ONS não informou; o dia entre parênteses quando é de antes do cabeçalho. */
  const valor = (l: LinhaEstrutura, coluna: ColunaEstrutura, casas: number) => {
    if (!aplica(l.tipo, coluna)) return '—';
    const v = l[coluna];
    if (v === null) return estruturas ? SEM : '';
    const texto = coluna === 'variacao7d' ? `${v > 0 ? '▲' : v < 0 ? '▼' : '▬'} ${fmtSinal(v, casas)}` : fmt(v, casas);
    return `${texto}${l.dia && dataOns && l.dia < dataOns ? ` (${diaBr(l.dia).slice(0, 5)})` : ''}`;
  };

  const linhasPontos: LinhaPonto[] = pontos?.linhas ?? [];
  const diag = textosDiagnostico(dados, referenciaMs);

  // transposição Jaguari → Atibainha (SSD 44): sem dado não é "parada" (o traço apagado do desenho só quer dizer que não há vazão informada)
  const transposicao = diagrama?.valores['44:3'] ?? null;
  const textoTransposicao = !diagrama
    ? ''
    : transposicao === null
      ? 'transposição Jaguari → Atibainha sem dado do SSD na data (o traço apagado não quer dizer túnel fechado)'
      : transposicao.valor > 0
        ? `transposição Jaguari → Atibainha com ${fmt(transposicao.valor, 2)} m³/s (SSD, média de ${diaBr(transposicao.data)})`
        : `transposição Jaguari → Atibainha parada (0 m³/s no SSD em ${diaBr(transposicao.data)})`;
  const legendaDiagrama = `Diagrama unifilar simplificado (sentido do escoamento pelas setas)${diagrama ? ` na situação de ${dataHoraBr(Date.parse(diagrama.instante))}` : ''}: reservatórios e usinas pelo ONS, médias diárias (* dado do dia anterior: o ONS publica até ontem; Paraibuna/Paraitinga é um reservatório só no ONS; ▲▼ sob a represa: variação do volume útil em relação ao dia anterior, em p.p., e a de ${DIAS_VARIACAO} dias está na tabela); ${textoTransposicao || 'transposição Jaguari → Atibainha pelo SSD'}; postos do SIBH com a última leitura de até 12 h antes (no modo Vazão, a vazão do posto que a mede; nos outros, o nível) e a cor do estado pelas cotas de referência (posto sem cota fica sem cor, o que não quer dizer normal). "—": sem dado. O Complexo de Lajes e o trecho fluminense não entram no desenho: a água bombeada em Santa Cecília segue para o Rio Piraí (Santana) e o Guandu.`;

  return (
    <Edicao.Provider value={{ edicoes, editavel }}>
      <div className="sc-documento">
        {/* ------------------------------------------------------------ página 1 */}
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

          <TituloSecao k="titulo.hidromet" texto="CONDIÇÕES HIDROLÓGICAS — UGRHI 02" secao="hidromet" acoes={acoes} />
          <Buscando ativo={buscando('hidromet')} />
          <table className="sc-tabela sc-tabela--hidromet">
            <thead>
              <tr>
                <th>Período</th>
                <th>
                  Chuva média
                  <br />
                  <span className="sc-th-leve">(mm)</span>
                </th>
                <th>Postos com leitura</th>
                <th>Maior acumulado</th>
              </tr>
            </thead>
            <tbody>
              {chuva.map((c) => (
                <tr key={`obs${c.horas}`}>
                  <Ed k={`chuva:${c.horas}:periodo`} tag="td" className="sc-esq" auto={`Observada — últimas ${c.horas} h`} />
                  <Ed k={`chuva:${c.horas}:media`} tag="td" auto={c.media === null ? 'sem dado' : fmt(c.media, 1)} />
                  <Ed k={`chuva:${c.horas}:postos`} tag="td" auto={textoChuvaPostos(c)} />
                  <Ed k={`chuva:${c.horas}:maior`} tag="td" auto={textoMaior(c)} />
                </tr>
              ))}
              {previsao.map((p) => (
                <tr key={`prev${p.horas}`} className="sp-prevista">
                  <Ed k={`prev:${p.horas}:periodo`} tag="td" className="sc-esq" auto={`Prevista — próximas ${p.horas} h`} />
                  <Ed k={`prev:${p.horas}:media`} tag="td" auto={p.media === null ? 'sem dado' : fmt(p.media, 1)} />
                  <Ed k={`prev:${p.horas}:postos`} tag="td" auto={p.pontos ? `${p.pontos} pontos (Open-Meteo)` : 'previsão indisponível'} />
                  <Ed k={`prev:${p.horas}:maior`} tag="td" auto="—" />
                </tr>
              ))}
            </tbody>
          </table>
          <Ed
            k="hidromet.fonte"
            tag="p"
            className="sc-nota"
            auto={`Chuva observada: média dos pluviômetros telemétricos da UGRHI 02 no SIBH — SP Águas com leitura válida no período até a referência (posto sem leitura fica fora da média e não conta como zero). Chuva prevista: Open-Meteo, média de 12 pontos nos municípios da UGRHI 02, a partir da hora da referência (em itálico, previsão).`}
          />
          {!buscando('hidromet') && <Aviso k="hidromet.aviso" mensagem={hidromet?.mensagem} coletada={!!hidromet} />}
          <Observacao k="obs:hidromet" />
        </section>

        {/* ------------------------------------------------------------ página 2 */}
        <section className="sc-page">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" copia />
          <TituloSecao k="titulo.estruturas" texto="SITUAÇÃO DOS RESERVATÓRIOS E USINAS" secao="estruturas" acoes={acoes} />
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
            auto={`Fonte: ONS — Dados abertos (dados hidrológicos dos reservatórios, médias diárias${dataOns ? `; dado de ${diaBr(dataOns)}` : ''}; o ONS publica até o dia anterior e ainda pode revisar os valores). Paraibuna/Paraitinga: um reservatório só no ONS, interligado por canal. Variação em ${DIAS_VARIACAO} dias: volume útil do dia menos o de ${DIAS_VARIACAO} dias antes, em pontos percentuais. "—": não se aplica (usina a fio d'água sem volume útil; usinas de bombeamento sem variação de volume); "${SEM}": sem dado no ONS.${santaCecilia?.transferida != null ? ` Vazão bombeada em Santa Cecília para o Guandu: ${fmt(santaCecilia.transferida, 1)} m³/s.` : ''}`}
          />
          {!buscando('estruturas') && <Aviso k="estruturas.aviso" mensagem={estruturas?.mensagem} coletada={!!estruturas} />}
          <Observacao k="obs:estruturas" />

          <TituloSecao k="titulo.pontos" texto="PONTOS ACIMA DAS COTAS DE REFERÊNCIA" secao="pontos" acoes={acoes} />
          <Buscando ativo={buscando('pontos')} />
          <table className="sc-tabela sc-tabela--postos">
            <thead>
              <tr>
                <th>Município</th>
                <th>Posto (prefixo)</th>
                <th>Corpo hídrico</th>
                <th>
                  Nível atual
                  <br />
                  <span className="sc-th-leve">(m)</span>
                </th>
                <th>
                  Cota de referência
                  <br />
                  <span className="sc-th-leve">(m)</span>
                </th>
                <th>
                  Diferença
                  <br />
                  <span className="sc-th-leve">(m)</span>
                </th>
                <th>Estado hidrológico</th>
                <th>Tendência</th>
                <th>Data/hora da última medição</th>
              </tr>
            </thead>
            <tbody>
              {linhasPontos.map((p) => {
                const k = `ponto:${p.id}`;
                const estado = p.situacao ? SITUACAO[p.situacao]! : SEM;
                const efetivo = edicoes[`${k}:estado`] ?? estado;
                return (
                  <tr key={k} className="is-critico">
                    <Ed k={`${k}:municipio`} tag="td" className="sc-esq" auto={p.cidade} />
                    <td className="sc-esq sc-posto">
                      <Ed k={`${k}:posto`} auto={localDoPosto(p.nome)} />
                      <Ed k={`${k}:prefixo`} className="sc-prefixo" auto={p.prefixo} />
                    </td>
                    <Ed k={`${k}:corpo`} tag="td" className="sc-esq" auto={p.corpo || '—'} titulo={p.corpo ? 'Pelo nome do posto no SIBH' : 'O nome do posto no SIBH não diz o corpo hídrico: complete se precisar'} />
                    <Ed k={`${k}:nivel`} tag="td" auto={fmt(p.nivel)} />
                    <Ed k={`${k}:cota`} tag="td" auto={p.cotaRef ? `${fmt(p.cotaRef.valor)} (${p.cotaRef.rotulo})` : '—'} />
                    <Ed k={`${k}:dif`} tag="td" auto={fmtSinal(p.diferenca)} />
                    <Ed k={`${k}:estado`} tag="td" className={`sc-classe is-${classeSituacao(efetivo)}`} auto={estado} />
                    <Ed
                      k={`${k}:tend`}
                      tag="td"
                      auto={p.tendencia ? TENDENCIA[p.tendencia] : SEM}
                      titulo={p.variacao1h === null ? 'Sem a leitura de 1 h antes' : `Variação em 1 h: ${fmtSinal(p.variacao1h)} m`}
                    />
                    <Ed
                      k={`${k}:lido`}
                      tag="td"
                      className={p.atrasado ? 'sp-atrasado' : undefined}
                      auto={p.lidoEm ? quando(p.lidoEm) : SEM}
                      titulo={p.atrasado ? 'Leitura mais de 1 h antes da referência' : undefined}
                    />
                  </tr>
                );
              })}
              {pontos && !linhasPontos.length && pontos.ok && (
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
            auto={`Postos fluviométricos telemétricos da UGRHI 02 no SIBH — SP Águas com cotas de referência (atenção, alerta, emergência e extravasamento; as mesmas do Chuva Agora)${pontos ? `: ${pontos.comCota} postos, ${pontos.comLeitura} com leitura${pontos.semLeitura.length ? ` (sem leitura nas 12 h antes da referência: ${pontos.semLeitura.join(', ')})` : ''}` : ''}. Nível: última leitura até a referência (de até 12 h antes); diferença: nível menos a cota do estado atual; tendência: variação do nível na última hora. Corpo hídrico: pelo nome do posto no SIBH ("—": não identificado).`}
          />
          {!buscando('pontos') && <Aviso k="pontos.aviso" mensagem={pontos?.mensagem} coletada={!!pontos} />}
          <Observacao k="obs:pontos" />
        </section>

        {/* ------------------------------------------------------------ página 3, em paisagem: diagrama, diagnóstico e fontes */}
        <section className="sc-page sc-page--paisagem sp-folha-diagrama">
          <Cabecalho referenciaMs={referenciaMs} subtitulo="RIO PARAÍBA DO SUL" copia />
          <TituloSecao k="titulo.diagrama" texto="DIAGRAMA UNIFILAR SIMPLIFICADO — TRECHO PAULISTA, FUNIL E SANTA CECÍLIA" secao="diagrama" acoes={acoes} />
          <Buscando ativo={buscando('diagrama')} />
          {diagrama && (
            <DiagramaSumario chave="paraiba" data={diagrama.data} valores={diagrama.valores} instanteMs={Date.parse(diagrama.instante)} ocupado={acoes.ocupado} />
          )}
          <Ed k="diagrama.legenda" tag="p" className="sc-nota" auto={legendaDiagrama} />
          {!buscando('diagrama') && <Aviso k="diagrama.aviso" mensagem={diagrama?.mensagem} coletada={!!diagrama} />}
          <div className="sc-bloco-final">
            <TituloSecao k="titulo.diagnostico" texto="DIAGNÓSTICO EXECUTIVO" acoes={acoes} />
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
                auto={`Chuva observada e postos fluviométricos: SP Águas / SIBH - rede telemétrica e cotas de referência dos postos, API pública - consultado em ${quando(pontos?.coletadoEm ?? hidromet?.coletadoEm)}.`}
              />
              <Ed
                k="fontes:2"
                tag="li"
                auto={`Reservatórios e usinas: ONS - Dados abertos, dados hidrológicos dos reservatórios (médias diárias)${dataOns ? `, dado de ${diaBr(dataOns)}` : ''} - consultado em ${quando(estruturas?.coletadoEm)}.`}
              />
              <Ed k="fontes:3" tag="li" auto="Previsão do tempo: Open-Meteo (modelo de melhor ajuste para a região), média de 12 pontos nos municípios da UGRHI 02, horizonte de 24 h e 72 h a partir da referência." />
              <Ed
                k="fontes:4"
                tag="li"
                auto={`Transposição Jaguari → Atibainha: SSD - SP Águas (média diária)${diagrama ? ` - consultado em ${quando(diagrama.coletadoEm)}` : ''}.`}
              />
            </ul>
          </div>
        </section>
      </div>
    </Edicao.Provider>
  );
}
