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

  it('썸네일이 없어도 같은 크기를 지킨다', () => {
    const { container } = render(<PlaceLinkCard link={reel} thumbUrl={null} />);

    /*
     * 여럿이 한 줄에 설 때 크기가 다르면 짧은 카드에 빈 자리가 크게
     * 생기고 줄 전체가 어긋나 보입니다.
     *
     * 처음에는 반대로 짰습니다 -- 그림이 없으면 틀도 안 그렸습니다.
     * 카드 하나만 볼 때는 그게 맞았는데, 두 개를 나란히 세워보니
     * 아니었습니다.
     */
    expect(container.querySelector('.place-link__frame')).toBeInTheDocument();
    // 그래도 img는 두지 않습니다. 빈 주소를 넣으면 브라우저가 지금
    // 페이지를 다시 부르거나 깨진 그림을 그립니다.
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
  });

  it('맞출 상대가 없으면 틀을 그리지 않는다', () => {
    const { container } = render(<PlaceLinkCard link={page} thumbUrl={null} framed={false} />);

    /*
     * 4:5 틀은 옆 카드와 크기를 맞추려고 있는 것입니다. 아무도 그림이
     * 없으면 맞출 상대가 없는데, 그래도 그리면 아무 말도 하지 않는 자리가
     * 시트에서 가장 큰 면적을 차지합니다. 실제로 도서관 카드 하나가
     * 화면의 절반을 빈 회색으로 덮었습니다.
     */
    expect(container.querySelector('.place-link__frame')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveClass('place-link--bare');
  });

  it('틀이 없어도 영상인지 페이지인지는 알려준다', () => {
    const { container } = render(<PlaceLinkCard link={reel} thumbUrl={null} framed={false} />);

    // 없애면 눌렀을 때 무엇이 뜨는지 알 수 없습니다.
    expect(container.querySelector('.place-link__mark')).toHaveTextContent('▶');
    expect(screen.getByText('영상으로 보기')).toBeInTheDocument();
  });

  it('그림이 있으면 틀을 접으라고 해도 그린다', () => {
    const { container } = render(
      <PlaceLinkCard link={reel} thumbUrl="https://x/t.jpg" framed={false} />,
    );

    // 그림을 그릴 자리가 없으면 그림이 사라집니다. framed는 그림이 없을
    // 때만 따지는 값입니다.
    expect(container.querySelector('.place-link__frame')).toBeInTheDocument();
    expect(screen.getByRole('presentation')).toBeInTheDocument();
  });

  it('미리보기가 없다는 표시를 놓는다', () => {
    const { container } = render(<PlaceLinkCard link={reel} thumbUrl={null} />);

    // 빈 회색 네모로 두면 그림을 못 불러온 것으로 읽힙니다.
    expect(container.querySelector('.place-link__blank')).toBeInTheDocument();
  });

  it('그림이 있으면 자리표시를 겹치지 않는다', () => {
    const { container } = render(<PlaceLinkCard link={reel} thumbUrl="https://x/t.jpg" />);

    expect(container.querySelector('.place-link__blank')).not.toBeInTheDocument();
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
