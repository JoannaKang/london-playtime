import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { INITIAL_ATTRIBUTES, INITIAL_CATEGORIES } from '../src/shared/taxonomy';
import { parseCsv, toRecords } from './csv';
import { parseGeneratedPlaces, renderGeneratedPlaces } from './generatedPlacesFile';
import { mergeTimestamps } from './mergeTimestamps';
import { placesFromRecords } from './placesFromRecords';

/**
 * data/places.csv를 읽어 화면이 쓰는 데이터로 바꿉니다.
 *
 * 결과를 JSON이 아니라 TypeScript로 내보냅니다. 그래야 스키마가 바뀌었을 때
 * 옛 데이터가 맞지 않는다는 걸 타입 검사에서 바로 잡아냅니다.
 */

const CSV_PATH = 'data/places.csv';
const OUTPUT_PATH = 'src/data/places.generated.ts';

const now = new Date().toISOString();

if (!existsSync(CSV_PATH)) {
  console.error(`${CSV_PATH} 파일이 없습니다. npm run template:places로 빈 시트를 만들 수 있습니다.`);
  process.exit(1);
}

const records = toRecords(parseCsv(readFileSync(CSV_PATH, 'utf8')));
const { places, issues } = placesFromRecords(records, INITIAL_CATEGORIES, INITIAL_ATTRIBUTES, now);

const previous = existsSync(OUTPUT_PATH) ? parseGeneratedPlaces(readFileSync(OUTPUT_PATH, 'utf8')) : [];
const merged = mergeTimestamps(places, previous, now);

writeFileSync(OUTPUT_PATH, renderGeneratedPlaces(merged));

console.log(`${CSV_PATH}에서 ${records.length}줄을 읽었습니다.`);

if (issues.length > 0) {
  console.log(`\n고쳐야 할 곳 ${issues.length}개:`);
  for (const issue of issues) {
    console.log(`  ${issue.line}번째 줄: ${issue.message}`);
  }
  console.log('\n문제가 있는 줄은 건너뛰었습니다. 시트를 고치고 다시 실행하세요.');
}

console.log(`\n${OUTPUT_PATH}에 ${merged.length}곳을 저장했습니다.`);
process.exit(issues.length > 0 ? 1 : 0);
