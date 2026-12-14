# Chatbot engine

1. Preserve original text for presentation. Normalize a matching copy with language-aware rules covering Arabic diacritics, tatweel and letter variants, and English case and punctuation. Evaluate impact on meaning.
2. Tokenize mixed-script text, detect intent and extract typed entities with auditable rules and confidence scores.
3. Retrieve candidates from a curated bilingual knowledge base using PostgreSQL FTS where appropriate. Rank lexical matches with TF-IDF and cosine similarity. Evaluate Arabic tokenization and search configuration with fixtures.
4. Use bounded conversation context and authorized memory to resolve references. Keep durable history in backend storage.
5. Select sourced content, render a template, or ask a clarifying question when confidence is low. Record feedback and measure retrieval quality using labeled queries and held-out examples.

The retrieval baseline ranks existing material and composes grounded replies. A generative LLM predicts tokens from learned parameters and can synthesize novel text. See the [NLP evaluation roadmap](../research/NLP_ROADMAP.md) and [separate model research milestones](../research/LLM_RESEARCH.md).
