import { SITUACOES, type Situacao } from './mensagem-zap';

/**
 * Notificações de mudança de estado hidrológico (Defesa Civil): regras puras,
 * sem banco nem SIBH, para a rotina de fundo (transicoes-registro.ts), as telas
 * e os testes.
 *
 * A situação de cada posto é a mesma da página da Defesa Civil (classificar() em
 * situacao-rios.ts). Uma transição é a mudança entre o último estado válido
 * guardado e o estado de uma medição válida mais nova do mesmo posto.
 */

/** Gravidade de cada estado (0 = normal … 4 = extravasamento). */
export const GRAVIDADE: Record<Situacao, number> = { normal: 0, atencao: 1, alerta: 2, emergencia: 3, extravasamento: 4 };

export type TipoTransicao = 'agravamento' | 'recuo';
export const TIPOS_TRANSICAO: Record<TipoTransicao, string> = { agravamento: 'Agravamento', recuo: 'Recuo' };

/** Medição que entra na comparação (um posto da situação dos rios). */
export type LeituraPosto = {
  id: string;
  prefixo: string;
  nome: string;
  cidade: string;
  ugrhi: number;
  situacao: Situacao;
  nivel: number;
  cota_ref: number | null;
  /** Instante da medição (s); null = medição sem horário confiável (não entra). */
  medido_em?: number | null;
};

/** Último estado válido guardado de um posto. */
export type EstadoPosto = { situacao: Situacao; nivel: number; medido_em: number };

export type NovaTransicao = {
  posto: LeituraPosto & { medido_em: number };
  anterior: EstadoPosto;
  tipo: TipoTransicao;
};

/** Margem para relógio adiantado da estação: medição "no futuro" além disso é descartada. */
const FUTURO_MAX_SEG = 15 * 60;
/**
 * Referência mais antiga que isso não conta como "estado anterior conhecido": depois
 * de uma falha longa de transmissão, a nova leitura só passa a ser a referência, sem
 * notificação (senão sairia "evoluiu de normal para extravasamento às 06h20" como se
 * fosse um salto naquele instante, quando a mudança aconteceu em algum momento da falha).
 */
export const REFERENCIA_MAX_SEG = 6 * 3600;

export const tipoTransicao = (de: Situacao, para: Situacao): TipoTransicao => (GRAVIDADE[para] > GRAVIDADE[de] ? 'agravamento' : 'recuo');

/** A medição serve para decidir o estado? (nível numérico, situação conhecida e horário plausível) */
export function leituraValida(p: LeituraPosto, agoraSeg: number): p is LeituraPosto & { medido_em: number } {
  return (
    typeof p.medido_em === 'number' &&
    Number.isFinite(p.medido_em) &&
    p.medido_em <= agoraSeg + FUTURO_MAX_SEG &&
    Number.isFinite(p.nivel) &&
    p.situacao in GRAVIDADE
  );
}

/**
 * Compara as medições com os últimos estados válidos.
 *  - posto sem estado anterior, ou com o último estado válido de mais de
 *    REFERENCIA_MAX_SEG antes da nova medição: só passa a ter estado (sem notificação);
 *  - medição igual ou mais antiga que a guardada (dado atrasado ou repetido): ignorada;
 *  - mesmo estado: só atualiza a referência (sem notificação repetida);
 *  - estado diferente, consecutivo ou não: uma transição.
 * Posto ausente da lista (sem transmissão) ou com medição inválida não muda nada:
 * a falta de dado nunca vira "retorno à normalidade".
 */
export function detectarTransicoes(
  anteriores: ReadonlyMap<string, EstadoPosto>,
  leituras: readonly LeituraPosto[],
  agoraSeg = Math.floor(Date.now() / 1000),
): { estados: (LeituraPosto & { medido_em: number })[]; transicoes: NovaTransicao[] } {
  const estados: (LeituraPosto & { medido_em: number })[] = [];
  const transicoes: NovaTransicao[] = [];
  const vistos = new Set<string>();
  for (const p of leituras) {
    if (!leituraValida(p, agoraSeg) || vistos.has(p.id)) continue;
    vistos.add(p.id);
    const antes = anteriores.get(p.id);
    if (antes && p.medido_em <= antes.medido_em) continue;
    estados.push(p);
    const conhecido = antes && p.medido_em - antes.medido_em <= REFERENCIA_MAX_SEG;
    if (conhecido && antes.situacao !== p.situacao) transicoes.push({ posto: p, anterior: antes, tipo: tipoTransicao(antes.situacao, p.situacao) });
  }
  return { estados, transicoes };
}

// ------------------------------------------------------------------ textos

const rotulo = (s: Situacao) => SITUACOES[s].toLocaleLowerCase('pt-BR');
const condicao = (s: Situacao) => (s === 'normal' ? 'normalidade' : rotulo(s));

/** "Mogi das Cruzes (Rio Tietê - Estaleiro)" → "Mogi das Cruzes (Rio Tietê – Estaleiro)". */
export const nomePosto = (nome: string) => nome.replace(/\s+/g, ' ').trim().replace(/ - /g, ' – ');

const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtDia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
const fmtDiaIso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Instante → "09h40" (São Paulo); com dia diferente de `hoje`, "09h40 de 09/12". */
function quando(t: Date, hoje: Date): string {
  const h = fmtHora.format(t).replace(':', 'h');
  return fmtDiaIso.format(t) === fmtDiaIso.format(hoje) ? h : `${h} de ${fmtDia.format(t)}`;
}

export type TransicaoTexto = { nome: string; estado_anterior: Situacao; estado_atual: Situacao; medido_em: Date };

