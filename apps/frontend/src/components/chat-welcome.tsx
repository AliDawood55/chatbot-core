export function ChatWelcome({ title, description, features, uploadLabel, disabled, onUpload }: {
  title: string; description: string; features: { title: string; description: string }[];
  uploadLabel: string; disabled: boolean; onUpload: () => void;
}) {
  return <section className="start">
    <span className="brand-mark start-symbol" aria-hidden="true"><i /><i /><i /></span>
    <h1>{title}</h1>
    <p>{description}</p>
    <ul className="start-features">
      {features.map(feature => <li key={feature.title}>
        <strong>{feature.title}</strong><span>{feature.description}</span>
      </li>)}
    </ul>
    <button className="dataset-attach start-upload" type="button" disabled={disabled} onClick={onUpload}>
      <i className="dataset-paperclip" aria-hidden="true" />{uploadLabel}
    </button>
  </section>;
}
