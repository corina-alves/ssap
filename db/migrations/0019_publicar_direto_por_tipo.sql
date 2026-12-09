-- =============================================================================
-- Migração 0019: publicar no site direto do rascunho, por tipo de boletim.
--
-- Até aqui, nos tipos com "exige revisão" (sumários, boletins mensais e os
-- diários das outras salas), o rascunho só tinha "Enviar para revisão" e
-- "Arquivar": o "Publicar no site" aparecia apenas no boletim diário. Com estas
-- permissões, quem as tem publica direto (do rascunho, da revisão ou de
-- aprovado), qualquer que seja a opção "exige revisão" do tipo:
--   publicar_boletim_diario  tipos de periodicidade diária
--   publicar_boletim_mensal  tipos de periodicidade mensal
--   publicar_sumario         sumários executivos e outros tipos eventuais
--
-- Nascem concedidas aos perfis que já publicam no site (publicar_boletim);
-- depois cada perfil é ajustado pela tela "Perfis e permissões". Só acrescenta:
-- não tira nada do que foi ajustado pelo painel. Pode rodar de novo.
-- =============================================================================

BEGIN;

INSERT INTO permissoes (slug, modulo, descricao, ordem)
SELECT v.slug, 'boletins', v.descricao, v.ordem
  FROM (VALUES
    ('publicar_boletim_diario', 'Publicar boletins diários direto no site, sem passar pela revisão', 28),
    ('publicar_boletim_mensal', 'Publicar boletins mensais direto no site, sem passar pela revisão', 29),
    ('publicar_sumario',        'Publicar sumários executivos (e outros boletins eventuais) direto no site, sem passar pela revisão', 30)
  ) AS v (slug, descricao, ordem)
 WHERE NOT EXISTS (SELECT 1 FROM permissoes p WHERE p.slug = v.slug);

INSERT INTO perfil_permissoes (perfil_id, permissao_id)
SELECT pp.perfil_id, x.id
  FROM perfil_permissoes pp
  JOIN permissoes d ON d.id = pp.permissao_id AND d.slug = 'publicar_boletim'
 CROSS JOIN permissoes x
 WHERE x.slug IN ('publicar_boletim_diario', 'publicar_boletim_mensal', 'publicar_sumario')
ON CONFLICT DO NOTHING;

INSERT INTO schema_migrations (versao) VALUES ('0019_publicar_direto_por_tipo') ON CONFLICT DO NOTHING;

COMMIT;
