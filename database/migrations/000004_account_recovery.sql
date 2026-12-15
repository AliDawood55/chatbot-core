ALTER TABLE chatbot.users ADD COLUMN email text UNIQUE
  CHECK (email = lower(email) AND char_length(email) <= 254);

CREATE TABLE chatbot.password_resets (
  user_id uuid PRIMARY KEY REFERENCES chatbot.users(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL CHECK (octet_length(code_hash) = 32),
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5)
);
