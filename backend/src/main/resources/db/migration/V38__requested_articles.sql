ALTER TABLE ai_search_turn
    ADD COLUMN quick_first boolean NOT NULL DEFAULT false,
    ADD COLUMN article_requested boolean NOT NULL DEFAULT false;

CREATE INDEX ai_requested_article ON ai_search_turn (completed_at) WHERE article_requested AND more_available;
