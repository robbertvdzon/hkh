-- Herverwerking van de stukken met lange documenttekst: per stuk een korte omschrijving (komt in
-- document_card.summary), een verkorte samenvatting van de hele tekst (digest) en sleutelwoorden
-- over de hele tekst met een telling. De uitkomst wordt als bundel ingelezen; wat daarbij vervangen
-- wordt blijft bewaard, zodat het inlezen terug te draaien is.
ALTER TABLE document_card
    ADD COLUMN digest        TEXT NOT NULL DEFAULT '',
    ADD COLUMN digest_source VARCHAR(60);

-- Hoe vaak het sleutelwoord in de documenttekst staat; alleen bekend voor ingelezen sleutelwoorden.
ALTER TABLE keyword_mention
    ADD COLUMN occurrences INTEGER;

CREATE TABLE document_card_replaced (
    collection         VARCHAR(40) NOT NULL,
    ident              VARCHAR(64) NOT NULL,
    replaced_by        VARCHAR(60) NOT NULL,
    summary            TEXT        NOT NULL,
    extraction_version VARCHAR(40) NOT NULL,
    model              VARCHAR(200),
    source_hash        VARCHAR(64) NOT NULL,
    error              VARCHAR(500),
    created_at         TIMESTAMPTZ NOT NULL,
    replaced_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (collection, ident, replaced_by)
);

CREATE TABLE keyword_mention_replaced (
    collection  VARCHAR(40) NOT NULL,
    ident       VARCHAR(64) NOT NULL,
    replaced_by VARCHAR(60) NOT NULL,
    normalized  TEXT        NOT NULL,
    type        VARCHAR(20) NOT NULL,
    literal     TEXT        NOT NULL,
    year_from   INTEGER,
    year_to     INTEGER,
    source      VARCHAR(10) NOT NULL
);

CREATE INDEX keyword_mention_replaced_item_idx ON keyword_mention_replaced (collection, ident, replaced_by);
