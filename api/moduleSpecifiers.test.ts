import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 서버가 불러오는 모듈은 상대 경로에 .js 확장자를 붙여야 합니다.
 *
 * package.json에 "type": "module"이 있어서, 배포에서 이 파일들은 번들되지
 * 않고 각각 .js로 컴파일만 됩니다. 그러면 Node의 ESM 해석기가 그대로
 * 동작하는데, 그 해석기는 확장자를 반드시 요구합니다. 확장자가 없으면
 * "Cannot find module /var/task/api/_supabase"로 죽습니다.
 *
 * 이 규칙이 무서운 이유는 어긴 사실이 여기서는 드러나지 않는다는 것입니다.
 * Vite와 Vitest는 확장자 없는 경로를 알아서 찾아주기 때문에 로컬에서는
 * 전부 통과하고, 배포에서만 함수가 통째로 죽습니다. 실제로 그렇게 한나절을
 * 썼습니다. 그래서 규칙을 글이 아니라 테스트로 둡니다.
 *
 * 타입만 가져오는 import는 컴파일하면 사라지므로 대상이 아닙니다.
 */

/** 서버 함수가 불러갈 수 있는 곳. src/shared는 화면과 서버가 함께 씁니다. */
const WATCHED = ['api', join('src', 'shared')];

/** import 또는 export 문의 경로 부분. `import type`은 미리 걸러냅니다. */
const SPECIFIER = /^\s*(?:import|export)\s+(?!type\s)[^'"]*from\s+['"]([^'"]+)['"]/gm;
const DYNAMIC = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;

/**
 * 하위 폴더까지 훑습니다.
 *
 * 처음에는 한 겹만 봤습니다. 그러면 api/admin/ 같은 폴더를 만드는 순간
 * 이 가드가 조용히 눈을 감고, 배포에서만 죽는 그 실수가 그대로 재발합니다.
 */
function collect(dir: string): { path: string; text: string }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return collect(path);
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) return [];
    return [{ path, text: readFileSync(path, 'utf8') }];
  });
}

const sources = WATCHED.flatMap(collect);

/** 확장자 없이 상대 경로를 가리키는 곳을 모읍니다. */
function offenders(): string[] {
  return sources.flatMap(({ path, text }) =>
    [...text.matchAll(SPECIFIER), ...text.matchAll(DYNAMIC)]
      .map((match) => match[1])
      .filter((specifier) => specifier.startsWith('.') && !specifier.endsWith('.js'))
      .map((specifier) => `${path}: ${specifier}`),
  );
}

describe('서버가 불러오는 모듈 경로', () => {
  it('훑을 파일을 실제로 찾았다', () => {
    // 폴더 이름이 바뀌면 이 테스트가 아무것도 안 보면서 통과합니다.
    expect(sources.length).toBeGreaterThan(5);
  });

  it('상대 경로에 .js 확장자가 붙어 있다', () => {
    // 어기면 배포에서만 함수가 통째로 죽습니다. 로컬에서는 아무 일도
    // 일어나지 않아서, 이 테스트가 없으면 다시 한나절을 씁니다.
    expect(offenders()).toEqual([]);
  });
});
