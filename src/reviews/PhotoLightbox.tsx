import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useHorizontalSwipe } from '../places/useHorizontalSwipe';
import './PhotoLightbox.css';

/**
 * 사진 크게 보기.
 *
 * 세로로 찍은 사진은 목록에서 손톱만 하게 보입니다. 사진을 붙이는 목적이
 * "입구가 어떻게 생겼나"인데 그 크기로는 답이 안 됩니다.
 *
 * ---- 이건 시트와 달리 진짜 모달입니다 ----
 *
 * 장소 시트에는 aria-modal을 붙이지 않았습니다. 뒤의 지도를 계속 보라고
 * 만든 형태라 모달이라고 말하면 거짓말이기 때문입니다. 여기는 반대입니다 --
 * 화면을 통째로 덮고 뒤는 아무것도 할 수 없습니다. 그러면 낭독기에도
 * 그렇게 알려야 하고, 탭이 뒤로 새어 나가지 않게 가둬야 합니다.
 *
 * 가두지 않으면 낭독기 사용자는 Tab을 눌러 보이지도 않는 뒤쪽 버튼들을
 * 훑게 되고, 자기가 어디 있는지 알 방법이 없습니다.
 *
 * ---- 왜 body에 따로 그리는가 ----
 *
 * 이 화면은 후기 목록 안에서 열리고, 그 목록은 장소 시트 안에 있습니다.
 * 시트는 overflow-y: auto에 모서리가 둥근 스크롤 상자라, 그 안에서는
 * position: fixed도 시트 박스에 잘립니다. 실제로 폰에서 라이트박스가 시트
 * 크기로 갇혀서 닫기 버튼이 화면 밖에 있었습니다 -- 열면 빠져나올 수가
 * 없었습니다.
 *
 * 화면 전체를 덮어야 하는 것을 남의 스크롤 상자 안에 두면 안 됩니다. 부모가
 * 무엇을 하든 상관없도록 body에 직접 그립니다.
 */

export interface LightboxPhoto {
  url: string;
  alt: string;
}

export interface PhotoLightboxProps {
  photos: LightboxPhoto[];
  /** 처음 보여줄 사진. 목록에서 누른 그것입니다. */
  index?: number;
  onClose: () => void;
}

export function PhotoLightbox({ photos, index = 0, onClose }: PhotoLightboxProps) {
  const [current, setCurrent] = useState(() => clamp(index, photos.length));
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  /*
   * 닫을 때 원래 있던 자리로 돌려놓습니다.
   *
   * 안 돌려놓으면 포커스가 body로 떨어져서, 닫은 뒤 Tab을 누르면 화면 맨
   * 위부터 다시 훑어야 합니다. 사진 하나 보고 나서 치르기엔 비쌉니다.
   *
   * 아래 포커스 이동 효과보다 반드시 먼저 선언해야 합니다. 효과는 적은
   * 순서대로 도는데, 순서가 뒤바뀌면 여기서 기억하는 "이전 요소"가 방금
   * 우리가 포커스를 준 닫기 버튼이 됩니다. 그 버튼은 닫는 순간 사라지므로
   * 포커스가 갈 곳이 없어집니다. 시트에서 같은 함정을 이미 겪었습니다.
   */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus?.();
  }, []);

  /*
   * 열릴 때 닫기 버튼으로 포커스를 옮깁니다.
   *
   * 대화상자 자체가 아니라 버튼입니다. 여기서 탈출하는 방법이 무엇인지가
   * 이 화면에서 가장 먼저 알아야 할 것이고, 포커스가 그 자리에 있으면
   * 낭독이 그것부터 읽습니다.
   */
  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  useEffect(() => {
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [onClose]);

  const swipe = useHorizontalSwipe((direction) => move(direction));

  const move = (direction: number) => {
    const next = current + direction;
    // 끝에서 더 밀면 아무 일도 없습니다. 되감기면 마지막 장인지 첫 장인지
    // 알 수 없어서, 두 장뿐인 화면에서는 왔다 갔다 하는 것으로만 보입니다.
    if (next >= 0 && next < photos.length) setCurrent(next);
  };

  /*
   * 탭을 이 안에 가둡니다.
   *
   * inert나 aria-hidden으로 뒤를 통째로 막는 방법도 있지만, 그러려면 이
   * 컴포넌트가 자기 바깥의 DOM을 건드려야 합니다. 여기서 도는 편이
   * 부작용이 없습니다.
   */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') return move(-1);
    if (event.key === 'ArrowRight') return move(1);
    if (event.key !== 'Tab' || !dialog.current) return;

    const focusable = Array.from(
      dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled)'),
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const photo = photos[current];
  if (!photo) return null;

  return createPortal(
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="사진 크게 보기"
      ref={dialog}
      onKeyDown={onKeyDown}
      /*
       * 바깥을 누르면 닫습니다.
       *
       * 사진 자체를 누르는 것은 닫기가 아닙니다 -- 크게 보려고 연 화면에서
       * 사진을 만지는 것은 자연스러운 손짓이고, 그때마다 닫히면 다시
       * 열어야 합니다.
       */
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="lightbox__close"
        onClick={onClose}
        ref={closeButton}
        aria-label="닫기"
      >
        {/* 문자 ✕는 기기마다 다르게 그려져 아마추어처럼 보입니다. */}
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            d="M6 6 L18 18 M18 6 L6 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </button>

      <div className="lightbox__stage" {...swipe}>
        {/*
          화면 안에 통째로 들어가게 맞춥니다. 잘라내면 크게 보려고 연 의미가
          없어집니다 -- 세로 사진의 위아래가 사라지는 것이 목록에서 겪던 바로
          그 문제입니다.
        */}
        <img className="lightbox__image" src={photo.url} alt={photo.alt} />
      </div>

      {photos.length > 1 && (
        <div className="lightbox__nav">
          <button
            type="button"
            className="lightbox__step"
            onClick={() => move(-1)}
            disabled={current === 0}
          >
            이전
          </button>
          {/*
            몇 번째인지 숫자로 말합니다. 점만 그리면 두 장일 때 어느 쪽이
            지금인지 색으로만 갈리고, 그 색은 햇빛에서 사라집니다.
          */}
          <p className="lightbox__count" aria-live="polite">
            {current + 1} / {photos.length}
          </p>
          <button
            type="button"
            className="lightbox__step"
            onClick={() => move(1)}
            disabled={current === photos.length - 1}
          >
            다음
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** 목록 밖의 번호로 열어도 화면이 비지 않게 합니다. */
function clamp(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0) return 0;
  return index < length ? index : 0;
}
