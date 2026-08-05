import { fitWithin, PhotoUnreadable, shrinkPhoto, type DrawTarget } from './shrinkPhoto';

/** 지정한 바이트 수만큼 나오는 가짜 캔버스. 품질을 낮추면 작아집니다. */
const fakeTarget = (bytesAtFullQuality: number) => {
  const calls: { width: number; height: number; quality: number }[] = [];

  const create = (width: number, height: number): DrawTarget => ({
    width,
    height,
    drawImage: () => {},
    toBlob: async (_type, quality) => {
      calls.push({ width, height, quality });
      return { size: Math.round(bytesAtFullQuality * quality) } as Blob;
    },
  });

  return { create, calls };
};

const bitmap = (width: number, height: number) => {
  const close = vi.fn();
  return { bitmap: { width, height, close } as unknown as ImageBitmap, close };
};

describe('fitWithin', () => {
  it('긴 변을 기준으로 줄인다', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('원본보다 키우지 않는다', () => {
    // 작은 사진을 늘리면 용량만 커지고 화질은 그대로라 손해만 봅니다.
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it('딱 맞는 크기는 그대로 둔다', () => {
    expect(fitWithin(1600, 900, 1600)).toEqual({ width: 1600, height: 900 });
  });

  it('정수만 돌려준다', () => {
    // 캔버스 크기에 소수를 넣으면 브라우저마다 다르게 반올림해서, 저장한
    // 크기와 실제 크기가 어긋납니다.
    const { width, height } = fitWithin(4001, 2999, 1600);
    expect(Number.isInteger(width)).toBe(true);
    expect(Number.isInteger(height)).toBe(true);
  });

  it('아주 가늘고 긴 사진에서도 0이 되지 않는다', () => {
    // 0짜리 캔버스는 빈 파일을 만듭니다.
    expect(fitWithin(6000, 3, 1600).height).toBeGreaterThanOrEqual(1);
  });
});

describe('shrinkPhoto', () => {
  it('줄인 크기로 그리고 그 크기를 함께 돌려준다', async () => {
    const target = fakeTarget(200_000);
    const { bitmap: source } = bitmap(4000, 3000);

    const result = await shrinkPhoto({} as Blob, {
      decode: async () => source,
      createTarget: target.create,
    });

    // 크기를 함께 돌려줘야 화면이 사진 자리를 미리 잡습니다.
    expect(result).toMatchObject({ width: 1600, height: 1200 });
    expect(target.calls[0]).toMatchObject({ width: 1600, height: 1200 });
  });

  it('JPEG으로 내보낸다', async () => {
    const types: string[] = [];
    const { bitmap: source } = bitmap(2000, 1000);

    await shrinkPhoto({} as Blob, {
      decode: async () => source,
      createTarget: (width, height) => ({
        width,
        height,
        drawImage: () => {},
        toBlob: async (type) => {
          types.push(type);
          return { size: 100 } as Blob;
        },
      }),
    });

    // 아이폰 기본은 HEIC입니다. 그대로 올리면 대부분의 브라우저에서 안 보입니다.
    expect(types).toEqual(['image/jpeg']);
  });

  it('너무 크면 품질을 낮춰 다시 내보낸다', async () => {
    // 0.8에서 1.12MB, 0.6에서 840KB — 한 번 낮추면 들어옵니다.
    const target = fakeTarget(1_400_000);
    const { bitmap: source } = bitmap(4000, 3000);

    const result = await shrinkPhoto({} as Blob, {
      decode: async () => source,
      createTarget: target.create,
    });

    // 결이 많은 사진은 같은 크기에서도 유난히 크게 나옵니다. 크기를 더 줄이지
    // 않고 품질만 낮추는 이유는 1600px이 이미 "확대해서 볼 수 있는 최소"라서입니다.
    expect(target.calls.length).toBeGreaterThan(1);
    expect(target.calls.at(-1)!.quality).toBeLessThan(target.calls[0].quality);
    expect(result.blob.size).toBeLessThanOrEqual(900_000);
    // 크기는 그대로입니다.
    expect(result).toMatchObject({ width: 1600, height: 1200 });
  });

  it('작으면 한 번만 내보낸다', async () => {
    const target = fakeTarget(150_000);
    const { bitmap: source } = bitmap(1200, 900);

    await shrinkPhoto({} as Blob, { decode: async () => source, createTarget: target.create });

    // 될 때까지 돌리는 것이 아니라 필요할 때만 돕니다.
    expect(target.calls).toHaveLength(1);
  });

  it('품질을 끝까지 낮춰도 안 되면 다른 사진을 고르라고 한다', async () => {
    const target = fakeTarget(100_000_000);
    const { bitmap: source } = bitmap(4000, 3000);

    /*
     * 그냥 올리면 버킷이 크기 때문에 거절하는데, 그 실패는 "보내지 못했어요"로만
     * 보여서 사진이 문제인 줄 모릅니다.
     */
    await expect(
      shrinkPhoto({} as Blob, { decode: async () => source, createTarget: target.create }),
    ).rejects.toThrow('너무 커요');

    // 무한히 돌면 폰이 멈춥니다. 몇 번 해보고 그만둡니다.
    expect(target.calls.at(-1)!.quality).toBeGreaterThanOrEqual(0.4);
    expect(target.calls.length).toBeLessThan(10);
  });

  it('다 그린 뒤 원본을 놓아준다', async () => {
    const target = fakeTarget(100_000);
    const { bitmap: source, close } = bitmap(2000, 1500);

    await shrinkPhoto({} as Blob, { decode: async () => source, createTarget: target.create });

    // 폰에서 여러 장을 고르면 메모리가 금방 찹니다.
    expect(close).toHaveBeenCalled();
  });

  it('못 읽는 파일이면 무엇을 하라고 말해준다', async () => {
    await expect(
      shrinkPhoto({} as Blob, {
        decode: async () => {
          throw new Error('The source image cannot be decoded');
        },
      }),
    ).rejects.toBeInstanceOf(PhotoUnreadable);
  });

  it('빈 결과를 통과시키지 않는다', async () => {
    const { bitmap: source } = bitmap(2000, 1500);

    // 빈 파일을 올리면 목록에 그릴 수 없는 사진이 남습니다.
    await expect(
      shrinkPhoto({} as Blob, {
        decode: async () => source,
        createTarget: (width, height) => ({
          width,
          height,
          drawImage: () => {},
          toBlob: async () => null,
        }),
      }),
    ).rejects.toBeInstanceOf(PhotoUnreadable);
  });
});
