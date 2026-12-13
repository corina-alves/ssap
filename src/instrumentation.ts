import type { Instrumentation } from 'next';

/**
 * Observabilidade do servidor (convenção do Next): início e encerramento da
 * aplicação, exceções sem tratamento e erros de páginas, rotas e ações — tudo
 * em JSON no stdout/stderr (src/lib/log.ts), que o Docker guarda e rotaciona.
 * Só no runtime Node e fora do `next build`.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  const { iniciarLogs } = await import('./lib/log-servidor');
  iniciarLogs();

  // Sumário Executivo Automático (Alto Tietê/Pinheiros): busca as fontes a cada 10 min e
  // grava as leituras das 07h mesmo sem visitas. SUMARIO_TP_COLETA=off desliga.
  const global_ = globalThis as { __ssapColetaTp?: ReturnType<typeof setInterval> };
  if (process.env.SUMARIO_TP_COLETA !== 'off' && !global_.__ssapColetaTp) {
    const { coletar } = await import('./lib/boletins-sala/sumario-automatico-tp');
    const rodar = () => void coletar();
    setTimeout(rodar, 30_000).unref(); // não atrasa a subida do servidor
    global_.__ssapColetaTp = setInterval(rodar, 10 * 60_000);
    global_.__ssapColetaTp.unref();
  }

  // Boletim Executivo Público — Vale do Ribeira: SIBH e Open-Meteo a cada 10 min (o cache
  // de cada fonte segura as repetições) e as leituras das 07h gravadas mesmo sem visitas.
  // BOLETIM_RIBEIRA_COLETA=off desliga.
  const globalRibeira = globalThis as { __ssapColetaRibeira?: ReturnType<typeof setInterval> };
  if (process.env.BOLETIM_RIBEIRA_COLETA !== 'off' && !globalRibeira.__ssapColetaRibeira) {
    const { coletar } = await import('./lib/boletins-sala/boletim-ribeira');
    const rodar = () => void coletar();
    setTimeout(rodar, 45_000).unref(); // depois da coleta do Tietê/Pinheiros, sem disputar o SIBH
    globalRibeira.__ssapColetaRibeira = setInterval(rodar, 10 * 60_000);
    globalRibeira.__ssapColetaRibeira.unref();
  }

  // Notificações de mudança de estado hidrológico (Defesa Civil): a cada 3 min (o prazo do
  // cache da situação dos rios), compara a nova medição de cada posto com o último estado
  // válido, esteja a página aberta ou não. Usa a mesma situação da página da Defesa Civil e
  // da página inicial (sem consulta extra ao SIBH). HIDRO_TRANSICOES=off desliga.
  const globalTransicoes = globalThis as { __ssapTransicoes?: ReturnType<typeof setInterval> };
  if (process.env.HIDRO_TRANSICOES !== 'off' && !globalTransicoes.__ssapTransicoes) {
    const { monitorarTransicoes } = await import('./lib/hidrologia/transicoes-registro');
    const rodar = () => void monitorarTransicoes();
    setTimeout(rodar, 60_000).unref(); // depois da subida, antes das outras coletas do SIBH
    globalTransicoes.__ssapTransicoes = setInterval(rodar, 3 * 60_000);
    globalTransicoes.__ssapTransicoes.unref();
  }

  // Painel de Climatologia: chuva do dia anterior de todos os pluviômetros (SIBH, API v2) — uma
  // consulta por dia, conferida a cada hora até o dia fechar. CLIMA_TELEMETRIA_COLETA=off desliga.
  const globalClima = globalThis as { __ssapColetaClima?: ReturnType<typeof setInterval> };
  if (process.env.CLIMA_TELEMETRIA_COLETA !== 'off' && !globalClima.__ssapColetaClima) {
    const { coletarRecentes } = await import('./lib/climatologia/telemetria');
    const rodar = () => void coletarRecentes();
    setTimeout(rodar, 90_000).unref(); // depois das outras coletas, sem disputar o SIBH
    globalClima.__ssapColetaClima = setInterval(rodar, 60 * 60_000);
    globalClima.__ssapColetaClima.unref();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (erro, request, contexto) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { registrarErroRequisicao } = await import('./lib/log-servidor');
  registrarErroRequisicao(erro, request, contexto);
};