/**
 * Frase da notificação, como a Sala de Situação escreve:
 *   recuo do extravasamento: "… saiu da condição de extravasamento, recuando para o estado de emergência às 09h40."
 *   recuo para o normal:     "… retornou à condição de normalidade às 08h30."
 *   outro recuo:             "… recuou da condição de emergência para alerta às 09h20."
 *   agravamento:             "… evoluiu da condição de atenção para alerta às 08h50."
 */
export function mensagemTransicao(t: TransicaoTexto, hoje = new Date(), destaque: (s: string) => string = (s) => s): string {
  const posto = `O posto ${destaque(nomePosto(t.nome))}`;
  const as = `às ${quando(t.medido_em, hoje)}`;
  const de = t.estado_anterior;
  const para = t.estado_atual;
  if (tipoTransicao(de, para) === 'agravamento') return `${posto} evoluiu da condição de ${condicao(de)} para ${rotulo(para)} ${as}.`;
  if (para === 'normal') return `${posto} retornou à condição de normalidade ${as}.`;
  if (de === 'extravasamento') return `${posto} saiu da condição de extravasamento, recuando para o estado de ${rotulo(para)} ${as}.`;
  return `${posto} recuou da condição de ${rotulo(de)} para ${rotulo(para)} ${as}.`;
}

// ------------------------------------------------------------------ WhatsApp

/** Ícone de cada estado (os mesmos das mensagens de situação dos rios, situacao-rios.ts EMOJIS). */
const EMOJIS: Record<Situacao, string> = { extravasamento: '🔴', emergencia: '🟣', alerta: '🟠', atencao: '🟡', normal: '🟢' };
const SETA_TIPO: Record<TipoTransicao, string> = { agravamento: '⬆️', recuo: '⬇️' };
const CABECALHO = '*SP-Águas* planilha atualizada';
const FONTE = '_Fonte: SIBH — SP Águas · Sala de Situação Alfredo Pisani_';
const UGRHI_CURTA = (u: number) => (u ? `UGRHI ${u}` : 'sem UGRHI');

export type TransicaoZap = TransicaoTexto & {
  prefixo: string;
  cidade: string;
  ugrhi: number;
  tipo: TipoTransicao;
  nivel_anterior: number;
  nivel: number;
  cota_ref: number | null;
};

const num = (v: number, casas: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Estado com a bolinha e o nome, como nos selos do card ("🟡 *Atenção*"). */
const estadoZap = (s: Situacao) => `${EMOJIS[s]} *${SITUACOES[s]}*`;

/** Linhas de uma transição: estados (bolinha e nome), a frase da notificação e o nível. */
function linhasTransicao(t: TransicaoZap, hoje: Date): string[] {
  const cota = t.cota_ref !== null ? ` · cota de ${rotulo(t.estado_atual)} ${num(t.cota_ref, 2)} m` : '';
  return [
    `${estadoZap(t.estado_anterior)} ➜ ${estadoZap(t.estado_atual)}`,
    mensagemTransicao(t, hoje, (n) => `*${n}*`),
    `     📏 ${num(t.nivel_anterior, 2)} ➜ ${num(t.nivel, 2)} m${cota}`,
    `     📍 ${t.prefixo} · ${t.cidade || '—'} (${UGRHI_CURTA(t.ugrhi)})`,
  ];
}

const fmtDiaCompleto = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Mensagem de WhatsApp com as notificações: agravamentos primeiro, depois os
 * recuos, cada grupo do mais recente para o mais antigo. Com uma notificação só,
 * sai sem o resumo. `local`: abrangência no título (ex.: "UGRHI 6 — Alto Tietê").
 */
export function textoWhatsappTransicoes(itens: readonly TransicaoZap[], opcoes: { local?: string; hoje?: Date } = {}): string {
  const hoje = opcoes.hoje ?? new Date();
  const titulo = itens.length === 1 ? '🔔 *MUDANÇA DE ESTADO HIDROLÓGICO*' : '🔔 *MUDANÇAS DE ESTADO HIDROLÓGICO*';
  const l = [CABECALHO, titulo, `📍 *${opcoes.local || 'Estado de São Paulo'}*`, `🗓️ ${fmtDiaCompleto.format(hoje)}  🕒 ${fmtHora.format(hoje).replace(':', 'h')}`];
  if (!itens.length) {
    l.push('', 'ℹ️ Nenhuma mudança de estado no período.', '', FONTE);
    return l.join('\n');
  }
  const ordenados = [...itens].sort((a, b) => b.medido_em.getTime() - a.medido_em.getTime());
  const grupos = (['agravamento', 'recuo'] as const).map((tipo) => [tipo, ordenados.filter((t) => t.tipo === tipo)] as const);
  if (itens.length > 1) {
    l.push('', `📊 *Resumo* (${itens.length} mudanças de estado)`);
    for (const [tipo, lista] of grupos) {
      if (lista.length) l.push(`${SETA_TIPO[tipo]} ${lista.length} ${tipo === 'agravamento' ? (lista.length === 1 ? 'agravamento' : 'agravamentos') : lista.length === 1 ? 'recuo' : 'recuos'}`);
    }
  }
  for (const [tipo, lista] of grupos) {
    if (!lista.length) continue;
    l.push('', `${SETA_TIPO[tipo]} *${tipo === 'agravamento' ? 'AGRAVAMENTO' : 'RECUO'}*`);
    for (const t of lista) l.push(...linhasTransicao(t, hoje));
  }
  l.push('', FONTE);
  return l.join('\n');
}
