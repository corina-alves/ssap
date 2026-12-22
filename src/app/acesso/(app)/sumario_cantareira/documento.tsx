'use client';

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
import {
  emControleDeCheias,
  ESQUEMA_IMAGEM,
  localDoPosto,
  estadoDoSistema,
  linhasPae as linhasPaeDe,
  NIVEL_MAXIMO_NORMAL,
  RES_614,
  RESERVATORIOS,
  periodoCheiaEm,
  ROTULO_OPERACAO,
  ROTULO_PERIODO_CHEIA,
  situacaoOperacao,
  type PostoJusante,
  type ReferenciaPae,
} from '@/conteudo/sumario-cantareira';
import type { AreaChuva, DadosSumario, LinhaDescarga, LinhaPosto, ValorDia } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { DESCARGAS_RECOMENDADAS, statusDescarga, textosDiagnostico } from '@/lib/boletins-sala/sumario-cantareira-textos';
import { ConfigurarPae, ConfigurarPostos } from './componentes';

/** Cota de cheia: 2 casas, ou 3 quando a referência tem (820,253 m). */
const fmtCota = (v: number) => fmt(v, Math.round(v * 1000) % 10 ? 3 : 2);
import { DiagramaSumario } from './diagrama';

/**
 * O documento do Sumário Executivo do Sistema Cantareira: as seções, tabelas e
 * notas do modelo ("Boletim Diário Cantareira — Descargas"), no visual dos
 * sumários executivos da Sala (o do Tietê–Pinheiros). Tudo é editável, mesmo o
 * que vem das APIs: cada célula ou texto tem uma chave (data-k) e o valor das
 * APIs (data-auto); o editor (editor.tsx) recolhe o que o operador mudou. Os
 * botões, as marcas de etapa e a configuração dos postos não vão para o PDF.
 * As peças genéricas (Ed, cabeçalho, títulos, formatos) estão em
 * components/acesso/sumario-documento.tsx (as mesmas do sumário do Paraíba do Sul).
 */

