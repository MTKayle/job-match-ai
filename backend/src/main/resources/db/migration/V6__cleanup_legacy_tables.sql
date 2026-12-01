-- =============================================================
-- V6: Clean up legacy candidate_embeddings
-- =============================================================
-- Purge obsolete table replaced by candidate_profile_embeddings & cv_embeddings
DROP TABLE IF EXISTS candidate_embeddings CASCADE;
