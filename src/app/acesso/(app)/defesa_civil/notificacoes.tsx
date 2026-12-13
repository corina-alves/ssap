import Link from 'next/link';
import { dataHora } from '@/lib/formato';
import { NAO_LIDAS_DIAS, type Transicao } from '@/lib/hidrologia/transicoes-registro';
import { mensagemTransicao, textoWhatsappTransicoes, TIPOS_TRANSICAO } from '@/lib/hidrologia/transicoes';
import { m, SITUACOES, UGRHIS } from '@/lib/hidrologia/situacao-rios';
import { marcarLidaAcao, marcarTodasLidasAcao } from './actions';
import { MensagemZap } from './mensagem-zap';

/** Seta verde (recuo) ou vermelha (agravamento). */
export function IndicadorTipo({ t }: { t: Pick<Transicao, 'tipo'> }) {
  const agravou = t.tipo === 'agravamento';
  return (
    <span className={`dc-notif__seta dc-notif__seta--${t.tipo}`} title={TIPOS_TRANSICAO[t.tipo]}>
      <i className={`bi ${agravou ? 'bi-arrow-up-circle-fill' : 'bi-arrow-down-circle-fill'}`} aria-hidden />
      <span className="visually-hidden">{TIPOS_TRANSICAO[t.tipo]}</span>
    </span>
  );
}

/** Estado anterior → estado atual, nos selos de cor da Defesa Civil. */
export function SelosTransicao({ t }: { t: Pick<Transicao, 'estado_anterior' | 'estado_atual'> }) {
  return (
    <span className="d-inline-flex align-items-center gap-1 text-nowrap">
      <span className={`dc-selo dc-selo--${t.estado_anterior}`}>{SITUACOES[t.estado_anterior]}</span>
      <i className="bi bi-arrow-right text-secondary" aria-label="para" />
      <span className={`dc-selo dc-selo--${t.estado_atual}`}>{SITUACOES[t.estado_atual]}</span>
    </span>
  );
}

/** Botão "marcar como lida" de uma notificação. */
export function BotaoLida({ id }: { id: number }) {
  return (
    <form action={marcarLidaAcao} className="d-inline">
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="btn btn-sm btn-outline-secondary dc-notif__lida" title="Marcar como lida">
        <i className="bi bi-check2" aria-hidden /> <span className="visually-hidden">Marcar como lida</span>
      </button>
    </form>
  );
}

/** Abre o WhatsApp com a mensagem de UMA notificação (link simples, sem JavaScript). */
export function BotaoZapNotificacao({ t, hoje }: { t: Transicao; hoje: Date }) {
  return (
    <a
      className="btn btn-sm btn-outline-success dc-notif__lida"
      href={`https://wa.me/?text=${encodeURIComponent(textoWhatsappTransicoes([t], { hoje }))}`}
      target="_blank"
      rel="noopener noreferrer"
      title="Enviar esta notificação pelo WhatsApp"
    >
      <i className="bi bi-whatsapp" aria-hidden /> <span className="visually-hidden">Enviar pelo WhatsApp</span>
    </a>
  );
}

/**
 * Mensagem de WhatsApp com várias notificações (caixa editável, "Copiar" e "Abrir no
 * WhatsApp"), numa lista que abre ao clicar no título, como as da página.
 */
export function ZapNotificacoes({ id, itens, rotulo, local, hoje }: { id: string; itens: Transicao[]; rotulo: string; local?: string; hoje: Date }) {
  if (!itens.length) return null;
  return (
    <details className="dc-detalhes">
      <summary>
        <i className="bi bi-chevron-right dc-detalhes__seta" aria-hidden />
        <span className="dc-detalhes__titulo">
          <i className="bi bi-whatsapp dc-zap-icone" aria-hidden /> {rotulo}
        </span>
        <span className="dc-detalhes__acao" aria-hidden />
      </summary>
      <label className="form-label small text-secondary" htmlFor={id}>
        Agravamentos primeiro, depois os recuos; *negrito* aparece em negrito no WhatsApp. Dá para corrigir o texto na caixa antes de enviar.
      </label>
      <MensagemZap key={itens.map((t) => t.id).join('-')} id={id} texto={textoWhatsappTransicoes(itens, { local, hoje })} />
    </details>
  );
}

