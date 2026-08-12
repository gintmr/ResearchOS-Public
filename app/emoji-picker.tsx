"use client";

import { useEffect, useRef, useState } from "react";

const projectEmojis = [
  "🧪", "🧬", "🧠", "🩺", "🫀", "🫁", "🧫", "🔬",
  "🧑‍⚕️", "🧑‍🔬", "🤖", "🦾", "👁️", "📊", "📈", "🧮",
  "🧩", "🧱", "🗂️", "📝", "📚", "💡", "⚙️", "💻",
  "🚀", "🔭", "🛰️", "🌐", "🧭", "🧲", "🧰", "🧿",
];

export function EmojiPicker({ value, onChange, label }: { value?: string; onChange: (emoji: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = value || "🧪";

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return <div className="emoji-picker" ref={rootRef}>
    <button type="button" className="emoji-picker-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((current) => !current)}><span>{selected}</span><small aria-hidden="true">⌄</small></button>
    {open && <div className="emoji-picker-popover" role="listbox" aria-label={label}>
      {projectEmojis.map((emoji) => <button type="button" key={emoji} className={emoji === selected ? "selected" : ""} role="option" aria-selected={emoji === selected} aria-label={`${label}: ${emoji}`} onClick={() => { onChange(emoji); setOpen(false); }}>{emoji}</button>)}
    </div>}
  </div>;
}
