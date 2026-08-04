# Vercel 설정

## `vercel.json`

```json
{ "rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }] }
```

**왜 필요한가.** 이 앱은 화면을 주소로 나눕니다.

| 주소 | 화면 |
| --- | --- |
| `/` | 지도 |
| `/admin` | 승인 화면 |

그런데 `dist/`에는 `admin.html` 같은 파일이 없습니다. 파일은 `index.html`
하나뿐이고, 어느 화면을 그릴지는 브라우저에서 `Root.tsx`가 정합니다.

그래서 서버에게 "없는 주소로 오면 `index.html`을 주라"고 말해줘야 합니다.
이게 없으면 `/admin`을 주소창에 직접 치거나 **메일의 로그인 링크를 눌러
돌아왔을 때 404**가 뜹니다. 앱 안에서 이동할 때는 잘 되기 때문에, 이 문제는
정확히 관리자가 로그인하려는 순간에만 나타납니다.

`api/`를 제외한 이유는 그쪽이 서버 함수이기 때문입니다. Vercel은 정적 파일과
함수를 먼저 찾고 그다음에 이 규칙을 보므로 빼지 않아도 동작하지만, 순서에
기대는 것보다 적어두는 편이 읽는 사람에게 분명합니다.

## `.vercelignore`

```
*.test.ts
*.test.tsx
screenshots
```

`api/` 아래의 파일은 밑줄로 시작하지 않으면 **그대로 주소가 됩니다.**
테스트 파일을 그냥 두면 `/api/places.test` 같은 엔드포인트가 생기고, 그 함수는
vitest의 전역(`describe`, `it`, `vi`)을 찾다가 죽습니다. 부를 사람이 없더라도
프로덕션에 테스트 코드를 올릴 이유가 없습니다.

## 환경변수

Vercel 대시보드 → Settings → Environment Variables.

| 이름 | 브라우저에 노출 |
| --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | 예 (리퍼러 제한으로 보호) |
| `VITE_SUPABASE_URL` | 예 (문제없음) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | 예 (그러라고 만든 키) |
| `SUPABASE_SECRET_KEY` | **아니오** |
| `ADMIN_EMAIL` | **아니오** |

`VITE_` 접두사가 붙은 값은 빌드 결과물에 그대로 들어갑니다. **붙일지 말지가 곧
공개할지 말지를 정하는 선택입니다.** 뒤의 둘에는 절대 붙이지 마세요 — 비밀 키는
모든 접근 규칙을 무시하고, 관리자 이메일은 누가 관리자인지 알려줍니다.

## Supabase 쪽에서 함께 맞춰야 하는 것

**Authentication → URL Configuration**

| 항목 | 값 |
| --- | --- |
| Site URL | 배포 주소 |
| Redirect URLs | 배포 주소 + `/**` |

여기가 기본값(`http://localhost:3000`)이면 매직링크가 반드시 깨집니다. 폰에서
메일의 링크를 눌렀을 때 로컬 주소로 보내버려 아무 데도 도착하지 못합니다.

**Authentication → Sign In / Providers**

- `Allow new users to sign up`을 **끕니다.** 프로젝트 주소와 공개 키는 브라우저
  번들에 들어 있어서, 켜져 있으면 우리 화면을 거치지 않고 가입 주소를 직접 부를
  수 있습니다. 그렇게 만든 계정이 우리 데이터에 닿지는 못하지만(서버가
  `ADMIN_EMAIL`과 대조합니다), `auth.users`에 낯선 계정이 쌓이고 프로젝트의 메일
  발송량을 남이 씁니다.
- 끄기 **전에** 관리자 계정이 있는지 확인하세요(Authentication → Users).
  계정 없이 막으면 링크를 보내도 조용히 실패하고 화면에는 성공처럼 보입니다.

## 배포에서 걸렸던 것

`api/README.md`의 "배포에서 걸렸던 것"을 함께 보세요. 핸들러 서명과 ESM
확장자, 둘 다 로컬에서는 전혀 드러나지 않고 배포에서만 함수가 죽습니다.
