import { randomUUID } from 'node:crypto';
import { ValidationPipe, UsePipes } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { JoinChatDto, SendMessageDto } from './chat.dto';

export interface ChatMessage {
  id: string;
  clientId?: string;
  kind: 'chat' | 'system';
  nickname?: string;
  content: string;
  createdAt: string;
}

interface ChatUser {
  nickname: string;
  sessionId: string;
}

const CHAT_ROOM = 'public-chat';
const HISTORY_LIMIT = 100;
const RATE_LIMIT_COUNT = 6;
const RATE_LIMIT_WINDOW_MS = 5_000;

const validationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: (errors) => {
    const message = Object.values(errors[0]?.constraints ?? {})[0];
    return new WsException({
      code: 'VALIDATION_ERROR',
      message: message ?? '입력값을 확인해주세요.',
    });
  },
});

@UsePipes(validationPipe)
@WebSocketGateway({
  cors: {
    origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly users = new Map<string, ChatUser>();
  private readonly messages: ChatMessage[] = [];
  private readonly recentSends = new Map<string, number[]>();
  private readonly delivered = new Map<string, ChatMessage>();

  @SubscribeMessage('join')
  async join(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: JoinChatDto,
  ) {
    const normalized = dto.nickname.toLocaleLowerCase();
    const duplicate = [...this.users.entries()].find(
      ([socketId, user]) =>
        socketId !== client.id &&
        user.nickname.toLocaleLowerCase() === normalized,
    );

    if (duplicate) {
      const [socketId, user] = duplicate;
      if (user.sessionId !== dto.sessionId) {
        return { ok: false, error: '이미 사용 중인 닉네임이에요.' };
      }

      this.removeUser(socketId, false);
      this.server.sockets.sockets.get(socketId)?.disconnect(true);
    }

    const current = this.users.get(client.id);
    if (current?.nickname !== dto.nickname) this.removeUser(client.id, true);

    const isNew = !this.users.has(client.id);
    this.users.set(client.id, {
      nickname: dto.nickname,
      sessionId: dto.sessionId,
    });
    await client.join(CHAT_ROOM);

    if (isNew) {
      this.addSystemMessage(`${dto.nickname}님이 입장했습니다.`);
      this.emitPresence();
    }

    return {
      ok: true,
      nickname: dto.nickname,
      messages: this.messages,
      onlineCount: this.users.size,
    };
  }

  @SubscribeMessage('message')
  message(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: SendMessageDto,
  ) {
    const user = this.users.get(client.id);
    if (!user) return { ok: false, error: '채팅방에 다시 입장해주세요.' };

    const deliveryKey = `${user.sessionId}:${dto.clientId}`;
    const previous = this.delivered.get(deliveryKey);
    if (previous) return { ok: true, message: previous };

    if (this.isRateLimited(client.id)) {
      return {
        ok: false,
        error: '메시지를 너무 빠르게 보내고 있어요. 잠시 후 다시 시도해주세요.',
      };
    }

    const message: ChatMessage = {
      id: randomUUID(),
      clientId: dto.clientId,
      kind: 'chat',
      nickname: user.nickname,
      content: dto.content,
      createdAt: new Date().toISOString(),
    };

    this.pushMessage(message);
    this.delivered.set(deliveryKey, message);
    if (this.delivered.size > 500) {
      const oldest = this.delivered.keys().next().value as string | undefined;
      if (oldest) this.delivered.delete(oldest);
    }
    this.server.to(CHAT_ROOM).emit('message', message);
    return { ok: true, message };
  }

  @SubscribeMessage('leave')
  async leave(@ConnectedSocket() client: Socket) {
    this.removeUser(client.id, true);
    await client.leave(CHAT_ROOM);
    return { ok: true };
  }

  handleDisconnect(client: Socket) {
    this.removeUser(client.id, true);
  }

  private addSystemMessage(content: string) {
    const message: ChatMessage = {
      id: randomUUID(),
      kind: 'system',
      content,
      createdAt: new Date().toISOString(),
    };
    this.pushMessage(message);
    this.server.to(CHAT_ROOM).emit('message', message);
  }

  private removeUser(socketId: string, announce: boolean) {
    const user = this.users.get(socketId);
    if (!user) return;

    this.users.delete(socketId);
    this.recentSends.delete(socketId);
    if (announce) this.addSystemMessage(`${user.nickname}님이 나갔습니다.`);
    this.emitPresence();
  }

  private emitPresence() {
    this.server
      .to(CHAT_ROOM)
      .emit('presence', { onlineCount: this.users.size });
  }

  private pushMessage(message: ChatMessage) {
    this.messages.push(message);
    if (this.messages.length > HISTORY_LIMIT) this.messages.shift();
  }

  private isRateLimited(socketId: string) {
    const now = Date.now();
    const recent = (this.recentSends.get(socketId) ?? []).filter(
      (sentAt) => now - sentAt < RATE_LIMIT_WINDOW_MS,
    );
    if (recent.length >= RATE_LIMIT_COUNT) return true;
    recent.push(now);
    this.recentSends.set(socketId, recent);
    return false;
  }
}
