import { useState } from 'react';
import type { Language } from '../i18n';
import type { DatasetSheet, GuidedAnalysis } from '../services/datasets';

const labels = {
  ar: {
    title: 'اختر تحليلًا', run: 'شغّل التحليل', method: 'طريقة التحليل', value: 'عمود القيم', group: 'عمود الفئات',
    x: 'المتغير المستقل (X)', y: 'المتغير التابع (Y)', second: 'المتغير الثاني', chart: 'الرسم',
    date: 'التاريخ', open: 'الافتتاح', high: 'الأعلى', low: 'الأدنى', close: 'الإغلاق',
    methods: { describe: 'الإحصاء الوصفي', count: 'تكرار الفئات', compare: 'مقارنة مجموعتين', anova: 'تحليل التباين ANOVA',
      correlation: 'الارتباط', regression: 'الانحدار الخطي', candles: 'الشموع اليابانية', sum: 'المجموع حسب الفئة' },
    plots: { box: 'الصندوق والشوارب', histogram: 'المدرّج التكراري', bar: 'أعمدة', pie: 'دائري', scatter: 'مبعثر', candles: 'شموع', none: 'بدون رسم' },
    tips: { describe: 'الوسيط والأرباع والقيم المتطرفة من عمود رقمي.',
      count: 'كم مرة تظهر كل فئة؟', compare: 'فرق المتوسط وحجم الأثر لمجموعتين مستقلتين.',
      anova: 'اختبر اختلاف المتوسط بين ثلاث مجموعات مستقلة أو أكثر.',
      correlation: 'قِس قوة العلاقة الخطية بين عمودين.', regression: 'ارسم خط الانحدار واحسب الميل وR².',
      candles: 'شمعة لكل تاريخ باستخدام الافتتاح والأعلى والأدنى والإغلاق.', sum: 'اجمع القيم داخل كل فئة.' },
  },
  en: {
    title: 'Choose an analysis', run: 'Run analysis', method: 'Analysis method', value: 'Value column', group: 'Category column',
    x: 'Predictor (X)', y: 'Outcome (Y)', second: 'Second variable', chart: 'Chart',
    date: 'Date', open: 'Open', high: 'High', low: 'Low', close: 'Close',
    methods: { describe: 'Descriptive statistics', count: 'Category frequencies', compare: 'Compare two groups',
      anova: 'One-way ANOVA', correlation: 'Correlation', regression: 'Linear regression', candles: 'Candlestick chart', sum: 'Sum by category' },
    plots: { box: 'Box and whisker', histogram: 'Histogram', bar: 'Bar', pie: 'Pie', scatter: 'Scatter', candles: 'Candlestick', none: 'No chart' },
    tips: { describe: 'See median, quartiles and outliers for a numeric column.',
      count: 'Count the observations in each category.', compare: 'Estimate mean difference and effect size for two independent groups.',
      anova: 'Test for different means across three or more independent groups.',
      correlation: 'Measure the strength of a linear relationship.', regression: 'Fit a line and report its slope and R².',
      candles: 'Draw one candle per date from open, high, low and close.', sum: 'Add the numeric values within each category.' },
  },
};

const options = {
  describe: ['box', 'histogram', 'none'],
  count: ['bar', 'pie', 'none'],
  sum: ['bar', 'pie', 'none'],
  compare: ['box', 'bar', 'none'],
  anova: ['box', 'bar', 'none'],
  correlation: ['scatter', 'none'],
  regression: ['scatter', 'none'],
  candles: ['candles'],
} as const;

type Method = keyof typeof options;
type Plot = typeof options[Method][number];
const priceFields = ['open', 'high', 'low', 'close'] as const;

