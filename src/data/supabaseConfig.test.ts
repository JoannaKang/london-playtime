import { readSupabaseConfig } from './supabaseConfig';

describe('readSupabaseConfig', () => {
  it('둘 다 있어야 설정으로 본다', () => {
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'https://project.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_값',
      }),
    ).toEqual({ url: 'https://project.supabase.co', publishableKey: 'sb_publishable_값' });
  });

  it('한쪽만 있으면 없는 것으로 본다', () => {
    // 반쯤 있는 설정으로 요청을 보내면 401이 돌아오는데, 그건
    // "설정이 빠졌다"보다 알아내기 어렵습니다.
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://x.co' })).toBeNull();
    expect(readSupabaseConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: '값' })).toBeNull();
    expect(readSupabaseConfig({})).toBeNull();
  });

  it('끝의 빗금을 떼어낸다', () => {
    // 붙은 채로 경로를 이으면 //rest/v1/places가 됩니다.
    expect(readSupabaseConfig({
      VITE_SUPABASE_URL: 'https://project.supabase.co//',
      VITE_SUPABASE_PUBLISHABLE_KEY: '값',
    })?.url).toBe('https://project.supabase.co');
  });
});
