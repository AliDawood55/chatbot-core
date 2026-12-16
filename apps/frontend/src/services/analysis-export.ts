import type { Language } from '../i18n';
import type { DatasetTurn } from './datasets';

type Result = DatasetTurn['answer']['results'][number];
type Cell = string | number | undefined;

const technicalFields = ['operation', 'value', 'secondValue', 'group', 'period', 'start', 'end',
  'dateColumn', 'filterColumn', 'filterValue', 'open', 'high', 'low', 'close'] as const;

function csvCell(cell: Cell) {
  let text = String(cell ?? '');
  if (typeof cell === 'string') {
    const normalized = text.normalize('NFKC').replace(/^[\s\p{Cc}\p{Cf}]+/u, '');
    if (/^[=+@-]/.test(normalized) || /^[\t\r\n]/.test(text)) text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}

export function analysisCsv(turn: DatasetTurn) {
  const rows: Cell[][] = [[
    'question', 'created_at', 'file', 'sheet', 'operation', 'value_column', 'second_value_column',
    'group_column', 'group_period', 'start_inclusive', 'end_exclusive', 'date_column', 'filter_column',
    'filter_value', 'open_column', 'high_column', 'low_column', 'close_column',
    'matched_rows', 'excluded_rows', 'total_groups', 'result_type', 'label', 'value', 'sample_size',
  ]];
  for (const { name, plan, data } of turn.answer.results) {
    const context: Cell[] = [
      turn.question, turn.createdAt, name, plan.sheet, ...technicalFields.map(field => plan[field]),
      data.matched, data.missing, data.groupCount,
    ];
    for (const entry of data.values) rows.push([...context, 'group', entry.label, entry.value, entry.n]);
    for (const [statistic, value] of Object.entries(data.statistics)) rows.push([...context, 'statistic', statistic, value, undefined]);
    if (!data.values.length && !Object.keys(data.statistics).length) {
      rows.push([...context, 'no_result', undefined, undefined, undefined]);
    }
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function methodology({ plan, data }: Result, language: Language) {
  const ar = language === 'ar';
  const notes = [];
  if (data.groupCount !== undefined && data.groupCount > data.values.length) {
    notes.push(ar ? 'النتيجة تعرض أول ١٠٠ مجموعة.' : 'The result contains the first 100 groups.');
  }
  if (data.statistics.meanCiLow !== undefined) {
    notes.push(ar ? 'فترة ثقة Bootstrap بمستوى ٩٥٪ للمتوسط، بافتراض استقلال المشاهدات.'
      : '95% bootstrap confidence interval for the mean, assuming independent observations.');
  }
  if (plan.operation === 'correlation') {
    notes.push(ar ? 'ارتباط بيرسون يقيس العلاقة الخطية. تفسير السببية يحتاج تصميمًا بحثيًا مناسبًا.'
      : 'Pearson correlation measures linear association. Causal interpretation requires a suitable study design.');
  }
  if (plan.operation === 'compare') {
    notes.push(ar ? 'فرق المتوسط هو المجموعة الأولى ناقص الثانية. اختبار التبديل يفترض استقلال المشاهدات وقابلية تبادل المجموعتين تحت فرضية العدم. فترات Bootstrap المعروضة بمستوى ٩٥٪.'
      : 'The mean difference is the first group minus the second. The permutation test assumes independent observations and exchangeability under the null. Any bootstrap interval uses 95% confidence.');
  }
  if (plan.operation === 'anova') {
    notes.push(ar ? 'قيمة p تقديرية باختبار تبديل ٩٩٩ مرة، بافتراض استقلال المشاهدات وقابلية تبادل المجموعات تحت فرضية العدم. النتيجة الكلية ما بتحدّد أي مجموعتين تختلفان.'
      : 'The approximate p-value uses 999 permutations and assumes independent, exchangeable observations under the null. The overall test does not identify which pairs differ.');
  }
  if (plan.operation === 'regression') {
    notes.push(ar ? 'هذا وصف لملاءمة نموذج خطي على العينة الحالية. راجع شكل التشتت والبواقي قبل تعميم النتيجة.'
      : 'This describes a linear fit to the current sample. Inspect the scatter and residuals before generalizing.');
  }
  if (plan.operation === 'candles' && (data.statistics.candlesDisplayed ?? 0) < (data.statistics.n ?? 0)) {
    notes.push(ar ? 'الرسم يعرض آخر ١٢٠ شمعة. المؤشرات تشمل كل الصفوف الصالحة.'
      : 'The chart shows the latest 120 candles. Statistics use all valid rows.');
  }
  return notes;
}

function markdownText(value: Cell) {
  if (typeof value === 'number') return String(value);
  return String(value ?? '').replace(/\r\n?|\n/g, ' ').replace(/[&<>]/g, char =>
    char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;').replace(/[\\`*_{}\[\]()#+\-.!|~]/g, '\\$&');
}

const reportLabels = {
  ar: {
    title: 'نتيجة تحليل البيانات', question: 'السؤال', date: 'وقت التحليل (UTC)', file: 'الملف', sheet: 'الورقة',
    options: ['العملية', 'عمود القيمة', 'عمود القيمة الثاني', 'عمود التجميع', 'وحدة التجميع', 'البداية مشمولة',
      'النهاية مستثناة', 'عمود التاريخ', 'عمود التصفية', 'قيمة التصفية', 'عمود الافتتاح', 'عمود الأعلى', 'عمود الأدنى', 'عمود الإغلاق'],
    matched: 'الصفوف المطابقة', excluded: 'الصفوف المستثناة', groups: 'عدد المجموعات',
    result: 'النتيجة', value: 'القيمة', n: 'حجم العينة', noResult: 'ما في قيم كافية للحساب ضمن التصفية.',
  },
  en: {
    title: 'Dataset analysis result', question: 'Question', date: 'Analysis time (UTC)', file: 'File', sheet: 'Sheet',
    options: ['Operation', 'Value column', 'Second value column', 'Group column', 'Grouping period', 'Start inclusive',
      'End exclusive', 'Date column', 'Filter column', 'Filter value', 'Open column', 'High column', 'Low column', 'Close column'],
    matched: 'Matching rows', excluded: 'Excluded rows', groups: 'Total groups',
    result: 'Result', value: 'Value', n: 'Sample size', noResult: 'The filters left too few values to calculate a result.',
  },
};

export function analysisMarkdown(turn: DatasetTurn, language: Language, metricLabel: (key: string) => string) {
  const labels = reportLabels[language];
  const line = (label: string, value: Cell) => `- **${label}** ${markdownText(value)}`;
  const output = [`# ${labels.title}`, '', line(labels.question, turn.question), line(labels.date, turn.createdAt)];
  for (const [index, result] of turn.answer.results.entries()) {
    const { name, plan, data } = result;
    output.push('', `## ${labels.result} ${index + 1}`, '', line(labels.file, name), line(labels.sheet, plan.sheet));
    for (const [position, field] of technicalFields.entries()) {
      const value = plan[field];
      if (value) output.push(line(labels.options[position]!, field === 'operation' ? metricLabel(value) : value));
    }
    output.push(line(labels.matched, data.matched), line(labels.excluded, data.missing));
    if (data.groupCount !== undefined) output.push(line(labels.groups, data.groupCount));
    const rows: Cell[][] = [
      ...data.values.map(entry => [entry.label === 'Total' ? labels.result : entry.label, entry.value, entry.n]),
      ...Object.entries(data.statistics).map(([name, value]) => [metricLabel(name), value, undefined]),
    ];
    if (rows.length) {
      output.push('', `| ${labels.result} | ${labels.value} | ${labels.n} |`, '| --- | ---: | ---: |',
        ...rows.map(row => '| ' + row.map(markdownText).join(' | ') + ' |'));
    } else output.push('', labels.noResult);
    const notes = methodology(result, language);
    if (notes.length) output.push('', ...notes.map(note => '- ' + note));
  }
  return output.join('\n') + '\n';
}
