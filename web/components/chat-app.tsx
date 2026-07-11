"use client";

import {
  ArrowDown,
  LogOut,
  MessageCircle,
  Pencil,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { AiLoader } from "@/components/ui/ai-loader";
import { Button } from "@/components/ui/button";
import { MorphingText } from "@/components/ui/liquid-text";
import { ParticleButton } from "@/components/ui/particle-button";
import SpotlightBackground from "@/components/ui/spotlight-background";
import {
  type ChatMessage,
  shouldFollowMessage,
  upsertMessage,
  validateNickname,
} from "@/lib/chat-utils";
import { cn } from "@/lib/utils";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";
const NICKNAME_KEY = "group-chat:nickname";
const SESSION_KEY = "group-chat:session";

type Phase = "entry" | "joining" | "chat";
type ConnectionState = "connecting" | "connected" | "reconnecting" | "offline";

interface JoinResponse {
  ok: boolean;
  nickname?: string;
  messages?: ChatMessage[];
  onlineCount?: number;
  error?: string;
}

interface MessageResponse {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}

function waitForConnection(socket: Socket) {
  if (socket.connected) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("채팅 서버에 연결할 수 없어요."));
    }, 6_000);
    const cleanup = () => {
      window.clearTimeout(timeout);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("채팅 서버에 연결할 수 없어요."));
    };
    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    socket.connect();
  });
}

function readableError(error: unknown) {
  if (error instanceof Error) {
    if (error.message.includes("timeout")) return "서버 응답이 늦어지고 있어요. 다시 시도해주세요.";
    return error.message;
  }
  return "잠시 후 다시 시도해주세요.";
}

function exceptionMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") return "입력값을 확인해주세요.";
  const message = (payload as { message?: unknown }).message;
  if (typeof message === "string") return message;
  if (message && typeof message === "object") {
    const nested = (message as { message?: unknown }).message;
    if (typeof nested === "string") return nested;
  }
  return "입력값을 확인해주세요.";
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "오늘";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

function sameDay(left?: string, right?: string) {
  if (!left || !right) return false;
  return new Date(left).toDateString() === new Date(right).toDateString();
}

function initials(nickname?: string) {
  return nickname?.trim().slice(0, 1).toLocaleUpperCase() || "?";
}

