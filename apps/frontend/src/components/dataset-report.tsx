import { useEffect, useRef, useState } from 'react';
import type { Language } from '../i18n';
import type { useDataset } from '../hooks/use-dataset';
import type { DatasetChart, DatasetResult, DatasetSheet } from '../services/datasets';

const ar = {
  attach: 'ارفع ملف بيانات', fileTypes: 'CSV أو XLSX · حتى 5 MB', analyze: 'حلّل الملف', analyzing: 'جارٍ تنظيف الملف وتحليله…',
  remove: 'إزالة الملف', format: 'اختر ملف CSV أو Excel بصيغة XLSX.', size: 'تجاوز الملف حد الحجم أو عدد الصفوف والأعمدة المسموح.',
  invalid: 'تعذّرت قراءة الملف. تحقّق من صيغة الملف ومن وجود صف عناوين.', busy: 'خدمة التحليل مشغولة الآن. حاول مرة أخرى.',
  failed: 'تعذّر تحليل الملف الآن. حاول إرساله مرة أخرى.',
  title: 'تقرير تحليل البيانات', download: 'نزّل البيانات المنظّفة', sheet: 'ورقة العمل',
  input: 'صفوف الأصل', cleaned: 'صفوف بعد التنظيف', duplicates: 'صفوف مكررة أُزيلت', missing: 'خلايا فارغة متبقية',
  blank: 'صفوف فارغة أُزيلت', normalized: 'خلايا عُدّلت', headers: 'عناوين أُصلحت', protected: 'خلايا CSV حُفظت كنص آمن',
  metrics: 'جودة البيانات', preview: 'معاينة النسخة المنظّفة', profiles: 'ملخّص الأعمدة', noCharts: 'البيانات الحالية لا تتضمن أعمدة مناسبة للرسوم.',
  column: 'العمود', type: 'النوع', unique: 'قيم مختلفة', minimum: 'أقل قيمة', maximum: 'أعلى قيمة', average: 'المتوسط', median: 'الوسيط',
  number: 'رقمي', text: 'نص', date: 'تاريخ', empty: 'فارغ', mixed: 'أرقام ونصوص', boolean: 'منطقي', chartMissing: 'الخلايا الفارغة حسب العمود',
  distribution: 'توزيع القيم', categories: 'الفئات الأكثر تكرارًا', trend: 'متوسط القيم عبر الوقت', downloadChart: 'نزّل الرسم',
};
const en: typeof ar = {
  attach: 'Upload dataset', fileTypes: 'CSV or XLSX · up to 5 MB', analyze: 'Analyze file', analyzing: 'Cleaning and analyzing the file…',
  remove: 'Remove file', format: 'Choose a CSV or XLSX file.', size: 'The file exceeds the supported size, row or column limit.',
  invalid: 'Could not read the file. Check its format and include a header row.', busy: 'Dataset analysis is busy. Try again shortly.',
  failed: 'The file could not be analyzed. Try sending it again.',
  title: 'Dataset analysis report', download: 'Download cleaned data', sheet: 'Worksheet',
  input: 'Original rows', cleaned: 'Cleaned rows', duplicates: 'Duplicates removed', missing: 'Remaining missing cells',
  blank: 'Blank rows removed', normalized: 'Cells cleaned', headers: 'Headers repaired', protected: 'CSV cells protected as text',
  metrics: 'Data quality', preview: 'Cleaned data preview', profiles: 'Column profiles', noCharts: 'This file has no suitable columns for charts.',
  column: 'Column', type: 'Type', unique: 'Unique values', minimum: 'Minimum', maximum: 'Maximum', average: 'Mean', median: 'Median',
  number: 'Number', text: 'Text', date: 'Date', empty: 'Empty', mixed: 'Numbers and text', boolean: 'Boolean', chartMissing: 'Missing cells by column',
  distribution: 'Value distribution', categories: 'Most frequent categories', trend: 'Average over time', downloadChart: 'Download chart',
};

