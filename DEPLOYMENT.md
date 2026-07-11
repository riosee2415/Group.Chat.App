# 배포 가이드: Vercel + Railway

현재 애플리케이션은 다음 두 서비스로 배포하는 구성이 가장 안전합니다.

- `web`: Vercel
- `server`: Railway 단일 인스턴스

Vercel은 2026년 7월 현재 WebSocket을 베타 지원하지만, 연결은 Function 인스턴스에 고정되고 재연결은 다른 인스턴스로 갈 수 있습니다. 현재 서버는 메시지 기록, 접속자, 닉네임을 메모리에 보관하므로 NestJS 서버를 Vercel Functions에 그대로 배포하면 사용자별로 서로 다른 채팅 상태를 볼 수 있습니다. 전체를 Vercel로 옮기려면 Socket.IO용 Function 진입점과 Redis 기반 메시지·presence·pub/sub 저장소가 먼저 필요합니다.

공식 참고 문서:

- [Vercel WebSockets](https://vercel.com/docs/functions/websockets)
- [Vercel 모노레포 배포](https://vercel.com/docs/monorepos)
- [Vercel 환경 변수](https://vercel.com/docs/environment-variables)
- [Railway NestJS 배포](https://docs.railway.com/guides/nest)
- [Railway 모노레포 배포](https://docs.railway.com/deployments/monorepo)

## 1. Railway에 실시간 서버 배포

프론트엔드보다 서버를 먼저 배포해 공개 Socket.IO 주소를 확보합니다.

1. [Railway](https://railway.com)에 GitHub 계정으로 로그인합니다.
2. `New Project` → `Deploy from GitHub repo`를 선택합니다.
3. `riosee2415/Group.Chat.App` 저장소를 선택합니다.
4. 생성된 서비스의 `Settings`에서 다음을 설정합니다.
   - Service Name: `group-chat-server`
   - Root Directory: `/server`
   - Config as Code 경로: `/server/railway.json`
5. `Variables`에 다음 값을 추가합니다.

```text
WEB_ORIGIN=https://배포할-프론트엔드-도메인.vercel.app
```

`PORT`는 Railway가 자동으로 주입하므로 직접 등록하지 않습니다. `WEB_ORIGIN`에는 끝의 `/`를 제외한 정확한 origin을 입력합니다. 서버도 실수로 입력한 trailing slash를 제거하지만 대시보드 값 역시 올바르게 유지하는 편이 좋습니다. 여러 origin이 필요하면 쉼표로 구분합니다.

```text
WEB_ORIGIN=https://group-chat-app.vercel.app,https://preview-domain.vercel.app
```

6. `Deploy`를 실행합니다. 저장소의 `server/railway.json`에 따라 다음 명령이 사용됩니다.
   - Build: `npm run build`
   - Start: `npm run start:prod`
   - Health check: `/`
7. 배포 후 `Settings` → `Networking` → `Generate Domain`을 선택합니다.
8. 생성된 주소를 확인합니다.

```text
https://group-chat-server-production.up.railway.app
```

9. 브라우저나 터미널에서 health endpoint를 확인합니다.

```bash
curl https://실제-Railway-도메인/
```

정상 응답:

```json
{"ok":true,"service":"group-chat"}
```

### Railway 운영 주의사항

- 현재 서버 상태는 프로세스 메모리에 있으므로 replica는 반드시 `1`개로 유지합니다.
- 서버 재배포 또는 재시작 시 최근 메시지와 접속자 상태가 초기화됩니다.
- 여러 replica나 무중단 상태 보존이 필요해지면 Redis, Socket.IO Redis adapter, 영속 메시지 저장소를 추가해야 합니다.
- Railway의 Serverless/App Sleeping 옵션을 켜면 첫 연결이 늦어질 수 있습니다. 즉시 채팅 연결이 중요하면 항상 실행 상태를 사용합니다.

## 2. Vercel에 Next.js 웹 배포

1. [Vercel Dashboard](https://vercel.com/dashboard)에서 `Add New…` → `Project`를 선택합니다.
2. GitHub 저장소 `riosee2415/Group.Chat.App`를 `Import`합니다.
3. 프로젝트 설정을 다음과 같이 지정합니다.
   - Project Name: 원하는 이름, 예: `group-chat-app`
   - Framework Preset: `Next.js`
   - Root Directory: `web`
   - Install Command: 기본값
   - Build Command: 기본값 `npm run build`
   - Output Directory: 기본값 `.next`
4. `Environment Variables`에 다음 값을 추가합니다.

```text
NEXT_PUBLIC_SOCKET_URL=https://실제-Railway-도메인
```

`NEXT_PUBLIC_SOCKET_URL`은 브라우저에 공개되는 서버 주소이므로 Railway의 `*.railway.internal` 주소가 아닌 `https://*.up.railway.app` 공개 주소를 사용하고 끝의 `/`는 제외합니다. Production과 Preview 환경에 각각 필요한 값을 설정합니다.

5. `Deploy`를 누릅니다.
6. 배포가 완료되면 Vercel production domain을 확인합니다.

```text
https://group-chat-app.vercel.app
```

7. 이 도메인이 Railway의 `WEB_ORIGIN`과 정확히 같은지 확인합니다. 처음에 임시값을 넣었다면 Railway 변수를 실제 Vercel 도메인으로 수정하고 Railway 서버를 다시 배포합니다.
8. Vercel 환경 변수를 배포 후 수정했다면 기존 배포에는 반영되지 않으므로 반드시 `Deployments` → 최신 배포 메뉴 → `Redeploy`를 실행합니다.

## 3. 배포 후 점검

서로 다른 브라우저 또는 휴대전화와 데스크톱에서 다음을 확인합니다.

1. Railway health endpoint가 HTTP 200을 반환한다.
2. Vercel 사이트에서 연결 상태가 `연결됨`으로 바뀐다.
3. 서로 다른 닉네임 두 개로 입장했을 때 접속자 수가 `2명`으로 보인다.
4. 양쪽에서 보낸 메시지가 즉시 동기화된다.
5. 과거 메시지를 보고 있을 때 새 메시지가 와도 스크롤 위치가 유지된다.
6. `새 메시지 N개` 버튼을 누르면 최신 메시지로 이동한다.
7. 모바일 입력창을 눌러도 화면이 확대되지 않고 키보드 위에 입력창이 보인다.
8. Railway 서버를 재배포했을 때 클라이언트가 `재연결 중`을 표시한 뒤 다시 연결된다.

## 4. 자동 배포 흐름

- `main` 브랜치에 새 커밋을 푸시하면 Vercel production deployment가 자동 생성됩니다.
- Railway에서 GitHub autodeploy를 켜면 `server` 변경 시 서버도 자동 배포됩니다.
- Railway Watch Paths를 `/server/**`로 설정하면 프론트엔드만 변경됐을 때 서버 재배포를 막을 수 있습니다.
- Vercel 프로젝트의 Root Directory가 `web`이면 프론트엔드 빌드는 해당 디렉터리의 `package.json`과 lockfile을 사용합니다.

## 5. 자주 발생하는 문제

### 계속 `연결 끊김`으로 표시됨

- Vercel의 `NEXT_PUBLIC_SOCKET_URL`이 실제 Railway HTTPS 주소인지 확인합니다.
- Railway의 `WEB_ORIGIN`이 실제 Vercel origin과 정확히 일치하는지 확인합니다.
- 환경 변수 수정 후 양쪽 서비스를 재배포했는지 확인합니다.
- Railway 로그에서 CORS 또는 Socket.IO 연결 오류를 확인합니다.

### 로컬 주소로 연결을 시도함

Vercel 환경 변수에 `NEXT_PUBLIC_SOCKET_URL`이 없으면 코드의 기본값인 `http://localhost:4000`을 사용합니다. 변수를 추가한 뒤 Vercel을 재배포합니다.

### Preview deployment에서 연결되지 않음

Preview URL도 Railway `WEB_ORIGIN` 허용 목록에 추가해야 합니다. 고정된 branch preview URL을 사용하거나, preview마다 origin이 달라지는 운영이 필요하면 서버의 CORS 정책을 신뢰할 수 있는 Vercel 도메인 패턴 기반으로 확장합니다.

### 여러 사용자에게 메시지가 다르게 보임

Railway replica가 2개 이상인지 확인합니다. 현재 버전은 단일 인스턴스 메모리 저장 방식입니다. 수평 확장이 필요하면 Redis adapter와 외부 상태 저장소가 필수입니다.
