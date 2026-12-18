import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownContentProps {
  content: string;
}

const normalizeMarkdown = (content: string) =>
  content.replace(/\\([*_#`~])/g, "$1");

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="ai-markdown-content cp-ai-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h2>{children}</h2>,
          h2: ({ children }) => <h3>{children}</h3>,
          h3: ({ children }) => <h4>{children}</h4>,
          p: ({ children }) => <p style={{ margin: "10px 0" }}>{children}</p>,
          ul: ({ children }) => (
            <ul style={{ paddingLeft: 24, margin: "8px 0" }}>{children}</ul>
          ),
          ol: ({ children }) => (
            <ol style={{ paddingLeft: 24, margin: "8px 0" }}>{children}</ol>
          ),
          hr: () => (
            <hr
              style={{
                border: 0,
                borderTop: "1px solid var(--border)",
                margin: "18px 0",
              }}
            />
          ),
          code: ({ children }) => (
            <code className="cp-inline-code">{children}</code>
          ),
        }}
      >
        {normalizeMarkdown(content)}
      </ReactMarkdown>
    </div>
  );
}
