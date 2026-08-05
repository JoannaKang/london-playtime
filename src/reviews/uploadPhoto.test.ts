import { PhotoUnreadable } from './shrinkPhoto';
import { PhotoUploadFailed, uploadPhoto } from './uploadPhoto';

/** 줄이기를 통과시키는 가짜 캔버스. 실제 압축은 shrinkPhoto 테스트가 봅니다. */
const shrink = {
  decode: async () => ({ width: 4000, height: 3000, close: () => {} }) as unknown as ImageBitmap,
  createTarget: (width: number, height: number) => ({
    width,
    height,
    drawImage: () => {},
    toBlob: async () => ({ size: 200_000 }) as Blob,
  }),
};

const slot = { path: '2026-08/abc.jpg', url: 'https://project.supabase.co/upload?token=t' };

describe('uploadPhoto', () => {
  it('줄인 사진을 받은 자리에 올리고 경로와 크기를 돌려준다', async () => {
    const put = vi.fn(async () => ({ ok: true, status: 200 }));

    const result = await uploadPhoto({} as Blob, { requestSlot: async () => slot, put, shrink });

    // 크기를 함께 돌려줘야 화면이 사진 자리를 미리 잡습니다.
    expect(result).toMatchObject({ path: '2026-08/abc.jpg', width: 1600, height: 1200 });
    // 줄인 결과를 함께 돌려줍니다. 고른 파일을 그대로 미리보기에 쓰면
    // 아이폰의 HEIC가 크롬에서 안 그려집니다.
    expect(result.blob).toEqual({ size: 200_000 });
    expect(put).toHaveBeenCalledWith(slot.url, expect.objectContaining({ size: 200_000 }));
  });

  it('자리를 받기 전에 줄인다', async () => {
    const order: string[] = [];
    const requestSlot = vi.fn(async () => {
      order.push('slot');
      return slot;
    });

    await uploadPhoto({} as Blob, {
      requestSlot,
      put: async () => ({ ok: true, status: 200 }),
      shrink: {
        ...shrink,
        decode: async () => {
          order.push('shrink');
          return { width: 2000, height: 1500, close: () => {} } as unknown as ImageBitmap;
        },
      },
    });

    // 사진이 아닌 파일을 골랐다면 자리를 받기 전에 알게 되고, 쓰이지 않는
    // 자리가 남지 않습니다.
    expect(order).toEqual(['shrink', 'slot']);
  });

  it('못 읽는 사진이면 줄이기 쪽 문구를 그대로 올린다', async () => {
    const requestSlot = vi.fn();

    // "이 사진은 읽지 못했어요"는 사용자가 고칠 수 있는 말이라, 우리 문구로
    // 덮으면 손해입니다.
    await expect(
      uploadPhoto({} as Blob, {
        requestSlot,
        shrink: {
          decode: async () => {
            throw new Error('cannot decode');
          },
        },
      }),
    ).rejects.toBeInstanceOf(PhotoUnreadable);
    expect(requestSlot).not.toHaveBeenCalled();
  });

  it('자리를 못 받으면 준비를 못 했다고 말한다', async () => {
    const put = vi.fn();

    await expect(
      uploadPhoto({} as Blob, {
        requestSlot: async () => {
          throw new TypeError('Failed to fetch');
        },
        put,
        shrink,
      }),
    ).rejects.toThrow('준비를 못 했어요');
    expect(put).not.toHaveBeenCalled();
  });

  it('올리다 끊기면 연결을 확인하라고 말한다', async () => {
    await expect(
      uploadPhoto({} as Blob, {
        requestSlot: async () => slot,
        put: async () => {
          throw new TypeError('Failed to fetch');
        },
        shrink,
      }),
    ).rejects.toThrow('연결을 확인');
  });

  it('저장소가 거절하면 상태 번호를 남긴다', async () => {
    // 이미 줄여서 보냈는데 거절당했다면 설정이 어긋난 쪽에 가깝습니다.
    // 폰에는 개발자 콘솔이 없어서 번호가 유일한 단서입니다.
    await expect(
      uploadPhoto({} as Blob, {
        requestSlot: async () => slot,
        put: async () => ({ ok: false, status: 413 }),
        shrink,
      }),
    ).rejects.toThrow('413');
  });

  it('브라우저가 던진 영어를 그대로 보여주지 않는다', async () => {
    try {
      await uploadPhoto({} as Blob, {
        requestSlot: async () => {
          throw new TypeError('NetworkError when attempting to fetch resource.');
        },
        shrink,
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PhotoUploadFailed);
      expect((error as Error).message).not.toContain('NetworkError');
    }
  });
});
