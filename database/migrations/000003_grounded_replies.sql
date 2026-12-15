ALTER TABLE chatbot.messages ADD COLUMN knowledge_id text;
ALTER TABLE chatbot.messages ADD CHECK (knowledge_id IS NULL OR role = 'assistant');

CREATE TABLE chatbot.message_feedback (
  message_id uuid PRIMARY KEY REFERENCES chatbot.messages(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating IN (-1, 1)),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
