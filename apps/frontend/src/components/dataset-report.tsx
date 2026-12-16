import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { Language } from '../i18n';
import type { useDataset } from '../hooks/use-dataset';
import type { DatasetChart, DatasetResult, DatasetSheet, DatasetTurn } from '../services/datasets';
import { MarkdownContent } from './markdown-content';
import { analysisCsv, analysisMarkdown, methodology } from '../services/analysis-export';
import { GuidedAnalysisPanel } from './guided-analysis';
import type { GuidedAnalysis } from '../services/datasets';

const ar = {
  attach: 'ارفع ملف بيانات', fileTypes: 'CSV وXLSX حتى 5 MB، وMD حتى 256 KB', analyze: 'حلّل الملف', analyzing: 'جارٍ معالجة الملف…',
  remove: 'إزالة الملف', format: 'اختر ملف CSV أو XLSX أو Markdown بصيغة MD.', size: 'تجاوز الملف حد الحجم أو عدد الصفوف والأعمدة المسموح.',
  document: 'مستند Markdown', documentPreview: 'معاينة المستند', downloadDocument: 'نزّل مستند Markdown', lines: 'عدد الأسطر',
  documentTruncated: 'المعاينة تعرض بداية المستند. نزّل الملف لقراءة النص كاملًا.',
  invalid: 'تعذّرت قراءة الملف. تحقّق من صيغة الملف ومن وجود صف عناوين.', busy: 'خدمة التحليل مشغولة الآن. حاول مرة أخرى.',
  failed: 'تعذّر تحليل الملف الآن. حاول إرساله مرة أخرى.',
  modelUnavailable: 'Ollama أو النموذج المحلي مش متاح حاليًا.',
  invalidQuestion: 'تعذّر تنفيذ السؤال. حدّد الملف والعمود والفترة بشكل أوضح.',
  historyFull: 'وصلت هذه المحادثة للحد المسموح من الملفات أو الأسئلة.',
  title: 'تقرير تحليل البيانات', download: 'نزّل البيانات المنظّفة', sheet: 'ورقة العمل',
  input: 'صفوف الأصل', cleaned: 'صفوف بعد التنظيف', duplicates: 'صفوف مكررة أُزيلت', missing: 'خلايا فارغة متبقية',
  blank: 'صفوف فارغة أُزيلت', normalized: 'خلايا عُدّلت', headers: 'عناوين أُصلحت', protected: 'خلايا CSV حُفظت كنص آمن',
  metrics: 'جودة البيانات', preview: 'معاينة النسخة المنظّفة', profiles: 'ملخّص الأعمدة', noCharts: 'البيانات الحالية لا تتضمن أعمدة مناسبة للرسوم.',
  column: 'العمود', type: 'النوع', unique: 'قيم مختلفة', minimum: 'أقل قيمة', maximum: 'أعلى قيمة', average: 'المتوسط', median: 'الوسيط',
  number: 'رقمي', text: 'نص', date: 'تاريخ', empty: 'فارغ', mixed: 'أرقام ونصوص', boolean: 'منطقي', chartMissing: 'الخلايا الفارغة حسب العمود',
  distribution: 'توزيع القيم', categories: 'الفئات الأكثر تكرارًا', trend: 'متوسط القيم عبر الوقت', downloadChart: 'نزّل الرسم',
};
const en: typeof ar = {
  attach: 'Upload dataset', fileTypes: 'CSV and XLSX up to 5 MB, MD up to 256 KB', analyze: 'Analyze file', analyzing: 'Processing the file…',
  remove: 'Remove file', format: 'Choose a CSV, XLSX or Markdown (.md) file.', size: 'The file exceeds the supported size, row or column limit.',
  document: 'Markdown document', documentPreview: 'Document preview', downloadDocument: 'Download Markdown', lines: 'Lines',
  documentTruncated: 'The preview shows the start of the document. Download it to read the full text.',
  invalid: 'Could not read the file. Check its format and include a header row.', busy: 'Dataset analysis is busy. Try again shortly.',
  failed: 'The file could not be analyzed. Try sending it again.',
  modelUnavailable: 'Ollama or the local model is unavailable.',
  invalidQuestion: 'The question could not be executed. Specify the dataset, column and period more clearly.',
  historyFull: 'This conversation has reached the file or question limit.',
  title: 'Dataset analysis report', download: 'Download cleaned data', sheet: 'Worksheet',
  input: 'Original rows', cleaned: 'Cleaned rows', duplicates: 'Duplicates removed', missing: 'Remaining missing cells',
  blank: 'Blank rows removed', normalized: 'Cells cleaned', headers: 'Headers repaired', protected: 'CSV cells protected as text',
  metrics: 'Data quality', preview: 'Cleaned data preview', profiles: 'Column profiles', noCharts: 'This file has no suitable columns for charts.',
  column: 'Column', type: 'Type', unique: 'Unique values', minimum: 'Minimum', maximum: 'Maximum', average: 'Mean', median: 'Median',
  number: 'Number', text: 'Text', date: 'Date', empty: 'Empty', mixed: 'Numbers and text', boolean: 'Boolean', chartMissing: 'Missing cells by column',
  distribution: 'Value distribution', categories: 'Most frequent categories', trend: 'Average over time', downloadChart: 'Download chart',
};

