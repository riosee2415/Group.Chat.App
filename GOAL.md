# Group.Chat 구현 Goal

LinkedIn의 깔끔하고 신뢰감 있는 디자인을 기본 레퍼런스로 삼아, 회원가입 없이 닉네임만 입력하면 바로 참여할 수 있는 실시간 단체 채팅 웹 앱을 완성한다.

LinkedIn을 그대로 복제하지 말고 블루·화이트 컬러, 절제된 카드와 테두리, 명확한 정보 계층, 익숙한 피드형 레이아웃만 채팅 서비스에 맞게 재해석한다. 데스크톱과 모바일 모두에서 빠르고 편안해야 하며, 특히 모바일 키보드와 메시지 스크롤 UX를 핵심 품질 기준으로 다룬다.

## 기술 기준

- 백엔드: NestJS 15, TypeScript, Socket.IO 기반 WebSocket
- 프론트엔드: Next.js App Router, React, TypeScript
- 스타일: Tailwind CSS, shadcn/ui 구조
- 아이콘: `lucide-react`
- 애니메이션: CSS를 우선하고, 필요한 컴포넌트에만 `framer-motion` 사용
- 기본 컴포넌트 경로: `components/ui`
- 기본 전역 스타일 경로: `app/globals.css`
- 공용 유틸리티 경로: `lib/utils.ts`
- `@/*` 경로 별칭이 위 경로들을 가리키도록 설정
- 이미지는 실제로 필요한 경우에만 검증된 Unsplash 이미지 사용
- 현재 저장소가 비어 있거나 위 구성을 지원하지 않으면 공식 CLI로 최소 구성을 먼저 만든다.

예상 초기 설정:

```bash
npx create-next-app@latest web --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*"
npx shadcn@latest init
npx shadcn@latest add button
npm install lucide-react framer-motion socket.io-client
```

NestJS 앱은 별도 `server` 디렉터리에 구성한다. 실제 NestJS 15 패키지가 설치 가능한지 패키지 레지스트리에서 확인하고, 설치할 수 없다면 임의로 다른 버전을 사용하지 말고 그 사실과 선택 가능한 대안을 먼저 보고한다.

`components/ui`는 shadcn 컴포넌트와 아래 디자인 레퍼런스를 일관된 import 경로로 관리하기 위해 유지한다. 초기 프로젝트 설정이 다른 기본 경로를 만들더라도 `components.json`의 alias와 TypeScript path alias를 맞춘 뒤 이 경로를 사용한다.

## 핵심 사용자 흐름

1. 사용자가 앱에 접속한다.
2. 회원가입, 이메일, 비밀번호 없이 닉네임만 입력한다.
3. 닉네임 유효성 검사를 통과하면 단체 채팅방에 입장한다.
4. 여러 브라우저 세션에서 메시지와 접속 상태가 실시간으로 동기화된다.
5. 네트워크가 잠시 끊겨도 상태를 명확히 보여주고 자동 재연결한다.
6. 새로고침해도 로컬에 저장된 닉네임을 다시 사용할 수 있다.

MVP는 하나의 공개 단체 채팅방만 제공한다. 계정, 비밀번호, 소셜 로그인, 친구, DM, 파일 업로드, 이모지 피커, 다중 채팅방, 관리자 화면은 만들지 않는다.

## 기능 요구사항

### 닉네임 입장

- 앞뒤 공백 제거, 빈 값, 허용 길이, 허용 문자 등 기본 검증을 클라이언트와 서버 양쪽에서 수행한다.
- 사용 중인 닉네임 충돌 정책을 서버에서 일관되게 처리하고 사용자에게 이해하기 쉬운 오류를 표시한다.
- 닉네임은 브라우저 로컬 저장소에 보관한다.
- 닉네임 변경과 채팅방 나가기 기능을 제공한다.
- 입장 처리 중에는 중복 제출을 막고 연결 상태를 보여준다.

### 실시간 채팅

