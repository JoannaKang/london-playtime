import { RETENTION_DAYS, UNUSED_PHOTO_DAYS } from '../shared/retention';
import './PrivacyPage.css';

/**
 * 개인정보처리방침.
 *
 * 남의 방침을 베끼지 않았습니다. 베끼면 안 하는 일까지 한다고 선언하게 되고
 * -- 마케팅 수신 동의, 제3자 제공 같은 조항이 딸려 옵니다 -- 그러면 문서가
 * 실제 동작과 어긋납니다. 여기 적힌 것은 전부 지금 코드가 하는 일입니다.
 *
 * 「안 한다」를 나열하지도 않았습니다. 짧아야 본인이 다시 읽고, 다시 읽어야
 * 코드가 바뀔 때 같이 바뀝니다.
 *
 * ---- 고칠 때 함께 봐야 하는 자리 ----
 *
 *   수집 항목      shared/placeDraft.ts · shared/review.ts (작성자 자리 없음)
 *   사진 처리      reviews/shrinkPhoto.ts (EXIF 제거가 여기서 일어납니다)
 *   현재 위치      maps/useGeolocation.ts (서버로 안 보냅니다)
 *   기기 저장소    submit/draftStorage.ts · admin/adminSession.ts
 *   방문 집계      main.tsx의 <Analytics />. 이 줄을 걷어내면 아래 「쿠키에
 *                  대해」도 함께 되돌려야 합니다 -- 어긋나면 안 하는 일을
 *                  한다고 적어둔 채로 남습니다
 *   보관 기간      shared/retention.ts. 아래 목록이 그 값을 읽어 그리므로
 *                  숫자를 여기서 고치지 마세요 -- 고쳐야 할 곳은 그 파일이고,
 *                  거기를 고치면 실제로 지우는 크론도 함께 바뀝니다.
 */

/** 이 문서가 마지막으로 바뀐 날. 내용을 고치면 반드시 함께 올리세요. */
const UPDATED = '2026년 8월 12일';

/** 삭제 요청과 문의가 도착하는 곳. 방침에 적힌 유일한 연락처입니다. */
const CONTACT = 'londonnadeuri@gmail.com';

