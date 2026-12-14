-- =============================================================================
-- Migração 0021: Sumário Executivo do Sistema Cantareira — operação de
-- controle de cheias (/acesso/sumario_cantareira).
--
-- Um registro por sumário elaborado. `dados` guarda o que foi coletado das
-- APIs (SIBH, SSD, Open-Meteo) por seção, com a hora da coleta: o sumário não
-- muda quando as fontes mudam depois; só a ação "Atualizar" do operador troca
-- a seção. `edicoes` guarda o que o operador escreveu ou ajustou (fica fora da
-- atualização automática). Só cria: não altera nenhuma tabela existente.
-- Pode rodar de novo.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS sumario_cantareira (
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
CREATE INDEX IF NOT EXISTS idx_sumario_cantareira_ref ON sumario_cantareira (sala_id, referencia DESC) WHERE excluido_em IS NULL;

INSERT INTO schema_migrations (versao) VALUES ('0021_sumario_cantareira') ON CONFLICT DO NOTHING;

COMMIT;