- NestJS WebSocket Gateway와 Socket.IO를 사용한다.
- 메시지 송수신, 입장·퇴장 시스템 메시지, 현재 접속자 수를 실시간 반영한다.
- 메시지에 고유 ID, 닉네임, 내용, 서버 기준 전송 시각을 포함한다.
- 자신의 메시지와 다른 사용자의 메시지를 시각적으로 구분한다.
- 빈 메시지, 과도하게 긴 메시지, 지나친 연속 전송을 서버에서 제한한다.
- WebSocket payload는 DTO와 ValidationPipe로 검증한다.
- 연결 중, 연결됨, 재연결 중, 연결 끊김 상태를 헤더나 상태 배지로 명확하게 표시한다.
- 전송 중인 메시지는 낙관적으로 표시할 수 있지만, 실패 상태와 재전송 동작을 제공한다.
- 재연결이나 재전송 때 중복 메시지가 표시되지 않도록 클라이언트 메시지 ID를 사용한다.
- 메시지 내용은 텍스트로 렌더링하고 임의 HTML을 실행하지 않는다.

### 메시지 스크롤

- 최초 입장 시 최신 메시지를 보여준다.
- 사용자가 하단 근처에 있을 때만 새 메시지를 따라 자연스럽게 스크롤한다.
- 사용자가 이전 메시지를 읽으려고 위로 올라간 경우 새 메시지가 와도 현재 위치를 강제로 바꾸지 않는다.
- 이때 `새 메시지 N개` 또는 `최신 메시지로 이동` 플로팅 버튼을 표시한다.
- 버튼을 누르거나 사용자가 직접 메시지를 보내면 최신 메시지로 이동한다.
- DOM 측정에는 하단 sentinel과 `IntersectionObserver`를 우선 사용한다.
- 긴 대화에서도 불필요한 전체 목록 재렌더링을 줄인다. 실제 성능 문제가 확인되기 전에는 가상화 라이브러리를 추가하지 않는다.

## 모바일 UX 기준

- 모바일 우선 반응형 레이아웃을 구현한다.
- 모든 입력 요소의 실제 글자 크기를 최소 `16px`로 설정해 iOS Safari 포커스 확대를 방지한다.
- 사용자 접근성을 해치는 `user-scalable=no`나 과도한 확대 제한은 사용하지 않는다.
- 화면 높이는 `100dvh`와 `env(safe-area-inset-*)`를 고려한다.
- 모바일 키보드가 열려도 메시지 입력창이 가려지지 않아야 한다. CSS만으로 부족한 브라우저에서만 Visual Viewport API를 최소한으로 사용한다.
- 입력창은 하단에 안정적으로 고정하고 iPhone 홈 인디케이터 영역에 충분한 여백을 둔다.
- 터치 대상은 최소 44×44px 수준으로 제공한다.
- 데스크톱은 Enter 전송, Shift+Enter 줄바꿈을 지원한다.
- 모바일에서는 키보드의 전송 액션과 화면 전송 버튼이 모두 자연스럽게 동작해야 한다.
- 포커스 표시, 키보드 탐색, 색상 대비, ARIA label, `prefers-reduced-motion`을 지원한다.

## 화면 구성

### 입장 화면

- 전체 배경은 아래 `SpotlightBackground`를 사용해 제공된 레퍼런스와 동일한 3중 스포트라이트 움직임을 구현한다.
- 서비스 이름과 짧은 가치 제안
- 닉네임 입력 필드
- `채팅 시작하기` CTA
- 연결 또는 입장 처리 상태
- 아래 `MorphingText`를 헤드라인의 절제된 강조 요소로 사용할 수 있다.
- `ParticleButton`은 입장 CTA 성공 피드백에만 사용한다. 메시지 전송 버튼에는 반복적인 파티클 효과를 사용하지 않는다.

### 채팅 화면

