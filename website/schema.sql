CREATE TABLE IF NOT EXISTS web_page (
 section text NOT NULL, slug text NOT NULL, draft jsonb NOT NULL,
 published jsonb, version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(section,slug)
);
CREATE TABLE IF NOT EXISTS web_permission (
 email text PRIMARY KEY, sections text[] NOT NULL
);
CREATE TABLE IF NOT EXISTS web_submission (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 section text NOT NULL, kind text NOT NULL, slug text NOT NULL,
 details jsonb NOT NULL, status text NOT NULL,
 cancel_hash text UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);
