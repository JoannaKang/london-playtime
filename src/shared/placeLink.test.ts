import { checkLink, linkKind, readLink, MAX_LINK } from './placeLink';

const REEL = 'https://www.instagram.com/reel/Da78aRIR9sN/';

describe('checkLink', () => {
  it('평범한 주소를 통과시킨다', () => {
    expect(checkLink(REEL)).toBeNull();
    expect(checkLink('https://hackney.gov.uk/libraries')).toBeNull();
  });

  it('http(s)가 아닌 것을 막는다', () => {
    // 시트가 그리는 a 태그에 그대로 들어가면 누르는 사람의 브라우저에서 실행됩니다.
    expect(checkLink('javascript:alert(1)')).toBe('scheme');
    expect(checkLink('data:text/html,<script>')).toBe('scheme');
  });

  it('주소 모양이 아니면 막는다', () => {
    expect(checkLink('그냥 글자')).toBe('malformed');
    expect(checkLink('www.instagram.com/reel/x')).toBe('malformed');
  });

  it('너무 길면 막는다', () => {
    expect(checkLink(`https://x.com/${'a'.repeat(MAX_LINK)}`)).toBe('long');
  });

  it('호스트 허용목록을 두지 않는다', () => {
    // 카운슬 사이트, Eventbrite, 클래스 홈페이지가 전부 정당한 링크입니다.
    // 목록을 만들면 목록에 없는 진짜 정보가 막히고, 스팸은 목록 안으로 옵니다.
    expect(checkLink('https://www.eventbrite.co.uk/e/12345')).toBeNull();
    expect(checkLink('https://minimozart.co.uk/timetable')).toBeNull();
  });
});

describe('linkKind', () => {
  it('영상이 사는 곳을 알아본다', () => {
    expect(linkKind(REEL)).toBe('video');
    expect(linkKind('https://youtu.be/abc')).toBe('video');
    expect(linkKind('https://www.tiktok.com/@a/video/1')).toBe('video');
  });

  it('나머지는 전부 페이지다', () => {
    expect(linkKind('https://hackney.gov.uk/libraries')).toBe('page');
  });

  it('비슷하게 생긴 남의 도메인을 영상으로 보지 않는다', () => {
    expect(linkKind('https://instagram.com.evil.example/x')).toBe('page');
  });
});

describe('readLink', () => {
  it('종류를 묻지 않고 호스트에서 정한다', () => {
    // 답이 뻔한 질문을 하나 더 세울 이유가 없습니다.
    expect(readLink(REEL)).toEqual({ url: REEL, kind: 'video' });
  });

  it('추적 꼬리표를 떼어낸다', () => {
    // igsh는 누가 어디서 공유했는지를 담습니다. 남기면 그 주소를 여는
    // 모든 사람에게 따라갑니다.
    const link = readLink(`${REEL}?igsh=abc123&utm_source=ig_web`);

    expect(link?.url).toBe(REEL);
  });

  it('쓸모 있는 파라미터는 남긴다', () => {
    const link = readLink('https://hackney.gov.uk/events?id=42');

    // 이걸 떼면 주소가 다른 곳을 가리킵니다.
    expect(link?.url).toBe('https://hackney.gov.uk/events?id=42');
  });

  it('꼬리표만 있던 주소에는 물음표를 남기지 않는다', () => {
    const link = readLink('https://hackney.gov.uk/events?utm_source=x');

    expect(link?.url).toBe('https://hackney.gov.uk/events');
  });

  it('앞뒤 공백을 털어낸다', () => {
    expect(readLink(`  ${REEL}  `)?.url).toBe(REEL);
  });

  it('비어 있으면 null이다', () => {
    // 링크는 선택입니다. 안 적은 것과 잘못 적은 것을 화면이 구분할 필요가
    // 없도록 둘 다 null로 내려앉힙니다 -- 검증은 checkLink가 따로 합니다.
    expect(readLink('')).toBeNull();
    expect(readLink('   ')).toBeNull();
  });

  it('통과하지 못하는 것은 저장 모양으로 만들지 않는다', () => {
    expect(readLink('javascript:alert(1)')).toBeNull();
    expect(readLink('그냥 글자')).toBeNull();
  });
});
