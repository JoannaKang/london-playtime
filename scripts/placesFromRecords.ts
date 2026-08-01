import { attributesForCategory } from '../src/shared/attributesForCategory';
import type { AttributeValue } from '../src/shared/attributeValue';
import { CURRENT_PLACE_SCHEMA_VERSION, type Place } from '../src/shared/place';
import type { AttributeDefinition, Category } from '../src/shared/taxonomy';
import { validateAttributes } from '../src/shared/validateAttributes';
import { parseAttributeCell } from './attributeCell';
import type { CsvRecord } from './csv';

/** 좌표 부호를 빠뜨리는 실수가 흔해서 런던 밖이면 오류로 봅니다. */
const LONDON_BOUNDS = { minLat: 51.28, maxLat: 51.7, minLng: -0.52, maxLng: 0.34 };

export interface ImportIssue {
  line: number;
  message: string;
}

export interface ImportResult {
  places: Place[];
  issues: ImportIssue[];
}

/**
 * 시트의 각 줄을 장소로 바꿉니다.
 *
 * 문제가 있는 줄은 건너뛰되 나머지는 그대로 가져옵니다. 한 줄 틀렸다고
 * 전체를 막으면, 장소 스무 곳을 넣다가 오타 하나에 처음부터 다시 하게 됩니다.
 */
export function placesFromRecords(
  records: CsvRecord[],
  categories: Category[],
  attributes: AttributeDefinition[],
  now: string,
): ImportResult {
  const places: Place[] = [];
  const issues: ImportIssue[] = [];
  const usedIds = new Set<string>();

  for (const { line, values } of records) {
    const fail = (message: string) => issues.push({ line, message });

    const name = values.name ?? '';
    const address = values.address ?? '';
    const summary = values.summary ?? '';
    if (!name) fail('이름(name)이 비어 있습니다.');
    if (!address) fail('주소(address)가 비어 있습니다.');
    if (!summary) fail('추천 이유(summary)가 비어 있습니다.');

    const category = findCategory(values.category ?? '', categories);
    if (!category) fail(`카테고리를 알 수 없습니다: "${values.category ?? ''}"`);

    const location = parseLocation(values.lat ?? '', values.lng ?? '');
    if (!location) fail(`좌표가 런던 범위를 벗어나거나 숫자가 아닙니다: ${values.lat}, ${values.lng}`);

    if (!name || !address || !summary || !category || !location) continue;

    const id = uniqueId(values.id || slugify(name) || `place-${line}`, usedIds);
    if (!id) {
      fail(`id가 다른 줄과 겹칩니다: "${values.id || slugify(name)}"`);
      continue;
    }

    const parsed = readAttributes(values, attributes, category.slug, fail);
    const checked = validateAttributes(parsed, attributes, category.slug);
    for (const error of checked.errors) fail(error);

    places.push({
      id,
      schemaVersion: CURRENT_PLACE_SCHEMA_VERSION,
      name,
      address,
      location,
      categorySlug: category.slug,
      summary,
      attributes: checked.values,
      tags: splitList(values.tags ?? ''),
      photos: values.photoUrl ? [{ url: values.photoUrl, alt: values.photoAlt || name }] : [],
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
  }

  return { places, issues };
}

function readAttributes(
  values: Record<string, string>,
  attributes: AttributeDefinition[],
  categorySlug: string,
  fail: (message: string) => void,
): Record<string, AttributeValue> {
  const parsed: Record<string, AttributeValue> = {};

  for (const definition of attributesForCategory(attributes, categorySlug)) {
    const cell = parseAttributeCell(values[definition.key] ?? '', definition);

    if (cell.kind === 'invalid') {
      fail(`${definition.label}: "${values[definition.key]}" — ${cell.expected} 중에서 써주세요.`);
      continue;
    }
    if (cell.kind === 'value') parsed[definition.key] = cell.value;
  }

  return parsed;
}

/** 카테고리는 코드값(cafe)과 한국어 이름(카페) 모두로 쓸 수 있습니다. */
function findCategory(text: string, categories: Category[]): Category | undefined {
  const lowered = text.trim().toLowerCase();
  return categories.find(
    (category) => category.slug.toLowerCase() === lowered || category.label === text.trim(),
  );
}

function parseLocation(latText: string, lngText: string) {
  const lat = Number(latText);
  const lng = Number(lngText);
  if (latText === '' || lngText === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const inside =
    lat >= LONDON_BOUNDS.minLat &&
    lat <= LONDON_BOUNDS.maxLat &&
    lng >= LONDON_BOUNDS.minLng &&
    lng <= LONDON_BOUNDS.maxLng;

  return inside ? { lat, lng } : null;
}

function uniqueId(candidate: string, used: Set<string>): string | null {
  if (used.has(candidate)) return null;
  used.add(candidate);
  return candidate;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function splitList(text: string): string[] {
  return text
    .split(/[|,]/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}
