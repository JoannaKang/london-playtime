import { useState } from 'react';
import './LinkProbe.css';

/**
 * 링크 정찰 창구.
 *
 * 인스타 주소를 넣으면 oEmbed가 무엇을 주는지 그대로 보여줍니다. 링크
 * 미리보기 카드를 지을지가 여기서 갈립니다.
 *
 * 썸네일을 실제 img로 그려봅니다. 값이 왔다는 것과 그림이 뜬다는 것은
 * 다른 이야기이고, 우리가 알고 싶은 건 뒤쪽입니다. 안 뜨면 그 사실이
 * 곧 "복사해야 한다"는 답입니다.
 *
 * 정찰이 끝나면 이 화면은 지웁니다.
 */

export interface ProbeReport {
  found?: {
    title?: string;
    authorName?: string;
    thumbnailUrl?: string;
    width?: number;
    height?: number;
    /** 썸네일 주소가 죽는 시각. 있으면 주소만 저장하는 길은 막힌 것입니다. */
    expiresAt?: string;
  };
  /** 인스타가 실제로 준 것. 다듬지 않은 원본입니다. */
  raw?: unknown;
  /** 거절당했을 때 그 사유. */
  message?: string;
  /** 게시물 페이지를 직접 열어본 결과. og:image가 오는지가 남은 질문입니다. */
  page?: {
    status: number;
    ogImage?: string;
    ogTitle?: string;
    expiresAt?: string;
    looksLikeLogin?: boolean;
    head?: string;
  };
}

export interface LinkProbeProps {
  probe: (url: string) => Promise<{ ok: true; value: ProbeReport } | { ok: false; message: string }>;
}

type Phase =
  | { name: 'idle' }
  | { name: 'asking' }
  | { name: 'done'; report: ProbeReport }
  | { name: 'failed'; message: string };

export function LinkProbe({ probe }: LinkProbeProps) {
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  // 그림이 뜨는지는 값이 아니라 브라우저가 알려줍니다.
  const [thumbBroken, setThumbBroken] = useState(false);

  const ask = async () => {
    /*
     * 두 조건 다 지금은 버튼의 disabled와 겹칩니다. 남겨두는 이유는 이것이
     * 겹침이라는 사실 자체가 조용하기 때문입니다 -- disabled를 누가 손대면
     * 여기가 마지막 방어선이 됩니다.
     *
     * trim은 한 겹 더 겹칩니다. input type="url"이 앞뒤 공백을 브라우저
     * 단계에서 이미 털어냅니다. 그래서 이 줄이 실제로 일하는 경우는
     * 나중에 누가 type을 바꿀 때뿐입니다.
     */
    if (phase.name === 'asking' || url.trim() === '') return;

    setPhase({ name: 'asking' });
    setThumbBroken(false);
    const result = await probe(url.trim());
    setPhase(result.ok ? { name: 'done', report: result.value } : { name: 'failed', message: result.message });
  };

  const report = phase.name === 'done' ? phase.report : undefined;
  const found = report?.found;
  const page = report?.page;
  /*
   * oEmbed가 썸네일을 안 주기로 한 뒤로 그림은 대개 페이지 쪽에서 옵니다.
   * 어느 쪽에서 왔든 눈으로 확인해야 하는 건 같아서 한 자리에 그립니다.
   */
  const thumb = found?.thumbnailUrl ?? page?.ogImage;
  const thumbFrom = found?.thumbnailUrl ? 'oEmbed' : '게시물 페이지';

  return (
    <section className="link-probe">
      <h3 className="link-probe__title">링크 정찰</h3>
      <p className="link-probe__note">
        인스타 게시물 주소를 넣으면 무엇이 딸려 오는지 그대로 보여줘요.
      </p>

      <div className="link-probe__row">
        <input
          className="link-probe__input"
          type="url"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={url}
          placeholder="https://www.instagram.com/reel/…"
          aria-label="인스타 게시물 주소"
          onChange={(event) => setUrl(event.target.value)}
        />
        <button
          type="button"
          className="link-probe__go"
          onClick={() => void ask()}
          disabled={phase.name === 'asking' || url.trim() === ''}
        >
          {phase.name === 'asking' ? '보는 중…' : '확인'}
        </button>
      </div>

      {phase.name === 'failed' && (
        <p className="link-probe__error" role="status">
          {phase.message}
        </p>
      )}

      {report?.message && (
        <p className="link-probe__error" role="status">
          {report.message}
        </p>
      )}

      {thumb && (
        <div className="link-probe__thumb">
          <p className="link-probe__from">{thumbFrom}에서 온 그림</p>
          {/* 값이 온 것과 그림이 뜨는 것은 다릅니다. 우리가 알고 싶은 건 뒤쪽입니다. */}
          <img
            src={thumb}
            alt="가져온 썸네일"
            onError={() => setThumbBroken(true)}
            onLoad={() => setThumbBroken(false)}
          />
          {thumbBroken && <p className="link-probe__error">그림이 안 떠요. 주소는 왔는데 못 읽습니다.</p>}
        </div>
      )}

      {found && (
        <dl className="link-probe__facts">
          {found.authorName && <Fact label="올린 사람" value={found.authorName} />}
          {found.title && <Fact label="글" value={found.title} />}
          {found.width && found.height && (
            <Fact label="크기" value={`${found.width} × ${found.height}`} />
          )}
          {found.expiresAt && (
            <Fact
              label="썸네일 만료"
              value={found.expiresAt}
              /* 이게 찍히면 주소만 저장하는 길은 막힌 것입니다. 복사해야 합니다. */
              warn
            />
          )}
        </dl>
      )}

      {page && (
        <dl className="link-probe__facts">
          <Fact label="페이지 응답" value={page.status === 0 ? '못 열었어요' : String(page.status)} />
          {page.ogTitle && <Fact label="og:title" value={page.ogTitle} />}
          <Fact
            label="og:image"
            value={page.ogImage ?? '없어요'}
            /* 이게 없으면 자동 썸네일 길이 통째로 막힌 것입니다. */
            warn={!page.ogImage}
          />
          {page.expiresAt && <Fact label="그림 만료" value={page.expiresAt} warn />}
          {page.looksLikeLogin && <Fact label="로그인 벽" value="그런 것 같아요" warn />}
        </dl>
      )}

      {page?.head && (
        <pre className="link-probe__raw">{page.head}</pre>
      )}

      {report?.raw !== undefined && (
        <pre className="link-probe__raw">{JSON.stringify(report.raw, null, 1)}</pre>
      )}
    </section>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={warn ? 'link-probe__fact link-probe__fact--warn' : 'link-probe__fact'}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
