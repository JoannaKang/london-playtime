import { sharePlace, type ShareTarget } from './sharePlace';

const URL_ = 'https://londonnadeuri.com/place/scenery';

const abort = () => {
  const error = new Error('사용자가 닫았습니다');
  error.name = 'AbortError';
  return error;
};

describe('공유 시트가 있을 때', () => {
  it('이름과 주소를 함께 넘긴다', async () => {
    /*
     * 미리보기 카드가 아직 없어서 받는 사람은 uuid 주소만 봅니다.
     * 이름이 글자로 따라가야 「여기 가봐」의 「여기」가 남습니다.
     */
    const share = vi.fn(async () => {});
    const target: ShareTarget = { share };

    expect(await sharePlace('Scenery Cafe', URL_, target)).toBe('shared');
    // title만 읽는 앱과 text만 읽는 앱이 둘 다 있습니다.
    expect(share).toHaveBeenCalledWith({
      title: 'Scenery Cafe',
      text: 'Scenery Cafe',
      url: URL_,
    });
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
    expect(writeText).toHaveBeenCalledWith(`Scenery Cafe\n${URL_}`);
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
