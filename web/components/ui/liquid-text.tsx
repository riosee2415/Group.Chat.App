"use client";

import { useCallback, useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const morphTime = 1.5;
const cooldownTime = 0.5;

function MorphingSpans({ texts }: { texts: string[] }) {
  const textIndexRef = useRef(0);
  const morphRef = useRef(0);
  const cooldownRef = useRef(0);
  const timeRef = useRef(new Date());
  const text1Ref = useRef<HTMLSpanElement>(null);
  const text2Ref = useRef<HTMLSpanElement>(null);

  const setStyles = useCallback(
    (fraction: number) => {
      const [current1, current2] = [text1Ref.current, text2Ref.current];
      if (!current1 || !current2 || texts.length === 0) return;
      const safeFraction = Math.max(0.001, Math.min(fraction, 0.999));
      const inverted = 1 - safeFraction;

      current2.style.filter = `blur(${Math.min(8 / safeFraction - 8, 100)}px)`;
      current2.style.opacity = `${Math.pow(safeFraction, 0.4)}`;
      current1.style.filter = `blur(${Math.min(8 / inverted - 8, 100)}px)`;
      current1.style.opacity = `${Math.pow(inverted, 0.4)}`;
      current1.textContent = texts[textIndexRef.current % texts.length];
      current2.textContent = texts[(textIndexRef.current + 1) % texts.length];
    },
    [texts],
  );

  useEffect(() => {
    let frame: number;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const now = new Date();
      const delta = (now.getTime() - timeRef.current.getTime()) / 1000;
      timeRef.current = now;
      cooldownRef.current -= delta;

      if (cooldownRef.current > 0) {
        morphRef.current = 0;
        if (text1Ref.current && text2Ref.current) {
          text2Ref.current.style.filter = "none";
          text2Ref.current.style.opacity = "1";
          text1Ref.current.style.filter = "none";
          text1Ref.current.style.opacity = "0";
        }
        return;
      }

      morphRef.current -= cooldownRef.current;
      cooldownRef.current = 0;
      let fraction = morphRef.current / morphTime;
      if (fraction > 1) {
        cooldownRef.current = cooldownTime;
        fraction = 1;
      }
      setStyles(fraction);
      if (fraction === 1) textIndexRef.current += 1;
    };

    animate();
    return () => cancelAnimationFrame(frame);
  }, [setStyles]);

  return (
    <>
      <span className="absolute inset-x-0 top-0 w-full" ref={text1Ref} />
      <span className="absolute inset-x-0 top-0 w-full" ref={text2Ref} />
    </>
  );
}

export function MorphingText({
  texts,
  className,
}: {
  texts: string[];
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  if (texts.length === 0) return null;

  return (
    <div
      className={cn(
        "relative mx-auto h-14 w-full text-center text-[2.6rem] font-bold leading-none tracking-[-0.06em] text-white [filter:url(#threshold)_blur(0.6px)] sm:h-16 sm:text-[3.45rem] motion-reduce:[filter:none]",
        className,
      )}
    >
      {reducedMotion ? <span>{texts[0]}</span> : <MorphingSpans texts={texts} />}
      <svg aria-hidden="true" className="hidden">
        <defs>
          <filter id="threshold">
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 255 -140"
            />
          </filter>
        </defs>
      </svg>
    </div>
  );
}
