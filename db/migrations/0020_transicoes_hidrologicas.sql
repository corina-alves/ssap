-- =============================================================================
-- Migração 0020: notificações de mudança de estado hidrológico (Defesa Civil).
--
-- A rotina de fundo (src/instrumentation.ts → hidrologia/transicoes-registro.ts)
-- reaproveita a situação dos rios que a página da Defesa Civil já calcula
-- (situacao-rios.ts, sem consulta extra ao SIBH) e compara, posto a posto, o
-- estado da nova medição válida com o último estado válido guardado aqui:
--   hidro_estado_posto     último estado válido de cada posto (a referência);
--   hidro_transicao        cada mudança de estado (agravamento ou recuo);
--   hidro_transicao_lida   leitura das notificações, por usuário.
-- Só acrescenta; pode rodar de novo.
-- =============================================================================

BEGIN;

-- Último estado válido de cada posto fluviométrico (id do prefixo no SIBH).
-- Sem linha = posto sem estado anterior conhecido: a primeira leitura só grava
-- o estado, sem notificação. Ausência de transmissão não mexe aqui.
CREATE TABLE IF NOT EXISTS hidro_estado_posto (
    posto_id      varchar(20)   PRIMARY KEY,
    situacao      varchar(16)   NOT NULL CHECK (situacao IN ('normal', 'atencao', 'alerta', 'emergencia', 'extravasamento')),
    nivel         numeric(10, 3) NOT NULL,          -- m
    medido_em     timestamptz   NOT NULL,           -- instante da medição (não da coleta)
    atualizado_em timestamptz   NOT NULL DEFAULT now()
);

-- Mudanças de estado. Os dados do posto (prefixo, nome, município, UGRHI) ficam
-- copiados como estavam na hora, para o histórico e os filtros.
CREATE TABLE IF NOT EXISTS hidro_transicao (
    id                bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    posto_id          varchar(20)   NOT NULL,
    prefixo           varchar(40)   NOT NULL,
    nome              varchar(200)  NOT NULL,
    cidade            varchar(120)  NOT NULL DEFAULT '',
    ugrhi             smallint      NOT NULL DEFAULT 0,
    estado_anterior   varchar(16)   NOT NULL CHECK (estado_anterior IN ('normal', 'atencao', 'alerta', 'emergencia', 'extravasamento')),
    estado_atual      varchar(16)   NOT NULL CHECK (estado_atual IN ('normal', 'atencao', 'alerta', 'emergencia', 'extravasamento')),
    tipo              varchar(12)   NOT NULL CHECK (tipo IN ('agravamento', 'recuo')),
    nivel_anterior    numeric(10, 3) NOT NULL,      -- m, na medição de referência
    nivel             numeric(10, 3) NOT NULL,      -- m, na medição da transição
    cota_ref          numeric(10, 3),               -- cota do estado atual (null = normal)
    medido_anterior_em timestamptz  NOT NULL,       -- medição de referência (último estado válido)
    medido_em         timestamptz   NOT NULL,       -- medição em que a transição foi identificada
    criado_em         timestamptz   NOT NULL DEFAULT now(),
    CHECK (estado_anterior <> estado_atual)
);
-- Idempotência: uma medição de um posto gera no máximo uma notificação.
CREATE UNIQUE INDEX IF NOT EXISTS uq_hidro_transicao_medicao ON hidro_transicao (posto_id, medido_em);
CREATE INDEX IF NOT EXISTS idx_hidro_transicao_medido ON hidro_transicao (medido_em DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_hidro_transicao_ugrhi ON hidro_transicao (ugrhi, medido_em DESC);

-- Notificação lida, por usuário.
CREATE TABLE IF NOT EXISTS hidro_transicao_lida (
    usuario_id    integer  NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    transicao_id  bigint   NOT NULL REFERENCES hidro_transicao (id) ON DELETE CASCADE,
    lida_em       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, transicao_id)
);

INSERT INTO schema_migrations (versao) VALUES ('0020_transicoes_hidrologicas') ON CONFLICT DO NOTHING;

COMMIT;
