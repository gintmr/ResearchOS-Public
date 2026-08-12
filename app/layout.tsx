import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

const title = "Research OS — Research Control Center";
const description = "A dense, evidence-first control center for AI research projects, experiments, findings, and decisions.";
const preferenceBootstrap = `(() => {
  try {
    const root = document.documentElement;
    const savedTheme = localStorage.getItem("research-os-theme");
    const savedFont = localStorage.getItem("research-os-font");
    const savedLanguage = localStorage.getItem("research-os-language");
    document.documentElement.dataset.theme = savedTheme === "dark" || savedTheme === "light"
      ? savedTheme
      : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    root.dataset.font = savedFont || "gill";
    root.lang = savedLanguage === "en" ? "en" : "zh-CN";
  } catch {}
})();`;

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website" },
  twitter: { card: "summary", title, description },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="light" data-font="gill" suppressHydrationWarning>
      <head><script id="research-os-theme" dangerouslySetInnerHTML={{ __html: preferenceBootstrap }} /></head>
      <body>{children}</body>
    </html>
  );
}
