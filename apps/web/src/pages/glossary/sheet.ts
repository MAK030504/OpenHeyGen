import { line } from '../common/local.ts';
import { locale } from './locale.ts';
import { phonemes } from './pronunciation.ts';
import { MAX_GLOSSARY_BYTES, newTerm, TERM_LIMIT, type Term } from './terms.ts';

export const fields = {
  term: 'Term', language: 'Language', pronunciation: 'Pronunciation',
  ipa: 'IPA', translation: 'Translation', keep: 'Do not translate',
};
export type FieldName = keyof typeof fields;
export const keys = Object.keys(fields) as FieldName[];
export type Columns = Record<FieldName, number>;
export interface Sheet { headers: string[]; rows: string[][]; errors?: string[] }
const MAX_ROWS = 10000;
const sizeMessage = 'Use a table with up to 10,000 rows and 64 columns.';
const escapeFormulae = /^['=+@\-\t\r]/;
export class SheetErrors extends Error {
  constructor(readonly issues: string[]) {
    super(issues.join('\n'));
  }
}
const aliases:Record<FieldName,string[]> = {
  term:['term','word','source','source term','original','name'],
  language:['language','locale','target language','language code'],
  pronunciation:['pronunciation','say','say as','sounds like','spelling'],
  ipa:['ipa','phonetic spelling'],
  translation:['translation','translate','target','translated term'],
  keep:['keep','keep original','do not translate',"don't translate"],
};

export function matchHeaders(headers:string[]):Columns {
  return Object.fromEntries(keys.map(k=>[k,headers.findIndex(h=>aliases[k].includes(h.toLowerCase().replace(/[_-]+/g,' ')))])) as Columns;
}

/** Only this adapter handles spreadsheet data. JSON carries the full glossary, including recordings. */
export async function readSheet(file:File):Promise<Sheet> {
  if (file.size > MAX_GLOSSARY_BYTES) throw Error('This file is over 5 MB. Split it into smaller files first.');
  const errors:string[] = [];
  let data:unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    const [{default:readWorkbook},{unzipSync}] = await Promise.all([import('read-excel-file/browser'),import('fflate')]);
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Check the directory without inflating any files before handing the archive to the workbook reader.
    let expanded = 0;
    try {
      unzipSync(bytes, {filter:entry=>{
        expanded += entry.originalSize;
        return false;
      }});
    } catch { throw Error('Save the workbook as an unlocked XLSX file or export it as CSV.'); }
    if (expanded > 48*1024**2) throw Error('This workbook is too large when opened. Export just the glossary as CSV.');
    const sheets = await readWorkbook(bytes,{parseNumber:value=>value}).catch(()=>{
      throw Error('Could not read the workbook. Save it as an unlocked XLSX file or export it as CSV.');
    });
    if (sheets.length !== 1) throw Error('Use a workbook with one sheet. Copy the glossary into a new workbook or export that sheet as CSV.');
    data = sheets[0]!.data;
  } else if (/\.(csv|tsv)$/i.test(file.name)) {
    const {default:Papa} = await import('papaparse');
    let text:string;
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
    catch { throw Error('Save this spreadsheet as UTF-8 CSV or XLSX so all characters can be read.'); }
    const parsed = Papa.parse<string[]>(text,{
      delimiter:/\.tsv$/i.test(file.name) ? '\t' : '', delimitersToGuess:[',',';','\t'],
      preview:MAX_ROWS+3,
    });
    if (parsed.meta.truncated) throw Error(sizeMessage);
    for (const e of parsed.errors) if (e.code !== 'UndetectableDelimiter')
      errors.push('Row '+((e.row ?? 0)+1)+' · Check the separators and quotation marks.');
    data = parsed.data;
    // Retain interior blank rows to keep the numbers in the review aligned with the spreadsheet.
    while (data.length && !data.at(-1)!.some(Boolean)) data.pop();
  } else throw Error('Choose a glossary backup, CSV, TSV or XLSX file.');
  if (data.length>MAX_ROWS+1 || data.some(row=>row.length>64)) throw Error(sizeMessage);
  const [headers,...rows] = data.map(row=>Array.from(row,cell=>String(cell ?? '').trim()));
  if (!headers?.some(Boolean) || !rows.length) throw Error(errors[0] ?? 'Add column titles on the first row and at least one term below them.');
  // Undo the spreadsheet safety prefix only for CSV files in our export layout.
  if (/\.csv$/i.test(file.name) && headers.length===keys.length && keys.every((k,i)=>headers[i]===fields[k])) {
    for (const row of rows) row.forEach((cell,i)=>{
      if (cell.startsWith("'") && escapeFormulae.test(cell.slice(1))) row[i] = cell.slice(1);
    });
  }
  return {headers,rows,errors};
}

