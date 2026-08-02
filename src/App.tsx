import { useMemo, useState } from 'react';
import { CategoryFilterBar } from './filters/CategoryFilterBar';
import { createGoogleMapsLoader, type GoogleMapsLoader } from './maps/googleMapsLoader';
import { MapFocus } from './maps/MapFocus';
import { MapView } from './maps/MapView';
import { PlaceMarkers } from './places/PlaceMarkers';
import { PlaceSheet } from './places/PlaceSheet';
import { usePlaces } from './places/usePlaces';
import type { Category } from './shared/taxonomy';
import { useTaxonomy } from './taxonomy/useTaxonomy';

// 모듈 스코프에서 한 번만 만듭니다. 렌더마다 새로 만들면 지도를 다시 불러옵니다.
const defaultLoader = createGoogleMapsLoader(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

export interface AppProps {
  /** 테스트에서 SDK 로딩을 대신하기 위한 주입 지점입니다. */
  loadScript?: GoogleMapsLoader;
}

export default function App({ loadScript = defaultLoader }: AppProps) {
  const { places } = usePlaces();
  const { categories, attributes } = useTaxonomy();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  // 장소 자체가 아니라 id를 들고 있습니다. 그래야 목록이 다시 오거나
  // 필터에서 빠졌을 때 열려 있던 시트가 저절로 닫힙니다.
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  // 시트를 그린 뒤에야 높이를 알 수 있어서 상태로 들고 있습니다.
  const [sheetHeight, setSheetHeight] = useState(0);

  const visiblePlaces = useMemo(
    () =>
      selectedCategories.length === 0
        ? places
        : places.filter((place) => selectedCategories.includes(place.categorySlug)),
    [places, selectedCategories],
  );

  const selectedPlace = visiblePlaces.find((place) => place.id === selectedPlaceId) ?? null;

  return (
    <main className="app">
      {/*
        지도가 화면을 다 써야 하므로 제목은 시각적으로 숨깁니다.
        스크린 리더와 검색엔진에는 그대로 남습니다.
      */}
      <h1 className="visually-hidden">London Playtime</h1>
      <MapView loadScript={loadScript}>
        <PlaceMarkers
          places={visiblePlaces}
          categories={categories}
          selectedPlaceId={selectedPlaceId}
          onSelect={(place) => setSelectedPlaceId(place.id)}
        />
        <MapFocus target={selectedPlace?.location ?? null} bottomInset={sheetHeight} />
      </MapView>

      {selectedPlace ? (
        <PlaceSheet
          place={selectedPlace}
          categoryLabel={labelOf(selectedPlace.categorySlug, categories)}
          attributes={attributes}
          onClose={() => setSelectedPlaceId(null)}
          onHeightChange={setSheetHeight}
        />
      ) : (
        <CategoryFilterBar
          categories={categories}
          selected={selectedCategories}
          onChange={setSelectedCategories}
        />
      )}
    </main>
  );
}

/** 카테고리가 운영 중 내려갔더라도 장소는 그대로 보여줍니다. */
function labelOf(slug: string, categories: Category[]): string {
  return categories.find((category) => category.slug === slug)?.label ?? slug;
}