const HORA = 3_600_000;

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
  // situação de operação para controle de cheias (Res. ANA/DAEE 614/2010, com a cota de cheia da Sala desde 22/12/2026) com os
  // valores que valem na tabela (os do operador, se ele mudou a cota atual ou a cota de cheia); fora de outubro a junho não se aplica
  const noPeriodo = emControleDeCheias(Number(new Date(referenciaMs - 3 * HORA).toISOString().slice(5, 7)));
  const valeNumero = (k: string, auto: number | null) => (Object.hasOwn(edicoes, k) ? numeroDe(edicoes[k]!) : auto);
  const situacaoDe = (p: ReferenciaPae) => {
    const k = `pae:${slug(p.nome)}`;
    const l = reservatorios?.linhas.find((r) => r.space === p.space);
    return situacaoOperacao(valeNumero(`${k}:cota-atual`, l?.cota?.valor ?? null), valeNumero(`${k}:alvo`, p.cotaAlvo), NIVEL_MAXIMO_NORMAL[p.space] ?? null);
  };
  // referências do PAE: as 4 barragens, com os valores gravados no sumário (a que o sumário não gravou sai com os valores padrão)
  const linhasPae: ReferenciaPae[] = linhasPaeDe(pae?.linhas);
  // Jaguari/Jacareí nos sumários de antes de 22/12/2026: a Res. 614/2010 não fixa cota máxima operacional para ele; cota igual ao
  // nível máximo normal (nota abaixo da tabela). Desde então, a cota de cheia da Sala (843,30 m)
  const jaguariSemEspera = linhasPae.find((p) => p.space === 20 && p.cotaAlvo === NIVEL_MAXIMO_NORMAL[20]);
  // estado do Sistema: o do reservatório mais grave; sem cota de cheia, a barragem entra só pelo nível máximo normal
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
                <th rowSpan={2}>Área</th>
                <th>Chuva acumulada 24h</th>
                <th>Previsão 24h</th>
                <th>Previsão 72h</th>
              </tr>
              <tr className="sc-unidades">
                <th>mm</th>
                <th>mm</th>
                <th>mm</th>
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
              .join('')}) · previsão meteorológica: Open-Meteo (média de 9 pontos em cada bacia, a partir da referência).`}
          />
          <Aviso k="hidromet.aviso" mensagem={hidromet?.mensagem} coletada={!!hidromet} />
          <Observacao k="obs:hidromet" />

          <TituloSecao k="titulo.reservatorios" texto="SITUAÇÃO DAS REPRESAS E ESTRUTURAS" secao="reservatorios" acoes={acoes} />
          <table className="sc-tabela">
            <thead>
              {/* data do dado: o Sistema Produtor só dá o dia (médias diárias, sem hora) */}
              {dataSsd && (
                <tr>
                  <th rowSpan={3}>Represa</th>
                  <th colSpan={5}>Dados de {diaBr(dataSsd)} (médias diárias)</th>
                </tr>
              )}
              <tr>
                {!dataSsd && <th rowSpan={2}>Represa</th>}
                <th>Cota atual</th>
                <th>Volume</th>
                <th>Afluência</th>
                <th>Defluência</th>
                <th>Variação de volume (24h)</th>
              </tr>
              <tr className="sc-unidades">
                <th>m</th>
                <th>%</th>
                <th>m³/s</th>
                <th>m³/s</th>
                <th>p.p.</th>
              </tr>
            </thead>
            <tbody>
              {(reservatorios?.linhas ?? []).map((l) => (
                <tr key={l.space}>
                  <Ed k={`res:${l.space}:nome`} tag="td" className="sc-esq" auto={l.nome} />
                  <Ed k={`res:${l.space}:cota`} tag="td" auto={vDia(l.cota)} />
                  <Ed k={`res:${l.space}:volume`} tag="td" auto={vDia(l.volume, 2)} />
                  <Ed k={`res:${l.space}:aflu`} tag="td" auto={vDia(l.afluencia)} />
                  {/* Atibainha: a defluência soma a vazão descarregada e a transferida pelo Túnel 5 (sem asterisco nem legenda, pedido da Sala em 20/12/2026) */}
                  <Ed k={`res:${l.space}:deflu`} tag="td" auto={vDia(l.defluencia)} />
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
          <Ed
            k="reservatorios.fonte"
            tag="p"
            className="sc-nota"
            auto={`Fonte: Sistema Produtor/Sabesp (médias diárias)${dataSsd ? `; dado de ${diaBr(dataSsd)}` : ''}. Variação de volume (24h): volume útil do dia menos o do dia anterior, em pontos percentuais.`}
          />
          <Aviso k="reservatorios.aviso" mensagem={reservatorios?.mensagem} coletada={!!reservatorios} />
          <Observacao k="obs:reservatorios" />

          <TituloSecao k="titulo.pae" texto="REFERÊNCIAS OPERACIONAIS PARA CONTROLE DE CHEIAS" secao="pae" acoes={acoes} />
          <table className="sc-tabela sc-tabela--pae">
            <thead>
              <tr>
                <th rowSpan={2}>Represas</th>
                <th>Vazão de Descarga Atual</th>
                <th>
                  Armazenamento Atual
                  {dataArmazenamento ? ` – ${diaBr(dataArmazenamento)}` : ''}
                </th>
                <th>
                  Meta de Armazenamento Máximo – <span className="sc-th-leve">Volumes de espera</span>
                </th>
                <th>Cota-Atual</th>
                <th>Cota de Cheia</th>
                <th rowSpan={2}>
                  Situação <span className="sc-th-leve">({RES_614.replace('Res. Conjunta ', '')})</span>
                </th>
              </tr>
              {/* linha das unidades (pedido da Sala, 22/12/2026) */}
              <tr className="sc-unidades">
                <th>m³/s</th>
                <th>%</th>
                <th>%</th>
                <th>m</th>
                <th>m</th>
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
                    <Ed k={`${k}:alvo`} tag="td" auto={p.cotaAlvo === null ? '' : fmtCota(p.cotaAlvo)} dica="informar" />
                    <Ed
                      k={`${k}:situacao`}
                      tag="td"
                      className={`sc-op is-${classeSituacao(edicoes[`${k}:situacao`] ?? autoSit)}`}
                      auto={autoSit}
                      dica="informar"
                      titulo={
                        maxNormal
                          ? `Normal: cota atual até a cota de cheia; Atenção: acima da cota de cheia e até o nível máximo normal (NMN, 100%: ${fmt(maxNormal)} m); Emergência: acima do NMN.`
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
            auto={`${noPeriodo ? `Situação: Operação Normal com a cota atual até a cota de cheia; em Atenção, acima da cota de cheia e até o nível máximo normal (NMN, 100%); em Emergência, acima do NMN (${linhasPae.map((p) => `${p.nome} ${fmt(NIVEL_MAXIMO_NORMAL[p.space] ?? null)} m`).join('; ')}; ${RES_614}, arts. 3º a 5º)` : `Fora do período de controle de cheias (outubro a junho, ${RES_614}, art. 1º)`}. Em amarelo: armazenamento atual acima da meta (volume de espera). Vazão descarregada, armazenamento e cota atual: Sistema Produtor/Sabesp${dataArmazenamento ? ` (dado de ${diaBr(dataArmazenamento)})` : ''}; meta de armazenamento máximo e cota de cheia: ${pae?.periodo ? `referências para ${ROTULO_PERIODO_CHEIA[pae.periodo]}` : 'referências configuradas no sumário'}.${jaguariSemEspera ? ` ${jaguariSemEspera.nome}: cota de cheia igual ao nível máximo normal (${fmt(jaguariSemEspera.cotaAlvo)} m, Anexo 1, item 2), pois a ${RES_614} não fixa cota máxima operacional para ele (art. 1º, § 3º, e Anexo 1, item 3, que tratam só de Cachoeira, Atibainha e Paiva Castro).` : ''}`}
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
                <i className="bi bi-sliders" /> Configurar as referências de cheia (meta de armazenamento máximo e cota de cheia)
              </summary>
              <ConfigurarPae id={config.id} atuais={config.paeAtual} periodo={periodoCheiaEm(referenciaMs)} />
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
                <th rowSpan={2}>Represas</th>
                <th>Vazão atual{dataDescarga ? ` – ${diaBr(dataDescarga)}` : ''}</th>
                <th className="sc-prog">Vazão programada</th>
                {/* <th className="sc-prog">Duração estimada para a vazão programada (horas)</th> */}
                <th>Variação 24h</th>
                <th rowSpan={2}>Status</th>
              </tr>
              <tr className="sc-unidades">
                <th>m³/s</th>
                <th className="sc-prog">m³/s</th>
                <th>m³/s</th>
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
            auto={`Vazão atual: vazão descarregada, média diária do Sistema Produtor/Sabesp${dataDescarga ? ` (dado de ${diaBr(dataDescarga)})` : ''}; variação 24h: vazão descarregada do dia menos a do dia anterior (a mesma variável da vazão atual), e o status, pela mesma comparação.`}
          />
          <Aviso k="descargas.aviso" mensagem={descargas?.mensagem} coletada={!!descargas} />
          {/* texto padrão da Sala (valores fixos, não da vazão programada); o operador muda quando precisar */}
          <Observacao k="obs:descargas" auto={DESCARGAS_RECOMENDADAS} />

          <TituloSecao k="titulo.postos" texto="CONDIÇÕES EM POSTOS DE MONITORAMENTO A JUSANTE" secao="postos" acoes={acoes} />
          <table className="sc-tabela sc-tabela--postos">
            <thead>
              <tr>
                <th rowSpan={2}>Posto / Município (prefixo)</th>
                {/* data e hora do boletim (a referência): a leitura de outro horário leva a hora na célula */}
                <th>
                  Nível atual
                  <br />
                  <span className="sc-th-leve">{dataHoraBr(referenciaMs)}</span>
                </th>
                <th>
                  Vazão atual
                  <br />
                  <span className="sc-th-leve">{dataHoraBr(referenciaMs)}</span>
                </th>
                <th>Cota de referência / alerta</th>
                <th rowSpan={2}>Classificação</th>
                <th>Variação 24h</th>
                <th rowSpan={2}>Tendência 24h</th>
                <th>Variação 72h</th>
                <th rowSpan={2}>Tendência 72h</th>
              </tr>
              <tr className="sc-unidades">
                <th>m</th>
                <th>m³/s</th>
                <th>m</th>
                <th>m</th>
                <th>m</th>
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
            auto={`Classificação pelas cotas de referência dos postos no SIBH — SP Águas (as mesmas do Chuva Agora). Nível e vazão: leitura no horário do boletim ou, sem ela, a mais recente antes dele (com a data e a hora entre parênteses); variação e tendência: em relação às leituras de 24 h e de 72 h antes (± 30 min).`}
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
                ? `Diagrama unifilar da Bacia do Piracicaba (o do Painel de Segurança Hídrica)${diagrama ? ` na situação de ${diagrama.instante ? dataHoraBr(Date.parse(diagrama.instante)) : diaBr(diagrama.data)}` : ''}: represas e túneis do Cantareira pelo Sistema Produtor/Sabesp (médias diárias; em laranja, a vazão descarregada; * dado de dia anterior); postos do SIBH com nível, vazão e a cor da situação pelas cotas de referência (as do Chuva Agora); chuva acumulada pelos pluviômetros do SIBH.`
                : `Diagrama unifilar do Sistema Cantareira (o do Painel de Segurança Hídrica)${` na situação de ${diagrama.instante ? dataHoraBr(Date.parse(diagrama.instante)) : diaBr(diagrama.data)}`}: vazões, volumes e níveis do Sistema Produtor/Sabesp (médias diárias; em laranja, a vazão descarregada por cada represa, no canal de descarga; * dado de dia anterior), nível e vazão dos postos e chuva por radar do SIBH.`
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
                auto={`Represas e operação: Sistema Produtor/Sabesp (médias diárias)${dataSsd ? `, dado de ${diaBr(dataSsd)}` : ''}.`}
              />
              <Ed
                k="fontes:2"
                tag="li"
                auto="Monitoramento hidrológico: SP Águas / SIBH - postos fluviométricos, pluviômetros e radar por bacia, API pública."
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
