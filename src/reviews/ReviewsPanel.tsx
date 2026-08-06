import { useEffect, useId, useRef, useState } from 'react';
import { useAsyncResource } from '../data/useAsyncResource';
import type { PlaceReview, ReviewPhoto } from '../shared/review';
import type { Category } from '../shared/taxonomy';
import { formatReviewDate } from './formatReviewDate';
import { PhotoLightbox, type LightboxPhoto } from './PhotoLightbox';
import { publicPhotoUrl } from './photoUrl';
import './ReviewsPanel.css';

export interface ReviewsPanelProps {
  /** 운영 중 카테고리가 내려갔을 수 있어 없을 수도 있습니다. */
  category?: Category;
  /** 사진 주소를 만들 때 씁니다. 화면 낭독에도 이 이름을 씁니다. */
  placeName?: string;
  load: () => Promise<PlaceReview[]>;
  /** 후기를 쓰러 가는 길. 없으면 버튼을 그리지 않습니다. */
  onWrite?: () => void;
  /**
   * 내용이 정해져 높이가 달라졌을 때 알립니다.
   *
   * 지도는 시트 높이만큼을 가려진 것으로 보고 핀 자리를 잡습니다. 후기가
   * 도착하면서 시트가 길어지는데 아무도 안 알리면, 방금 누른 핀이 시트
   * 뒤에 숨은 채로 남습니다.
   */
  onSettled?: () => void;
}

/**
 * 방문 후기 목록.
 *
 * 부르는 쪽이 place.id를 key로 주어 장소마다 새로 마운트합니다. 그래야
 * useAsyncResource가 다시 돌고, 이전 장소의 후기가 화면에 남는 일도
 * 구조적으로 막힙니다.
 */
export function ReviewsPanel({
  category,
  placeName,
  load,
  onWrite,
  onSettled,
}: ReviewsPanelProps) {
  const headingId = useId();
  const { status, data, error, retry } = useAsyncResource(load);

  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    if (status !== 'loading') settledRef.current?.();
  }, [status, data]);

  /*
   * 불러오는 동안 글자는 안 띄우되 **자리는 지킵니다.**
   *
   * "불러오는 중"을 띄우지 않는 판단은 그대로입니다. 대개 한 번 깜빡이고
   * 사라지는데 그 깜빡임이 알려주는 것은 없습니다.
   *
   * 그런데 null을 돌려주면 아무것도 안 그리는 것이 아니라 **자리가
   * 없어집니다.** 시트 높이는 내용이 정하므로 시트가 머리만 남기고 접혔다가
   * 후기가 도착하면 다시 펴집니다. 화면 녹화를 프레임으로 뜯어보니
   * 598 -> 348 -> 562 CSS px로 움직였고, 250px이 사라졌다 돌아오는 그
   * 네 프레임이 사용자가 본 깜빡임이었습니다.
   *
   * 게다가 시트가 접힐 때마다 onHeightChange가 지도에 새 높이를 알려서
   * 지도까지 두 번 움직였습니다. 후기를 기다리는 동안 지도가 딴 데로
   * 갔다 오는 셈입니다.
   *
   * 그래서 후기 한 건의 모양을 미리 그려둡니다. 글자는 없습니다 --
   * 날짜 자리, 글 두 줄 자리, 사진 자리뿐입니다.
   *
   * 빈 흰 상자가 아니라 이 모양인 이유가 있습니다. 흰 상자에서 후기가
   * 나타나면 **없던 것이 생기는** 것으로 보이지만, 회색 자리가 채워지면
   * **비어 있던 것이 채워지는** 것으로 보입니다. 특히 사진 자리는 크기와
   * 색이 실제 사진의 자리와 같아서, 바뀌는 것은 그 위에 사진이 스며드는
   * 것뿐입니다.
   *
   * 깜빡이거나 물결치게 하지 않습니다. 후기는 시트를 여는 순간부터 받기
   * 시작하므로 이 모양은 대개 한 프레임도 안 보입니다. 주기가 다 돌지도
   * 못하는 애니메이션은 그 자체가 깜빡임입니다.
   */
  if (status === 'loading') {
    return (
      // 낭독에는 아무 뜻이 없습니다. 곧 올 것의 자리일 뿐입니다.
      <div className="reviews reviews--loading" aria-hidden="true">
        <span className="reviews__skeleton-date" />
        <span className="reviews__skeleton-line" />
        <span className="reviews__skeleton-line reviews__skeleton-line--short" />
        <span className="reviews__skeleton-photo" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="reviews reviews--failed">
        <p className="reviews__failed-text">
          {error instanceof Error ? error.message : '후기를 불러오지 못했어요.'}
        </p>
        <button type="button" className="reviews__retry" onClick={retry}>
          다시 시도
        </button>
      </div>
    );
  }

  const reviews = data ?? [];
  if (reviews.length === 0) return <ReviewsEmpty category={category} onWrite={onWrite} />;

  return (
    <div className="reviews">
      {/*
        화면에는 제목을 쓰지 않습니다. 탭이 이미 "방문 후기"라고 말하고 있고
        세로도 아깝습니다. 다만 낭독에서 목록이 갑자기 시작하면 무엇의 목록인지
        알 수 없어서, 들리기만 하는 제목을 둡니다.
      */}
      <h3 id={headingId} className="visually-hidden">
        방문 후기
      </h3>

      {/*
        ol입니다. 순서가 뜻을 갖습니다 — 최신이 위고, 그 정렬이 곧 정보입니다.
        role="list"를 명시하는 이유는 list-style: none을 주면 사파리가 목록
        의미를 버리기 때문입니다. 그러면 "목록, 항목 3개"가 안 들립니다.
      */}
      <ol className="reviews__list" role="list" aria-labelledby={headingId}>
        {reviews.map((review) => (
          <li key={review.id} className="reviews__item">
            {/* 화면은 거칠게, 기계는 정확하게. */}
            <time className="reviews__date" dateTime={review.createdAt}>
              {formatReviewDate(review.createdAt)}
            </time>
            <p className="reviews__body">{review.body}</p>
            <ReviewPhotos photos={review.photos} placeName={placeName} />
          </li>
        ))}
      </ol>

      {onWrite && (
        <button type="button" className="reviews__write" onClick={onWrite}>
          방문 후기 쓰기
        </button>
      )}
    </div>
  );
}

