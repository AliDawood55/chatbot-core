ALTER TABLE chatbot.conversation_datasets
  DROP CONSTRAINT conversation_datasets_format_check,
  ADD CONSTRAINT conversation_datasets_format_check CHECK (format IN ('csv', 'xlsx', 'md'));
