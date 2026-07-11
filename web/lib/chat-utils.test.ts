import { describe, expect, it } from "vitest";
import { shouldFollowMessage, upsertMessage, validateNickname } from "./chat-utils";

describe("chat UX helpers", () => {
  it("does not steal scroll while reading history, except after my own send", () => {
    expect(shouldFollowMessage(false, false)).toBe(false);
    expect(shouldFollowMessage(false, true)).toBe(true);
    expect(shouldFollowMessage(true, false)).toBe(true);
  });

  it("replaces an optimistic message with the server message", () => {
    const pending = {
      id: "client-123",
      clientId: "client-123",
      kind: "chat" as const,
      nickname: "가람",
      content: "안녕",
      createdAt: "2026-01-01T00:00:00.000Z",
      status: "sending" as const,
    };
    const result = upsertMessage([pending], {
      ...pending,
      id: "server-456",
      status: "sent",
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: "server-456", status: "sent" });
  });

  it("matches the nickname boundary validation", () => {
    expect(validateNickname("가람")).toBe("");
    expect(validateNickname("!")).not.toBe("");
  });
});
