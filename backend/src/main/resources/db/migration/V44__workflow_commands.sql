-- Opdrachten die de beheerder op afstand aan de workflow-app geeft (nu bijwerken, een doorloop afmaken). De beheerder zet een opdracht klaar,
-- de app haalt hem op, voert hem uit en meldt de afloop. De app kent alleen een vaste lijst opdrachten. Na 90 dagen worden ze opgeruimd.
CREATE TABLE workflow_command (
    id          UUID         PRIMARY KEY,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by  VARCHAR(200) NOT NULL,
    source      VARCHAR(80)  NOT NULL,
    command     VARCHAR(40)  NOT NULL,
    arguments   JSONB        NOT NULL,
    status      VARCHAR(10)  NOT NULL DEFAULT 'OPEN',
    picked_at   TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    computer    VARCHAR(120),
    message     TEXT
);
CREATE INDEX workflow_command_created_idx ON workflow_command (created_at DESC);
CREATE INDEX workflow_command_open_idx ON workflow_command (source) WHERE status = 'OPEN';
