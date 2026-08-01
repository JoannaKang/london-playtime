import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// 테스트 간 DOM이 남아 서로 간섭하지 않도록 매번 정리합니다.
afterEach(() => {
  cleanup();
});
