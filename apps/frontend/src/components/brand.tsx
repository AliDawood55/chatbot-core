export function Brand({ tagline }: { tagline?: string }) {
  return <div className="brand">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    <span><strong dir="ltr">Chatbot Core</strong>{tagline && <small>{tagline}</small>}</span>
  </div>;
}
