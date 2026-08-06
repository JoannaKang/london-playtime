import { render, screen } from '@testing-library/react';
import type { PlaceLink } from '../shared/placeLink';
import { PlaceLinkCard } from './PlaceLinkCard';

const reel: PlaceLink = { url: 'https://www.instagram.com/reel/Abc/', kind: 'video' };
const page: PlaceLink = { url: 'https://www.hackney.gov.uk/libraries', kind: 'page' };

describe('PlaceLinkCard', () => {
  it('누르면 그 주소로 간다', () => {
    render(<PlaceLinkCard link={reel} />);

    expect(screen.getByRole('link')).toHaveAttribute('href', reel.url);
  });

  it('새 탭에서 연다', () => {
    render(<PlaceLinkCard link={reel} />);

    // 같은 탭에서 나가면 돌아왔을 때 지도가 처음부터 다시 뜨고 시트도 닫힙니다.
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('target', '_blank');
    // 어느 장소를 보다 눌렀는지가 남의 서버에 남을 이유가 없습니다.
    expect(link.getAttribute('rel')).toContain('noreferrer');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('썸네일이 있으면 그린다', () => {
    render(<PlaceLinkCard link={reel} thumbUrl="https://x/thumb.jpg" />);

    expect(screen.getByRole('presentation')).toHaveAttribute('src', 'https://x/thumb.jpg');
  });

  it('썸네일이 없으면 그림 자리를 만들지 않는다', () => {
    render(<PlaceLinkCard link={reel} thumbUrl={null} />);

    // 빈 회색 네모가 서 있으면 그림을 못 불러온 것으로 읽힙니다.
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
  });

  it('영상이면 재생 표시를 얹는다', () => {
    render(<PlaceLinkCard link={reel} thumbUrl="https://x/thumb.jpg" />);

    // 이게 없으면 그냥 사진으로 읽힙니다.
    expect(screen.getByText('영상으로 보기')).toBeInTheDocument();
  });

  it('페이지면 영상처럼 말하지 않는다', () => {
    render(<PlaceLinkCard link={page} thumbUrl="https://x/thumb.jpg" />);

    // 눌렀는데 영상이 없으면 고장 난 것으로 보입니다.
    expect(screen.getByText('자세히 보기')).toBeInTheDocument();
    expect(screen.queryByText('영상으로 보기')).not.toBeInTheDocument();
  });

  it('제목이 있으면 제목을 보여준다', () => {
    render(<PlaceLinkCard link={{ ...reel, title: '배터시 베이비 클래스' }} />);

    expect(screen.getByText('배터시 베이비 클래스')).toBeInTheDocument();
  });

  it('제목이 없으면 어디로 가는지라도 알려준다', () => {
    render(<PlaceLinkCard link={page} />);

    // 주소 전체는 길고 읽히지도 않습니다. www도 뗍니다.
    expect(screen.getByText('hackney.gov.uk')).toBeInTheDocument();
  });

  it('썸네일 대체 문구를 비운다', () => {
    render(<PlaceLinkCard link={{ ...reel, title: '배터시 베이비 클래스' }} thumbUrl="https://x/t.jpg" />);

    // 바로 아래 제목이 같은 말을 합니다. 채우면 두 번 읽힙니다.
    expect(screen.getByRole('presentation')).toHaveAttribute('alt', '');
  });
});
