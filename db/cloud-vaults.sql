CREATE TABLE IF NOT EXISTS hush_cloud_vaults (
  account_id text PRIMARY KEY,
  vault_id uuid NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0),
  change_id uuid NOT NULL,
  archive text NOT NULL CHECK (octet_length(archive) <= 4000000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