export default function ChatApp() {
  const [phase, setPhase] = useState<Phase>("entry");
  const [ready, setReady] = useState(false);
  const [nicknameInput, setNicknameInput] = useState("");
  const [activeNickname, setActiveNickname] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [onlineCount, setOnlineCount] = useState(0);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [atBottom, setAtBottom] = useState(true);

  const socketRef = useRef<Socket | null>(null);
  const sessionRef = useRef("");
  const joinedRef = useRef(false);
  const nicknameRef = useRef("");
  const atBottomRef = useRef(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nicknameRefInput = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior, block: "end" });
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    const storedNickname = window.localStorage.getItem(NICKNAME_KEY) ?? "";
    let sessionId = window.localStorage.getItem(SESSION_KEY);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      window.localStorage.setItem(SESSION_KEY, sessionId);
    }
    sessionRef.current = sessionId;
    setNicknameInput(storedNickname);
    setReady(true);

    const socket = io(SOCKET_URL, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4_000,
    });
    socketRef.current = socket;

    const restoreSession = async () => {
      if (!joinedRef.current || !nicknameRef.current) return;
      setConnection("reconnecting");
      try {
        const response = (await socket.timeout(6_000).emitWithAck("join", {
          nickname: nicknameRef.current,
          sessionId: sessionRef.current,
        })) as JoinResponse;
        if (!response.ok) throw new Error(response.error);

        setMessages((current) => {
          const pending = current.filter((message) => message.status === "failed");
          return [...(response.messages ?? []), ...pending];
        });
        setOnlineCount(response.onlineCount ?? 0);
        setConnection("connected");
        window.requestAnimationFrame(() => scrollToBottom("auto"));
      } catch (restoreError) {
        setConnection("offline");
        setError(readableError(restoreError));
      }
    };

    const onConnect = () => {
      if (joinedRef.current) void restoreSession();
      else setConnection("connected");
    };
    const onDisconnect = () => setConnection(socket.active ? "reconnecting" : "offline");
    const onConnectError = () => setConnection("offline");
    const onReconnectAttempt = () => setConnection("reconnecting");
    const onMessage = (message: ChatMessage) => {
      const isOwn = message.kind === "chat" && message.nickname === nicknameRef.current;
      setMessages((current) => upsertMessage(current, message));
      if (!shouldFollowMessage(atBottomRef.current, isOwn)) {
        setUnreadCount((count) => count + 1);
      }
    };
    const onPresence = ({ onlineCount: count }: { onlineCount: number }) =>
      setOnlineCount(count);
    const onException = (payload: unknown) => setError(exceptionMessage(payload));

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("message", onMessage);
    socket.on("presence", onPresence);
    socket.on("exception", onException);
    socket.io.on("reconnect_attempt", onReconnectAttempt);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("message", onMessage);
      socket.off("presence", onPresence);
      socket.off("exception", onException);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [scrollToBottom]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty(
        "--visual-viewport-height",
        `${viewport.height}px`,
      );
    };
    updateHeight();
    viewport.addEventListener("resize", updateHeight);
    viewport.addEventListener("scroll", updateHeight);
    return () => {
      viewport.removeEventListener("resize", updateHeight);
      viewport.removeEventListener("scroll", updateHeight);
      document.documentElement.style.removeProperty("--visual-viewport-height");
    };
  }, []);

  useEffect(() => {
    if (phase !== "entry" || !ready) return;
    window.requestAnimationFrame(() => nicknameRefInput.current?.focus());
  }, [phase, ready]);

  useEffect(() => {
    if (phase !== "chat") return;
    const root = scrollRef.current;
    const target = bottomRef.current;
    if (!root || !target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        atBottomRef.current = visible;
        setAtBottom(visible);
        if (visible) setUnreadCount(0);
      },
      { root, threshold: 0.7 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [phase]);

  useEffect(() => {
    if (phase === "chat" && atBottomRef.current) {
      window.requestAnimationFrame(() => scrollToBottom(messages.length ? "smooth" : "auto"));
    }
  }, [messages.length, phase, scrollToBottom]);

  const joinChat = async () => {
    const nickname = nicknameInput.trim();
    const validationError = validateNickname(nickname);
    if (validationError) {
      setError(validationError);
      throw new Error(validationError);
    }

    const socket = socketRef.current;
    if (!socket) {
      const message = "채팅 연결을 준비하고 있어요. 잠시 후 다시 시도해주세요.";
      setError(message);
      throw new Error(message);
    }

    setError("");
    setPhase("joining");
    try {
      await waitForConnection(socket);
      const response = (await socket.timeout(7_000).emitWithAck("join", {
        nickname,
        sessionId: sessionRef.current,
      })) as JoinResponse;
      if (!response.ok || !response.nickname) {
        throw new Error(response.error ?? "채팅방에 입장하지 못했어요.");
      }

      nicknameRef.current = response.nickname;
      joinedRef.current = true;
      setActiveNickname(response.nickname);
      setNicknameInput(response.nickname);
      setMessages((response.messages ?? []).map((message) => ({ ...message, status: "sent" })));
      setOnlineCount(response.onlineCount ?? 0);
      setConnection("connected");
      setUnreadCount(0);
      setPhase("chat");
      window.localStorage.setItem(NICKNAME_KEY, response.nickname);
      window.requestAnimationFrame(() => scrollToBottom("auto"));
    } catch (joinError) {
      const message = readableError(joinError);
      setError(message);
      setPhase("entry");
      throw joinError;
    }
  };

  const leaveChat = async (clearNickname: boolean) => {
    const socket = socketRef.current;
    if (socket?.connected && joinedRef.current) {
      try {
        await socket.timeout(2_000).emitWithAck("leave");
      } catch {
        // Disconnection cleanup on the server is the fallback.
      }
    }
    joinedRef.current = false;
    nicknameRef.current = "";
    setActiveNickname("");
    setMessages([]);
    setDraft("");
    setOnlineCount(0);
    setUnreadCount(0);
    setError("");
    if (clearNickname) {
      setNicknameInput("");
      window.localStorage.removeItem(NICKNAME_KEY);
    }
    setPhase("entry");
  };

  const deliverMessage = async (content: string, existingClientId?: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;

    const clientId = existingClientId ?? crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: clientId,
      clientId,
      kind: "chat",
      nickname: activeNickname,
      content: trimmed,
      createdAt: new Date().toISOString(),
      status: "sending",
    };
    setMessages((current) => upsertMessage(current, optimistic));
    setError("");
    atBottomRef.current = true;
    setAtBottom(true);
    window.requestAnimationFrame(() => scrollToBottom("smooth"));

    try {
      const socket = socketRef.current;
      if (!socket?.connected) throw new Error("연결이 끊겼어요. 재연결 후 다시 시도해주세요.");
      const response = (await socket.timeout(6_000).emitWithAck("message", {
        clientId,
        content: trimmed,
      })) as MessageResponse;
      if (!response.ok || !response.message) {
        throw new Error(response.error ?? "메시지를 보내지 못했어요.");
      }
      setMessages((current) => upsertMessage(current, response.message!));
    } catch (sendError) {
      const message = readableError(sendError);
      setMessages((current) =>
        current.map((item) =>
          item.clientId === clientId ? { ...item, status: "failed", error: message } : item,
        ),
      );
      setError(message);
    }
  };

  const submitMessage = () => {
    const content = draft;
    if (!content.trim()) return;
    setDraft("");
    if (textareaRef.current) textareaRef.current.style.height = "44px";
    void deliverMessage(content);
  };

  const resizeComposer = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "44px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  };

  const connectionMeta = {
    connected: { label: "연결됨", className: "bg-emerald-400", icon: Wifi },
    connecting: { label: "연결 중", className: "bg-amber-400", icon: Wifi },
    reconnecting: { label: "재연결 중", className: "bg-amber-400", icon: RotateCcw },
    offline: { label: "연결 끊김", className: "bg-rose-400", icon: WifiOff },
  }[connection];
  const StatusIcon = connectionMeta.icon;

  return (
    <SpotlightBackground>
      <main className="app-shell text-slate-950">
        {phase !== "chat" ? (
          <div className="flex h-full items-center justify-center overflow-y-auto px-4 py-8 sm:px-6">
            <section className="w-full max-w-[460px]" aria-labelledby="entry-title">
              <div className="mb-7 flex items-center justify-center gap-2.5 text-white">
                <span className="grid size-10 place-items-center rounded-xl bg-[#0a66c2] shadow-lg shadow-blue-950/30">
                  <MessageCircle aria-hidden="true" className="size-5.5" />
                </span>
                <span className="text-xl font-semibold tracking-[-0.03em]">Group.Chat</span>
              </div>

              <div className="mb-8 text-center">
                <p className="mb-3 text-sm font-medium text-sky-200">가입 없이 바로 만나는 대화</p>
                <h1 id="entry-title" className="sr-only">닉네임으로 시작하는 실시간 단체 채팅</h1>
                <MorphingText texts={["빠르게", "가볍게", "실시간으로"]} />
                <p className="mx-auto mt-3 max-w-sm text-[15px] leading-6 text-slate-300">
                  복잡한 가입 없이 닉네임 하나로 들어오세요.<br className="hidden sm:block" />
                  지금 이 순간의 이야기를 함께 나눌 수 있어요.
                </p>
              </div>

              <form
                className="rounded-3xl border border-white/20 bg-white/95 p-5 shadow-2xl shadow-slate-950/35 backdrop-blur-xl sm:p-7"
                onSubmit={(event) => {
                  event.preventDefault();
                  void joinChat().catch(() => undefined);
                }}
              >
                <div className="mb-5 flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-50 text-[#0a66c2]">
                    <Sparkles aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-semibold tracking-[-0.02em]">어떻게 불러드릴까요?</h2>
                    <p className="mt-1 text-sm leading-5 text-slate-500">다른 사람에게 보여질 닉네임이에요.</p>
                  </div>
                </div>

                <label htmlFor="nickname" className="mb-2 block text-sm font-semibold text-slate-700">
                  닉네임
                </label>
                <input
                  ref={nicknameRefInput}
                  id="nickname"
                  name="nickname"
                  type="text"
                  autoComplete="nickname"
                  maxLength={20}
                  value={nicknameInput}
                  onChange={(event) => {
                    setNicknameInput(event.target.value);
                    if (error) setError("");
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "entry-error" : "nickname-help"}
                  placeholder="2~20자로 입력해주세요"
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none transition placeholder:text-slate-400 focus:border-[#0a66c2] focus:ring-4 focus:ring-blue-100"
                />
                <div className="mt-2 flex min-h-5 items-start justify-between gap-3 text-xs">
                  <p id={error ? "entry-error" : "nickname-help"} role={error ? "alert" : undefined} className={error ? "text-rose-600" : "text-slate-500"}>
                    {error || "문자, 숫자, 공백, -, _를 사용할 수 있어요."}
                  </p>
                  <span className="shrink-0 text-slate-400">{nicknameInput.trim().length}/20</span>
                </div>

                <ParticleButton
                  type="submit"
                  disabled={!ready || phase === "joining" || nicknameInput.trim().length < 2}
                  onClick={async (event) => {
                    event.preventDefault();
                    await joinChat();
                  }}
                  className="mt-5 h-12 w-full rounded-xl bg-[#0a66c2] text-base font-semibold text-white shadow-md shadow-blue-900/20 hover:bg-[#004182]"
                >
                  채팅 시작하기
                </ParticleButton>

                <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500" aria-live="polite">
                  <span aria-hidden="true" className={cn("size-2 rounded-full", connectionMeta.className)} />
                  {connectionMeta.label}
                </div>
              </form>
              <p className="mt-5 text-center text-xs leading-5 text-slate-400">
                대화 내용은 서버 메모리에만 임시 보관됩니다.
              </p>
            </section>
          </div>
        ) : (
          <div className="mx-auto h-full w-full max-w-5xl sm:p-4 lg:p-6">
            <section className="grid h-full min-h-0 grid-rows-[auto_1fr_auto] overflow-hidden border-white/20 bg-white/95 shadow-2xl shadow-slate-950/35 backdrop-blur-xl sm:rounded-3xl sm:border">
              <header className="flex min-h-[72px] items-center justify-between gap-3 border-b border-slate-200 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#0a66c2] text-white">
                    <MessageCircle aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h1 className="truncate font-semibold tracking-[-0.025em]">Group.Chat</h1>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500" aria-live="polite">
                      <StatusIcon aria-hidden="true" className={cn("size-3.5", connection === "reconnecting" && "animate-spin motion-reduce:animate-none")} />
                      <span>{connectionMeta.label}</span>
                      <span aria-hidden="true">·</span>
                      <Users aria-hidden="true" className="size-3.5" />
                      <span>{onlineCount}명 접속</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="mr-1 hidden max-w-32 truncate text-sm font-medium text-slate-600 sm:block">{activeNickname}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    aria-label="닉네임 변경"
                    title="닉네임 변경"
                    onClick={() => void leaveChat(false)}
                    className="size-11 text-slate-500 hover:bg-blue-50 hover:text-[#0a66c2]"
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    aria-label="채팅방 나가기"
                    title="채팅방 나가기"
                    onClick={() => void leaveChat(true)}
                    className="size-11 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <LogOut aria-hidden="true" />
                  </Button>
                </div>
              </header>

              <div className="relative min-h-0 bg-[#f4f2ee]/70">
                {connection !== "connected" && (
                  <div className="absolute inset-x-3 top-3 z-10 rounded-xl border border-amber-200 bg-amber-50/95 px-3 py-2 text-center text-xs font-medium text-amber-800 shadow-sm" role="status">
                    {connection === "offline" ? "연결이 끊겼어요. 자동으로 다시 연결할게요." : "대화를 다시 연결하고 있어요."}
                  </div>
                )}
                <div
                  ref={scrollRef}
                  role="log"
                  aria-live="polite"
                  aria-label="채팅 메시지"
                  className="h-full overflow-y-auto overscroll-contain px-3 py-5 [scrollbar-gutter:stable] sm:px-6"
                >
                  {messages.length === 0 ? (
                    <div className="grid min-h-full place-items-center py-12 text-center">
                      <div>
                        <span className="mx-auto grid size-14 place-items-center rounded-full bg-blue-100 text-[#0a66c2]">
                          <MessageCircle aria-hidden="true" className="size-6" />
                        </span>
                        <p className="mt-4 font-semibold text-slate-700">첫 메시지를 보내보세요</p>
                        <p className="mt-1 text-sm text-slate-500">대화는 지금부터 시작이에요.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto max-w-3xl space-y-2">
                      {messages.map((message, index) => {
                        const mine = message.kind === "chat" && message.nickname === activeNickname;
                        const previous = messages[index - 1];
                        const showDay = !sameDay(previous?.createdAt, message.createdAt);

                        return (
                          <div key={message.clientId ?? message.id}>
                            {showDay && (
                              <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-slate-400">
                                <span className="h-px flex-1 bg-slate-200" />
                                <time dateTime={message.createdAt}>{dayLabel(message.createdAt)}</time>
                                <span className="h-px flex-1 bg-slate-200" />
                              </div>
                            )}

                            {message.kind === "system" ? (
                              <div className="my-3 text-center">
                                <span className="inline-flex rounded-full bg-slate-200/75 px-3 py-1 text-[11px] text-slate-500">
                                  {message.content}
                                </span>
                              </div>
                            ) : (
                              <article className={cn("flex items-end gap-2.5 py-1", mine && "flex-row-reverse")}>
                                {!mine && (
                                  <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-300 text-xs font-bold text-slate-600">
                                    {initials(message.nickname)}
                                  </span>
                                )}
                                <div className={cn("max-w-[82%] sm:max-w-[70%]", mine && "text-right")}>
                                  {!mine && <p className="mb-1 px-1 text-xs font-semibold text-slate-600">{message.nickname}</p>}
                                  <div className="flex items-end gap-1.5">
                                    {mine && (
                                      <time className="mb-0.5 shrink-0 text-[10px] text-slate-400" dateTime={message.createdAt}>
                                        {message.status === "sending" ? "전송 중" : timeLabel(message.createdAt)}
                                      </time>
                                    )}
                                    <p
                                      className={cn(
                                        "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-left text-[15px] leading-5 shadow-sm",
                                        mine
                                          ? "rounded-br-md bg-[#0a66c2] text-white"
                                          : "rounded-bl-md border border-slate-200 bg-white text-slate-800",
                                        message.status === "failed" && "border border-rose-300 bg-rose-50 text-rose-900",
                                      )}
                                    >
                                      {message.content}
                                    </p>
                                    {!mine && (
                                      <time className="mb-0.5 shrink-0 text-[10px] text-slate-400" dateTime={message.createdAt}>
                                        {timeLabel(message.createdAt)}
                                      </time>
                                    )}
                                  </div>
                                  {message.status === "failed" && (
                                    <button
                                      type="button"
                                      onClick={() => void deliverMessage(message.content, message.clientId)}
                                      className="mt-1 inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold text-rose-600 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-400"
                                    >
                                      <RotateCcw aria-hidden="true" className="size-3" /> 재전송
                                    </button>
                                  )}
                                </div>
                              </article>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div ref={bottomRef} className="h-px scroll-mb-3" aria-hidden="true" />
                </div>

                {!atBottom && (
                  <button
                    type="button"
                    onClick={() => scrollToBottom("smooth")}
                    className="absolute bottom-4 left-1/2 z-10 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-blue-200 bg-white px-4 text-xs font-semibold text-[#0a66c2] shadow-lg outline-none transition hover:bg-blue-50 focus-visible:ring-4 focus-visible:ring-blue-200"
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                    {unreadCount > 0 ? `새 메시지 ${unreadCount}개` : "최신 메시지로 이동"}
                  </button>
                )}
              </div>

              <footer className="border-t border-slate-200 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5 sm:pb-4">
                {error && (
                  <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {error}
                  </p>
                )}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitMessage();
                  }}
                  className="mx-auto flex max-w-3xl items-end gap-2"
                >
                  <div className="min-w-0 flex-1 rounded-2xl border border-slate-300 bg-slate-50 px-3.5 py-1.5 transition focus-within:border-[#0a66c2] focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-100">
                    <label htmlFor="message" className="sr-only">메시지</label>
                    <textarea
                      ref={textareaRef}
                      id="message"
                      rows={1}
                      maxLength={500}
                      enterKeyHint="send"
                      value={draft}
                      disabled={connection !== "connected"}
                      placeholder={connection === "connected" ? "메시지를 입력하세요" : "재연결을 기다리는 중..."}
                      onChange={(event) => setDraft(event.target.value)}
                      onInput={resizeComposer}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                        event.preventDefault();
                        submitMessage();
                      }}
                      className="block h-11 max-h-[120px] w-full resize-none bg-transparent py-2.5 text-base leading-6 text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="icon-lg"
                    aria-label="메시지 전송"
                    disabled={!draft.trim() || connection !== "connected"}
                    className="size-12 shrink-0 rounded-full bg-[#0a66c2] text-white shadow-md shadow-blue-900/20 hover:bg-[#004182]"
                  >
                    <SendHorizontal aria-hidden="true" className="size-5" />
                  </Button>
                </form>
                <div className="mx-auto mt-1.5 flex max-w-3xl justify-between px-1 text-[10px] text-slate-400">
                  <span>Enter 전송 · Shift+Enter 줄바꿈</span>
                  <span>{draft.length}/500</span>
                </div>
              </footer>
            </section>
          </div>
        )}
        {phase === "joining" && <AiLoader text="입장 중" />}
      </main>
    </SpotlightBackground>
  );
}
