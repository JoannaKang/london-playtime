import { readMeta } from './_openGraph';

describe('readMeta', () => {
  it('property가 먼저 오는 형태를 읽는다', () => {
    expect(readMeta('<meta property="og:image" content="https://x/a.jpg">', 'og:image')).toBe(
      'https://x/a.jpg',
    );
  });

  it('content가 먼저 오는 형태도 읽는다', () => {
    // 어느 순서로 오는지 가정하면 그 가정 하나로 아무것도 못 읽습니다.
    expect(readMeta('<meta content="https://x/a.jpg" property="og:image">', 'og:image')).toBe(
      'https://x/a.jpg',
    );
  });

  it('name 속성도 본다', () => {
    expect(readMeta('<meta name="og:title" content="제목">', 'og:title')).toBe('제목');
  });

  it('한글이 숫자 참조로 와도 읽는다', () => {
    // 인스타는 한글을 통째로 이렇게 보냅니다.
    expect(readMeta('<meta property="og:title" content="&#xad6d;&#xbbfc;">', 'og:title')).toBe(
      '국민',
    );
  });

  it('주소 안의 &amp;를 푼다', () => {
    // 안 풀면 주소가 통째로 틀려서 그림이 안 뜹니다.
    expect(readMeta('<meta property="og:image" content="https://x/a?b=1&amp;c=2">', 'og:image')).toBe(
      'https://x/a?b=1&c=2',
    );
  });

  it('&amp;를 먼저 풀어 없던 태그를 만들지 않는다', () => {
    expect(readMeta('<meta property="og:title" content="&amp;lt;script&amp;gt;">', 'og:title')).toBe(
      '&lt;script&gt;',
    );
  });

  it('없으면 undefined다', () => {
    expect(readMeta('<html></html>', 'og:image')).toBeUndefined();
  });

  it('빈 content는 없는 것으로 본다', () => {
    // 빈 주소를 img에 넣으면 지금 페이지를 다시 부릅니다.
    expect(readMeta('<meta property="og:image" content="">', 'og:image')).toBeUndefined();
  });
});