export function GuidedAnalysisPanel({ sheet, language, disabled, run }: {
  sheet: DatasetSheet; language: Language; disabled: boolean;
  run: (plan: GuidedAnalysis, title: string) => void;
}) {
  const copy = labels[language];
  const numeric = sheet.profiles.filter(column => ['number', 'mixed'].includes(column.kind)).map(column => column.name);
  const categories = sheet.profiles.filter(column => ['text', 'boolean'].includes(column.kind) &&
    !column.identifier && column.unique >= 2 && column.unique <= 20);
  const groups = categories.map(column => column.name);
  const dates = sheet.profiles.filter(column => column.kind === 'date').map(column => column.name);
  const available = (Object.keys(options) as Method[]).filter(method => ({
    describe: numeric.length >= 1, count: groups.length >= 1, sum: numeric.length >= 1 && groups.length >= 1,
    compare: numeric.length > 0 && categories.some(column => column.unique === 2),
    anova: numeric.length > 0 && categories.some(column => column.unique >= 3),
    correlation: numeric.length >= 2, regression: numeric.length >= 2,
    candles: dates.length > 0 && numeric.length >= 4,
  })[method]);
  const [selected, setSelected] = useState<Method>();
  const [values, setValues] = useState<Record<string, string>>({});
  const method = selected ?? available[0];
  if (!method) return null;
  const charts = options[method];
  const chart = charts.find(item => item === values.chart) ?? charts[0];
  const groupNames = method === 'compare' ? categories.filter(column => column.unique === 2).map(column => column.name)
    : method === 'anova' ? categories.filter(column => column.unique >= 3).map(column => column.name) : groups;
  const usesGroup = ['sum', 'count', 'compare', 'anova'].includes(method);
  const relationship = method === 'regression' || method === 'correlation';
  const candles = method === 'candles';
  const value = numeric.includes(values.value ?? '') ? values.value! : numeric[0];
  const seconds = numeric.filter(column => column !== value);
  const secondValue = seconds.includes(values.secondValue ?? '') ? values.secondValue! : seconds[0];
  const group = groupNames.includes(values.group ?? '') ? values.group! : groupNames[0];
  const dateColumn = dates.includes(values.dateColumn ?? '') ? values.dateColumn! : dates[0];
  const prices = Object.fromEntries(priceFields.map((key, index) => {
    const matching = numeric.find(column => column.toLowerCase() === key);
    return [key, values[key] ?? matching ?? numeric[index]];
  }));
  const duplicatePrices = new Set(Object.values(prices)).size !== priceFields.length;
  function chooser(key: string, label: string, items: readonly string[], current?: string) {
    return <label className="dataset-sheets">{label}
      <select value={current ?? ''} onChange={event => {
        const next = event.currentTarget.value;
        setValues(previous => ({ ...previous, [key]: next }));
      }}>
        {items.map(item => <option key={item} value={item}>{item}</option>)}
      </select>
    </label>;
  }
  return <details className="guided-analysis">
    <summary>{copy.title}</summary>
    <div className="guided-methods" role="group" aria-label={copy.method}>
      {available.map(option => <button key={option} type="button" aria-pressed={method === option} onClick={() => {
        setSelected(option);
        setValues({});
      }}>{copy.methods[option]}</button>)}
    </div>
    <p>{copy.tips[method]}</p>
    <form className="guided-fields" onSubmit={event => {
      event.preventDefault();
      const plan: GuidedAnalysis = { sheet: sheet.name, operation: method, chart };
      if (candles) Object.assign(plan, prices, { dateColumn });
      else {
        if (method !== 'count' && value) plan.value = value;
        if (usesGroup && group) plan.group = group;
        if (relationship && secondValue) plan.secondValue = secondValue;
      }
      run(plan, [copy.methods[method], candles ? dateColumn : plan.value, plan.group ?? plan.secondValue].filter(Boolean).join(' · '));
    }}>
      {candles ? <>
        {chooser('dateColumn', copy.date, dates, dateColumn)}
        {priceFields.map(key => <div key={key}>{chooser(key, copy[key], numeric, prices[key])}</div>)}
      </> : <>
        {method !== 'count' && chooser('value', method === 'regression' ? copy.x : copy.value, numeric, value)}
        {relationship && chooser('secondValue', method === 'regression' ? copy.y : copy.second, seconds, secondValue)}
        {usesGroup && chooser('group', copy.group, groupNames, group)}
      </>}
      <label className="dataset-sheets">{copy.chart}
        <select value={chart} onChange={event => {
          const next = event.currentTarget.value as Plot;
          setValues(previous => ({ ...previous, chart: next }));
        }}>
          {charts.map(item => <option key={item} value={item}>{copy.plots[item]}</option>)}
        </select>
      </label>
      <button type="submit" className="primary" disabled={disabled || (candles && duplicatePrices)}>{copy.run}</button>
    </form>
  </details>;
}