/**
 * 후기에 붙은 사진.
 *
 * 높이만 고정하고 폭은 사진이 정합니다. 비율을 고정해 잘라내면 세로로 찍은
 * 입구 사진의 위아래가 절반쯤 사라지는데, 사용자가 사진을 붙이는 목적이
 * "입구가 어떻게 생겼나"라서 그 잘림이 곧 정보의 손실입니다.
 *
 * 두 장이면 옆으로 밀어 봅니다. 폭이 서로 달라 둘째 장이 살짝 걸쳐 보이고,
 * 그것으로 "더 있다"가 점 없이도 전해집니다.
 *
 * 가로로 흐르는 것은 이 요소 안에서만입니다. 가장자리까지 흘리려고 음수
 * 마진을 쓰면 시트 전체가 가로 스크롤 컨테이너가 되어 장소명이 화면 밖으로
 * 밀려납니다. 승인 카드에서 한 번 겪은 사고입니다.
 */
function ReviewPhotos({ photos, placeName }: { photos: ReviewPhoto[]; placeName?: string }) {
  /** 크게 보는 중인 사진의 번호. 안 열었으면 null입니다. */
  const [opened, setOpened] = useState<number | null>(null);

  const shown = photos
    .map((photo) => ({ photo, url: publicPhotoUrl(photo.path, import.meta.env) }))
    // 주소를 못 만든 사진은 자리를 남기지 않고 통째로 뺍니다. 빈 회색 칸은
    // "사진이 있는데 안 뜬다"고 말하면서 사용자가 할 수 있는 일은 없습니다.
    .filter((item): item is { photo: ReviewPhoto; url: string } => item.url !== null);

  if (shown.length === 0) return null;

  /*
   * alt를 비우면 장식으로 취급되어 낭독에서 통째로 사라집니다. 사진이 있다는
   * 사실 자체가 정보라, 무엇이 찍혔는지 모르더라도 있다는 것은 말해줘야
   * 합니다. 무엇을 찍었는지는 바로 위 본문이 말합니다.
   *
   * 목록과 크게 보기가 같은 문구를 씁니다. 크게 본 사진이 목록의 어느
   * 것이었는지가 이 이름 하나로 이어집니다.
   */
  const describe = (index: number) =>
    placeName ? `${placeName} 사진 ${index + 1}` : `사진 ${index + 1}`;

  const large: LightboxPhoto[] = shown.map(({ url }, index) => ({
    url,
    alt: describe(index),
  }));

  return (
    <div className={shown.length > 1 ? 'reviews__photos reviews__photos--many' : 'reviews__photos'}>
      {shown.map(({ photo, url }, index) => (
        /*
          버튼으로 감쌉니다. img에 onClick만 달면 키보드로는 닿지 않고
          낭독기도 누를 수 있는 것으로 읽지 않습니다.
        */
        <button
          key={photo.path}
          type="button"
          className="reviews__photo-open"
          onClick={() => setOpened(index)}
          // 사진 이름을 두 번 읽지 않게 합니다. 안쪽 img가 이미 말합니다.
          aria-label={`${describe(index)} 크게 보기`}
        >
          <img
            className="reviews__photo"
            src={url}
            alt={describe(index)}
            width={photo.width}
            height={photo.height}
            /*
               첫 사진에는 lazy를 붙이지 않습니다. 탭을 열면 곧바로 화면 안이라,
               lazy면 레이아웃이 끝난 뒤에야 요청이 나가 눈에 띄게 늦습니다.
            */
            loading={index === 0 ? undefined : 'lazy'}
            decoding="async"
            /*
               다 받은 뒤에 스며들어 옵니다.

               자리는 감싼 버튼이 회색으로 미리 잡아둡니다. 그래도 회색에서
               사진으로 한 프레임에 바뀌면 그게 깜빡임으로 읽힙니다 --
               화면 녹화에서 글이 먼저 오고 네 프레임 뒤에 사진이 툭
               나타나는 것이 보였습니다.

               리액트 상태로 들고 있지 않습니다. 사진 한 장이 도착할 때마다
               목록 전체를 다시 그릴 이유가 없고, 이 표시는 그 요소 하나에만
               쓰입니다.
            */
            onLoad={(event) => {
              event.currentTarget.dataset.loaded = 'true';
            }}
            /*
               캐시에 있으면 load가 이미 끝나 있어 위 처리기가 영영 안
               불립니다. 그러면 사진이 투명한 채로 남습니다.
            */
            ref={(img) => {
              if (img?.complete) img.dataset.loaded = 'true';
            }}
          />
        </button>
      ))}

      {opened !== null && (
        <PhotoLightbox photos={large} index={opened} onClose={() => setOpened(null)} />
      )}
    </div>
  );
}