- 입장 화면과 동일한 `SpotlightBackground`를 앱 셸 배경으로 유지하고, 메시지 영역은 반투명 카드와 충분한 대비로 읽기 쉽게 만든다.
- 상단 헤더: 서비스 이름, 연결 상태, 접속자 수, 닉네임 변경/나가기 메뉴
- 중앙: 스크롤 가능한 메시지 목록, 날짜 구분선, 시스템 메시지, 빈 상태
- 하단: 자동 높이 조절 메시지 입력창, 전송 버튼, 전송 상태
- 새 메시지가 쌓였을 때 최신 메시지 이동 플로팅 버튼
- 로딩, 연결 끊김, 재연결, 전송 실패, 빈 상태에 명확하고 짧은 피드백

### 애니메이션 사용 원칙

- 아래 컴포넌트는 디자인 레퍼런스이며 제품 맥락에 맞게 적용한다.
- `SpotlightBackground`: 앱 전체 배경에 사용하며, 제공된 세 스포트라이트의 이동·회전·속도·지연 값을 그대로 유지한다.
- `MorphingText`: 입장 화면의 짧은 문구 전환에 한정한다.
- `AI Loader`: 최초 앱 준비 또는 채팅방 입장처럼 짧은 대기에만 사용하며, 무기한 전체 화면을 가리지 않는다.
- `ParticleButton`: 일회성 입장 성공에만 사용한다.
- `prefers-reduced-motion` 사용자는 모핑, 회전, 파티클을 정적인 표현으로 대체한다.
- 애니메이션 때문에 입력, 전송, 탐색이 늦어지면 즉시 상호작용을 우선한다.

## 디자인 레퍼런스 컴포넌트

아래 코드를 `components/ui`에 통합한다. 공개 props와 시각적 의도는 유지하되, TypeScript 오류를 숨기기 위한 `@ts-nocheck`는 제거하고 타입을 정상화한다. 사용하지 않는 import를 제거하고, 이벤트 콜백 누락·0으로 나누기·렌더 중 비결정적 난수처럼 명백한 결함은 수정한다. 기존 shadcn `Button`이 있다면 다시 작성하지 않고 재사용한다.

### `components/ui/spotlight-background.tsx`

앱의 공통 배경으로 사용한다. 아래 애니메이션 값은 레퍼런스와 동일하게 유지한다.

```tsx
"use client";

import type { HTMLMotionProps } from "framer-motion";
import { motion } from "framer-motion";
import type { ReactNode } from "react";

function Spotlight({ className = "", ...props }: HTMLMotionProps<"div">) {
  return <motion.div aria-hidden="true" className={`spotlight ${className}`} {...props} />;
}

interface SpotlightBackgroundProps {
  children: ReactNode;
}

export default function SpotlightBackground({ children }: SpotlightBackgroundProps) {
  return (
    <div className="spotlight-container">
      <div className="spotlight-overlay" aria-hidden="true">
        <Spotlight
          initial={{ x: "-50%", y: "-50%", rotate: "0deg" }}
          animate={{
            x: ["-50%", "-30%", "-70%", "-50%"],
            y: ["-50%", "-70%", "-30%", "-50%"],
            rotate: ["0deg", "15deg", "-15deg", "0deg"],
          }}
          transition={{
            duration: 12,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "mirror",
          }}
          className="spotlight-left"
        />

        <Spotlight
          initial={{ x: "0%", y: "0%", rotate: "0deg" }}
          animate={{
            x: ["0%", "20%", "-20%", "0%"],
            y: ["0%", "30%", "10%", "0%"],
            rotate: ["-20deg", "0deg", "20deg", "-20deg"],
          }}
          transition={{
            duration: 15,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "mirror",
            delay: 3,
          }}
          className="spotlight-mid"
        />

        <Spotlight
          initial={{ x: "0%", y: "0%", rotate: "10deg" }}
          animate={{
            x: ["0%", "-30%", "10%", "0%"],
            y: ["0%", "-20%", "20%", "0%"],
            rotate: ["10deg", "-10deg", "25deg", "10deg"],
          }}
          transition={{
            duration: 18,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "mirror",
            delay: 5,
          }}
          className="spotlight-right"
        />
      </div>

      <div className="spotlight-content">{children}</div>
    </div>
  );
}
```

