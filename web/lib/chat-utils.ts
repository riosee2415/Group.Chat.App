export interface ChatMessage {
  id: string;
  clientId?: string;
  kind: "chat" | "system";
  nickname?: string;
  content: string;
  createdAt: string;
  status?: "sending" | "sent" | "failed";
  error?: string;
}

export function upsertMessage(messages: ChatMessage[], incoming: ChatMessage) {
  const index = messages.findIndex(
    (message) =>
      message.id === incoming.id ||
      Boolean(incoming.clientId && message.clientId === incoming.clientId),
  );
  if (index < 0) return [...messages, { ...incoming, status: incoming.status ?? "sent" }];

  const next = [...messages];
  next[index] = { ...messages[index], ...incoming, status: incoming.status ?? "sent", error: undefined };
  return next;
}

export function shouldFollowMessage(isAtBottom: boolean, isOwnMessage: boolean) {
  return isAtBottom || isOwnMessage;
}

export function validateNickname(value: string) {
  const nickname = value.trim();
  if (nickname.length < 2 || nickname.length > 20) {
    return "닉네임은 2~20자로 입력해주세요.";
  }
  if (!/^[\p{L}\p{N}_ -]+$/u.test(nickname)) {
    return "문자, 숫자, 공백, -, _만 사용할 수 있어요.";
  }
  return "";
}
