import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Cabecalho } from '@/components/acesso/pecas';
import { ScriptsLegado } from '@/components/acesso/scripts-legado';
import { SelectAutoEnvio } from '@/components/site/auto-envio';
import limites from '@/conteudo/ugrhi.json';
import { acl } from '@/lib/auth/acl';
import { chuvaDoMesAtual, municipiosPorNome } from '@/lib/climatologia/chuva-mes';
import { REGIONAIS, regionalDoPonto } from '@/lib/hidrologia/regionais-defesa-civil';
import {
  anosMedia,
  chaveMunicipio,
  chuvaEstado,
  nomeMes,
  periodoMes,
  textoChuvaMes,
  textoChuvaMesWhatsapp,
  type ChuvaDoMes,
  chuvaMunicipio,
  chuvaPorMunicipio,
  HORAS_MUNICIPIO,
  municipiosSibh,
  textoMunicipio,
  textoWhatsappMunicipio,
  coordenadasPostos,
  filtrarTipo,
  HORAS_CHUVA,
  hora,
  LIMITE_CHUVA_MM,
  m,
  mapaUgrhi,
  partesWhatsapp,
  partesWhatsappEstado,
  SITUACOES,
  situacaoRios,
  texto,
  textoChuvaWhatsapp,
  TIPOS_PONTO,
  TITULO_TIPO,
  UGRHIS,
  type PontoChuva,
  type Posto,
  type Situacao,
  type TipoPonto,
} from '@/lib/hidrologia/situacao-rios';
import { processarSituacao, resumoNotificacoes } from '@/lib/hidrologia/transicoes-registro';
import { log, erroSeguro } from '@/lib/log';
import { Comunicado } from './comunicado';
import { CardNotificacoes } from './notificacoes';
import { MensagemZap } from './mensagem-zap';
import { Recolhivel } from './recolhivel';
import { MapaRegionais, type PostoMapa, type RegionalMapa } from './mapa-regionais';

export const metadata: Metadata = { title: 'Defesa Civil/Eventos Críticos' };

const ORDEM = Object.keys(SITUACOES) as Situacao[];
const GRAVES = ['atencao', 'alerta', 'emergencia', 'extravasamento'] as const;
/** Situações que entram nas mensagens de WhatsApp sem mexer nos filtros. */
const FORA_DO_NORMAL = ['extravasamento', 'emergencia', 'alerta', 'atencao'] as const;
const ICONES: Record<Situacao, string> = {
  extravasamento: 'bi-exclamation-octagon-fill',
  emergencia: 'bi-exclamation-triangle-fill',
  alerta: 'bi-exclamation-circle-fill',
  atencao: 'bi-eye-fill',
  normal: 'bi-check-circle-fill',
};
const SETAS = { elevacao: ['bi-arrow-up-right', 'Subindo'], reducao: ['bi-arrow-down-right', 'Descendo'], estavel: ['bi-arrow-right', 'Estável'] } as const;

const nomeUgrhi = (u: number) => (UGRHIS[u] ? `UGRHI ${u} — ${UGRHIS[u]}` : 'Sem UGRHI');
const pior = (lista: Posto[]): Situacao => lista[0]?.situacao ?? 'normal'; // já vem ordenado por gravidade
/** Regional da Defesa Civil onde o ponto cai (pela coordenada). */
const nomeRegionalDoPonto = (lat: number, lng: number) => {
  const r = regionalDoPonto(lat, lng);
  return r === null ? '—' : REGIONAIS[r]!.nome;
};
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

type Geometria = { type: string; coordinates: unknown };
/** Limite (GeoJSON) de uma UGRHI — camada LimiteUGRHI do DataGEO. */
function limiteUgrhi(u: number): Geometria | null {
  const f = (limites as { features: { properties: { codigo: number }; geometry: Geometria }[] }).features.find((x) => Number(x.properties.codigo) === u);
  return f?.geometry ?? null;
}

