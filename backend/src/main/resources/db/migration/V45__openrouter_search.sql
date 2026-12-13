-- Keep usage when a visitor deletes a conversation. No question text or credentials.
CREATE TABLE ai_router_question (
    turn_id uuid PRIMARY KEY,
    reader_hash text NOT NULL,
    profile text NOT NULL,
    previous_id uuid,
    created_at timestamptz NOT NULL DEFAULT current_timestamp
);
CREATE INDEX ai_router_recent ON ai_router_question(created_at);
CREATE TABLE ai_router_charge (
    id uuid PRIMARY KEY,
    turn_id uuid NOT NULL REFERENCES ai_router_question(turn_id),
    created_at timestamptz NOT NULL DEFAULT current_timestamp,
    usd numeric(18,9) NOT NULL CHECK (usd >= 0),
    settled boolean NOT NULL DEFAULT false
);
CREATE INDEX ai_router_charge_period ON ai_router_charge(created_at);