export function PrivacyPage() {
  return (
    <main className="privacy">
      <p className="privacy__back">
        <a href="/">← 지도로 돌아가기</a>
      </p>

      <h1 className="privacy__title">개인정보처리방침</h1>
      <p className="privacy__updated">{UPDATED} 기준</p>

      <p className="privacy__lead">
        런던 나들이는 <strong>로그인 없이</strong> 쓰는 지도입니다. 장소를 올리거나 후기를 남길
        때도 누구인지 묻지 않고, 물은 적이 없으니 저장할 것도 없습니다. 이 문서는 그럼에도
        남는 것들이 무엇이고 어떻게 다루는지 적은 것입니다.
      </p>

      <h2>누가 운영하나요</h2>
      <p>
        런던 나들이가 운영합니다. 무엇이든 <a href={`mailto:${CONTACT}`}>{CONTACT}</a>로
        연락주세요. 삭제 요청도 이 주소로 받습니다.
      </p>

      <h2>무엇을 받나요</h2>
      <dl className="privacy__list">
        <dt>장소 등록·정정 제안</dt>
        <dd>
          장소의 이름·주소·위치·설명만 받습니다. <strong>보낸 사람이 누구인지는 묻지도
          저장하지도 않습니다.</strong>
        </dd>

        <dt>방문 후기와 사진</dt>
        <dd>
          글과 사진만 받습니다. 후기에는 <strong>작성자를 적는 자리가 아예 없습니다.</strong>
        </dd>

        <dt>사진에 딸려 오는 정보</dt>
        <dd>
          사진은 <strong>보내기 전에 브라우저 안에서 다시 그려집니다.</strong> 그때 찍은
          위치와 기기 정보(EXIF)가 전부 사라집니다. 집에서 찍은 사진을 올리셔도 그 좌표는
          저희에게 오지 않습니다.
        </dd>

        <dt>현재 위치</dt>
        <dd>
          「지금 내 위치로 맞출게요」를 누르셨을 때만 씁니다. 지도에 핀을 놓는 데만 쓰고
          <strong> 저희 서버로 보내지 않으며 저장하지 않습니다.</strong>
        </dd>

        <dt>기기에 저장되는 것</dt>
        <dd>
          쓰다 만 등록 내용을 잠깐 들고 있습니다. 탭을 닫으면 사라집니다. 관리자 로그인
          정보도 관리자 기기에만 저장됩니다. <strong>광고나 분석 쿠키는 쓰지 않습니다.</strong>
        </dd>

        <dt>접속하면 남는 기록</dt>
        <dd>
          웹사이트를 여는 것만으로 접속 시각과 IP 주소가 서비스 제공자의 기록에 남습니다.
          저희가 따로 열어보지는 않지만 남는 것은 사실이라 적어둡니다.
        </dd>

        <dt>방문 집계</dt>
        <dd>
          하루에 몇 분이 다녀가셨는지만 셉니다. <strong>쿠키를 쓰지 않아서 같은 분이 다시
          오신 것인지 알지 못하고,</strong> 지도에서 무엇을 누르셨는지도 보지 않습니다.
          어떤 화면이 열렸는지, 어느 나라에서 오셨는지, 폰인지 컴퓨터인지까지입니다.
        </dd>

        <dt>의견 보내기(구글 폼)</dt>
        <dd>
          적어 보내주신 내용을 받습니다. 이메일은 <strong>선택</strong>이고, 되물어볼 것이
          있을 때만 씁니다.
        </dd>
      </dl>

      <h2>왜 받고, 무슨 근거인가요</h2>
      <table className="privacy__table">
        <thead>
          <tr>
            <th>무엇을</th>
            <th>왜</th>
            <th>근거</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>장소·후기 게시</td>
            <td>공개 지도를 만들고 유지하려고</td>
            <td>정당한 이익</td>
          </tr>
          <tr>
            <td>접속 기록</td>
            <td>장애 대응과 악용 차단</td>
            <td>정당한 이익</td>
          </tr>
          <tr>
            <td>방문 집계</td>
            <td>무엇을 더 만들면 좋을지 정하려고</td>
            <td>정당한 이익</td>
          </tr>
          <tr>
            <td>의견 폼의 이메일</td>
            <td>답장하려고</td>
            <td>동의</td>
          </tr>
        </tbody>
      </table>

      <h2>사진에 대한 약속</h2>
      <p>
        올라온 사진은 사람이 하나씩 보고 승인합니다.{' '}
        <strong>얼굴을 알아볼 수 있는 사진은 승인하지 않습니다.</strong> 아이가 찍힌 사진은
        특히 그렇습니다.
      </p>
      <p>
        놓친 것이 지도에 올라가 있다면{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>로 알려주세요. 확인하고 바로 내립니다.
      </p>

      <h2>어디에 저장되나요</h2>
      <p>
        <strong>여러분이 적어 보내신 것 — 장소, 후기, 사진 — 은 영국(런던)에 저장됩니다.</strong>{' '}
        보내신 내용을 처리하는 서버도 런던에 있습니다.
      </p>
      <p>
        다만 아래 서비스들은 영국 밖에 서버를 두고 있어서, 접속 기록이나 지도를 그리는
        요청은 국외로 나갈 수 있습니다. 이 경우 영국이 인정하는 표준 계약에 따릅니다.
      </p>
      <ul className="privacy__bullets">
        <li>
          <strong>Supabase</strong> — 장소·후기·사진 저장 (런던)
        </li>
        <li>
          <strong>Vercel</strong> — 웹사이트 운영과 방문 집계 (제출 처리는 런던, 접속
          기록은 전 세계)
        </li>
        <li>
          <strong>Google Maps</strong> — 지도 표시. 지도를 그릴 때 브라우저가 구글에 직접
          접속하므로 IP 주소가 구글에 전달됩니다.{' '}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
            구글 개인정보처리방침
          </a>
        </li>
        <li>
          <strong>Google Forms</strong> — 의견 받기
        </li>
      </ul>

      <h2>얼마나 보관하나요</h2>
      <ul className="privacy__bullets">
        <li>승인되어 지도에 올라간 장소와 후기 — 지도에 있는 동안</li>
        <li>승인되지 않은 제출 — {RETENTION_DAYS}일 뒤 삭제</li>
        <li>올렸지만 쓰이지 않은 사진 — {UNUSED_PHOTO_DAYS}일 뒤 삭제</li>
        <li>접속 기록과 방문 집계 — 서비스 제공자의 보관 기간에 따름</li>
      </ul>

      <h2>여러분의 권리</h2>
      <p>
        내 정보를 보여달라거나, 고쳐달라거나, 지워달라고 요청하실 수 있습니다. 처리를
        멈추라고 하실 수도 있습니다. <a href={`mailto:${CONTACT}`}>{CONTACT}</a>로
        말씀해주세요.
      </p>
      <p className="privacy__note">
        다만 <strong>저희는 누가 무엇을 올렸는지 모릅니다.</strong> 로그인을 받지 않기 때문에
        「내가 쓴 것」을 찾아드릴 방법이 없습니다. 그래서 삭제를 요청하실 때는{' '}
        <strong>어느 장소의 어느 후기나 사진인지</strong> 알려주셔야 찾을 수 있습니다.
      </p>
      <p>
        저희 답변이 충분하지 않다고 느끼시면 영국 정보위원회(ICO)에 신고하실 수 있습니다.{' '}
        <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer">
          ico.org.uk
        </a>
      </p>

      <h2>쿠키에 대해</h2>
      <p>
        동의창이 안 뜨는 이유입니다. <strong>이 사이트는 광고 쿠키를 쓰지 않고, 방문을
        세는 데도 쿠키를 쓰지 않습니다.</strong> 기기에 저장하는 것은 쓰다 만 등록 내용과
        관리자 로그인 정보뿐이고, 둘 다 서비스가 동작하는 데 꼭 필요한 것들입니다.
      </p>
      <p>
        방문 집계를 붙이면서도 쿠키를 안 쓰는 도구를 골랐습니다. 그래서 여러분을 알아보지
        못하는 대신, 동의를 여쭙지 않아도 됩니다.
      </p>

      <h2>이 문서가 바뀌면</h2>
      <p>
        이 페이지를 고치고 맨 위의 날짜를 함께 올립니다. 크게 바뀌는 일이 있으면 지도
        화면에서도 알려드리겠습니다.
      </p>

      <p className="privacy__back privacy__back--bottom">
        <a href="/">← 지도로 돌아가기</a>
      </p>
    </main>
  );
}
