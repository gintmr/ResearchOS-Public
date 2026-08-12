"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

export function RichText({ value, inline = false, className = "" }: { value: string; inline?: boolean; className?: string }) {
  const content = value?.trim() || "—";
  const markdown = <ReactMarkdown
    remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
    rehypePlugins={[rehypeKatex]}
    skipHtml
    components={{
      a: ({ children, href, title }) => <a href={href} title={title} target="_blank" rel="noreferrer">{children}</a>,
      p: ({ children }) => inline ? <>{children}</> : <p>{children}</p>,
    }}
  >{content}</ReactMarkdown>;
  return inline
    ? <span className={`rich-text rich-text-inline ${className}`.trim()}>{markdown}</span>
    : <div className={`rich-text rich-text-block ${className}`.trim()}>{markdown}</div>;
}
