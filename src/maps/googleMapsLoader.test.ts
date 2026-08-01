import { createGoogleMapsLoader, GoogleMapsLoadError } from './googleMapsLoader';

const scriptCount = () => document.querySelectorAll('script#google-maps-sdk').length;

function requireScript(): HTMLScriptElement {
  const script = document.querySelector<HTMLScriptElement>('script#google-maps-sdk');
  if (!script) throw new Error('지도 스크립트가 추가되지 않았습니다.');
  return script;
}

afterEach(() => {
  for (const script of document.querySelectorAll('script')) {
    script.remove();
  }
});

describe('createGoogleMapsLoader', () => {
  it('키가 없으면 무엇을 확인해야 하는지 알려주며 실패한다', async () => {
    const load = createGoogleMapsLoader(undefined);

    await expect(load()).rejects.toBeInstanceOf(GoogleMapsLoadError);
    await expect(load()).rejects.toThrow('VITE_GOOGLE_MAPS_API_KEY');
    expect(scriptCount()).toBe(0);
  });

  it('스크립트를 붙이고 로드가 끝나면 완료된다', async () => {
    const load = createGoogleMapsLoader('test-key');

    const loading = load();
    requireScript().dispatchEvent(new Event('load'));

    await expect(loading).resolves.toBeUndefined();
  });

  it('키를 담고 비동기로 불러오도록 스크립트를 구성한다', () => {
    createGoogleMapsLoader('test-key')();

    const script = requireScript();
    expect(script.src).toContain('key=test-key');
    expect(script.async).toBe(true);
  });

  it('지도 위 지명은 영문으로 둔다', () => {
    createGoogleMapsLoader('test-key')();

    // 런던 거리 표지판과 일치해야 사용자가 길을 찾을 수 있습니다.
    expect(requireScript().src).toContain('language=en');
  });

  it('여러 번 호출해도 스크립트는 한 번만 붙인다', async () => {
    const load = createGoogleMapsLoader('test-key');

    const first = load();
    const second = load();
    requireScript().dispatchEvent(new Event('load'));
    await Promise.all([first, second]);

    expect(scriptCount()).toBe(1);
  });

  it('로드에 실패하면 안내와 함께 거부한다', async () => {
    const load = createGoogleMapsLoader('test-key');

    const loading = load();
    requireScript().dispatchEvent(new Event('error'));

    await expect(loading).rejects.toBeInstanceOf(GoogleMapsLoadError);
  });

  it('실패한 뒤 다시 시도할 수 있다', async () => {
    const load = createGoogleMapsLoader('test-key');

    const failing = load();
    requireScript().dispatchEvent(new Event('error'));
    await expect(failing).rejects.toThrow();
    expect(scriptCount()).toBe(0);

    const retrying = load();
    requireScript().dispatchEvent(new Event('load'));

    await expect(retrying).resolves.toBeUndefined();
  });
});
