import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function MarkdownContent({ text }: { text: string }) {
  return <div className="markdown-content" dir="auto">
    <Markdown remarkPlugins={[remarkGfm]} disallowedElements={['img', 'input']} unwrapDisallowed
      urlTransform={url => /^https?:\/\//i.test(url) ? url : undefined}
      components={{
        a: ({ href, children }) => href
          ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
        table: ({ children }) => <div className="markdown-table"><table>{children}</table></div>,
      }}>{text}</Markdown>
  </div>;
}