export function DatasetAttachment({ dataset, language, disabled }: {
  dataset: ReturnType<typeof useDataset>; language: Language; disabled: boolean;
}) {
  const copy = language === 'ar' ? ar : en;
  const input = useRef<HTMLInputElement>(null);
  return <div className="dataset-tools">
    <button className="dataset-attach" type="button" disabled={disabled || dataset.pending} title={copy.fileTypes}
      aria-describedby="dataset-formats" onClick={() => input.current?.click()}>
      <i className="dataset-paperclip" aria-hidden="true" />{copy.attach}
    </button>
    <input ref={input} type="file" hidden accept=".csv,.xlsx"
      aria-label={copy.attach} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) dataset.select(file);
        event.currentTarget.value = '';
      }} />
    <span className="dataset-formats" id="dataset-formats">{copy.fileTypes}</span>
    {dataset.selection && <div className="dataset-selected">
      <bdi>{dataset.selection.file.name}</bdi>
      <button type="button" aria-label={copy.remove} onClick={dataset.cancelSelection}>×</button>
    </div>}
    {dataset.notice && <p className="notice" role="alert">{copy[dataset.notice]}</p>}
  </div>;
}

function blobUrl(encoded: string, mime: string) {
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

function download(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
}

function Chart({ chart, copy, format }: { chart: DatasetChart; copy: typeof ar; format: Intl.NumberFormat }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const resource = blobUrl(chart.png, 'image/png');
    setUrl(resource);
    return () => URL.revokeObjectURL(resource);
  }, [chart.png]);

  const title = chart.kind === 'missing' ? copy.chartMissing : copy[chart.kind];
  return <figure className="dataset-chart">
    <figcaption>
      <div><strong>{title}</strong>{chart.column && <bdi>{chart.column}</bdi>}
        {chart.dateColumn && <bdi>{chart.dateColumn}</bdi>}</div>
      {url && <a href={url} download={'chart-' + chart.kind + '.png'}>{copy.downloadChart}</a>}
    </figcaption>
    {url && <img src={url} alt={title} loading="lazy" />}
    {chart.labels && <ol>{chart.labels.map(({ label, value }, index) =>
      <li key={index}><bdi>{label}</bdi><strong>{format.format(value)}</strong></li>)}</ol>}
    {chart.mean !== undefined && <p>{copy.average} <strong>{format.format(chart.mean)}</strong></p>}
  </figure>;
}