제공된 컴포넌트는 클래스 스타일을 포함하지 않으므로 `app/globals.css`에 다음 배경 스타일을 추가한다. 스포트라이트는 콘텐츠의 포인터 이벤트를 가로채지 않아야 한다.

```css
.spotlight-container {
  position: relative;
  min-height: 100dvh;
  overflow: hidden;
  isolation: isolate;
  background:
    radial-gradient(circle at top, rgb(30 64 175 / 22%), transparent 48%),
    linear-gradient(180deg, #09142d 0%, #07101f 48%, #020617 100%);
}

.spotlight-overlay {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}

.spotlight {
  position: absolute;
  width: min(72rem, 95vw);
  height: min(72rem, 120vh);
  border-radius: 9999px;
  filter: blur(72px);
  will-change: transform;
}

.spotlight-left {
  top: -26%;
  left: -28%;
  opacity: 0.72;
  background: radial-gradient(circle, rgb(56 189 248 / 52%) 0%, rgb(37 99 235 / 20%) 45%, transparent 70%);
}

.spotlight-mid {
  top: -48%;
  left: 20%;
  opacity: 0.58;
  background: radial-gradient(circle, rgb(96 165 250 / 50%) 0%, rgb(29 78 216 / 18%) 48%, transparent 72%);
}

.spotlight-right {
  top: -18%;
  right: -32%;
  opacity: 0.64;
  background: radial-gradient(circle, rgb(34 211 238 / 40%) 0%, rgb(30 64 175 / 18%) 48%, transparent 72%);
}

.spotlight-content {
  position: relative;
  z-index: 1;
  min-height: 100dvh;
}

@media (prefers-reduced-motion: reduce) {
  .spotlight { transform: none !important; }
}
```

사용 예시:

```tsx
import SpotlightBackground from "@/components/ui/spotlight-background";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <SpotlightBackground>{children}</SpotlightBackground>;
}
```

### `components/ui/liquid-text.tsx`

```tsx
"use client";

import { useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const morphTime = 1.5;
const cooldownTime = 0.5;

const useMorphingText = (texts: string[]) => {
  const textIndexRef = useRef(0);
  const morphRef = useRef(0);
  const cooldownRef = useRef(0);
  const timeRef = useRef(new Date());
  const text1Ref = useRef<HTMLSpanElement>(null);
  const text2Ref = useRef<HTMLSpanElement>(null);

  const setStyles = useCallback((fraction: number) => {
    const [current1, current2] = [text1Ref.current, text2Ref.current];
    if (!current1 || !current2 || texts.length === 0) return;

    const safeFraction = Math.max(0.001, Math.min(fraction, 0.999));
    current2.style.filter = `blur(${Math.min(8 / safeFraction - 8, 100)}px)`;
    current2.style.opacity = `${Math.pow(safeFraction, 0.4) * 100}%`;

    const invertedFraction = 1 - safeFraction;
    current1.style.filter = `blur(${Math.min(8 / invertedFraction - 8, 100)}px)`;
    current1.style.opacity = `${Math.pow(invertedFraction, 0.4) * 100}%`;
    current1.textContent = texts[textIndexRef.current % texts.length];
    current2.textContent = texts[(textIndexRef.current + 1) % texts.length];
  }, [texts]);

  const doMorph = useCallback(() => {
    morphRef.current -= cooldownRef.current;
    cooldownRef.current = 0;
    let fraction = morphRef.current / morphTime;

    if (fraction > 1) {
      cooldownRef.current = cooldownTime;
      fraction = 1;
    }

    setStyles(fraction);
    if (fraction === 1) textIndexRef.current++;
  }, [setStyles]);

  const doCooldown = useCallback(() => {
    morphRef.current = 0;
    const [current1, current2] = [text1Ref.current, text2Ref.current];
    if (!current1 || !current2) return;
    current2.style.filter = "none";
    current2.style.opacity = "100%";
    current1.style.filter = "none";
    current1.style.opacity = "0%";
  }, []);

  useEffect(() => {
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const newTime = new Date();
      const dt = (newTime.getTime() - timeRef.current.getTime()) / 1000;
      timeRef.current = newTime;
      cooldownRef.current -= dt;
      if (cooldownRef.current <= 0) doMorph();
      else doCooldown();
    };

    animate();
    return () => cancelAnimationFrame(animationFrameId);
  }, [doMorph, doCooldown]);

  return { text1Ref, text2Ref };
};

interface MorphingTextProps {
  className?: string;
  texts: string[];
}

function Texts({ texts }: Pick<MorphingTextProps, "texts">) {
  const { text1Ref, text2Ref } = useMorphingText(texts);
  return (
    <>
      <span className="absolute inset-x-0 top-0 m-auto inline-block w-full" ref={text1Ref} />
      <span className="absolute inset-x-0 top-0 m-auto inline-block w-full" ref={text2Ref} />
    </>
  );
}

function SvgFilters() {
  return (
    <svg aria-hidden="true" className="hidden" preserveAspectRatio="xMidYMid slice">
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
  );
}

function MorphingText({ texts, className }: MorphingTextProps) {
  return (
    <div
      className={cn(
        "relative mx-auto h-16 w-full max-w-screen-md text-center font-sans text-[40pt] font-bold leading-none [filter:url(#threshold)_blur(0.6px)] md:h-24 lg:text-[6rem] motion-reduce:[filter:none]",
        className,
      )}
    >
      <Texts texts={texts} />
      <SvgFilters />
    </div>
  );
}

export { MorphingText };
```

