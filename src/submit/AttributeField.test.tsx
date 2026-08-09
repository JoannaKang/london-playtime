import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INITIAL_ATTRIBUTES, type AttributeDefinition, type AttributeType } from '../shared/taxonomy';
import type { AttributeValue } from '../shared/attributeValue';
import { AttributeField } from './AttributeField';

const find = (key: string) => {
  const definition = INITIAL_ATTRIBUTES.find((item) => item.key === key);
  if (!definition) throw new Error(`정의를 찾지 못했습니다: ${key}`);
  return definition;
};

const setup = (definition: AttributeDefinition, value?: AttributeValue) => {
  const onChange = vi.fn();
  render(<AttributeField definition={definition} value={value} onChange={onChange} />);
  return onChange;
};

describe('AttributeField', () => {
  it('예/아니오 속성에는 세 갈래 칸을 그린다', () => {
    setup(find('changingTable'));

    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('하나 고르는 속성에는 목록과 모름을 그린다', () => {
    setup(find('liftAccess'), 'lift');

    expect(screen.getByRole('radio', { name: '엘리베이터 있음' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: '모름' })).toBeInTheDocument();
  });

  it('여러 개 고르는 속성에는 칩을 그린다', () => {
    setup(find('ageBands'), ['baby']);

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByRole('button', { name: '0~12개월' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('숫자 속성에는 숫자 키패드 칸을 그린다', () => {
    setup(find('durationMinutes'), 90);

    expect(screen.getByLabelText('머무는 시간')).toHaveValue('90');
  });

  it('자유 입력 속성에는 글 칸을 그린다', () => {
    const note: AttributeDefinition = {
      ...find('durationMinutes'),
      label: '주차 안내',
      type: 'text',
      numberFormat: undefined,
    };
    setup(note, '건물 뒤편');

    expect(screen.getByLabelText('주차 안내')).toHaveValue('건물 뒤편');
  });

  it('고른 값을 그대로 위로 넘긴다', async () => {
    const onChange = setup(find('changingTable'));

    await userEvent.click(screen.getByRole('radio', { name: '없음' }));

    // 중간에서 값을 가공하면 undefined와 false의 구분이 여기서 무너집니다.
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('모르는 타입이 오면 조용히 건너뛴다', () => {
    const future = {
      ...find('changingTable'),
      type: 'rating' as AttributeType,
    };
    const { container } = render(
      <AttributeField definition={future} value={undefined} onChange={vi.fn()} />,
    );

    // 정의는 화면보다 먼저 늘어납니다. 여기서 예외로 죽으면 속성 하나 때문에
    // 제출 자체가 막힙니다.
    expect(container).toBeEmptyDOMElement();
  });

  it('정의와 어긋나는 값은 없는 것으로 본다', () => {
    // 운영 중에 타입을 바꾸면 예전 값이 장소에 남습니다.
    setup(find('changingTable'), '있음');

    expect(screen.getByRole('radio', { name: '모름' })).toHaveAttribute('aria-checked', 'true');
  });

  it('여러 개 고르는 칸에 문자열 하나가 와도 무너지지 않는다', () => {
    setup(find('ageBands'), 'baby');

    // 예전에 select였다가 multiselect로 바꾼 속성이 이 모양이 됩니다.
    expect(screen.getByRole('button', { name: '0~12개월' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});

describe('AttributeField 막고 있을 때', () => {
  const withError = (definition: AttributeDefinition, error: string) => {
    render(
      <AttributeField definition={definition} value={undefined} onChange={vi.fn()} error={error} />,
    );
  };

  it('막지 않으면 아무것도 안 그린다', () => {
    setup(find('durationMinutes'));

    expect(document.querySelector('[data-invalid]')).not.toBeInTheDocument();
    expect(screen.getByLabelText('머무는 시간')).not.toHaveAttribute('aria-invalid');
  });

  it('왜 막는지를 칸 아래 적는다', () => {
    withError(find('durationMinutes'), '5분에서 600분 사이로 적어주세요.');

    expect(screen.getByText('5분에서 600분 사이로 적어주세요.')).toBeInTheDocument();
  });

  it('칸과 그 이유를 이어준다', () => {
    withError(find('durationMinutes'), '5분에서 600분 사이로 적어주세요.');

    // 화면 낭독에서 "머무는 시간… 5분에서 600분 사이로"로 이어져야
    // 그 문장이 어느 칸을 가리키는지 알 수 있습니다.
    const input = screen.getByLabelText('머무는 시간');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/5분에서 600분 사이로/);
  });

  it('안내 문구도 함께 읽어준다', () => {
    withError(find('durationMinutes'), '5분에서 600분 사이로 적어주세요.');

    // 「대략이면 돼요」가 안 들리면, 범위를 못 맞추겠을 때 비워도 된다는
    // 사실을 알 방법이 없습니다.
    expect(screen.getByLabelText('머무는 시간')).toHaveAccessibleDescription(/대략이면 돼요/);
  });

  it('모양이 다른 칸에도 같은 표시를 붙인다', () => {
    /*
     * 붉은 테두리를 두를 요소가 칸마다 다릅니다 -- 적는 칸은 input,
     * 나머지는 버튼 묶음입니다. 각 칸이 자기 모양을 알고 그리게 두면
     * 규칙이 셋으로 갈리고, 새 타입을 만들 때 그런 규칙이 있다는 것
     * 자체를 모릅니다. 표시는 바깥에서 하나만 답니다.
     */
    for (const key of ['durationMinutes', 'changingTable', 'strollerIndoor', 'ageBands']) {
      const { unmount } = render(
        <AttributeField definition={find(key)} value={undefined} onChange={vi.fn()} error="안 돼요." />,
      );

      expect(document.querySelector('[data-invalid="true"]'), key).toBeInTheDocument();
      unmount();
    }
  });
});
