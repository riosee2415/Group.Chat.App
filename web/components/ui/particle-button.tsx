"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MousePointerClick } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ParticleButtonProps extends ButtonProps {
  onSuccess?: () => void;
  successDuration?: number;
}

const particles = [
  [-42, -34],
  [36, -48],
  [-28, -60],
  [48, -22],
  [-52, -12],
  [20, -58],
];

function SuccessParticles({
  buttonRef,
}: {
  buttonRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const rect = buttonRef.current?.getBoundingClientRect();
  if (!rect) return null;

  return (
    <AnimatePresence>
      {particles.map(([x, y], index) => (
        <motion.span
          aria-hidden="true"
          key={`${x}-${y}`}
          className="fixed z-50 h-1.5 w-1.5 rounded-full bg-sky-300 motion-reduce:hidden"
          style={{ left: rect.left + rect.width / 2, top: rect.top + rect.height / 2 }}
          initial={{ scale: 0, x: 0, y: 0 }}
          animate={{ scale: [0, 1, 0], x: [0, x], y: [0, y] }}
          transition={{ duration: 0.6, delay: index * 0.06, ease: "easeOut" }}
        />
      ))}
    </AnimatePresence>
  );
}

export function ParticleButton({
  children,
  onClick,
  onSuccess,
  successDuration = 1000,
  className,
  ...props
}: ParticleButtonProps) {
  const [showParticles, setShowParticles] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleClick: NonNullable<ButtonProps["onClick"]> = async (event) => {
    try {
      await onClick?.(event);
      setShowParticles(true);
      onSuccess?.();
      window.setTimeout(() => setShowParticles(false), successDuration);
    } catch {
      setShowParticles(false);
    }
  };

  return (
    <>
      {showParticles && <SuccessParticles buttonRef={buttonRef} />}
      <Button
        ref={buttonRef}
        onClick={handleClick}
        className={cn(
          "relative gap-2 transition-transform duration-100",
          showParticles && "scale-95",
          className,
        )}
        {...props}
      >
        {children}
        <MousePointerClick aria-hidden="true" className="size-4" />
      </Button>
    </>
  );
}