권장 데이터 예시:

```tsx
<MorphingText texts={["빠르게", "가볍게", "실시간으로"]} />
```

### `components/ui/ai-loader.tsx`

원본의 시각적 방향을 유지하되 `styled-jsx`에 의존하지 않는다. 재사용 가능한 keyframe은 `app/globals.css`에 둔다.

```tsx
import type { CSSProperties } from "react";

interface LoaderProps {
  size?: number;
  text?: string;
}

export function AiLoader({ size = 180, text = "연결 중" }: LoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-[#1a3379] via-[#0f172a] to-black"
    >
      <span className="sr-only">{text}</span>
      <div
        aria-hidden="true"
        className="relative flex select-none items-center justify-center"
        style={{ width: size, height: size }}
      >
        {text.split("").map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className="animate-loader-letter inline-block text-white opacity-40 motion-reduce:animate-none"
            style={{ "--loader-delay": `${index * 0.1}s` } as CSSProperties}
          >
            {letter}
          </span>
        ))}
        <div className="animate-loader-circle absolute inset-0 rounded-full motion-reduce:animate-none" />
      </div>
    </div>
  );
}
```

`app/globals.css`에 다음 애니메이션을 추가한다.

```css
@keyframes loader-circle {
  0% {
    transform: rotate(90deg);
    box-shadow: 0 6px 12px #38bdf8 inset, 0 12px 18px #005dff inset,
      0 36px 36px #1e40af inset, 0 0 3px 1.2px rgb(56 189 248 / 30%),
      0 0 6px 1.8px rgb(0 93 255 / 20%);
  }
  50% {
    transform: rotate(270deg);
    box-shadow: 0 6px 12px #60a5fa inset, 0 12px 6px #0284c7 inset,
      0 24px 36px #005dff inset, 0 0 3px 1.2px rgb(56 189 248 / 30%),
      0 0 6px 1.8px rgb(0 93 255 / 20%);
  }
  100% {
    transform: rotate(450deg);
    box-shadow: 0 6px 12px #4dc8fd inset, 0 12px 18px #005dff inset,
      0 36px 36px #1e40af inset, 0 0 3px 1.2px rgb(56 189 248 / 30%),
      0 0 6px 1.8px rgb(0 93 255 / 20%);
  }
}

@keyframes loader-letter {
  0%, 100% { opacity: 0.4; transform: translateY(0); }
  20% { opacity: 1; transform: scale(1.15); }
  40% { opacity: 0.7; transform: translateY(0); }
}

.animate-loader-circle { animation: loader-circle 5s linear infinite; }
.animate-loader-letter {
  animation: loader-letter 3s infinite;
  animation-delay: var(--loader-delay);
}
```

