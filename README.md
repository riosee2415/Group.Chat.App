# Group.Chat

가입 없이 닉네임만 입력해 참여하는 실시간 단체 채팅 MVP입니다. LinkedIn의 명확한 정보 계층을 참고한 반응형 UI, Socket.IO 재연결, 전송 실패 재시도, 최신 메시지 추적, 모바일 키보드 대응을 포함합니다.

배포 절차는 [DEPLOYMENT.md](./DEPLOYMENT.md)를 참고하세요. 현재 권장 구성은 Vercel 프론트엔드와 Railway 단일 인스턴스 실시간 서버입니다.

## 기술 구성

- `web`: Next.js 15.5, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Socket.IO Client
- `server`: NestJS 11.1, Socket.IO, class-validator

> npm에는 NestJS 15가 존재하지 않습니다. 사용자 승인에 따라 2026-07-11 기준 최신 안정판인 NestJS 11을 사용하고, 프론트엔드는 Next.js 15로 고정했습니다.

## 로컬 실행

Node.js 20 이상과 npm이 필요합니다.

```bash
cd server
cp .env.example .env
npm install
npm run start:dev
```

다른 터미널에서 프론트엔드를 실행합니다.

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. 다른 포트를 사용한다면 `server/.env`의 `WEB_ORIGIN`과 `web/.env.local`의 `NEXT_PUBLIC_SOCKET_URL`을 함께 변경하세요. 여러 웹 origin은 쉼표로 구분할 수 있습니다.

## 검증

```bash
cd server
npm run lint
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run build

cd ../web
npm run lint
npm run typecheck
npm test
npm run build
```

서버 e2e 테스트는 실제 Socket.IO 클라이언트를 연결해 입력 검증, 접속자 수, 닉네임 충돌, 동일 세션 복구, 실시간 메시지 전달, 클라이언트 메시지 ID 기반 중복 방지, 연속 전송 제한을 확인합니다. 프론트 테스트는 낙관적 메시지 병합, 닉네임 검증, 과거 메시지를 읽을 때 스크롤을 빼앗지 않는 조건을 확인합니다.

## 현재 MVP 범위

- 하나의 공개 채팅방
- 메시지 최근 100개와 접속 상태는 서버 메모리에 보관
- 닉네임과 재연결용 익명 세션 ID만 브라우저에 저장
- 계정, DB, DM, 파일 업로드, 관리자 기능은 포함하지 않음

프로세스를 재시작해도 대화 기록이 남아야 하거나 여러 서버 인스턴스를 운영할 때는 Redis 또는 데이터베이스 저장소와 Socket.IO adapter를 추가해야 합니다.

Next.js 15.5.20이 내부적으로 고정한 PostCSS 8.4.31에 대해 npm audit가 중간 등급 경고를 보고합니다. 자동 강제 수정은 Next.js를 9.x로 잘못 낮추므로 적용하지 않았습니다. Next.js 15의 호환 패치가 배포되면 해당 패치로 갱신하고, 버전 제약이 없어지면 Next.js 16 이상으로 올리세요.

## 모바일 수동 QA

실제 휴대전화에서 확인하려면 두 `.env`의 `localhost`를 개발 PC의 같은 Wi-Fi 내부 IP로 바꾸고 웹을 `npm run dev -- --hostname 0.0.0.0`으로 실행합니다.

1. iOS Safari와 Android Chrome에서 닉네임 입력창을 눌러 화면이 확대되지 않는지 확인합니다.
2. 키보드가 열린 상태에서 입력창, 최근 메시지, 전송 버튼이 가려지지 않는지 확인합니다.
3. 휴대전화와 데스크톱에서 서로 다른 닉네임으로 입장해 양방향 메시지와 접속자 수가 즉시 반영되는지 확인합니다.
4. 한 화면을 위로 스크롤한 뒤 다른 화면에서 메시지를 보내 현재 위치가 유지되고 `새 메시지 N개` 버튼이 나타나는지 확인합니다.
5. 버튼을 눌러 최신 메시지로 이동하는지 확인합니다.
6. 서버를 잠시 중지했다 다시 실행해 `재연결 중` 상태와 자동 복구를 확인합니다.
