# 런던 나들이 (London Nadeuri)

런던에서 아이와 함께 갈 수 있는 장소(레스토랑, 카페, 뮤지엄·갤러리, 베이비 클래스 등)를
지도 위에 핀으로 모아보는 공유 지도 서비스입니다.

## 기술 스택

| 영역 | 선택 |
| --- | --- |
| 프론트엔드 | React 18 + TypeScript + Vite |
| 지도 | Google Maps Platform |
| 백엔드 | Vercel Serverless Functions (Node + TypeScript) |
| 데이터베이스 | Supabase (PostgreSQL) |
| 테스트 | Vitest + React Testing Library |
| 배포 | Vercel (main 브랜치 푸시 시 자동 배포) |

## 개발 명령어

```bash
npm install       # 의존성 설치
npm run dev       # 로컬 개발 서버
npm test          # 테스트 1회 실행
npm run typecheck # 타입 검사
npm run build     # 프로덕션 빌드
```

## 작업 원칙

- 한 커밋은 파일 2~3개, 100줄 이내로 점진적으로 변경합니다.
- 기능 변경에는 항상 그 동작을 검증하는 테스트를 함께 넣습니다.
- 푸시 전에 `npm run typecheck && npm test`가 모두 통과해야 합니다.
