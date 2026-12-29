import Papa from 'papaparse';
import { paragraphs, titleFrom } from '../../pages/common/script-text.ts';

export const starterCSV = Papa.unparse([
  {
    title: 'Our first morning',
    script: 'Welcome to the garden, everyone.\n\nPick up a pair of gloves at the gate.',
  },
  {
    title: 'Planting time',
    script: 'Find the bed marked "Herbs".\n\nLeave a hand’s width between the seedlings.',
  },
], { escapeFormulae: true });

/** Columns stay positional. An unexpected header can never become a property name. */
export function readSheet(text: string) {
  const rows: string[][] = [];
  Papa.parse<string[]>(text, {
    skipEmptyLines: 'greedy',
    step({ data: row, errors }) {
      // Papa can't infer a delimiter for a single column.
      if (errors.some(e => e.code !== 'UndetectableDelimiter' || row.length !== 1))
        throw Error('Check the commas and quotes in the spreadsheet, then save it as CSV again.');
      // Count actual records rather than truncating the input at a physical line number.
      if (rows.length > 100) throw Error('Use a header row followed by 1 to 100 entries.');
      rows.push(row);
    },
  });
  const [head = [], ...data] = rows;
  const headers = head.map(name => name.trim());
  if (!data.length) throw Error('Use a header row followed by 1 to 100 entries.');
  if (headers.some(name => !name) || new Set(headers.map(name => name.toLowerCase())).size !== headers.length)
    throw Error('Give every column a different name in the first row.');
  const mismatch = data.findIndex(row => row.length !== headers.length);
  if (mismatch >= 0) throw Error('Check row ' + (mismatch + 2) + '. Use the same number of columns as the header.');
  const field = (label: string) => headers.findIndex(name => name.toLowerCase() === label);
  return { headers, data, script: field('script'), title: field('title') };
}

export type Sheet = ReturnType<typeof readSheet>;
export function sheetDrafts({ data, script, title }: Sheet) {
  if (script < 0 || script === title) return [];
  return data.flatMap(row => {
    const scripts = paragraphs(row[script] || '');
    if (!scripts.length) return [];
    return [{ title: row[title]?.trim() || titleFrom(scripts[0]!), scripts }];
  });
}
