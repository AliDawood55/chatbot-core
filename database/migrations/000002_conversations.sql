CREATE TABLE chatbot.conversations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES chatbot.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  next_position integer NOT NULL DEFAULT 1 CHECK (next_position > 0)
);

CREATE INDEX conversations_owner_created ON chatbot.conversations(user_id, created_at DESC, id DESC);

CREATE TABLE chatbot.messages (
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES chatbot.conversations(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (conversation_id, position)
);
