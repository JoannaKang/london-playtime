import { shareText, sharePlace, type ShareTarget } from './sharePlace';

const URL_ = 'https://londonnadeuri.com/place/scenery';

const abort = () => {
  const error = new Error('사용자가 닫았습니다');
  error.name = 'AbortError';
  return error;
};

describe('공유 시트가 있을 때', () => {
  it('주소를 글 안에 넣어 넘긴다', async () => {
    /*
     * url 칸을 따로 쓰면 카카오톡이 그 칸을 버립니다. 이름만 덩그러니 간
     * 말풍선을 실제로 확인했습니다 -- 받는 사람이 열 곳이 아예 없었습니다.
     */
    const share = vi.fn(async (data: { url?: string }) => void data);
    const target: ShareTarget = { share };

    expect(await sharePlace('Scenery Cafe', URL_, target)).toBe('shared');
    expect(share).toHaveBeenCalledWith({
      title: 'Scenery Cafe',
      text: shareText('Scenery Cafe', URL_),
    });
    // 두 칸을 다 읽는 앱에서 주소가 두 번 나오지 않게 합니다.
    expect(share.mock.calls[0]?.[0]).not.toHaveProperty('url');
  });

  it('사용자가 그만두면 아무것도 안 한 것으로 돌려준다', async () => {
    /*
     * 여기서 복사로 내려가면, 공유를 그만둔 사람의 클립보드가 조용히
     * 덮어써집니다. 「복사했어요」를 띄우면 안 한 일을 했다는 거짓말이고요.
     */
    const writeText = vi.fn(async () => {});
    const target: ShareTarget = {
      share: vi.fn(async () => {
        throw abort();
      }),
      clipboard: { writeText },
    };

    expect(await sharePlace('Scenery Cafe', URL_, target)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('취소가 아닌 이유로 실패하면 복사로 내려간다', async () => {
    // 권한 정책 같은 경우입니다. 사용자가 그만둔 것이 아니라 우리가 막힌 것입니다.
    const writeText = vi.fn(async () => {});
    const target: ShareTarget = {
      share: vi.fn(async () => {
        throw new Error('NotAllowedError');
      }),
      clipboard: { writeText },
    };

    expect(await sharePlace('Scenery Cafe', URL_, target)).toBe('copied');
    expect(writeText).toHaveBeenCalled();
  });
});

describe('공유 시트가 없을 때', () => {
  it('이름과 주소를 함께 복사한다', async () => {
    // 붙여넣은 한 줄이 스스로를 설명해야 합니다. 주소만 복사하면 uuid뿐입니다.
    const writeText = vi.fn(async () => {});

    expect(await sharePlace('Scenery Cafe', URL_, { clipboard: { writeText } })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(shareText('Scenery Cafe', URL_));
  });

  it('복사도 못 하면 실패로 돌려준다', async () => {
    /*
     * 웹뷰 권한이나 오래된 사파리에서 막힙니다. 여기서 조용히 끝내면
     * 「눌러도 반응 없는 버튼」이 되고, 한 번 그렇게 기억되면 그 화면은
     * 통째로 고장 난 것이 됩니다.
     */
    const target: ShareTarget = {
      clipboard: {
        writeText: async () => {
          throw new Error('막힘');
        },
      },
    };

    expect(await sharePlace('Scenery Cafe', URL_, target)).toBe('failed');
  });

  it('클립보드 자체가 없어도 실패로 돌려준다', async () => {
    expect(await sharePlace('Scenery Cafe', URL_, {})).toBe('failed');
  });
});

describe('보내는 글', () => {
  it('이름 · 무엇인지 · 주소 세 줄이다', () => {
    expect(shareText('Scenery Cafe', URL_)).toBe(
      ['📍Scenery Cafe', '아이 데리고 가기 어떤 곳인지 미리 보고 가세요 👀', URL_].join('\n'),
    );
  });

  it('지킬 수 있는 것만 말한다', () => {
    // 「모든 정보」라고 썼다가 물렀습니다. 담긴 것은 그 장소 하나에 대한
    // 추천 이유와 시설 몇 칸과 방문 후기입니다.
    expect(shareText('Scenery Cafe', URL_)).not.toContain('모든');
  });

  it('장소 이름은 영문 원본 그대로 둔다', () => {
    // 구글맵 검색과 길찾기가 이 이름으로 걸립니다. 옮겨 적으면 안 맞습니다.
    expect(shareText('The Wolseley Piccadilly', URL_)).toContain('The Wolseley Piccadilly');
  });
});
