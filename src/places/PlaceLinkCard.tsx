import type { PlaceLink } from '../shared/placeLink';
import './PlaceLinkCard.css';

/**
 * 장소에 딸린 링크 하나를 카드로 그립니다.
 *
 * 추천 이유 바로 아래입니다. 부모가 이 곳을 알게 된 경로가 대개 릴스이고,
 * "왜 좋았나요"를 읽은 직후가 그 영상을 보고 싶어지는 자리입니다.
 *
 * 임베드하지 않습니다. 인스타 임베드는 자동재생이 안 되고, 눌러도 결국
 * 인스타로 나갑니다 — 서드파티 스크립트와 650px을 쓰고 링크와 같은 결과를
 * 얻습니다. 이 프로젝트는 데이터 요금 때문에 웹폰트도 안 씁니다.
 *
 * 그림은 우리 버킷에서 옵니다. 원본 주소를 쓰면 안 됩니다 — 인스타 CDN
 * 주소는 서명된 임시 주소라 몇 주 뒤 전부 깨집니다. 메신저의 링크 카드가
 * 오래 지나도 멀쩡한 건 그림을 복사해두기 때문입니다.
 */

export interface PlaceLinkCardProps {
  link: PlaceLink;
  /**
   * 썸네일 주소. 없으면 글자만 그립니다.
   *
   * 경로를 주소로 바꾸는 일은 바깥이 합니다. 이 컴포넌트가 Supabase 설정을
   * 알면 테스트마다 그 설정을 흉내내야 하고, 정작 보고 싶은 모양이 묻힙니다.
   */
  thumbUrl?: string | null;
  /**
   * 그림 자리를 4:5로 잡아둘지.
   *
   * 같은 줄에 그림 있는 카드가 하나라도 있을 때만 참입니다. 그때는 크기를
   * 맞춰야 줄이 어긋나 보이지 않습니다.
   *
   * 아무도 그림이 없으면 맞출 상대가 없습니다. 그런데도 틀을 그리면 시트의
   * 절반이 빈 회색 네모가 됩니다 -- 아무 말도 하지 않는 자리에 화면에서
   * 가장 큰 면적을 내주는 셈입니다.
   */
  framed?: boolean;
}

export function PlaceLinkCard({ link, thumbUrl, framed = true }: PlaceLinkCardProps) {
  const video = link.kind === 'video';
  // 그림이 있으면 틀은 당연히 필요합니다. framed는 그림이 없을 때만 따집니다.
  const showFrame = thumbUrl ? true : framed;

  return (
    <a
      className={showFrame ? 'place-link' : 'place-link place-link--bare'}
      href={link.url}
      /*
       * 새 탭에서 엽니다. 같은 탭에서 나가면 돌아왔을 때 지도가 처음부터
       * 다시 뜨고, 보고 있던 시트도 닫힙니다.
       *
       * noreferrer까지 답니다. 어느 장소를 보다 눌렀는지가 남의 서버에
       * 남을 이유가 없습니다.
       */
      target="_blank"
      rel="noopener noreferrer"
    >
      {/*
        그림이 없어도 틀은 그립니다.

        여럿이 한 줄에 설 때 크기가 다르면 짧은 카드에 빈 자리가 크게
        생기고, 줄 전체가 어긋나 보입니다. 크기를 맞추는 편이 낫습니다.

        대신 빈 회색 네모로 두지 않습니다. 그러면 그림을 못 불러온 것으로
        읽힙니다. 가운데 표시를 하나 놓아 "미리보기가 없는 링크"라는 것이
        의도된 모양임을 알립니다.
      */}
      {!showFrame && (
        /*
          틀 없이 한 줄로 갑니다.

          영상인지 페이지인지는 여전히 알려줘야 해서, 틀 가운데 있던 표시를
          글자 옆으로 옮깁니다. 없애면 눌렀을 때 무엇이 뜨는지 알 수
          없습니다.
        */
        <span className="place-link__mark" aria-hidden="true">
          {video ? '▶' : '↗'}
        </span>
      )}

      {showFrame && (
      <div className="place-link__frame">
        {thumbUrl ? (
          <>
            {/*
              alt는 비웁니다. 바로 아래 제목이 같은 말을 하고 있어서, 채우면
              화면을 안 보는 사람에게 같은 문장이 두 번 읽힙니다.
            */}
            <img className="place-link__thumb" src={thumbUrl} alt="" loading="lazy" />
            {video && (
              <span className="place-link__play" aria-hidden="true">
                ▶
              </span>
            )}
          </>
        ) : (
          <span className="place-link__blank" aria-hidden="true">
            {video ? '▶' : '↗'}
          </span>
        )}
      </div>
      )}

      <span className="place-link__body">
        <span className="place-link__kind">{video ? '영상으로 보기' : '자세히 보기'}</span>
        {/*
          제목이 없으면 어디로 가는지라도 알려줍니다. 주소 전체는 길고
          읽히지도 않아서 호스트만 씁니다.
        */}
        <span className="place-link__title">{link.title ?? hostOf(link.url)}</span>
      </span>
    </a>
  );
}

/** 주소에서 사람이 알아볼 부분만. 못 읽으면 주소를 그대로 씁니다. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
