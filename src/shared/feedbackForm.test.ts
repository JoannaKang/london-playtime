import { describe, expect, it } from 'vitest';
import { feedbackFormUrl } from './feedbackForm';

/** 실제 ImportMetaEnv를 흉내 내지 않고 읽는 값만 넘깁니다. */
const env = (value?: string) => ({ VITE_FEEDBACK_FORM_URL: value }) as ImportMetaEnv;

describe('feedbackFormUrl', () => {
  it('주소가 있으면 그대로 돌려준다', () => {
    expect(feedbackFormUrl(env('https://forms.gle/abc123'))).toBe('https://forms.gle/abc123');
  });

  it('앞뒤 공백을 떼어낸다', () => {
    // 대시보드에 붙여넣을 때 줄바꿈이 딸려 들어오는 일이 흔합니다.
    expect(feedbackFormUrl(env('  https://forms.gle/abc123\n'))).toBe('https://forms.gle/abc123');
  });

  it('설정이 없으면 null이다', () => {
    // 링크를 아예 그리지 않게 하는 값입니다. 눌러도 아무 데도 안 가는
    // 링크는 없는 것보다 나쁩니다.
    expect(feedbackFormUrl(env())).toBeNull();
    expect(feedbackFormUrl(env(''))).toBeNull();
    expect(feedbackFormUrl(env('   '))).toBeNull();
  });

  it('https가 아니면 null이다', () => {
    // 설정 한 칸이 곧 실행 경로가 되는 것을 막습니다.
    expect(feedbackFormUrl(env('javascript:alert(1)'))).toBeNull();
    expect(feedbackFormUrl(env('http://forms.gle/abc123'))).toBeNull();
    expect(feedbackFormUrl(env('forms.gle/abc123'))).toBeNull();
  });
});
