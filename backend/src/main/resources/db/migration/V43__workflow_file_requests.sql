-- Verzoeken aan de workflow-app om de inhoud van een map of een aantal bestanden op te sturen, voor onderzoek op afstand. De beheerder
-- zet een verzoek klaar, de app haalt het op en levert het resultaat af. De maplijst staat hier; de bestanden zelf staan in een map van
-- de pod (weg na een herstart). Verzoeken worden na 30 dagen opgeruimd.
CREATE TABLE workflow_file_request (
    id          UUID         PRIMARY KEY,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by  VARCHAR(200) NOT NULL,
    source      VARCHAR(80)  NOT NULL,
    kind        VARCHAR(10)  NOT NULL,
    paths       JSONB        NOT NULL,
    recursive   BOOLEAN      NOT NULL DEFAULT FALSE,
    reason      VARCHAR(500),
    status      VARCHAR(10)  NOT NULL DEFAULT 'OPEN',
    picked_at   TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    computer    VARCHAR(120),
    message     TEXT,
    truncated   BOOLEAN      NOT NULL DEFAULT FALSE,
    listing     JSONB
);
CREATE INDEX workflow_file_request_created_idx ON workflow_file_request (created_at DESC);
CREATE INDEX workflow_file_request_open_idx ON workflow_file_request (source) WHERE status = 'OPEN';

CREATE TABLE workflow_file_upload (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id     UUID        NOT NULL REFERENCES workflow_file_request (id) ON DELETE CASCADE,
    path           TEXT        NOT NULL,
    status         VARCHAR(12) NOT NULL DEFAULT 'WAITING',
    message        TEXT,
    size           BIGINT,
    sha256         VARCHAR(64),
    received_bytes BIGINT      NOT NULL DEFAULT 0,
    received_at    TIMESTAMPTZ,
    UNIQUE (request_id, path)
);
