CREATE TABLE IF NOT EXISTS web_page (
 section text NOT NULL, slug text NOT NULL, draft jsonb NOT NULL,
 published jsonb, version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(section,slug)
);
ALTER TABLE web_page ADD COLUMN IF NOT EXISTS deleted boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS web_permission (
 email text PRIMARY KEY, sections text[] NOT NULL
);
CREATE TABLE IF NOT EXISTS web_submission (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 section text NOT NULL, kind text NOT NULL, slug text NOT NULL,
 details jsonb NOT NULL, status text NOT NULL,
 cancel_hash text UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE web_submission ADD COLUMN IF NOT EXISTS request_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS web_submission_request ON web_submission(request_hash);

CREATE TABLE IF NOT EXISTS web_research (
 id uuid PRIMARY KEY, owner_email text NOT NULL, question text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), state text NOT NULL DEFAULT 'active',
 round_no integer NOT NULL DEFAULT 1, cursor_no integer NOT NULL DEFAULT 0,
 reviewed integer NOT NULL DEFAULT 0, total integer NOT NULL DEFAULT 0,
 round_leads text[] NOT NULL DEFAULT '{}', used_leads text[] NOT NULL DEFAULT '{}',
 runtime_id text, attempt integer NOT NULL DEFAULT 0, execution jsonb NOT NULL,
 message text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS web_research_active ON web_research(owner_email) WHERE state='active';
CREATE INDEX IF NOT EXISTS web_research_history ON web_research(owner_email,created DESC);
CREATE TABLE IF NOT EXISTS web_research_text (
 job uuid NOT NULL REFERENCES web_research ON DELETE CASCADE, nr integer NOT NULL,
 collection text NOT NULL, ident text NOT NULL, title text NOT NULL, body text NOT NULL,
 last_part boolean NOT NULL, PRIMARY KEY(job,nr)
);
CREATE TABLE IF NOT EXISTS web_research_hit (
 job uuid NOT NULL REFERENCES web_research ON DELETE CASCADE, collection text NOT NULL, ident text NOT NULL,
 nr integer NOT NULL, round_no integer NOT NULL, quote text NOT NULL, reason text NOT NULL,
 PRIMARY KEY(job,collection,ident), FOREIGN KEY(job,nr) REFERENCES web_research_text(job,nr)
);
CREATE TABLE IF NOT EXISTS web_research_lead (
 job uuid NOT NULL REFERENCES web_research ON DELETE CASCADE,
 lead text NOT NULL, round_no integer NOT NULL, PRIMARY KEY(job,lead)
);

ALTER TABLE web_research ADD COLUMN IF NOT EXISTS last_batch_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS batch_limit integer NOT NULL DEFAULT 60;

-- Groups submitted ahead of the committed cursor survive a worker restart.
CREATE TABLE IF NOT EXISTS web_research_pending (
 job uuid NOT NULL REFERENCES web_research ON DELETE CASCADE,
 first_nr int NOT NULL, last_nr int NOT NULL, runtime_id text NOT NULL,
 PRIMARY KEY (job,first_nr)
);
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS timed_records integer NOT NULL DEFAULT 0;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS active_seconds double precision NOT NULL DEFAULT 0;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS report jsonb;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS report_state text NOT NULL DEFAULT '';
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS report_runtime text;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS report_attempt int NOT NULL DEFAULT 0;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS report_sources jsonb;
ALTER TABLE web_research ADD COLUMN IF NOT EXISTS generation integer NOT NULL DEFAULT 0;