/** Tabela dos pontos: situação, nível, tendência e cotas; `comUgrhi` acrescenta a UGRHI (lista do estado). */
function TabelaPontos({ linhas, regional, comUgrhi = false }: { linhas: Posto[]; regional: (p: Posto) => string; comUgrhi?: boolean }) {
  return (
    <div className="table-responsive">
      <table className="table table-sm align-middle mb-0 dc-tabela">
        <thead>
          <tr>
            <th rowSpan={2}>Situação</th>
            <th rowSpan={2}>Posto</th>
            <th rowSpan={2}>Município</th>
            {comUgrhi && <th rowSpan={2}>UGRHI</th>}
            <th rowSpan={2}>Regional</th>
            <th className="text-end">Nível</th>
            <th rowSpan={2}>Hora</th>
            <th rowSpan={2}>Tendência (1 h)</th>
            <th className="text-end">Atenção</th>
            <th className="text-end">Alerta</th>
            <th className="text-end">Emergência</th>
            <th className="text-end">Extravas.</th>
            <th className="text-end">Acima da cota</th>
          </tr>
          {/* unidades embaixo do nome da coluna: nas células, só o número (cola certo no Excel) */}
          <tr className="linha-unidades">
            {['nivel', ...GRAVES, 'acima'].map((k) => (
              <th key={k} className="text-end">
                m
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((p) => (
            <tr key={p.id}>
              <td>
                <span className={`dc-selo dc-selo--${p.situacao}`}>{SITUACOES[p.situacao]}</span>
              </td>
              <td>
                <strong>{p.prefixo}</strong> {p.nome}
                {p.piscinao && <span className="badge text-bg-light border ms-1">piscinão</span>}
              </td>
              <td>{p.cidade}</td>
              {comUgrhi && (
                <td className="text-nowrap">
                  <strong>{p.ugrhi}</strong> {UGRHIS[p.ugrhi] ?? ''}
                </td>
              )}
              <td className="text-nowrap">{regional(p)}</td>
              <td className="text-end fw-semibold">{m(p.nivel, 3)}</td>
              <td>
                {p.hora ? hora(p.hora) : <span className="text-secondary">—</span>}
              </td>
              <td>
                {p.tendencia ? (
                  <>
                    <i className={`bi ${SETAS[p.tendencia][0]}`} /> {SETAS[p.tendencia][1]}{' '}
                    <small className="text-secondary">
                      ({(p.variacao_1h ?? 0) >= 0 ? '+' : ''}
                      {m(p.variacao_1h, 3)} m)
                    </small>
                  </>
                ) : (
                  <span className="text-secondary">—</span>
                )}
              </td>
              {GRAVES.map((k) => (
                <td key={k} className="text-end">
                  {m(p.cotas[k], 2)}
                </td>
              ))}
              {/* sem "+" na frente: colado no Excel, viraria fórmula */}
              <td className="text-end">{p.acima !== null ? m(p.acima, 3) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Lista (tabela) que começa fechada e abre ao clicar no título; o mesmo clique fecha. */
function Lista({ titulo, children }: { titulo: ReactNode; children: ReactNode }) {
  return (
    <details className="dc-detalhes">
      <summary>
        <i className="bi bi-chevron-right dc-detalhes__seta" aria-hidden />
        <span className="dc-detalhes__titulo">{titulo}</span>
        <span className="dc-detalhes__acao" aria-hidden />
      </summary>
      {children}
    </details>
  );
}

/** A climatologia tem algum número para a área? */
const temChuvaMes = (c: ChuvaDoMes) => !!c.linha && (c.linha.acumulado != null || c.linha.historica != null);

/**
 * Chuva do mês em andamento (até o último dia fechado), média histórica do mesmo
 * mês (2015 em diante, como na aba "Chuva do mês" da climatologia) e quanto da
 * média já choveu. `onde`: "o município", "a UGRHI".
 */
function ChuvaMes({ c, onde }: { c: ChuvaDoMes; onde: string }) {
  const nm = nomeMes(c.mes);
  const l = c.linha;
  if (!l || !temChuvaMes(c)) {
    return (
      <p className="small text-secondary mb-3">
        <i className="bi bi-calendar3" /> Chuva do mês e média histórica de {nm}: sem dados da climatologia para {onde}.
      </p>
    );
  }
  const per = periodoMes(c);
  const pct = l.percentual;
  return (
    <div className="dc-mes mb-3">
      <div className="dc-mes__item">
        <span className="dc-mes__rotulo">Chuva do mês{per ? ` (${per})` : ''}</span>
        <span className="dc-mes__valor">{l.acumulado != null ? `${m(l.acumulado, 1)} mm` : '—'}</span>
        <span className="dc-mes__nota">{l.acumulado == null ? 'ainda sem dia fechado no mês' : l.postos > 1 ? `média de ${l.postos} pluviômetros` : '1 pluviômetro'}</span>
      </div>
      <div className="dc-mes__item">
        <span className="dc-mes__rotulo">Média histórica de {nm}</span>
        <span className="dc-mes__valor">{l.historica != null ? `${m(l.historica, 1)} mm` : '—'}</span>
        <span className="dc-mes__nota">{l.anos.length ? `${anosMedia(l.anos)} · ${l.anos.length} ${l.anos.length === 1 ? 'ano' : 'anos'}` : 'sem dado'}</span>
      </div>
      <div className="dc-mes__item">
        <span className="dc-mes__rotulo">Da média histórica do mês</span>
        <span className="dc-mes__valor">{pct != null ? `${m(pct, 0)}%` : '—'}</span>
        {pct != null && (
          <span className="dc-mes__barra" role="img" aria-label={`${m(pct, 0)}% da média histórica`}>
            <span style={{ width: `${Math.min(100, pct)}%` }} />
          </span>
        )}
      </div>
    </div>
  );
}

const fmtDataHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtArquivo = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Defesa Civil — painel de alerta dos rios, córregos e piscinões.
 *   1. Resumo do estado e mapa das regionais da Defesa Civil, com os pontos
 *      monitorados na cor da situação e a contagem por regional.
 *   2. Os 15 municípios do estado com os maiores acumulados de chuva.
 *   Na consulta por município e em cada UGRHI: chuva do mês até ontem e média
 *   histórica do mês (banco da climatologia, sem consulta a API).
 *   3. Por UGRHI: mapa (limite, chuva acumulada acima de 10 mm e estações
 *      telemétricas, que vira imagem para o WhatsApp), as mensagens prontas
 *      para copiar e as tabelas dos pontos e da chuva acumulada por posto.
 * Aberto a quem vê o painel de alguma Sala de Situação.
 */
export default async function DefesaCivil({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await acl();
  if (!a.podeEmAlguma('visualizar_dashboard')) redirect('/acesso/sem-acesso');

  const sp = await searchParams;
  const [situacao, coordenadas] = await Promise.all([situacaoRios(um(sp.atualizar) === '1'), coordenadasPostos()]);
  // Notificações de mudança de estado: a rotina de fundo já compara a cada 3 min; aqui a
  // situação que a página acabou de obter também passa pela comparação (sem nova consulta ao
  // SIBH), para o card acompanhar os números da página. Sem o banco, a página segue sem o card.
  const notificacoes = await processarSituacao(situacao)
    .then(() => resumoNotificacoes(a.usuario.id))
    .catch((e) => {
      log.warn('hidro_transicoes_pagina', { erro: erroSeguro(e) });
      return null;
    });
  // Tipo de ponto: rios e córregos, piscinões ou os dois (vale para a página toda).
  const tipo: TipoPonto = um(sp.tipo) in TIPOS_PONTO ? (um(sp.tipo) as TipoPonto) : '';
  const postos = filtrarTipo(situacao.postos, tipo);

  // Regional da Defesa Civil de cada ponto (pela coordenada do posto no SIBH).
  const regionalDe = new Map<string, number>();
  const postosMapa: PostoMapa[] = [];
  for (const p of postos) {
    const c = coordenadas[p.id];
    if (!c) continue;
    const r = regionalDoPonto(c.lat, c.lng);
    if (r !== null) regionalDe.set(p.id, r);
    postosMapa.push({ id: p.id, rotulo: `${p.prefixo} — ${p.nome}`, cidade: p.cidade, lat: c.lat, lng: c.lng, situacao: p.situacao, regional: r === null ? null : REGIONAIS[r]!.nome });
  }
  const nomeRegional = (p: Posto) => (regionalDe.has(p.id) ? REGIONAIS[regionalDe.get(p.id)!]!.nome : '—');
  const regionais = REGIONAIS.map((r, i) => {
    const lista = postos.filter((p) => regionalDe.get(p.id) === i); // já em ordem de gravidade
    const contagem = Object.fromEntries(ORDEM.map((k) => [k, lista.filter((p) => p.situacao === k).length])) as Record<Situacao, number>;
    return { ...r, ordem: i, lista, contagem, pior: lista.length ? pior(lista) : null, total: lista.length, fora: lista.length - contagem.normal };
  });
  const regionaisMapa: RegionalMapa[] = regionais.map(({ nome, centro, pior: p, total, fora }) => ({ nome, centro, pior: p, total, fora }));
  const regionaisTabela = [...regionais].sort(
    (x, y) => (x.pior ? ORDEM.indexOf(x.pior) : 99) - (y.pior ? ORDEM.indexOf(y.pior) : 99) || y.fora - x.fora || x.ordem - y.ordem,
  );
  const semRegional = postos.length - regionalDe.size;

  const porUgrhi = new Map<number, Posto[]>();
  for (const p of postos) porUgrhi.set(p.ugrhi, [...(porUgrhi.get(p.ugrhi) ?? []), p]);
  const ugrhisComPosto = [...porUgrhi.keys()].sort(
    (x, y) => ORDEM.indexOf(pior(porUgrhi.get(x)!)) - ORDEM.indexOf(pior(porUgrhi.get(y)!)) || x - y,
  );

  const filtro = um(sp.ugrhi);
  const horas = HORAS_CHUVA[Number(um(sp.horas))] ? Number(um(sp.horas)) : 24; // chuva acumulada do mapa
  const ugrhiEscolhida = /^\d+$/.test(filtro) && UGRHIS[Number(filtro)] ? Number(filtro) : null;
  const todas = filtro === 'todas';
  const mostrar = todas
    ? ugrhisComPosto
    : ugrhiEscolhida !== null
      ? [ugrhiEscolhida] // com ou sem posto com cota: mostra o mapa
      : ugrhisComPosto.filter((u) => pior(porUgrhi.get(u)!) !== 'normal');

  const totais = Object.fromEntries(ORDEM.map((k) => [k, postos.filter((p) => p.situacao === k).length])) as Record<Situacao, number>;
  const situacaoPorId = new Map(postos.map((p) => [p.id, p.situacao]));
  const geradoEm = new Date(situacao.gerado_em * 1000);
  const quando = `${fmtDataHora.format(geradoEm)} ${hora(situacao.gerado_em)}`;

  // Consulta por município: nome digitado → município do cadastro do SIBH (sem acento/caixa; ou o único que contém o texto).
  const municipios = await municipiosSibh();
  const pedido = um(sp.municipio).trim();
  const chavePedido = chaveMunicipio(pedido);
  const parecidos = chavePedido ? municipios.filter((c) => chaveMunicipio(c).includes(chavePedido)) : [];
  const municipio = chavePedido
    ? (municipios.find((c) => chaveMunicipio(c) === chavePedido) ?? (parecidos.length === 1 ? parecidos[0]! : null))
    : null;

  const [blocos, chuvaMunicipios, chuva, chuvaMun, mesUgrhis, mesMunicipios] = await Promise.all([
    Promise.all(mostrar.map(async (u) => ({ u, lista: porUgrhi.get(u) ?? [], mapa: await mapaUgrhi(u, horas) }))),
    chuvaPorMunicipio(horas, ugrhiEscolhida),
    chuvaEstado(horas),
    municipio ? chuvaMunicipio(municipio) : null,
    // chuva do mês e média histórica: só o banco da climatologia (sem API), 30 min no cache
    chuvaDoMesAtual('ugrhi'),
    municipio ? Promise.all([chuvaDoMesAtual('municipio'), municipiosPorNome()]) : null,
  ]);
  const mesDaUgrhi = (u: number): ChuvaDoMes => ({ ano: mesUgrhis.ano, mes: mesUgrhis.mes, linha: mesUgrhis.linhas.get(u) ?? null });
  const mesMun: ChuvaDoMes | null = (() => {
    if (!municipio || !mesMunicipios) return null;
    const [mesAtual, nomes] = mesMunicipios;
    const cod = nomes.find((x) => chaveMunicipio(x.nome) === chaveMunicipio(municipio))?.codIbge;
    return { ano: mesAtual.ano, mes: mesAtual.mes, linha: cod === undefined ? null : (mesAtual.linhas.get(cod) ?? null) };
  })();
  const riosMun = municipio ? postos.filter((p) => chaveMunicipio(p.cidade) === chaveMunicipio(municipio)) : [];
  const ugrhisMun = chuvaMun
    ? [...new Set([...chuvaMun.postos.map((c) => c.u), ...riosMun.map((p) => p.ugrhi)])].filter((u) => u).sort((a, b) => a - b).map(nomeUgrhi).join(' · ')
    : '';
  const regionalMun = chuvaMun?.postos[0] ? nomeRegionalDoPonto(chuvaMun.postos[0].lat, chuvaMun.postos[0].lng) : riosMun[0] ? nomeRegional(riosMun[0]) : '—';
  // Chuva por posto: o estado todo ou só a UGRHI escolhida.
  const pluviometros = ugrhiEscolhida === null ? chuva.postos : chuva.postos.filter((c) => c.u === ugrhiEscolhida);
  const comChuva = pluviometros.filter((c) => c.v > 0).length;
  const acimaLimite = pluviometros.filter((c) => c.v > LIMITE_CHUVA_MM);
  const abrangencia = ugrhiEscolhida === null ? 'todas as UGRHIs' : nomeUgrhi(ugrhiEscolhida);
  const foraDoNormal = postos.length - totais.normal;

  const parametros = new URLSearchParams();
  if (filtro) parametros.set('ugrhi', filtro);
  if (tipo) parametros.set('tipo', tipo);
  if (horas !== 24) parametros.set('horas', String(horas));
  if (pedido) parametros.set('municipio', municipio ?? pedido);
  parametros.set('atualizar', '1');

  // Índice da página (atalhos para as seções), cada um com a sua cor (acesso.css, .dc-indice__botao--*)
  type Atalho = { href: string; icone: string; rotulo: string; cor: string; qtd?: number };
  const indice: Atalho[] = [
    { href: '#notificacoes', icone: 'bi-bell', rotulo: 'Notificações', cor: 'notif', qtd: notificacoes?.naoLidas },
    { href: '#municipio', icone: 'bi-geo-alt', rotulo: 'Consulta por município', cor: 'municipio' },
    { href: '#fora-do-normal', icone: 'bi-exclamation-diamond', rotulo: 'Pontos fora do normal', cor: 'fora', qtd: foraDoNormal },
    ...(ugrhiEscolhida === null ? [{ href: '#zap-estado-secao', icone: 'bi-whatsapp', rotulo: 'Mensagem do estado', cor: 'zap' }] : []),
    { href: '#chuva', icone: 'bi-cloud-rain-heavy', rotulo: 'Chuva acumulada', cor: 'chuva' },
    { href: '#regionais', icone: 'bi-shield-shaded', rotulo: 'Regionais', cor: 'regionais' },
    { href: '#por-ugrhi', icone: 'bi-water', rotulo: 'Situação por UGRHI', cor: 'ugrhi' },
  ];

  return (
    <>
      <link rel="stylesheet" href="/acesso/vendor/leaflet/leaflet.css" precedence="default" />
      <Cabecalho
        titulo="Defesa Civil — situação dos rios, córregos e piscinões"
        subtitulo={`Postos fluviométricos do SIBH com cotas de alerta, por regional da Defesa Civil e por UGRHI. Dados de ${hora(situacao.gerado_em)} (atualiza a cada 3 min).`}
        trilha={[
          ['Início', '/acesso'],
          ['Defesa Civil/Eventos Críticos', null],
        ]}
        acoes={
          <a className="btn btn-outline-primary" href={`/acesso/defesa_civil?${parametros}`}>
            <i className="bi bi-arrow-clockwise me-1" /> Atualizar
          </a>
        }
      />

      {situacao.falhas.length > 0 && (
        <div className="alert alert-warning">
          <i className="bi bi-exclamation-triangle" /> O SIBH não respondeu tudo agora ({situacao.falhas.join(', ')}).{' '}
          {postos.length ? 'Parte dos dados pode estar desatualizada.' : 'Tente atualizar em instantes.'}
        </div>
      )}

      <div className="row g-2 mb-3">
        {ORDEM.map((k) => (
          <div key={k} className="col-6 col-md">
            <div className={`acesso-kpi dc-kpi dc-kpi--${k}`}>
              <i className={`bi ${ICONES[k]}`} />
              <div>
                <span className="acesso-kpi__valor">{totais[k]}</span>
                <span className="acesso-kpi__rotulo">{SITUACOES[k]}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <form className="acesso-card mb-3 row g-2 align-items-end mx-0" method="get">
        <div className="col-md-5">
          <label className="form-label small" htmlFor="ugrhi">
            UGRHI
          </label>
          <SelectAutoEnvio className="form-select" id="ugrhi" name="ugrhi" defaultValue={filtro}>
            <option value="">UGRHIs com algum ponto fora do normal</option>
            <option value="todas">Todas as UGRHIs</option>
            {Object.keys(UGRHIS).map((u) => (
              <option key={u} value={u}>
                {nomeUgrhi(Number(u))}
                {porUgrhi.has(Number(u)) ? ` (${porUgrhi.get(Number(u))!.length} pontos)` : ''}
              </option>
            ))}
          </SelectAutoEnvio>
        </div>
        <div className="col-md-4">
          <label className="form-label small" htmlFor="tipo">
            Tipo de ponto
          </label>
          <SelectAutoEnvio className="form-select" id="tipo" name="tipo" defaultValue={tipo}>
            {Object.entries(TIPOS_PONTO).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </SelectAutoEnvio>
        </div>
        <div className="col-md-3">
          <label className="form-label small" htmlFor="horas">
            Chuva acumulada
          </label>
          <SelectAutoEnvio className="form-select" id="horas" name="horas" defaultValue={String(horas)}>
            {Object.entries(HORAS_CHUVA).map(([h, rot]) => (
              <option key={h} value={h}>
                Últimas {rot}
              </option>
            ))}
          </SelectAutoEnvio>
        </div>
        {pedido && <input type="hidden" name="municipio" value={municipio ?? pedido} />}
        <div className="col-12 small text-secondary">
          {postos.length} pontos monitorados no estado (com cota de alerta e leitura recente no SIBH, os mesmos do Chuva Agora). Nível em metros; cotas ortométricas
          aparecem com a altitude.
        </div>
      </form>

      <nav className="dc-indice mb-3" aria-label="Seções da página">
        {indice.map((a) => (
          <a key={a.href} href={a.href} className={`dc-indice__botao dc-indice__botao--${a.cor}`}>
            <i className={`bi ${a.icone}`} aria-hidden /> {a.rotulo}
            {a.qtd !== undefined && <span className="dc-indice__qtd">{a.qtd}</span>}
          </a>
        ))}
      </nav>

      {notificacoes ? (
        <CardNotificacoes itens={notificacoes.itens} naoLidas={notificacoes.naoLidas} />
      ) : (
        <div className="alert alert-warning" id="notificacoes">
          <i className="bi bi-bell-slash" /> As notificações de mudança de estado hidrológico estão indisponíveis no momento.
        </div>
      )}

      <section className="acesso-card mb-4" id="municipio">
        <h2 className="acesso-card__titulo">
          <i className="bi bi-geo-alt" /> Consulta por município{' '}
          <span className="fw-normal text-secondary small">(chuva acumulada de 1 h a 72 h, chuva do mês e média histórica, e nível dos pontos monitorados)</span>
        </h2>
        <form className="row g-2 align-items-end mb-3" method="get" action="/acesso/defesa_civil#municipio">
          <div className="col-md-6 col-lg-5">
            <label className="form-label small" htmlFor="municipio-busca">
              Município
            </label>
            <input
              className="form-control"
              id="municipio-busca"
              name="municipio"
              list="municipios-sibh"
              defaultValue={municipio ?? pedido}
              placeholder="Digite o nome do município"
              autoComplete="off"
              required
            />
            <datalist id="municipios-sibh">
              {municipios.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          {filtro && <input type="hidden" name="ugrhi" value={filtro} />}
          {tipo && <input type="hidden" name="tipo" value={tipo} />}
          {horas !== 24 && <input type="hidden" name="horas" value={horas} />}
          <div className="col-auto">
            <button type="submit" className="btn btn-primary">
              <i className="bi bi-search" /> Pesquisar
            </button>{' '}
            {pedido && (
              <a className="btn btn-outline-secondary" href={`/acesso/defesa_civil?${new URLSearchParams([...parametros].filter(([k]) => k !== 'municipio' && k !== 'atualizar'))}`}>
                Limpar
              </a>
            )}
          </div>
        </form>

        {!pedido && <p className="small text-secondary mb-0">Escolha um município para gerar o texto com a chuva acumulada e a situação dos rios para enviar à Defesa Civil.</p>}

        {pedido && !municipio && (
          <div className="alert alert-warning mb-0">
            {parecidos.length ? (
              <>
                Mais de um município contém &quot;{pedido}&quot;. Escolha um:{' '}
                {parecidos.slice(0, 20).map((c, i) => (
                  <span key={c}>
                    {i > 0 && ', '}
                    <a href={`/acesso/defesa_civil?${new URLSearchParams({ ...(filtro ? { ugrhi: filtro } : {}), ...(tipo ? { tipo } : {}), municipio: c })}#municipio`}>{c}</a>
                  </span>
                ))}
                {parecidos.length > 20 && '…'}
              </>
            ) : (
              <>Nenhum município com estação do SIBH encontrado para &quot;{pedido}&quot;.</>
            )}
          </div>
        )}

        {municipio && chuvaMun && (
          <>
            <div className="d-flex flex-wrap gap-2 align-items-baseline mb-2">
              <h3 className="h5 mb-0">{municipio}</h3>
              <span className="small text-secondary">
                {ugrhisMun || 'Sem UGRHI'} · Regional {regionalMun} · {chuvaMun.postos.length} {chuvaMun.postos.length === 1 ? 'pluviômetro' : 'pluviômetros'} ·{' '}
                {riosMun.length} {riosMun.length === 1 ? 'ponto com cota de alerta' : 'pontos com cota de alerta'} · {quando}
              </span>
            </div>
            {chuvaMun.falhou && <div className="alert alert-warning py-2 small">O SIBH não respondeu tudo agora; parte da chuva usa a última cópia disponível.</div>}

            <p className="small fw-semibold mb-1">
              {chuvaMun.postos.length > 1
                ? `Chuva média acumulada do município — soma dos ${chuvaMun.postos.length} pluviômetros ÷ ${chuvaMun.postos.length} (e o maior registro em um posto)`
                : 'Chuva acumulada no município'}
            </p>
            <div className="row g-2 mb-3">
              {HORAS_MUNICIPIO.map((h) => {
                const x = chuvaMun.maximo[h];
                const md = chuvaMun.media[h];
                const varios = chuvaMun.postos.length > 1;
                return (
                  <div key={h} className="col-3 col-md-3 col-xl">
                    <div
                      className={`dc-chuva-janela${md && md.v > LIMITE_CHUVA_MM ? ' dc-chuva-janela--alta' : ''}`}
                      title={md && x ? `Média de ${md.postos} ${md.postos === 1 ? 'posto' : 'postos'} · maior: ${m(x.v, 1)} mm em ${x.posto}` : 'sem leitura'}
                    >
                      <span className="dc-chuva-janela__rotulo">{h} h</span>
                      <span className="dc-chuva-janela__valor">{md ? m(md.v, 1) : '—'}</span>
                      <span className="dc-chuva-janela__unidade">{varios ? 'mm (média)' : 'mm'}</span>
                      {varios && x && <span className="dc-chuva-janela__max">máx. {m(x.v, 1)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            {mesMun && <ChuvaMes c={mesMun} onde="o município" />}

            <div className="row g-3">
              <div className="col-xl-6">
                <ul className="nav nav-tabs dc-abas" role="tablist">
                  <li className="nav-item" role="presentation">
                    <button className="nav-link active" type="button" role="tab" data-bs-toggle="tab" data-bs-target="#aba-zap-mun" aria-controls="aba-zap-mun" aria-selected="true">
                      <i className="bi bi-whatsapp dc-zap-icone" /> WhatsApp
                    </button>
                  </li>
                  <li className="nav-item" role="presentation">
                    <button className="nav-link" type="button" role="tab" data-bs-toggle="tab" data-bs-target="#aba-texto-mun" aria-controls="aba-texto-mun" aria-selected="false">
                      <i className="bi bi-megaphone" /> Comunicado
                    </button>
                  </li>
                </ul>
                <div className="tab-content dc-abas__conteudo">
                  <div className="tab-pane fade show active" id="aba-zap-mun" role="tabpanel">
                    <label className="form-label small text-secondary" htmlFor="zap-mun">
                      Mensagem com ícones; *negrito* aparece em negrito no WhatsApp.
                    </label>
                    <MensagemZap
                      key={`${municipio}-${situacao.gerado_em}`}
                      id="zap-mun"
                      texto={textoWhatsappMunicipio(municipio, ugrhisMun, chuvaMun, riosMun, situacao.gerado_em, tipo, mesMun && temChuvaMes(mesMun) ? mesMun : undefined)}
                    />
                  </div>
                  <div className="tab-pane fade" id="aba-texto-mun" role="tabpanel">
                    <p className="small text-secondary mb-2">Texto corrido, para e-mail ou ofício. Clique para corrigir; ao copiar, o negrito vai junto.</p>
                    <Comunicado
                      key={`${municipio}-${situacao.gerado_em}`}
                      titulo={`Chuva acumulada e situação dos ${TITULO_TIPO[tipo].toLocaleLowerCase('pt-BR')} — ${municipio}`}
                      quando={`Dados de ${quando}`}
                      texto={textoMunicipio(municipio, chuvaMun, riosMun, mesMun ?? undefined)}
                    />
                  </div>
                </div>
              </div>

              <div className="col-xl-6">
                <h4 className="h6">
                  <i className="bi bi-cloud-rain" /> Chuva acumulada por pluviômetro (mm)
                </h4>
                {chuvaMun.postos.length ? (
                  <div className="table-responsive mb-3">
                    <table className="table table-sm align-middle mb-0 dc-tabela">
                      <thead>
                        <tr>
                          <th rowSpan={2}>Posto</th>
                          {HORAS_MUNICIPIO.map((h) => (
                            <th key={h} className="text-end">
                              {h} h
                            </th>
                          ))}
                        </tr>
                        <tr className="linha-unidades">
                          {HORAS_MUNICIPIO.map((h) => (
                            <th key={h} className="text-end">
                              mm
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {chuvaMun.postos.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <strong>{c.p}</strong> {c.n}
                            </td>
                            {HORAS_MUNICIPIO.map((h) => (
                              <td key={h} className={`text-end${(c.mm[h] ?? 0) > LIMITE_CHUVA_MM ? ' fw-bold' : ''}`}>
                                {m(c.mm[h] ?? null, 1)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                      {chuvaMun.postos.length > 1 && (
                        <tfoot>
                          <tr className="dc-tabela__media">
                            <th>Média do município</th>
                            {HORAS_MUNICIPIO.map((h) => (
                              <th key={h} className="text-end">
                                {m(chuvaMun.media[h]?.v ?? null, 1)}
                              </th>
                            ))}
                          </tr>
                          <tr>
                            <th className="fw-normal">Maior registro</th>
                            {HORAS_MUNICIPIO.map((h) => (
                              <td key={h} className="text-end">
                                {m(chuvaMun.maximo[h]?.v ?? null, 1)}
                              </td>
                            ))}
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                ) : (
                  <p className="text-secondary">Sem pluviômetro com leitura no município.</p>
                )}

                <h4 className="h6">
                  <i className="bi bi-water" /> Nível e situação dos pontos monitorados
                </h4>
                {riosMun.length ? (
                  <TabelaPontos linhas={riosMun} regional={nomeRegional} />
                ) : (
                  <p className="text-secondary mb-0">
                    Sem ponto com cota de alerta monitorado no município{tipo ? ` (${TIPOS_PONTO[tipo].toLocaleLowerCase('pt-BR')})` : ''}.
                  </p>
                )}
              </div>
            </div>
            <p className="small text-secondary mt-2 mb-0">
              Média do município: soma da chuva de todos os pluviômetros com leitura no período, dividida pela quantidade desses pluviômetros. &quot;Máx.&quot; é o
              pluviômetro que mais registrou. Em negrito, valores acima de {m(LIMITE_CHUVA_MM, 0)} mm.
            </p>
          </>
        )}
      </section>

      {/* lista do estado todo, qualquer que seja a UGRHI escolhida acima (já vem do extravasamento à atenção) */}
      <Recolhivel
        chave="fora-do-normal"
        id="fora-do-normal"
        className="acesso-card mb-4"
        titulo={
          <h2 className="dc-recolhivel__h">
            <i className="bi bi-exclamation-diamond" /> Pontos fora do normal no estado de São Paulo{' '}
            <span className="fw-normal text-secondary small">
              ({foraDoNormal} de {postos.length} {postos.length === 1 ? 'ponto monitorado' : 'pontos monitorados'}, em todas as UGRHIs · {quando})
            </span>
          </h2>
        }
      >
        {foraDoNormal ? (
          <TabelaPontos linhas={postos.filter((p) => p.situacao !== 'normal')} regional={nomeRegional} comUgrhi />
        ) : (
          <p className="mb-0">
            <i className="bi bi-check-circle-fill text-success" />{' '}
            {postos.length ? 'Todos os pontos monitorados do estado estão em condição normal.' : 'Sem dados do SIBH no momento.'}
          </p>
        )}
      </Recolhivel>

      {ugrhiEscolhida === null && (
        <section className="acesso-card mb-4" id="zap-estado-secao">
          <h2 className="acesso-card__titulo">
            <i className="bi bi-whatsapp dc-zap-icone" /> Nível — mensagem para WhatsApp com todas as UGRHIs{' '}
            <span className="fw-normal text-secondary small">
              (
              {todas
                ? `${postos.length} pontos, de todas as situações, agrupados por UGRHI, e a situação de cada UGRHI`
                : `${foraDoNormal} ${foraDoNormal === 1 ? 'ponto fora do normal' : 'pontos fora do normal'}, do extravasamento à atenção, agrupados por UGRHI`}
              )
            </span>
          </h2>
          <MensagemZap
            key={`${situacao.gerado_em}-${tipo}-${todas}`}
            id="zap-estado"
            partes={partesWhatsappEstado(postos, situacao.gerado_em, tipo, todas)}
            padrao={todas ? ORDEM : FORA_DO_NORMAL}
          />
          <p className="small text-secondary mt-2 mb-0">
            Mensagem longa: se o WhatsApp não abrir com o texto completo, use &quot;Copiar mensagem&quot; e cole na conversa.
          </p>
        </section>
      )}

      <section className="acesso-card mb-4" id="chuva">
        <h2 className="acesso-card__titulo">
          <i className="bi bi-cloud-rain-heavy" /> Chuva nas últimas {HORAS_CHUVA[horas]} — {abrangencia}
        </h2>
        <p className="small text-secondary mb-2">
          {pluviometros.length} postos pluviométricos com leitura · {comChuva} com chuva · {acimaLimite.length} acima de {m(LIMITE_CHUVA_MM, 0)} mm
        </p>
        {(chuva.falhou || chuvaMunicipios.falhou) && (
          <div className="alert alert-warning py-2 small">O SIBH não respondeu agora; a chuva usa a última cópia disponível do acumulado.</div>
        )}
        <Lista titulo={`Postos com chuva acima de ${m(LIMITE_CHUVA_MM, 0)} mm, do maior para o menor volume (${acimaLimite.length})`}>
          {acimaLimite.length ? (
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 dc-tabela">
                <thead>
                  <tr>
                    <th rowSpan={2}>UGRHI</th>
                    <th rowSpan={2}>Posto</th>
                    <th rowSpan={2}>Município</th>
                    <th className="text-end">Chuva</th>
                  </tr>
                  <tr className="linha-unidades">
                    <th className="text-end">mm</th>
                  </tr>
                </thead>
                <tbody>
                  {acimaLimite.map((c) => (
                    <tr key={c.id}>
                      <td className="text-nowrap">
                        <strong>{c.u}</strong> {UGRHIS[c.u] ?? ''}
                      </td>
                      <td>
                        <strong>{c.p}</strong> {c.n}
                      </td>
                      <td>{c.c}</td>
                      <td className="text-end fw-semibold">{m(c.v, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mb-0 text-secondary">
              Nenhum posto com chuva acima de {m(LIMITE_CHUVA_MM, 0)} mm nas últimas {HORAS_CHUVA[horas]}.
            </p>
          )}
        </Lista>
        <Lista titulo={`Municípios com os maiores acumulados (${chuvaMunicipios.municipios.length})`}>
          {chuvaMunicipios.municipios.length ? (
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0 dc-tabela">
                <thead>
                  <tr>
                    <th rowSpan={2} className="text-end">
                      #
                    </th>
                    <th rowSpan={2}>Município</th>
                    <th rowSpan={2}>Regional</th>
                    <th rowSpan={2}>UGRHI</th>
                    <th className="text-end">Chuva</th>
                    <th rowSpan={2}>Posto com o maior acumulado</th>
                  </tr>
                  <tr className="linha-unidades">
                    <th className="text-end">mm</th>
                  </tr>
                </thead>
                <tbody>
                  {chuvaMunicipios.municipios.map((c, i) => (
                    <tr key={c.cidade}>
                      <td className="text-end text-secondary">{i + 1}</td>
                      <td className="fw-semibold">{c.cidade}</td>
                      <td className="text-nowrap">{nomeRegionalDoPonto(c.lat, c.lng)}</td>
                      <td>{nomeUgrhi(c.ugrhi)}</td>
                      <td className="text-end fw-semibold">{m(c.v, 1)}</td>
                      <td>{c.posto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mb-0 text-secondary">
              Nenhum município com chuva registrada nas últimas {HORAS_CHUVA[horas]}
              {ugrhiEscolhida !== null && ` na ${nomeUgrhi(ugrhiEscolhida)}`}.
            </p>
          )}
          <p className="small text-secondary mt-2 mb-0">O acumulado do município é o do pluviômetro que mais registrou chuva nele.</p>
        </Lista>
      </section>

      <section className="acesso-card mb-4" id="regionais">
        <h2 className="acesso-card__titulo">
          <i className="bi bi-shield-shaded" /> Regionais da Defesa Civil
        </h2>
        <div className="row g-3">
          <div className="col-xl-7">
            <MapaRegionais regionais={regionaisMapa} postos={postosMapa} />
            <p className="small text-secondary mt-1 mb-0">
              Triângulos: pontos monitorados, na cor da situação. O número ao lado do nome da regional é a quantidade de pontos fora do normal. Clique
              em um ponto ou em uma regional para ver os detalhes.
            </p>
          </div>
          <div className="col-xl-5">
            <div className="table-responsive dc-regionais">
              <table className="table table-sm align-middle mb-0 dc-tabela">
                <thead>
                  <tr>
                    <th>Regional</th>
                    <th>Situação</th>
                    <th className="text-end">Pontos</th>
                    <th>Fora do normal</th>
                  </tr>
                </thead>
                <tbody>
                  {regionaisTabela.map((r) => (
                    <tr key={r.nome}>
                      <td className="fw-semibold text-nowrap">{r.nome}</td>
                      <td>{r.pior ? <span className={`dc-selo dc-selo--${r.pior}`}>{SITUACOES[r.pior]}</span> : <span className="text-secondary">sem ponto</span>}</td>
                      <td className="text-end">{r.total}</td>
                      <td>
                        {r.fora ? (
                          <span className="d-flex flex-wrap gap-1">
                            {GRAVES.filter((k) => r.contagem[k]).map((k) => (
                              <span
                                key={k}
                                className={`dc-selo dc-selo--${k}`}
                                title={r.lista
                                  .filter((p) => p.situacao === k)
                                  .map((p) => `${p.prefixo} ${p.nome}`)
                                  .join('; ')}
                              >
                                {r.contagem[k]} {SITUACOES[k].toLocaleLowerCase('pt-BR')}
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small text-secondary mt-2 mb-0">
              Divisas de <code>regionais_defesa_civil.geojson</code>. As subdivisões I-2.1/I-2.2 e M-4.1/M-4.2 não têm divisa traçada entre si no arquivo e
              aparecem juntas.
              {semRegional > 0 &&
                ` ${semRegional} ${semRegional === 1 ? 'ponto está sem coordenada no SIBH e não entra' : 'pontos estão sem coordenada no SIBH e não entram'} no mapa.`}
            </p>
          </div>
        </div>
      </section>

      <h2 className="h5 mb-2" id="por-ugrhi">
        <i className="bi bi-water" /> Situação por UGRHI
      </h2>

      {mostrar.length === 0 && (
        <div className="acesso-card">
          <p className="mb-0">
            <i className="bi bi-check-circle-fill text-success" />{' '}
            {postos.length
              ? 'Todos os pontos monitorados estão em condição normal. Escolha uma UGRHI acima para ver o texto e a lista.'
              : 'Sem dados do SIBH no momento.'}
          </p>
        </div>
      )}

      {blocos.map(({ u, lista, mapa }) => {
        const fora = lista.filter((p) => p.situacao !== 'normal');
        const mesU = mesDaUgrhi(u);
        const limite = limiteUgrhi(u);
        const nFlu = mapa.estacoes.filter((e) => e.t === 'flu').length;
        const cfgMapa = {
          ugrhi: u,
          titulo: nomeUgrhi(u),
          subtitulo: `Chuva acumulada nas últimas ${HORAS_CHUVA[horas]} (postos acima de ${m(LIMITE_CHUVA_MM, 0)} mm) e estações telemétricas · ${quando}`,
          limite,
          chuva: mapa.chuva,
          estacoes: mapa.estacoes.map((e) => ({ ...e, s: situacaoPorId.get(e.id) ?? null })),
          arquivo: `mapa_ugrhi${u}_${fmtArquivo.format(geradoEm).replace(/[-:]/g, '').replace(' ', '_')}`,
          mensagem: `zap-${u}`,
        };
        // Listas fechadas: abrem ao clicar no título.
        const tabelas: [string, Posto[]][] = [];
        if (fora.length) tabelas.push([`Pontos fora do normal (${fora.length})`, fora]);
        if (lista.length) tabelas.push([`Todos os ${lista.length} pontos monitorados`, lista]);
        // Chuva acumulada no período escolhido, do maior para o menor.
        const periodoChuva = `nas últimas ${HORAS_CHUVA[horas]}`;
        const tabelasChuva: [string, PontoChuva[]][] = [];
        if (mapa.chuva.length) tabelasChuva.push([`Chuva acima de ${m(LIMITE_CHUVA_MM, 0)} mm ${periodoChuva} — ${mapa.chuva.length} ${mapa.chuva.length === 1 ? 'posto' : 'postos'}`, mapa.chuva]);
        if (mapa.chuva_todos.length) tabelasChuva.push([`Chuva ${periodoChuva} — ${mapa.chuva_todos.length === 1 ? 'o único posto pluviométrico' : `todos os ${mapa.chuva_todos.length} postos pluviométricos`} com leitura`, mapa.chuva_todos]);

        return (
          <section key={u} className={`acesso-card mb-3 dc-ugrhi dc-ugrhi--${pior(lista)}`}>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <h2 className="h5 mb-0">{nomeUgrhi(u)}</h2>
              <div className="d-flex flex-wrap gap-1">
                {ORDEM.map((k) => {
                  const n = lista.filter((p) => p.situacao === k).length;
                  return n ? (
                    <span key={k} className={`dc-selo dc-selo--${k}`}>
                      {n} {SITUACOES[k].toLocaleLowerCase('pt-BR')}
                    </span>
                  ) : null;
                })}
              </div>
            </div>

            <ChuvaMes c={mesU} onde="a UGRHI" />

            <div className="row g-3 mb-3">
              {limite && (
                <div className="col-xl-7">
                  <div className="dc-mapa-bloco">
                    <div className="small mb-2">
                      <strong>
                        <i className="bi bi-map" /> Mapa da UGRHI
                      </strong>{' '}
                      — {mapa.chuva.length} {mapa.chuva.length === 1 ? 'posto' : 'postos'} com chuva acima de {m(LIMITE_CHUVA_MM, 0)} mm nas últimas{' '}
                      {HORAS_CHUVA[horas]}
                      {mapa.chuva[0] ? ` (máx. ${m(mapa.chuva[0].v, 1)} mm)` : ''} · {mapa.estacoes.length - nFlu} pluviométricas e {nFlu} fluviométricas
                      telemétricas
                    </div>
                    {mapa.falhas.length > 0 && (
                      <div className="alert alert-warning py-2 small mb-2">
                        O SIBH não respondeu agora ({mapa.falhas.join(', ')}); o mapa usa a última cópia disponível.
                      </div>
                    )}
                    <div
                      className="dc-mapa"
                      id={`mapa-${u}`}
                      data-dc-mapa={JSON.stringify(cfgMapa)}
                      role="img"
                      aria-label={`Mapa da ${nomeUgrhi(u)} com chuva acumulada e estações telemétricas`}
                    />
                    <div className="d-flex flex-wrap gap-2 mt-2">
                      <button type="button" className="btn btn-sm btn-success" data-dc-enviar={`mapa-${u}`}>
                        <i className="bi bi-whatsapp" /> Enviar mapa + mensagem
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" data-dc-baixar={`mapa-${u}`}>
                        <i className="bi bi-download" /> Baixar mapa (imagem)
                      </button>
                    </div>
                    <p className="small text-secondary mt-1 mb-0" data-dc-aviso={`mapa-${u}`} hidden />
                  </div>
                </div>
              )}
              <div className={limite ? 'col-xl-5' : 'col-12'}>
                <ul className="nav nav-tabs dc-abas" role="tablist">
                  <li className="nav-item" role="presentation">
                    <button className="nav-link active" type="button" role="tab" data-bs-toggle="tab" data-bs-target={`#aba-zap-${u}`} aria-controls={`aba-zap-${u}`} aria-selected="true">
                      <i className="bi bi-whatsapp dc-zap-icone" /> WhatsApp
                    </button>
                  </li>
                  <li className="nav-item" role="presentation">
                    <button className="nav-link" type="button" role="tab" data-bs-toggle="tab" data-bs-target={`#aba-texto-${u}`} aria-controls={`aba-texto-${u}`} aria-selected="false">
                      <i className="bi bi-megaphone" /> Comunicado
                    </button>
                  </li>
                </ul>
                <div className="tab-content dc-abas__conteudo">
                  <div className="tab-pane fade show active" id={`aba-zap-${u}`} role="tabpanel">
                    <label className="form-label small text-secondary" htmlFor={`zap-${u}`}>
                      Mensagem com ícones; *negrito* aparece em negrito no WhatsApp.
                    </label>
                    <MensagemZap
                      key={`${situacao.gerado_em}-${tipo}-${horas}`}
                      id={`zap-${u}`}
                      partes={partesWhatsapp(
                        lista,
                        nomeUgrhi(u),
                        situacao.gerado_em,
                        [textoChuvaWhatsapp(mapa.chuva, horas), ...(temChuvaMes(mesU) ? [textoChuvaMesWhatsapp(mesU)] : [])].join('\n\n'),
                        tipo,
                      )}
                      padrao={FORA_DO_NORMAL}
                    />
                  </div>
                  <div className="tab-pane fade" id={`aba-texto-${u}`} role="tabpanel">
                    <p className="small text-secondary mb-2">
                      Texto corrido, para e-mail ou ofício. Clique para corrigir; ao copiar, o negrito vai junto.
                    </p>
                    <Comunicado
                      key={situacao.gerado_em}
                      titulo={`Situação dos ${TITULO_TIPO[tipo].toLocaleLowerCase('pt-BR')} — ${nomeUgrhi(u)}`}
                      quando={`Dados de ${quando}`}
                      texto={[texto(lista, (t) => `**${t}**`), textoChuvaMes(mesU, 'na UGRHI')].filter(Boolean).join('\n\n')}
                    />
                  </div>
                </div>
              </div>
            </div>

            {tabelas.map(([titulo, linhas]) => (
              <Lista key={titulo} titulo={titulo}>
                <TabelaPontos linhas={linhas} regional={nomeRegional} />
              </Lista>
            ))}

            {tabelasChuva.map(([titulo, linhas]) => (
              <Lista key={titulo} titulo={titulo}>
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0 dc-tabela">
                    <thead>
                      <tr>
                        <th rowSpan={2}>Posto</th>
                        <th rowSpan={2}>Município</th>
                        <th rowSpan={2}>Regional</th>
                        <th className="text-end">Chuva</th>
                      </tr>
                      <tr className="linha-unidades">
                        <th className="text-end">mm</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linhas.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <strong>{c.p}</strong> {c.n}
                          </td>
                          <td>{c.c}</td>
                          <td className="text-nowrap">{nomeRegionalDoPonto(c.lat, c.lng)}</td>
                          <td className="text-end fw-semibold">{m(c.v, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Lista>
            ))}
          </section>
        );
      })}

      <p className="small text-secondary">
        Fonte: SIBH — SP Águas. &quot;Acima da cota&quot; = quanto o nível passou da cota da situação. A tendência compara a última leitura
        com a de cerca de 1 h antes. Nível e hora são os da última leitura de cada posto: parte das estações transmite com 1 a 3 h de atraso.
      </p>

      {/* "Copiar" e "Abrir no WhatsApp" agora ficam no MensagemZap; o mapa ainda é o script do Leaflet */}
      <ScriptsLegado scripts={['/acesso/vendor/leaflet/leaflet.js', '/acesso/js/defesa-civil-mapa.js']} />
    </>
  );
}
