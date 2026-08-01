/**
 * CSV를 읽습니다.
 *
 * split(',')으로 끝낼 수 없습니다. 주소에 쉼표가 들어가고
 * ("12 Upper St Martin's Lane, London WC2H 9FB") 추천 이유에도 들어갑니다.
 * 엑셀은 그런 값을 따옴표로 감싸므로 따옴표를 제대로 다뤄야 합니다.
 */
export function parseCsv(text: string): string[][] {
  // 엑셀이 CSV로 저장하면 파일 앞에 BOM을 붙입니다. 그대로 두면 첫 열 이름이 깨집니다.
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < input.length) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        // 따옴표 두 개는 따옴표 한 글자를 뜻합니다.
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i += 1;
    } else if (char === ',') {
      row.push(field);
      field = '';
      i += 1;
    } else if (char === '\r') {
      i += 1;
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else {
      field += char;
      i += 1;
    }
  }

  // 마지막 줄 끝에 개행이 없을 수 있습니다.
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export interface CsvRecord {
  /** 원본 파일에서의 줄 번호. 오류를 알릴 때 어디를 고쳐야 하는지 짚어줍니다. */
  line: number;
  values: Record<string, string>;
}

/** 첫 줄을 열 이름으로 삼아 각 줄을 이름-값 쌍으로 바꿉니다. */
export function toRecords(rows: string[][]): CsvRecord[] {
  const [header, ...body] = rows;
  if (!header) return [];

  const columns = header.map((name) => name.trim());

  return body
    .map((cells, index) => ({ cells, line: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ''))
    .map(({ cells, line }) => {
      const values: Record<string, string> = {};
      columns.forEach((column, columnIndex) => {
        values[column] = (cells[columnIndex] ?? '').trim();
      });
      return { line, values };
    });
}