function Explanation({ sheet, language, number }: {
  sheet: DatasetSheet; language: Language; number: Intl.NumberFormat;
}) {
  const arabic = language === 'ar';
  const n = (value: number) => number.format(value);
  const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
  const missing = sheet.profiles.reduce<(typeof sheet.profiles)[number] | undefined>(
    (highest, column) => column.missing > (highest?.missing ?? 0) ? column : highest, undefined);
  const mixed = sheet.profiles.filter(column => column.kind === 'mixed').length;
  const flagged = sheet.profiles.find(column => (column.outliers ?? 0) > 0);
  const numeric = sheet.profiles.find(column => column.kind === 'number' && column.median !== undefined);
  const category = sheet.charts.find(chart => chart.kind === 'categories');
  const top = category?.labels?.[0];
  const model = sheet.model;
  return <section aria-label={arabic ? 'شرح الشات بوت' : 'Chatbot explanation'}>
    <h3>{arabic ? 'شو بتقول البيانات؟' : 'What does the data show?'}</h3>
    <p>{arabic
      ? `بقي ${n(sheet.cleanedRows)} صف من أصل ${n(sheet.originalRows)}، موزّعة على ${n(sheet.profiles.length)} عمود. أزلت ${n(sheet.blankRows)} صف فارغ و${n(sheet.duplicateRows)} صف مكرّر بالكامل.`
      : `${n(sheet.cleanedRows)} of ${n(sheet.originalRows)} rows remain across ${n(sheet.profiles.length)} columns. I removed ${n(sheet.blankRows)} blank rows and ${n(sheet.duplicateRows)} exact duplicates.`}</p>
    {missing && <p>{arabic ? 'أكثر عمود فيه خلايا فارغة هو ' : 'The most incomplete column is '}
      <bdi>{missing.name}</bdi>{arabic ? `، وفيه ${percent.format(missing.missing / sheet.cleanedRows)} خلايا فارغة. تركت القيم الناقصة كما هي.`
        : ` (${percent.format(missing.missing / sheet.cleanedRows)} missing). Missing values were left blank.`}</p>}
    {mixed > 0 && <p>{arabic ? `في ${n(mixed)} عمود يجمع أرقام ونصوص. راجع نوع القيم قبل استخدامه في الحساب.`
      : `${n(mixed)} columns contain both numbers and text. Check their values before calculating with them.`}</p>}
    {numeric && <p>{arabic ? 'الوسيط في عمود ' : 'The median in '}<bdi>{numeric.name}</bdi>
      {arabic ? ` هو ${n(numeric.median!)}، والمدى من ${n(numeric.min!)} إلى ${n(numeric.max!)}.`
        : ` is ${n(numeric.median!)}. Values range from ${n(numeric.min!)} to ${n(numeric.max!)}.`}</p>}
    {top && <p>{arabic ? 'أكثر قيمة متكرّرة في ' : 'The most frequent value in '}<bdi>{category?.column}</bdi>
      {arabic ? ' هي ' : ' is '}<bdi>{top.label}</bdi>{arabic ? `، بتكرار ${n(top.value)}.` : ` (${n(top.value)} occurrences).`}</p>}
    {flagged && <p>{arabic ? 'في عمود ' : 'In '}<bdi>{flagged.name}</bdi>
      {arabic ? `، في ${n(flagged.outliers!)} قيمة بعيدة عن النطاق المعتاد حسب الأرباع. راجعها قبل تعديلها.`
        : `, ${n(flagged.outliers!)} values fall outside the interquartile fences and are worth reviewing.`}</p>}
    {model && <details>
      <summary>{arabic ? 'تدريب الشبكة العصبية' : 'Neural network training'}</summary>
      {model.status === 'trained' ? <>
        <p>{arabic
          ? `درّبت نموذج Autoencoder خاص بهاي الورقة، وقيّمته على ${n(model.evaluatedRows)} صف ما تدرب عليها. متوسط خطأ إعادة البناء: ${n(model.reconstructionError)}، مقابل ${n(model.baselineError)} للطريقة المرجعية.`
          : `I trained an autoencoder for this sheet and evaluated it on ${n(model.evaluatedRows)} unseen rows. Mean reconstruction error was ${n(model.reconstructionError)} versus ${n(model.baselineError)} for the baseline.`}</p>
        {!model.betterThanBaseline && <p>{arabic ? 'النموذج ما تفوّق على الطريقة المرجعية، فتقرير المقارنة بدون اقتراحات صفوف.' : 'The model did not beat the baseline, so it produced no row suggestions.'}</p>}
        {model.candidateRows.length > 0 && <p>{arabic
          ? 'صفوف مقترحة للمراجعة حسب ترتيب النسخة المنظّفة، بدون احتساب العنوان: '
          : 'Review these row positions in the cleaned data, counting from the first data row: '}
          <bdi>{model.candidateRows.map(n).join(arabic ? '، ' : ', ')}</bdi>.</p>}
      </> : <p>{model.status === 'insufficient_rows'
        ? (arabic ? 'التدريب يحتاج ١٢٠ صف منظّف على الأقل.' : 'Training requires at least 120 cleaned rows.')
        : (arabic ? 'الورقة ما فيها تنوّع كافي بالخصائص لتدريب نموذج قابل للتقييم.' : 'The sheet has too few usable, varying features to evaluate a model.')}</p>}
    </details>}
  </section>;
}

