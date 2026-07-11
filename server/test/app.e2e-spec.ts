import type { AddressInfo } from 'node:net';
import type { Server as HttpServer } from 'node:http';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, Socket } from 'socket.io-client';
import { AppModule } from './../src/app.module';
import type { ChatMessage } from './../src/chat.gateway';

interface JoinResponse {
  ok: boolean;
  nickname?: string;
  onlineCount?: number;
  messages?: ChatMessage[];
  error?: string;
}

interface MessageResponse {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}

interface ServerEvents {
  connect: () => void;
  connect_error: (error: Error) => void;
  exception: (payload: unknown) => void;
  message: (message: ChatMessage) => void;
  presence: (payload: { onlineCount: number }) => void;
}

interface ClientEvents {
  join: (
    payload: { nickname: string; sessionId: string },
    callback: (response: JoinResponse) => void,
  ) => void;
  message: (
    payload: { clientId: string; content: string },
    callback: (response: MessageResponse) => void,
  ) => void;
}

type ChatSocket = Socket<ServerEvents, ClientEvents>;

describe('AppController (e2e)', () => {
  let app: INestApplication;
  let url: string;
  const sockets: ChatSocket[] = [];

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
    await app.listen(0, '127.0.0.1');
    const address = (
      app.getHttpServer() as HttpServer
    ).address() as AddressInfo;
    url = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    sockets.forEach((socket) => socket.disconnect());
    sockets.length = 0;
    await app.close();
  });

  const connect = async () => {
    const socket: ChatSocket = io(url, {
      transports: ['websocket'],
      forceNew: true,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  };

  it('validates joins and synchronizes messages without duplicates', async () => {
    const first = await connect();
    const second = await connect();

    const validation = new Promise<unknown>((resolve) =>
      first.once('exception', resolve),
    );
    first.emit('join', { nickname: '!', sessionId: 'session-a' });
    await expect(validation).resolves.toBeDefined();

    const firstJoin = await first.emitWithAck('join', {
      nickname: '가람',
      sessionId: 'session-a',
    });
    const secondJoin = await second.emitWithAck('join', {
      nickname: '누리',
      sessionId: 'session-b',
    });
    expect(firstJoin).toMatchObject({ ok: true, nickname: '가람' });
    expect(secondJoin).toMatchObject({ ok: true, nickname: '누리' });

    const received = new Promise<ChatMessage>((resolve) => {
      const onMessage = (message: ChatMessage) => {
        if (message.content !== '안녕하세요') return;
        second.off('message', onMessage);
        resolve(message);
      };
      second.on('message', onMessage);
    });
    const payload = { clientId: 'message-0001', content: '안녕하세요' };
    const sent = await first.emitWithAck('message', payload);
    await expect(received).resolves.toMatchObject({ content: '안녕하세요' });
    const duplicate = await first.emitWithAck('message', payload);
    expect(duplicate.message?.id).toBe(sent.message?.id);
  });

  it('reports presence, rejects nickname collisions, and restores the same session', async () => {
    const first = await connect();
    await first.emitWithAck('join', {
      nickname: '가람',
      sessionId: 'session-a',
    });

    const presence = new Promise<{ onlineCount: number }>((resolve) => {
      const onPresence = (payload: { onlineCount: number }) => {
        if (payload.onlineCount !== 2) return;
        first.off('presence', onPresence);
        resolve(payload);
      };
      first.on('presence', onPresence);
    });
    const second = await connect();
    await second.emitWithAck('join', {
      nickname: '누리',
      sessionId: 'session-b',
    });
    await expect(presence).resolves.toEqual({ onlineCount: 2 });

    const impostor = await connect();
    const collision = await impostor.emitWithAck('join', {
      nickname: '가람',
      sessionId: 'session-c',
    });
    expect(collision).toEqual({
      ok: false,
      error: '이미 사용 중인 닉네임이에요.',
    });

    const disconnected = new Promise<void>((resolve) =>
      first.once('disconnect', () => resolve()),
    );
    const replacement = await connect();
    const restored = await replacement.emitWithAck('join', {
      nickname: '가람',
      sessionId: 'session-a',
    });
    await expect(disconnected).resolves.toBeUndefined();
    expect(restored).toMatchObject({
      ok: true,
      nickname: '가람',
      onlineCount: 2,
    });
    expect(
      restored.messages?.some((message) => message.kind === 'system'),
    ).toBe(true);
  });

  it('limits rapid message bursts at the server boundary', async () => {
    const socket = await connect();
    await socket.emitWithAck('join', {
      nickname: '가람',
      sessionId: 'session-rate',
    });

    const responses = await Promise.all(
      Array.from({ length: 7 }, (_, index) =>
        socket.emitWithAck('message', {
          clientId: `rate-message-${index}`,
          content: `메시지 ${index}`,
        }),
      ),
    );
    expect(responses.filter((response) => response.ok)).toHaveLength(6);
    expect(responses.at(-1)).toMatchObject({
      ok: false,
      error: expect.stringContaining('너무 빠르게') as string,
    });
  });
});
