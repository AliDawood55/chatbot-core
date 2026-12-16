CREATE TABLE chatbot.conversation_datasets (
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES chatbot.conversations(id) ON DELETE CASCADE,
  name text NOT NULL,
  format text NOT NULL CHECK (format IN ('csv', 'xlsx')),
  file_data bytea NOT NULL,
  report text NOT NULL,
  catalog jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX conversation_datasets_history ON chatbot.conversation_datasets(conversation_id, created_at, id);

CREATE TABLE chatbot.dataset_questions (
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES chatbot.conversations(id) ON DELETE CASCADE,
  question text NOT NULL,
  answer jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX dataset_questions_history ON chatbot.dataset_questions(conversation_id, created_at, id);