export function sheetTerms(sheet:Sheet, columns:Columns) {
  if (columns.term<0) throw Error('Choose the column that contains the term.');
  const used = keys.map(k=>columns[k]).filter(index=>index>=0);
  if (used.length!==new Set(used).size) throw Error('Choose a different column for each field.');
  const incoming:Term[] = [];
  const errors = [...sheet.errors ?? []];
  for (const [index,row] of sheet.rows.entries()) {
    if (!row.some(Boolean)) continue;
    const at = 'Row ' + (index+2) + ' · ';
    const issues:string[] = [];
    if (row.slice(sheet.headers.length).some(Boolean)) issues.push('Add titles for the extra columns or check for a missing pair of quotes.');
    const field = (k:FieldName,max:number=TERM_LIMIT.entry) => {
      const value = row[columns[k]] ?? '';
      if (value.length>max) issues.push('Shorten '+fields[k]+' to '+max+' characters.');
      return line(value,max);
    };
    const text = field('term',TERM_LIMIT.text);
    if (!text) issues.push('Enter a term.');
    const name = field('language',TERM_LIMIT.language), key = locale(name);
    if (key===undefined) issues.push('Use a language name or code such as French or fr-CA.');
    const language = key ? name : '';
    const say = field('pronunciation'), ipa = field('ipa',80), translation = field('translation');
    if (ipa && !phonemes(ipa)) issues.push('Check the English IPA spelling or leave it blank.');
    const keep = field('keep').toLowerCase();
    if (keep && !['yes','no','true','false','1','0','y','n'].includes(keep)) issues.push('Use Yes or No for Do not translate.');
    if (issues.length) {
      errors.push(at+issues.join(' '));
      continue;
    }
    // Older exports marked each paused translation with Yes. A language with Yes alone keeps the original in that language.
    const preserve = ['yes','true','1','y'].includes(keep);
    const term = newTerm([],text,preserve && (!language || !!translation));
    term.sourceRow = index+2;
    if (say || ipa) term.say.push({id:crypto.randomUUID(),language,text:say || text,...ipa && {ipa}});
    if (translation) term.translate.push({id:crypto.randomUUID(),language,text:translation});
    else if (preserve && language) term.translate.push({id:crypto.randomUUID(),language,text,keep:true});
    incoming.push(term);
  }
  if (errors.length) throw new SheetErrors(errors);
  if (!incoming.length) throw Error('Add at least one term below the column titles.');
  return incoming;
}

export async function spreadsheet(terms?:Term[], format:'xlsx'|'csv'='xlsx') {
  const rows = [Object.values(fields)];
  if (!terms) rows.push(['Cove','English','Kohv','/koʊv/','','No'],['Cove','French','','','Anse','No'],
    ['Cove','fr-CA','','','','Yes'],['Luma','','','','','Yes']);
  for (const term of terms ?? []) {
    if (term.keep || !term.translate.length && !term.say.length)
      rows.push([term.text,'','','','',term.keep?'Yes':'No']);
    for (const rule of term.say)
      rows.push([term.text,rule.language,rule.text,rule.ipa ?? '','','']);
    for (const rule of term.translate)
      rows.push([term.text,rule.language,'','',rule.keep?'':rule.text,term.keep || rule.keep?'Yes':'']);
  }
  if (format==='csv') {
    const {default:Papa} = await import('papaparse');
    return new Blob(['\uFEFF',Papa.unparse(rows,{escapeFormulae})],{type:'text/csv;charset=utf-8'});
  }
  const {default:writeSheet} = await import('write-excel-file/browser');
  return writeSheet(rows,{columns:[30,22,36,24,36,24].map(width=>({width}))}).toBlob();
}