const nomeUgrhi = (u: number) => (UGRHIS[u] ? `UGRHI ${u} — ${UGRHIS[u]}` : 'Sem UGRHI');

/**
 * Card "Notificações de Mudanças de Estado Hidrológico" da página da Defesa Civil:
 * sino com as não lidas do usuário, as transições mais recentes (verde = recuo,
 * vermelho = agravamento) e o atalho para o histórico completo com filtros.
 */
export function CardNotificacoes({ itens, naoLidas }: { itens: Transicao[]; naoLidas: number }) {
  const agora = new Date();
  return (
    <section className="acesso-card mb-4 dc-notif" id="notificacoes" aria-labelledby="notificacoes-titulo">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <h2 className="acesso-card__titulo mb-0" id="notificacoes-titulo">
          <span className="dc-notif__sino">
            <i className={`bi ${naoLidas ? 'bi-bell-fill' : 'bi-bell'}`} aria-hidden />
            {naoLidas > 0 && <span className="dc-notif__contador">{naoLidas > 99 ? '99+' : naoLidas}</span>}
          </span>{' '}
          Notificações de Mudanças de Estado Hidrológico{' '}
          <span className="fw-normal text-secondary small">
            ({naoLidas ? `${naoLidas} ${naoLidas === 1 ? 'não lida' : 'não lidas'}` : 'nenhuma não lida'} nos últimos {NAO_LIDAS_DIAS} dias)
          </span>
        </h2>
        <div className="d-flex flex-wrap gap-2">
          {naoLidas > 0 && (
            <form action={marcarTodasLidasAcao}>
              <button type="submit" className="btn btn-sm btn-outline-secondary">
                <i className="bi bi-check2-all" aria-hidden /> Marcar todas como lidas
              </button>
            </form>
          )}
          <Link href="/acesso/defesa_civil/notificacoes" className="btn btn-sm btn-outline-primary">
            <i className="bi bi-clock-history" aria-hidden /> Histórico completo
          </Link>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="small text-secondary mb-0">
          Nenhuma mudança de estado registrada ainda. O monitoramento compara, a cada 3 minutos, a nova medição de cada posto com o último estado válido.
        </p>
      ) : (
        <ul className="dc-notif__lista" aria-live="polite">
          {itens.map((t) => (
            <li key={t.id} className={`dc-notif__item dc-notif__item--${t.tipo}${t.lida ? '' : ' is-nova'}`}>
              <IndicadorTipo t={t} />
              <div className="dc-notif__corpo">
                <p className="dc-notif__texto">
                  {!t.lida && <span className="dc-notif__nova">Nova</span>}
                  {mensagemTransicao(t, agora)}
                </p>
                <div className="dc-notif__meta">
                  <SelosTransicao t={t} />
                  <span>
                    Nível {m(t.nivel_anterior, 2)} → <strong>{m(t.nivel, 2)} m</strong>
                  </span>
                  <span>
                    <strong>{t.prefixo}</strong> · {t.cidade || '—'} · {nomeUgrhi(t.ugrhi)}
                  </span>
                  <span title="Data e hora da medição">
                    <i className="bi bi-clock" aria-hidden /> {dataHora(t.medido_em)}
                  </span>
                </div>
              </div>
              <div className="d-flex gap-1">
                <BotaoZapNotificacao t={t} hoje={agora} />
                {!t.lida && <BotaoLida id={t.id} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ZapNotificacoes
        id="zap-notificacoes"
        itens={itens}
        hoje={agora}
        rotulo={`Mensagem para WhatsApp com ${itens.length === 1 ? 'a notificação acima' : `as ${itens.length} notificações acima`}`}
      />
    </section>
  );
}
