export function ChatWelcome({ title, description, suggestions, disabled = false, onSuggest }: {
  title: string; description: string; suggestions: string[]; disabled?: boolean; onSuggest: (question: string) => void;
}) {
  return <section className="start">
    <span className="brand-mark start-symbol" aria-hidden="true"><i /><i /><i /></span>
    <h1>{title}</h1>
    <p>{description}</p>
    <div className="suggestions">
      {suggestions.map((question) => <button key={question} type="button" disabled={disabled}
        onClick={() => onSuggest(question)}><span>{question}</span><i className="prompt-arrow" aria-hidden="true" /></button>)}
    </div>
  </section>;
}
