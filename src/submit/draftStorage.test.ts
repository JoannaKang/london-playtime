import { emptyDraft, type PlaceDraft } from '../shared/placeDraft';
import { clearDraft, readDraft, writeDraft } from './draftStorage';

/** 진짜 sessionStorage 대신 씁니다. 테스트끼리 값이 새지 않습니다. */
const fakeStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  };
};

/** 무엇을 하든 예외를 던집니다. 사파리 시크릿 모드가 이렇게 굽니다. */
const hostileStorage = (): Storage =>
  new Proxy({} as Storage, {
    get: () => () => {
      throw new Error('저장할 수 없습니다');
    },
  });

const filled: PlaceDraft = {
  location: { lat: 51.5296, lng: -0.0553 },
  name: 'Young V&A',
  address: 'E2 9PA',
  categorySlug: 'museum',
  summary: '아이가 직접 만지고 놀 수 있어요.',
  link: '',
  attributes: { changingTable: true },
};

describe('draftStorage', () => {
  it('적은 것을 그대로 되찾는다', () => {
    const storage = fakeStorage();

    writeDraft(storage, filled);

    expect(readDraft(storage)).toEqual(filled);
  });

  it('저장한 적 없으면 빈 초안을 준다', () => {
    expect(readDraft(fakeStorage())).toEqual(emptyDraft());
  });

  it('지우면 빈 초안으로 돌아간다', () => {
    const storage = fakeStorage();
    writeDraft(storage, filled);

    clearDraft(storage);

    expect(readDraft(storage)).toEqual(emptyDraft());
  });

  it('깨진 값이 들어 있어도 폼을 띄운다', () => {
    const storage = fakeStorage();
    storage.setItem('london-playtime:draft', '{이건 JSON이 아닙니다');

    // 빈 초안으로 시작하는 것이 폼이 안 뜨는 것보다 낫습니다.
    expect(readDraft(storage)).toEqual(emptyDraft());
  });

  it('모양이 다른 값은 조각별로 걸러낸다', () => {
    const storage = fakeStorage();
    storage.setItem(
      'london-playtime:draft',
      JSON.stringify({ name: 42, summary: '좋아요', attributes: '속성이 아님' }),
    );

    const draft = readDraft(storage);
    expect(draft.name).toBe('');
    expect(draft.summary).toBe('좋아요');
    expect(draft.attributes).toEqual({});
  });

  it('반쯤 깨진 좌표는 아예 없는 것으로 본다', () => {
    const storage = fakeStorage();
    storage.setItem('london-playtime:draft', JSON.stringify({ location: { lat: 51.5 } }));

    // 반쯤 살아나면 지도에 엉뚱한 핀이 서고 사용자는 자기가 놓은 자리라고 믿습니다.
    expect(readDraft(storage).location).toBeNull();
  });

  it('숫자가 아닌 좌표도 버린다', () => {
    const storage = fakeStorage();
    storage.setItem(
      'london-playtime:draft',
      JSON.stringify({ location: { lat: null, lng: -0.1 } }),
    );

    expect(readDraft(storage).location).toBeNull();
  });

  it('저장할 수 없는 브라우저에서도 폼이 멈추지 않는다', () => {
    const storage = hostileStorage();

    // 보존은 편의 기능입니다. 여기서 폼을 멈추면 본말이 뒤집힙니다.
    expect(() => writeDraft(storage, filled)).not.toThrow();
    expect(() => clearDraft(storage)).not.toThrow();
    expect(readDraft(storage)).toEqual(emptyDraft());
  });
});
