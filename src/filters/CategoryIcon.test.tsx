import { render } from '@testing-library/react';
import { CategoryIcon } from './CategoryIcon';

/**
 * 배지 크기는 취향이 아니라 대비에서 나온 값입니다.
 *
 * 안쪽 글리프는 24 좌표계에 scale(0.54)로 앉으므로, 배지 지름의 54%가
 * 글리프의 실제 크기입니다. 20이었을 때 그 값이 10.8 CSS px이었고, 획이
 * 가는 글리프는 거기서 0.5 CSS px까지 내려가 3:1을 못 넘겼습니다.
 *
 * jsdom은 대비를 계산하지 못하므로 여기서 지키는 것은 "재서 정한 값이
 * 조용히 작아지지 않는 것"뿐입니다. 실제 대비는 브라우저로 재야 하고,
 * 그 도구는 scripts/에 있습니다.
 */
describe('CategoryIcon', () => {
  const svgOf = (ui: React.ReactElement) =>
    render(ui).container.querySelector('svg') as SVGElement;

  it('배지는 기본 24px이다', () => {
    const svg = svgOf(<CategoryIcon iconKey="cup" />);

    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('height')).toBe('24');
  });

  it('글리프는 배지의 54%로 앉는다', () => {
    const svg = svgOf(<CategoryIcon iconKey="cup" />);
    const group = svg.querySelector('.category-icon__glyph');

    /*
     * 이 비율이 줄면 배지를 키운 효과가 그대로 사라집니다. 크기와 비율은
     * 따로 움직일 수 있어서 둘 다 붙잡아 둡니다.
     */
    expect(group?.getAttribute('transform')).toContain('scale(0.54)');
  });

  it('모르는 카테고리도 그림이 있다', () => {
    const svg = svgOf(<CategoryIcon iconKey="아직-없는-키" />);

    // 지도에서 사라지는 것보다 뜻 없는 점이 낫습니다.
    expect(svg.querySelector('.category-icon__glyph path')?.getAttribute('d')).toBeTruthy();
  });
});