### `components/ui/particle-button.tsx`

`components/ui/button.tsx`, `lib/utils.ts`, `framer-motion`, `lucide-react`가 필요하다. 클릭 시 전달받은 `onClick`을 반드시 실행하며, 비동기 성공 후에만 파티클과 `onSuccess`를 실행한다. 실패 시 성공 효과를 표시하지 않는다.

```tsx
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
  [-42, -34], [36, -48], [-28, -60], [48, -22], [-52, -12], [20, -58],
];

function SuccessParticles({ buttonRef }: { buttonRef: React.RefObject<HTMLButtonElement | null> }) {
  const rect = buttonRef.current?.getBoundingClientRect();
  if (!rect) return null;

  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  return (
    <AnimatePresence>
      {particles.map(([x, y], index) => (
        <motion.span
          aria-hidden="true"
          key={`${x}-${y}`}
          className="fixed z-50 h-1 w-1 rounded-full bg-current motion-reduce:hidden"
          style={{ left: centerX, top: centerY }}
          initial={{ scale: 0, x: 0, y: 0 }}
          animate={{ scale: [0, 1, 0], x: [0, x], y: [0, y] }}
          transition={{ duration: 0.6, delay: index * 0.06, ease: "easeOut" }}
        />
      ))}
    </AnimatePresence>
  );
}

function ParticleButton({
  children,
  onClick,
  onSuccess,
  successDuration = 1000,
  className,
  ...props
}: ParticleButtonProps) {
  const [showParticles, setShowParticles] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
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
        <MousePointerClick className="h-4 w-4" aria-hidden="true" />
      </Button>
    </>
  );
}

export { ParticleButton };
```

필요한 패키지는 실제 사용 여부와 현재 설치 상태를 확인한 뒤에만 설치한다.

```bash
npm install lucide-react framer-motion @radix-ui/react-slot class-variance-authority
```

## 구현 순서

1. 저장소와 패키지 상태를 확인한다.
2. `web`과 `server`의 최소 실행 구조를 만든다.
3. shadcn/Tailwind/TypeScript alias와 공용 스타일을 설정한다.
4. 닉네임 입장 화면과 디자인 레퍼런스 컴포넌트를 통합한다.
5. NestJS WebSocket Gateway, DTO 검증, 접속자 및 메시지 이벤트를 구현한다.
6. 채팅 UI와 모바일 키보드 대응을 구현한다.
7. 최신 메시지 자동 추적과 새 메시지 버튼 동작을 구현한다.
8. 재연결, 전송 실패, 중복 방지, 접근성 상태를 마무리한다.
9. 핵심 로직을 테스트하고 실제 모바일 크기의 브라우저에서 검증한다.

## 완료 조건

- 닉네임만으로 단체 채팅방에 입장할 수 있다.
- 두 개 이상의 브라우저 세션에서 메시지, 입장·퇴장, 접속자 수가 실시간 동기화된다.
- 연결이 끊겼다가 복구되면 상태가 표시되고 자동 재연결된다.
- 전송 실패와 재전송이 동작하며 중복 메시지가 생기지 않는다.
- 모바일 입력창 포커스 시 화면이 확대되지 않는다.
- 모바일 키보드가 열린 상태에서도 입력창과 최신 메시지를 사용할 수 있다.
- 사용자가 과거 메시지를 읽을 때 새 메시지 때문에 스크롤이 강제로 이동하지 않는다.
- 최신 메시지 이동 버튼과 하단 자동 추적이 의도대로 동작한다.
- 모션 감소 설정과 기본 키보드 접근성이 동작한다.
- lint, type-check, 테스트, 프로덕션 빌드가 통과한다.
- README에 환경 변수, 설치, 개발 실행, 빌드 실행 방법을 기록한다.

완료 후 변경 파일, 실행 방법, 주요 UX 결정, 검증 결과, 남은 제한사항만 간결하게 보고한다.
