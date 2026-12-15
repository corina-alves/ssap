-- =============================================================================
-- Migração 0022: tipo de boletim do Sumário Executivo do Sistema Cantareira.
--
-- O sumário é feito em /acesso/sumario_cantareira e publicado como os outros
-- sumários executivos: "Gerar PDF", "Cadastrar PDF como boletim" e publicação
-- pelo fluxo dos boletins. No site, os PDFs publicados aparecem em
-- /boletins/cantareira (menu Boletins). Eventual, como os outros sumários:
-- quem tem publicar_sumario publica direto.
--
-- Só insere: não altera nenhum tipo existente. Pode rodar de novo.
-- =============================================================================

BEGIN;

INSERT INTO tipos_boletim (sala_id, slug, nome, descricao, periodicidade, exige_revisao, ordem, pasta, titulo_fixo)
SELECT s.id, 'sumario-cantareira', 'Sumário Executivo — Sistema Cantareira',
       'Sumário executivo do Sistema Cantareira: operação dos reservatórios, descargas e condições dos postos a jusante nas bacias PCJ.',
       'eventual', true, 67, 'sumario_cantareira', 'Sumário Executivo Sistema Cantareira'
  FROM salas s
 WHERE s.slug = 'alfredo-pisani'
ON CONFLICT (sala_id, slug) DO NOTHING;

INSERT INTO schema_migrations (versao) VALUES ('0022_tipo_sumario_cantareira') ON CONFLICT DO NOTHING;

COMMIT;
