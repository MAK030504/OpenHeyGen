import { line } from '../common/local.ts';
import { locale } from './locale.ts';
import { phonemes } from './pronunciation.ts';
import { newTerm, TERM_LIMIT, type Term } from './terms.ts';

export const fields = {
  term: 'Term', language: 'Language', pronunciation: 'Pronunciation',
  ipa: 'IPA', translation: 'Translation', keep: 'Do not translate',
};
export type FieldName = keyof typeof fields;
export const keys = Object.keys(fields) as FieldName[];
export type Columns = Record<FieldName, number>;
export interface Sheet { headers: string[]; rows: string[][] }
const aliases:Record<FieldName,string[]> = {
  term:['term','word','source','source term','original','name'],
  language:['language','locale','target language','language code'],
  pronunciation:['pronunciation','say','say as','sounds like','spelling'],
  ipa:['ipa','phonetic spelling'],
  translation:['translation','translate','target','translated term'],
  keep:['keep','keep original','do not translate',"don't translate"],
};

export function matchHeaders(headers:string[]):Columns {
  return Object.fromEntries(keys.map(k=>[k,headers.findIndex(h=>aliases[k].includes(h.toLowerCase()))])) as Columns;
}

/** Only this adapter handles spreadsheet data. JSON carries the full glossary, including recordings. */
export async function readSheet(file:File):Promise<Sheet> {
  let data:unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    const xlsx = await import('read-excel-file/browser');
    data = await xlsx.readSheet(file).catch(()=>{
      throw Error('Could not read the first sheet. Save the workbook as an unlocked XLSX file or export it as CSV.');
    });
  } else if (/\.(csv|tsv)$/i.test(file.name)) {
    const {default:Papa} = await import('papaparse');
    const parsed = Papa.parse<string[]>(await file.text(),{skipEmptyLines:'greedy',preview:10002});
    const error = parsed.errors.find(e=>e.code!=='UndetectableDelimiter');
    if (error) throw Error('Check the separators and quotation marks in your spreadsheet and try again.');
    data = parsed.data;
  } else throw Error('Choose a glossary backup, CSV, TSV or XLSX file.');
  if (data.length>10001 || data.some(row=>row.length>64))
    throw Error('Use a table with up to 10,000 rows and 64 columns.');
  const [headers,...rows] = data.map(row=>Array.from(row,cell=>String(cell ?? '').trim()));
  if (!headers?.some(Boolean) || !rows.length) throw Error('Add column titles on the first row and at least one term below them.');
  return {headers,rows};
}

export function sheetTerms(sheet:Sheet, columns:Columns) {
  if (columns.term<0) throw Error('Choose the column that contains the term.');
  const used = keys.map(k=>columns[k]).filter(index=>index>=0);
  if (used.length!==new Set(used).size) throw Error('Choose a different column for each field.');
  const incoming:Term[] = [];
  for (const [index,row] of sheet.rows.entries()) {
    if (!row.some(Boolean)) continue;
    const at = 'Row ' + (index+2) + ' · ';
    const field = (k:FieldName,max:number=TERM_LIMIT.entry) => {
      const value = row[columns[k]] ?? '';
      if (value.length>max) throw Error(at+'Shorten '+fields[k]+' to '+max+' characters.');
      return line(value,max);
    };
    const text = field('term',TERM_LIMIT.text);
    if (!text) throw Error(at+'Enter a term.');
    const name = field('language',TERM_LIMIT.language), key = locale(name);
    if (key===undefined) throw Error(at+'Use a language name or code such as French or fr-CA.');
    const language = key ? name : '';
    const say = field('pronunciation'), ipa = field('ipa',80), translation = field('translation');
    if (ipa && !phonemes(ipa)) throw Error(at+'Check the English IPA spelling or leave it blank.');
    if (translation && !language) throw Error(at+'Add a target language for the translation.');
    const keep = field('keep').toLowerCase();
    if (keep && !['yes','no','true','false','1','0','y','n'].includes(keep)) throw Error(at+'Use Yes or No for Do not translate.');
    const term = newTerm([],text,['yes','true','1','y'].includes(keep));
    if (say || ipa) term.say.push({id:crypto.randomUUID(),language,text:say || text,...ipa && {ipa}});
    if (translation) term.translate.push({id:crypto.randomUUID(),language,text:translation});
    incoming.push(term);
  }
  if (!incoming.length) throw Error('Add at least one term below the column titles.');
  return incoming;
}

export async function spreadsheet(terms?:Term[]) {
  const {default:writeSheet} = await import('write-excel-file/browser');
  const rows = [Object.values(fields)];
  if (!terms) rows.push(['Cove','English','Kohv','/koʊv/','','No'],['Cove','French','','','Anse','No'],['Luma','','','','','Yes']);
  for (const term of terms ?? []) {
    for (const rule of term.say)
      rows.push([term.text,rule.language,rule.text,rule.ipa ?? '','','']);
    for (const rule of term.translate)
      rows.push([term.text,rule.language,'','',rule.text,term.keep?'Yes':'']);
    if (!term.translate.length && (term.keep || !term.say.length))
      rows.push([term.text,'','','','',term.keep?'Yes':'No']);
  }
  return writeSheet(rows,{columns:[30,22,36,24,36,24].map(width=>({width}))}).toBlob();
}
