import { readFileSync } from 'node:fs';

/**
 * vercel.json이 보내는 응답 헤더를 지킵니다.
 *
 * 이 파일에는 타입도 테스트도 안 닿습니다. 한 글자를 잘못 고쳐도 배포는
 * 그냥 되고, 브라우저가 조용히 보호를 덜 받습니다. 그래서 읽어서 봅니다.
 *
 * 특히 Permissions-Policy가 위험합니다. 「안 쓰는 기능은 다 끄자」는 마음으로
 * geolocation을 함께 끄면 「내 위치」 버튼이 아무 오류도 없이 죽습니다.
 * 화면에는 위치를 못 받았다는 안내만 뜨고, 원인이 헤더에 있다는 것은
 * 아무 데도 안 적힙니다.
 */

// 저장소 뿌리에서 돕니다. api/moduleSpecifiers.test.ts와 같은 방식입니다.
const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  headers?: { source: string; headers: { key: string; value: string }[] }[];
};

const sent = new Map(
  (config.headers ?? []).flatMap((rule) => rule.headers.map((h) => [h.key, h.value] as const)),
);

describe('배포가 보내는 헤더', () => {
  it('모든 경로에 붙는다', () => {
    expect(config.headers?.[0]?.source).toBe('/(.*)');
  });

  it.each([
    ['X-Content-Type-Options', 'nosniff'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['X-Frame-Options', 'DENY'],
  ])('%s를 보낸다', (key, value) => {
    expect(sent.get(key)).toBe(value);
  });

  it('남의 페이지 안에 끼워 넣지 못하게 한다', () => {
    // 관리자 화면이 투명하게 겹쳐지면 누르는 곳과 눌리는 곳이 달라집니다.
    expect(sent.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('현재 위치는 계속 쓸 수 있어야 한다', () => {
    /*
     * 「내 위치」 버튼이 이걸로 죽습니다. 끄면 조용히 죽어서, 원인을 찾는
     * 데 한참 걸립니다.
     */
    expect(sent.get('Permissions-Policy')).toContain('geolocation=(self)');
  });

  it('안 쓰는 기능은 닫아둔다', () => {
    const policy = sent.get('Permissions-Policy') ?? '';

    for (const feature of ['camera', 'microphone', 'payment', 'usb']) {
      expect(policy).toContain(`${feature}=()`);
    }
  });

  it('https를 기억시킨다', () => {
    expect(sent.get('Strict-Transport-Security')).toContain('max-age=');
  });
});