/**
 * 후기가 아직 없을 때.
 *
 * 빈 상자를 두지 않습니다. 이 자리의 유일한 목적은 첫 후기를 받아내는 것이고,
 * 빈 화면에서 사람이 움직이는 건 아무것도 없다는 사실 때문이 아니라
 * 무엇을 쓰면 되는지 알 때입니다. 그래서 가운데 문장이 예를 듭니다.
 *
 * 예시는 카테고리 정의가 갖습니다. 공원에서 키즈 메뉴를 묻거나 카페에서
 * 물놀이터를 물으면, 예시가 도움이 아니라 이 서비스가 여기를 모른다는
 * 증거가 됩니다.
 */
export function ReviewsEmpty({ category, onWrite }: { category?: Category; onWrite?: () => void }) {
  const hint = category?.reviewHint;

  return (
    <div className="reviews__empty">
      <p className="reviews__empty-lead">아직 방문 후기가 없어요.</p>
      {/*
        정의가 갖는 것은 앞의 조각 하나뿐입니다. 뒷문장을 카테고리마다 따로
        두면 말투를 손볼 때 일곱 군데가 서로 어긋납니다.

        정의를 아직 못 읽었거나 카테고리가 내려간 경우에는 조각 없이 뒷문장만
        씁니다. 문장이 짧아질 뿐 뜻은 그대로입니다.
      */}
      <p className="reviews__empty-body">
        {hint ? `${hint} 같은 건 ` : ''}가보기 전에는 알 수가 없어요. 다녀오셨다면 한 줄
        남겨주세요.
      </p>
      {onWrite && (
        <button type="button" className="reviews__empty-cta" onClick={onWrite}>
          첫 후기 쓰기
        </button>
      )}
    </div>
  );
}
