import type { CSSProperties } from "react";

type LoaderStyle = CSSProperties & { "--loader-delay": string };

export function AiLoader({ size = 180, text = "연결 중" }: { size?: number; text?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-[#1a3379]/95 via-[#0f172a]/95 to-black/95 backdrop-blur-sm"
    >
      <span className="sr-only">{text}</span>
      <div
        aria-hidden="true"
        className="relative flex select-none items-center justify-center font-medium tracking-wide"
        style={{ width: size, height: size }}
      >
        {text.split("").map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className="animate-loader-letter inline-block text-white opacity-40 motion-reduce:animate-none"
            style={{ "--loader-delay": `${index * 0.1}s` } as LoaderStyle}
          >
            {letter}
          </span>
        ))}
        <div className="animate-loader-circle absolute inset-0 rounded-full motion-reduce:animate-none" />
      </div>
    </div>
  );
}
