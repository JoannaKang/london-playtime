import { useMemo, useState } from 'react';
import { CategoryFilterBar } from './filters/CategoryFilterBar';
import { createGoogleMapsLoader, type GoogleMapsLoader } from './maps/googleMapsLoader';
import { MapView } from './maps/MapView';
import { PlaceMarkers } from './places/PlaceMarkers';
import { usePlaces } from './places/usePlaces';
import { useTaxonomy } from './taxonomy/useTaxonomy';

// 모듈 스코프에서 한 번만 만듭니다. 렌더마다 새로 만들면 지도를 다시 불러옵니다.
const defaultLoader = createGoogleMapsLoader(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

export interface AppProps {
  /** 테스트에서 SDK 로딩을 대신하기 위한 주입 지점입니다. */
  loadScript?: GoogleMapsLoader;
}

export default function App({ loadScript = defaultLoader }: AppProps) {
  const { places } = usePlaces();
  const { categories } = useTaxonomy();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const visiblePlaces = useMemo(
    () =>
      selectedCategories.length === 0
        ? places
        : places.filter((place) => selectedCategories.includes(place.categorySlug)),
    [places, selectedCategories],
  );

  return (
    <main className="app">
      {/*
        지도가 화면을 다 써야 하므로 제목은 시각적으로 숨깁니다.
        스크린 리더와 검색엔진에는 그대로 남습니다.
      */}
      <h1 className="visually-hidden">London Playtime</h1>
      <MapView loadScript={loadScript}>
        <PlaceMarkers places={visiblePlaces} />
      </MapView>
      <CategoryFilterBar
        categories={categories}
        selected={selectedCategories}
        onChange={setSelectedCategories}
      />
    </main>
  );
}
