CREATE TABLE users (
 id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 balance BIGINT NOT NULL DEFAULT 0 CHECK(balance>=0),
 loadout TEXT NOT NULL DEFAULT '{}', wins INTEGER NOT NULL DEFAULT 0,
 losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE sessions (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), expires BIGINT NOT NULL
);
CREATE TABLE catalog (
 id TEXT PRIMARY KEY, slot TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0), data TEXT NOT NULL
);
CREATE TABLE ownership (
 uid TEXT REFERENCES users(id), item TEXT REFERENCES catalog(id),
 PRIMARY KEY(uid,item)
);
CREATE TABLE matches (
 id TEXT PRIMARY KEY, a TEXT NOT NULL REFERENCES users(id), b TEXT NOT NULL REFERENCES users(id),
 stake INTEGER NOT NULL CHECK(stake>=0), state TEXT NOT NULL CHECK(state IN ('locked','completed','cancelled')),
 winner TEXT REFERENCES users(id), reason TEXT, stats TEXT, created BIGINT NOT NULL,
 CHECK(a<>b), CHECK(winner IS NULL OR winner IN (a,b))
);
CREATE INDEX history_a ON matches(a,created);
CREATE INDEX history_b ON matches(b,created);
CREATE TABLE ledger (
 uid TEXT REFERENCES users(id), event TEXT NOT NULL, amount BIGINT NOT NULL, created BIGINT NOT NULL,
 PRIMARY KEY(uid,event)
);
