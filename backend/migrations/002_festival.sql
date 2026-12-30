CREATE TABLE daily_claims (
 uid TEXT NOT NULL REFERENCES users(id),
 local_date TEXT NOT NULL,
 claim_no INTEGER NOT NULL CHECK (claim_no > 0),
 day_no INTEGER NOT NULL CHECK (day_no BETWEEN 1 AND 7),
 amount INTEGER NOT NULL CHECK (amount = day_no * 10000),
 created BIGINT NOT NULL,
 PRIMARY KEY (uid,local_date),
 UNIQUE(uid,claim_no)
);
ALTER TABLE matches ADD COLUMN arena INTEGER NOT NULL DEFAULT 0 CHECK (arena BETWEEN 0 AND 7);
CREATE INDEX ledger_recent ON ledger(uid,created);
