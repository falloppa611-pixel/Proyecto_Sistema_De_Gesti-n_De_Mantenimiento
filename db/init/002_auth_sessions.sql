-- Prototype credentials for synthetic seed accounts only. Demo password: SgmDemo!2026
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
UPDATE users SET password_hash = 'scrypt$6d2fd8ac286a2a6ac0a2fab844e509bd$70e2b9bfe68dae63c257478f5cf0fcc9e1d0c2495efe1ec0e516066ed23b103280e7241809b9e701a9c925d7d8ec94b89612f54385e22f48fe1f7c9445a45723' WHERE institutional_code = 'EST-001' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$593379f614f58e25e3c7b6a9981ee220$f8faf43445bb2be5e3047409a385dd775f8d30b618dd52fd651149987936483af3010427dd95735db564d3cd0c86e194cc7ac45dbda8af918799d7149d11c609' WHERE institutional_code = 'DOC-001' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$8850dda8c69512bbfc279e033affbf8b$c96a8c11b7d3839f67cb900ef73d00a41ccc3acb9cf5e8a53b90927dfafc1e7307b8b9c988f85a0bfaebf277c61bdc9212fae02c5623bb891a836948f727f990' WHERE institutional_code = 'PER-001' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$3002285c1b6cb396eb0748ab8ac38dc4$2377e723a8f1cb00a1e924ace7c833c19b9b554e6dd7de66bb3f8f7af6a153164c2d43f9c7d687d0faea4f783462fe0ad1a69347c6eeabbcbba2fcaf64aa7e15' WHERE institutional_code = 'TEC-ELEC-01' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$1ab24f54d4bbd76b2c522313b2695def$ed3d7f757b19b9d9ffa43fdf5954c615c1a3d531d2ab118b9eed3bfc3cd01e85f6acf64061f1746eb8f3892931134e37ce1095aaf11bd1155c0512e6cc125e62' WHERE institutional_code = 'TEC-CLIM-01' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$c12c436285691144603d2b6914aa8fa5$9806940f8e6ecb1d780e08f072378c83caf78e1517bfaf8efc56eeb7634344a4c55668d9199dd6c6972911801c8c235ed71bb85519c87c99096767fd9c7be2fb' WHERE institutional_code = 'TEC-HIG-01' AND password_hash IS NULL;
UPDATE users SET password_hash = 'scrypt$4c6441d9aff0de260fe1564409e7862c$6e98d0ad715ecb885a6e809a0cd7fa4b297d2d9b23baac7f0310483b8ee921af4a5228b62c2476041165e0192e5e6544a30075413e7975b14d2f0a24a4468501' WHERE institutional_code = 'ADM-001' AND password_hash IS NULL;
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_sessions_expiration_idx ON auth_sessions(expires_at);
CREATE TABLE IF NOT EXISTS security_audit (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(256) NOT NULL,
  status_code INTEGER NOT NULL CHECK (status_code IN (401, 403)),
  occurred_at TIMESTAMPTZ NOT NULL
);
COMMIT;
