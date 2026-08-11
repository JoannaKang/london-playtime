import type { Place } from '../shared/place';
import type { FilterChip } from './filterChips';

/**
 * 이 장소가 칩에 걸리는가.
 *
 * **「모름」은 걸리지 않습니다.** 값을 아무도 안 적은 곳은 「없음」과 똑같이
 * 사라집니다. 이 서비스가 어렵게 지킨 구분(`showWhenUnknown`, 시트의
 * 「아직 몰라요」)이 필터에서는 한 덩어리가 되는 것이라, **화면이 그
 * 사실을 말해야 합니다.** 지금 다녀온 부모가 「없음」을 적어주는 것이
 * 이 지도의 유일한 우위인데, 필터가 그걸 조용히 지우면 안 됩니다.
 *
 * 짐작으로 채우지도 않습니다. 모르는 곳을 「있음」쪽에 넣으면 유모차를
 * 끌고 헛걸음하게 되고, 그건 안 나온 것보다 나쁩니다.
 */
export function matchesChip(place: Place, chip: FilterChip): boolean {
  const value = place.attributes[chip.attributeKey];
  if (value === undefined) return false;

  // 여러 개 고르는 속성은 값이 배열입니다. 칩은 그중 하나를 가리킵니다.
  if (Array.isArray(value)) return value.includes(String(chip.value));

  return value === chip.value;
}

/** 켜둔 칩을 모두 만족하는 장소만. 칩이 없으면 그대로 돌려줍니다. */
export function filterByChips(places: Place[], chips: FilterChip[]): Place[] {
  if (chips.length === 0) return places;

  return places.filter((place) => chips.every((chip) => matchesChip(place, chip)));
}

/**
 * 이 칩을 켜면 몇 곳이 남는지. 칩에 적어 보여줄 숫자입니다.
 *
 * **자기 자신은 빼고 셉니다.** 이미 켜져 있는 칩의 숫자는 「지금 남은 수」가
 * 되고, 꺼져 있는 칩의 숫자는 「이걸 마저 켜면 남을 수」가 됩니다. 자기를
 * 포함해 세면 꺼진 칩이 전부 0으로 보여서 누를 수 있는 것이 없어 보입니다.
 *
 * **넘기는 목록은 카테고리까지만 걸러진 것이어야 합니다.** 지도에 지금
 * 보이는 범위로 세지 마세요 -- 지도를 밀 때마다 숫자가 바뀌면 칩 폭이
 * 흔들려서 줄이 재배치되고, 누르려던 칩이 손가락 밑에서 움직입니다.
 */
export function chipCount(places: Place[], chip: FilterChip, selected: FilterChip[]): number {
  const others = selected.filter((candidate) => candidate.id !== chip.id);

  return filterByChips(places, [...others, chip]).length;
}
