export interface CSVTransaction {
  date: string;
  description: string;
  amount: number;
  category: string;
  type: 'income' | 'expense';
}

export interface ValidationError {
  row: number;
  field: string;
  message: string;
}

interface ColumnMapping {
  dateColumn: number;
  descriptionColumn: number;
  amountColumn?: number;
  debitColumn?: number;
  creditColumn?: number;
  categoryColumn: number;
  isDiscoverFormat?: boolean;
}

export function parseCSV(csvText: string): { transactions: CSVTransaction[]; errors: ValidationError[] } {
  const transactions: CSVTransaction[] = [];
  const errors: ValidationError[] = [];

  const lines = csvText.trim().split('\n');

  if (lines.length < 2) {
    errors.push({ row: 0, field: 'file', message: 'CSV file is empty or has no data rows' });
    return { transactions, errors };
  }

  const parsedLines = lines.map(line => parseCSVLine(line));
  const headers = parsedLines[0].map(h => h.trim().toLowerCase());

  const mapping = detectColumnMapping(headers);

  if (!mapping) {
    errors.push({
      row: 0,
      field: 'headers',
      message: 'Could not detect required columns. Please ensure your CSV has date, description, amount (or debit/credit), and category columns.'
    });
    return { transactions, errors };
  }

  for (let i = 1; i < parsedLines.length; i++) {
    const values = parsedLines[i];
    const rowNumber = i + 1;

    if (values.every(v => !v.trim())) continue;

    const rawDate = values[mapping.dateColumn]?.trim() || '';
    const description = values[mapping.descriptionColumn]?.trim() || '';
    const category = values[mapping.categoryColumn]?.trim() || 'Uncategorized';

    let amount = 0;
    let type: 'income' | 'expense' = 'expense';

    if (mapping.debitColumn !== undefined && mapping.creditColumn !== undefined) {
      const debitStr = cleanAmount(values[mapping.debitColumn] || '');
      const creditStr = cleanAmount(values[mapping.creditColumn] || '');

      if (debitStr && parseFloat(debitStr) > 0) {
        amount = parseFloat(debitStr);
        type = 'expense';
      } else if (creditStr && parseFloat(creditStr) > 0) {
        amount = parseFloat(creditStr);
        type = 'income';
      }
    } else if (mapping.amountColumn !== undefined) {
      const rawAmountStr = values[mapping.amountColumn] || '';
      const descriptionLower = description.toLowerCase();
      const isZelleTo = descriptionLower.includes('zel to') || descriptionLower.includes('zelle to');
      const isZelleFrom = descriptionLower.includes('zel from') || descriptionLower.includes('zelle from');

      const amountStr = cleanAmount(rawAmountStr);
      const parsedAmount = parseFloat(amountStr);

      if (!isNaN(parsedAmount)) {
        amount = Math.abs(parsedAmount);

        const hasParentheses = rawAmountStr.includes('(') && rawAmountStr.includes(')');
        const hasMinus = rawAmountStr.includes('-');
        const hasPlus = rawAmountStr.includes('+');

        if (mapping.isDiscoverFormat) {
          if (parsedAmount < 0) {
            type = 'income';
          } else {
            type = 'expense';
          }
        } else if (isZelleTo) {
          type = 'expense';
        } else if (isZelleFrom) {
          type = 'income';
        } else if (hasParentheses || hasMinus || parsedAmount < 0) {
          type = 'expense';
        } else if (hasPlus || parsedAmount > 0) {
          type = 'income';
        } else {
          type = 'expense';
        }
      }
    }

    const normalizedDate = normalizeDate(rawDate);

    if (!normalizedDate) {
      errors.push({ row: rowNumber, field: 'date', message: `Invalid or missing date: "${rawDate}"` });
      continue;
    }

    if (!description) {
      errors.push({ row: rowNumber, field: 'description', message: 'Description is required' });
      continue;
    }

    if (!amount || amount <= 0) {
      errors.push({ row: rowNumber, field: 'amount', message: 'Valid amount is required' });
      continue;
    }

    transactions.push({
      date: normalizedDate,
      description: description,
      amount: amount,
      category: category,
      type: type
    });
  }

  return { transactions, errors };
}

function parseCSVLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      values.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current);
  return values;
}

function detectColumnMapping(headers: string[]): ColumnMapping | null {
  let dateColumn = -1;
  let descriptionColumn = -1;
  let amountColumn = -1;
  let debitColumn = -1;
  let creditColumn = -1;
  let categoryColumn = -1;

  const datePatterns = ['transaction date', 'trans. date', 'date', 'posted date', 'post date'];
  const descriptionPatterns = ['description', 'transaction description', 'memo', 'payee'];
  const amountPatterns = ['amount'];
  const debitPatterns = ['debit'];
  const creditPatterns = ['credit'];
  const categoryPatterns = ['category', 'type'];

  const isDiscoverFormat = headers.some(h => h.includes('trans. date')) && headers.some(h => h.includes('post date'));

  headers.forEach((header, index) => {
    const cleanHeader = header.toLowerCase().trim();

    if (dateColumn === -1 && datePatterns.some(p => cleanHeader.includes(p))) {
      dateColumn = index;
    }
    if (descriptionColumn === -1 && descriptionPatterns.some(p => cleanHeader.includes(p))) {
      descriptionColumn = index;
    }
    if (amountColumn === -1 && amountPatterns.some(p => cleanHeader === p)) {
      amountColumn = index;
    }
    if (debitColumn === -1 && debitPatterns.some(p => cleanHeader.includes(p))) {
      debitColumn = index;
    }
    if (creditColumn === -1 && creditPatterns.some(p => cleanHeader.includes(p))) {
      creditColumn = index;
    }
    if (categoryColumn === -1 && categoryPatterns.some(p => cleanHeader.includes(p))) {
      categoryColumn = index;
    }
  });

  if (dateColumn === -1 || descriptionColumn === -1 || categoryColumn === -1) {
    return null;
  }

  if (amountColumn === -1 && (debitColumn === -1 || creditColumn === -1)) {
    return null;
  }

  return {
    dateColumn,
    descriptionColumn,
    amountColumn: amountColumn !== -1 ? amountColumn : undefined,
    debitColumn: debitColumn !== -1 ? debitColumn : undefined,
    creditColumn: creditColumn !== -1 ? creditColumn : undefined,
    categoryColumn,
    isDiscoverFormat
  };
}

function cleanAmount(amountStr: string): string {
  const cleaned = amountStr
    .replace(/[+$,\s]/g, '')
    .replace(/"/g, '')
    .trim();

  const hasParentheses = amountStr.includes('(') && amountStr.includes(')');
  if (hasParentheses) {
    return '-' + cleaned.replace(/[()]/g, '');
  }

  return cleaned;
}

function normalizeDate(dateStr: string): string | null {
  if (!dateStr) return null;

  const cleanDate = dateStr.replace(/"/g, '').trim();

  const isoMatch = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const slashMatch = cleanDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (slashMatch) {
    const month = slashMatch[1].padStart(2, '0');
    const day = slashMatch[2].padStart(2, '0');
    let year = slashMatch[3];
    if (year.length === 2) {
      year = '20' + year;
    }
    return `${year}-${month}-${day}`;
  }

  return null;
}