function Report({ name, result, language }: { name: string; result: DatasetResult; language: Language }) {
  const [index, setIndex] = useState(0);
  const copy = language === 'ar' ? ar : en;
  const number = new Intl.NumberFormat(language, { maximumSignificantDigits: 8 });
  const sheet = result.sheets[index] ?? result.sheets[0];
  if (!sheet) return <p className="notice" role="alert">{copy.invalid}</p>;
  const facts = [
    [copy.input, sheet.originalRows], [copy.cleaned, sheet.cleanedRows], [copy.duplicates, sheet.duplicateRows],
    [copy.missing, sheet.missingCells], [copy.blank, sheet.blankRows], [copy.normalized, sheet.normalizedCells],
    [copy.headers, sheet.renamedHeaders],
  ] as const;
  function saveDataset() {
    const mime = result.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const url = blobUrl(result.cleaned, mime);
    download(url, name.replace(/\.[^.]+$/, '') + '.cleaned.' + result.format);
    window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }
  return <section className="dataset-report" aria-label={copy.title}>
    <header>
      <div><h2>{copy.title}</h2><bdi>{name}</bdi></div>
      <button className="primary" type="button" onClick={saveDataset}>{copy.download}</button>
    </header>
    {result.sheets.length > 1 && <label className="dataset-sheets">{copy.sheet}
      <select value={index} onChange={(event) => setIndex(Number(event.currentTarget.value))}>
        {result.sheets.map((item, itemIndex) => <option key={item.name} value={itemIndex}>{item.name}</option>)}
      </select>
    </label>}
    <dl className="dataset-facts" aria-label={copy.metrics}>
      {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{number.format(value)}</dd></div>)}
      {result.protectedCells > 0 && <div><dt>{copy.protected}</dt><dd>{number.format(result.protectedCells)}</dd></div>}
    </dl>
    <Explanation sheet={sheet} language={language} number={number} />
    {sheet.charts.length ? <div className="dataset-plots">
      {sheet.charts.map((chart) => <Chart key={sheet.name + chart.kind} chart={chart} copy={copy} format={number} />)}
    </div> : <p>{copy.noCharts}</p>}
    {sheet.preview.length > 0 && <details open>
      <summary>{copy.preview}</summary>
      <div className="dataset-table-wrap"><table>
        <thead><tr>{sheet.profiles.map((item, column) => <th scope="col" key={column}><bdi>{item.name}</bdi></th>)}</tr></thead>
        <tbody>{sheet.preview.map((row, rowIndex) => <tr key={rowIndex}>
          {row.map((cell, column) => <td key={column}><bdi>{cell === null ? '—' : String(cell)}</bdi></td>)}
        </tr>)}</tbody>
      </table></div>
    </details>}
    <details>
      <summary>{copy.profiles}</summary>
      <div className="dataset-table-wrap"><table>
        <thead><tr>{[copy.column, copy.type, copy.missing, copy.unique, copy.minimum, copy.maximum, copy.average, copy.median]
          .map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{sheet.profiles.map((item) => <tr key={item.name}>
          <th scope="row"><bdi>{item.name}</bdi></th><td>{copy[item.kind]}</td>
          {[item.missing, item.unique, item.min, item.max, item.mean, item.median].map((value, column) =>
            <td key={column}>{value === undefined ? '—' : number.format(value)}</td>)}
        </tr>)}</tbody>
      </table></div>
    </details>
  </section>;
}

export function DatasetOutput({ dataset, language }: { dataset: ReturnType<typeof useDataset>; language: Language }) {
  const end = useRef<HTMLDivElement>(null);
  const copy = language === 'ar' ? ar : en;
  useEffect(() => {
    if (dataset.pending || dataset.report) end.current?.scrollIntoView({ block: 'nearest' });
  }, [dataset.pending, dataset.report]);
  if (!dataset.report && !dataset.pending) return null;
  return <div className="dataset-output" ref={end}>
    {dataset.pending && <p className="thread-status response-status" role="status">{copy.analyzing}</p>}
    {dataset.report && <Report key={dataset.report.name + dataset.report.result.cleaned.slice(-32)}
      name={dataset.report.name} result={dataset.report.result} language={language} />}
  </div>;
}

export function datasetButton(language: Language) { return (language === 'ar' ? ar : en).analyze; }
