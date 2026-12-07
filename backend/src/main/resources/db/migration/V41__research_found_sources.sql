CREATE TABLE ai_search_found_source (
    turn_id uuid NOT NULL REFERENCES ai_search_turn(id) ON DELETE CASCADE,
    collection text NOT NULL,
    ident text NOT NULL,
    PRIMARY KEY (turn_id, collection, ident)
);
