import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy';
import { buildColumnGuide, buildHeader } from './csvTemplate';

/**
 * 빈 시트와 작성 안내를 만듭니다.
 *
 * 이미 채워둔 시트를 덮어쓰지 않습니다. 손으로 넣은 장소 정보를
 * 명령어 한 번으로 날려버리는 일이 있어서는 안 됩니다.
 */

const CSV_PATH = 'data/places.csv';
const GUIDE_PATH = 'data/COLUMNS.md';

mkdirSync('data', { recursive: true });

if (existsSync(CSV_PATH)) {
  console.log(`${CSV_PATH}는 이미 있어서 그대로 두었습니다.`);
} else {
  writeFileSync(CSV_PATH, `${buildHeader(INITIAL_ATTRIBUTES).join(',')}\n`);
  console.log(`${CSV_PATH}에 빈 시트를 만들었습니다.`);
}

// 안내서는 정의에서 다시 만들어야 하므로 항상 새로 씁니다.
writeFileSync(GUIDE_PATH, buildColumnGuide(INITIAL_CATEGORIES, INITIAL_ATTRIBUTES));
console.log(`${GUIDE_PATH}에 작성 안내를 새로 썼습니다.`);
