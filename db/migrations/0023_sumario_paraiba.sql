-- =============================================================================
-- Migração 0023: Sumário Executivo do Rio Paraíba do Sul
-- (/acesso/sumario_paraiba, Sala de Situação Vale do Paraíba).
--
-- 1. Tabela sumario_paraiba, no molde da sumario_cantareira (0021): um registro
--    por sumário; `dados` guarda o que foi coletado das APIs (SIBH, ONS,
--    Open-Meteo) por seção, com a hora da coleta; `edicoes`, o que o operador
--    escreveu ou ajustou (fica fora da atualização automática).
-- 2. Tipo de boletim "sumario-paraiba" na sala vale-paraiba, para cadastrar e
--    publicar o PDF pelo fluxo dos boletins (no site: /boletins/paraiba-do-sul).
--    Eventual, como os outros sumários executivos.
--
-- Só cria e insere: não altera nenhuma tabela nem tipo existente. Pode rodar de novo.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS sumario_paraiba (
    id              bigint       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sala_id         integer      NOT NULL REFERENCES salas (id),
    referencia      timestamptz  NOT NULL,                 -- data e hora de referência do sumário
    status          text         NOT NULL DEFAULT 'rascunho'
                                 CHECK (status IN ('rascunho', 'emitido', 'publicado', 'arquivado')),
    dados           jsonb        NOT NULL DEFAULT '{}'::jsonb,
    edicoes         jsonb        NOT NULL DEFAULT '{}'::jsonb,
    boletim_id      bigint       REFERENCES boletins (id) ON DELETE SET NULL, -- quando publicado no site
    criado_por      integer      REFERENCES usuarios (id) ON DELETE SET NULL,
    criado_em       timestamptz  NOT NULL DEFAULT now(),
    atualizado_por  integer      REFERENCES usuarios (id) ON DELETE SET NULL,
    atualizado_em   timestamptz  NOT NULL DEFAULT now(),
    emitido_por     integer      REFERENCES usuarios (id) ON DELETE SET NULL,
    emitido_em      timestamptz,
    publicado_por   integer      REFERENCES usuarios (id) ON DELETE SET NULL,
    publicado_em    timestamptz,
    excluido_em     timestamptz
);
CREATE INDEX IF NOT EXISTS idx_sumario_paraiba_ref ON sumario_paraiba (sala_id, referencia DESC) WHERE excluido_em IS NULL;

INSERT INTO tipos_boletim (sala_id, slug, nome, descricao, periodicidade, exige_revisao, ordem, pasta, titulo_fixo)
SELECT s.id, 'sumario-paraiba', 'Sumário Executivo — Rio Paraíba do Sul',
       'Sumário executivo do Rio Paraíba do Sul: chuva e previsão na UGRHI 02, reservatórios e usinas da bacia e pontos acima das cotas de referência.',
       'eventual', true, 20, 'sumario_paraiba', 'Sumário Executivo Rio Paraíba do Sul'
  FROM salas s
 WHERE s.slug = 'vale-paraiba'
ON CONFLICT (sala_id, slug) DO NOTHING;

INSERT INTO schema_migrations (versao) VALUES ('0023_sumario_paraiba') ON CONFLICT DO NOTHING;

COMMIT;