export function DatasetAttachment({ dataset, language, disabled, input }: {
  dataset: ReturnType<typeof useDataset>; language: Language; disabled: boolean; input: RefObject<HTMLInputElement | null>;
}) {
  const copy = language === 'ar' ? ar : en;
  return <div className="dataset-tools">
    <button className="dataset-attach" type="button" disabled={disabled || Boolean(dataset.pending)} title={copy.fileTypes}
      aria-describedby="dataset-formats" onClick={() => input.current?.click()}>
      <i className="dataset-paperclip" aria-hidden="true" />{copy.attach}
    </button>
    <input ref={input} type="file" hidden accept=".csv,.xlsx,.md"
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

function downloadReport(text: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  download(url, filename);
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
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

function Report({ name, result, language, disabled, run }: {
  name: string; result: DatasetResult; language: Language; disabled: boolean;
  run: (plan: GuidedAnalysis, title: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const copy = language === 'ar' ? ar : en;
  const number = new Intl.NumberFormat(language, { maximumSignificantDigits: 8 });
  const sheet = result.sheets[index] ?? result.sheets[0];
  function saveDataset() {
    const mime = result.format === 'csv' ? 'text/csv;charset=utf-8' : result.format === 'md' ? 'text/markdown;charset=utf-8'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const url = blobUrl(result.cleaned, mime);
    download(url, result.format === 'md' ? name : name.replace(/\.[^.]+$/, '') + '.cleaned.' + result.format);
    window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }
  if (!sheet && result.document) return <section className="dataset-report" aria-label={copy.document}>
    <header>
      <div><h2>{copy.document}</h2><bdi>{name}</bdi></div>
      <button className="primary" type="button" onClick={saveDataset}>{copy.downloadDocument}</button>
    </header>
    <p>{copy.lines} {number.format(result.document.lines)}</p>
    <DocumentPreview document={result.document} copy={copy} />
  </section>;
  if (!sheet) return <p className="notice" role="alert">{copy.invalid}</p>;
  const facts = [
    [copy.input, sheet.originalRows], [copy.cleaned, sheet.cleanedRows], [copy.duplicates, sheet.duplicateRows],
    [copy.missing, sheet.missingCells], [copy.blank, sheet.blankRows], [copy.normalized, sheet.normalizedCells],
    [copy.headers, sheet.renamedHeaders],
  ] as const;
  return <section className="dataset-report" aria-label={copy.title}>
    <header>
      <div><h2>{copy.title}</h2><bdi>{name}</bdi></div>
      <button className="primary" type="button" onClick={saveDataset}>{result.document ? copy.downloadDocument : copy.download}</button>
    </header>
    {result.document && <DocumentPreview document={result.document} copy={copy} />}
    {result.sheets.length > 1 && <label className="dataset-sheets">{copy.sheet}
      <select value={index} onChange={(event) => setIndex(Number(event.currentTarget.value))}>
        {result.sheets.map((item, itemIndex) => <option key={item.name} value={itemIndex}>{item.name}</option>)}
      </select>
    </label>}
    <GuidedAnalysisPanel key={sheet.name} sheet={sheet} language={language} disabled={disabled} run={run} />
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
        <thead><tr>{[copy.column, copy.type, copy.missing, copy.unique, copy.minimum, copy.maximum, copy.average, copy.median,
          ...['q1', 'q3', 'iqr', 'std', 'outliers'].map(key => measureLabels[key]?.[language === 'ar' ? 0 : 1] ?? key)]
          .map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{sheet.profiles.map((item) => <tr key={item.name}>
          <th scope="row"><bdi>{item.name}</bdi></th><td>{copy[item.kind]}</td>
          {[item.missing, item.unique, item.min, item.max, item.mean, item.median, item.q1, item.q3, item.iqr, item.std, item.outliers].map((value, column) =>
            <td key={column}>{value === undefined ? '—' : number.format(value)}</td>)}
        </tr>)}</tbody>
      </table></div>
    </details>
  </section>;
}

function DocumentPreview({ document, copy }: { document: NonNullable<DatasetResult['document']>; copy: typeof ar }) {
  return <details className="document-preview" open>
    <summary>{copy.documentPreview}</summary>
    <MarkdownContent text={document.preview} />
    {document.truncated && <p>{copy.documentTruncated}</p>}
  </details>;
}

const measureLabels: Record<string, [string, string]> = {
  n: ['حجم العينة', 'Sample size'], p05: ['المئين الخامس', '5th percentile'], p95: ['المئين ٩٥', '95th percentile'],
  q1: ['الربع الأول', 'First quartile'], q3: ['الربع الثالث', 'Third quartile'], median: ['الوسيط', 'Median'],
  mean: ['المتوسط', 'Mean'], min: ['أقل قيمة', 'Minimum'], max: ['أعلى قيمة', 'Maximum'], range: ['المدى', 'Range'],
  iqr: ['المدى الربيعي', 'Interquartile range'], outliers: ['القيم المتطرفة', 'Outliers'], std: ['الانحراف المعياري', 'Sample standard deviation'],
  variance: ['التباين', 'Sample variance'], pearsonR: ['ارتباط بيرسون', 'Pearson correlation'],
  meanCiLow: ['الحد الأدنى لفترة الثقة', 'Lower confidence bound'], meanCiHigh: ['الحد الأعلى لفترة الثقة', 'Upper confidence bound'],
  sum: ['المجموع', 'Sum'], count: ['العدد', 'Count'], describe: ['وصف إحصائي', 'Descriptive statistics'], correlation: ['ارتباط', 'Correlation'],
  compare: ['مقارنة متوسط مجموعتين', 'Compare two group means'], difference: ['فرق المتوسطين', 'Difference in means'],
  permutationP: ['قيمة p باختبار التبديل', 'Permutation p-value'], hedgesG: ['حجم الأثر Hedges g', 'Hedges g effect size'],
  differenceCiLow: ['الحد الأدنى لفترة ثقة الفرق', 'Lower difference confidence bound'],
  differenceCiHigh: ['الحد الأعلى لفترة ثقة الفرق', 'Upper difference confidence bound'],
  anova: ['تحليل التباين ANOVA', 'One-way ANOVA'], anovaF: ['إحصائية F', 'F statistic'],
  anovaDfBetween: ['درجات الحرية بين المجموعات', 'Between-group degrees of freedom'],
  anovaDfWithin: ['درجات الحرية داخل المجموعات', 'Within-group degrees of freedom'], etaSquared: ['حجم الأثر η²', 'Eta squared'],
  regression: ['الانحدار الخطي', 'Linear regression'], slope: ['الميل', 'Slope'], intercept: ['المقطع', 'Intercept'],
  residualStd: ['الانحراف المعياري للبواقي', 'Residual standard deviation'], rSquared: ['معامل التحديد R²', 'R squared'],
  candles: ['الشموع اليابانية', 'Candlestick chart'], candlesDisplayed: ['عدد الشموع المعروضة', 'Candles shown'],
  highestHigh: ['أعلى قمة', 'Highest high'], lowestLow: ['أدنى قاع', 'Lowest low'],
};

function AnswerChart({ png, label, downloadLabel }: { png: string; label: string; downloadLabel: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const resource = blobUrl(png, 'image/png');
    setUrl(resource);
    return () => URL.revokeObjectURL(resource);
  }, [png]);
  return url ? <figure className="dataset-answer-figure">
    <img className="dataset-answer-chart" src={url} alt={label} />
    <figcaption><a href={url} download={`analysis-${label}.png`}>{downloadLabel}</a></figcaption>
  </figure> : null;
}

function DataTurn({ turn, language, showQuestion }: { turn: DatasetTurn; language: Language; showQuestion: boolean }) {
  const ar = language === 'ar';
  const format = new Intl.NumberFormat(language, { maximumSignificantDigits: 10 });
  const label = (key: string) => measureLabels[key]?.[ar ? 0 : 1] ?? key;
  const basename = 'analysis-' + turn.id.slice(0, 8);
  return <section className="dataset-turn">
    {showQuestion && <article className="message user"><p dir="auto">{turn.question}</p></article>}
    <article className="message assistant">
      {turn.answer.document && <p><bdi>{turn.answer.document.name}</bdi>
        {turn.answer.document.truncated && <> · {ar ? 'الرد مبني على بداية المستند.' : 'The answer uses the opening excerpt.'}</>}
      </p>}
      {turn.answer.clarification && <MarkdownContent text={turn.answer.clarification} />}
      {turn.answer.results.map((result, index) => {
        const { name, plan, data } = result;
        return <section key={index}>
        <h3><bdi>{name}</bdi> / <bdi>{plan.sheet}</bdi></h3>
        <p>{label(plan.operation ?? '')} {plan.value && <bdi>{plan.value}</bdi>}
          {plan.group && <> · <bdi>{plan.group}</bdi></>}
          {plan.secondValue && <> · <bdi>{plan.secondValue}</bdi></>}
          {plan.operation === 'candles' && <> · <bdi>{[plan.dateColumn, plan.open, plan.high, plan.low, plan.close].join(' / ')}</bdi></>}
          {plan.start && <> · <bdi>{plan.start} → {plan.end}</bdi> ({ar ? 'تاريخ النهاية مستثنى' : 'end date excluded'})</>}
          {plan.filterColumn && <> · <bdi>{plan.filterColumn} = {plan.filterValue}</bdi></>}
        </p>
        <p>{ar ? 'صفوف مطابقة' : 'Matching rows'} {format.format(data.matched)} · {ar
          ? 'صفوف مستثناة بسبب قيم ناقصة أو غير صالحة للحساب'
          : 'Rows excluded for missing or invalid values'} {format.format(data.missing)}</p>
        {data.values.length === 0 && Object.keys(data.statistics).length === 0 &&
          <p>{ar ? 'ما في قيم كافية للحساب ضمن التصفية.' : 'The filters left too few values to calculate a result.'}</p>}
        {data.chart && <AnswerChart png={data.chart.png} label={data.chart.kind}
          downloadLabel={ar ? 'نزّل رسم النتيجة' : 'Download result chart'} />}
        <dl className="dataset-facts">
          {data.values.map(({ label, value, n }, row) => <div key={row}><dt><bdi>{label === 'Total' ? ar ? 'النتيجة' : 'Result' : label}</bdi>
            {n !== undefined && <> · n = {format.format(n)}</>}</dt><dd>{format.format(value)}</dd></div>)}
          {Object.entries(data.statistics).map(([key, value]) => <div key={key}><dt>{label(key)}</dt><dd>{format.format(value)}</dd></div>)}
        </dl>
        {methodology(result, language).map(note => <p key={note}>{note}</p>)}
      </section>;
      })}
      {turn.answer.results.length > 0 && <div className="analysis-export">
        <button className="dataset-attach" type="button" onClick={() =>
          downloadReport(analysisMarkdown(turn, language, label), 'text/markdown;charset=utf-8', basename + '.md')}>
          {ar ? 'نزّل تقرير Markdown' : 'Download Markdown report'}
        </button>
        <button className="dataset-attach" type="button" onClick={() =>
          downloadReport(analysisCsv(turn), 'text/csv;charset=utf-8', basename + '.csv')}>
          {ar ? 'نزّل نتائج CSV' : 'Download CSV results'}
        </button>
      </div>}
    </article>
  </section>;
}

interface ConversationItem { id: string; createdAt: string; content: ReactNode }

export function ConversationTimeline({ dataset, language, messages }: {
  dataset: ReturnType<typeof useDataset>; language: Language; messages: ConversationItem[];
}) {
  const copy = language === 'ar' ? ar : en;
  const timeline = [
    ...messages,
    ...dataset.reports.map(report => ({ report, createdAt: report.createdAt, id: report.id })),
    ...dataset.turns.map(turn => ({ turn, createdAt: turn.createdAt, id: turn.id })),
  ].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  return <>
    {dataset.reports.length > 0 && <label className="dataset-sheets dataset-scope">
      {language === 'ar' ? 'وجّه الرسالة إلى' : 'Send message to'}
      <select value={dataset.active} disabled={Boolean(dataset.pending)} onChange={event => dataset.setActive(event.currentTarget.value)}>
        <option value="">{language === 'ar' ? 'المحادثة العامة' : 'General chat'}</option>
        {dataset.reports.map((report, index) => <option key={report.id} value={report.id}>{index + 1}. {report.name}</option>)}
      </select>
    </label>}
    {timeline.map((item, index) => {
      if ('content' in item) return <div className="conversation-item" key={item.id}>{item.content}</div>;
      if ('turn' in item) return <DataTurn key={item.id} turn={item.turn} language={language}
        showQuestion={!dataset.reports.some(report => report.id === item.turn.answer.attachment)} />;
      const latest = index === timeline.length - 1 && !dataset.outgoing;
      const question = dataset.turns.find(turn => turn.answer.attachment === item.id)?.question ??
        (dataset.outgoing?.attachment === item.id ? dataset.outgoing.question : undefined);
      const report = <Report name={item.report.name} result={item.report.result} language={language} disabled={Boolean(dataset.pending)}
        run={(plan, title) => { void dataset.analyze(item.id, plan, title, language); }} />;
      return <section className="dataset-turn" key={item.id}>
        <article className="message user"><bdi>{item.report.name}</bdi>{question && <p dir="auto">{question}</p>}</article>
        {latest
          ? report
          : <details className="dataset-report"><summary>{item.report.result.document ? copy.document : copy.title}</summary>
            {report}
          </details>}
      </section>;
    })}
    {dataset.outgoing && !dataset.outgoing.attachment && <article className="message user">
      {dataset.outgoing.name && <bdi>{dataset.outgoing.name}</bdi>}
      {dataset.outgoing.question && <p dir="auto">{dataset.outgoing.question}</p>}
    </article>}
    {dataset.pending && <p className="thread-status response-status" role="status">{dataset.pending === 'ask'
      ? (language === 'ar' ? 'جارٍ تنفيذ السؤال على البيانات…' : 'Running the data question…') : copy.analyzing}</p>}
  </>;
}

export function datasetButton(language: Language) { return (language === 'ar' ? ar : en).analyze; }
