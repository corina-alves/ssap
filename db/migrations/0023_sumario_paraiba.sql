-- =============================================================================
-- Migração 0023: tipo de boletim do Sumário Executivo do Rio Paraíba do Sul
-- (/acesso/sumario_paraiba, Sala de Situação Vale do Paraíba).
--
-- O sumário não é guardado (como os do Tietê–Pinheiros e do Ribeira): a página
-- busca os dados nas APIs, o operador edita, gera o PDF e o cadastra como
-- boletim deste tipo, publicado pelo fluxo dos boletins. No site, os PDFs
-- publicados aparecem em /boletins/paraiba-do-sul (menu Boletins). Eventual,
-- como os outros sumários executivos: quem tem publicar_sumario publica direto.
--
-- Só insere: não altera nenhum tipo existente. Pode rodar de novo.
-- =============================================================================

BEGIN;

INSERT INTO tipos_boletim (sala_id, slug, nome, descricao, periodicidade, exige_revisao, ordem, pasta, titulo_fixo)
SELECT s.id, 'sumario-paraiba', 'Sumário Executivo — Rio Paraíba do Sul',
       'Sumário executivo do Rio Paraíba do Sul: chuva e previsão na UGRHI 02, reservatórios e usinas da bacia e pontos acima das cotas de referência.',
       'eventual', true, 20, 'sumario_paraiba', 'Sumário Executivo Rio Paraíba do Sul'
  FROM salas s
 WHERE s.slug = 'vale-paraiba'
ON CONFLICT (sala_id, slug) DO NOTHING;

INSERT INTO schema_migrations (versao) VALUES ('0023_sumario_paraiba') ON CONFLICT DO NOTHING;

COMMIT;
