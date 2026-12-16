import base64
from collections import defaultdict
from datetime import date
import numpy as np

from charts import date_value, numeric, profile, figure, png
from dataset import DatasetError, load_dataset, json_cell
from research import anova, candlesticks, regression


def invalid():
    raise DatasetError("DATASET_QUERY_INVALID")


def execute_query(body):
    sheets = load_dataset(base64.b64decode(body["file"], validate=True), body["format"])
    plan = body["plan"]
    sheet = next((sheet for sheet in sheets if sheet.name == plan["sheet"]), None)
    if sheet is None:
        invalid()

    def column(key):
        name = plan.get(key)
        if name not in sheet.headers:
            invalid()
        return sheet.headers.index(name)

    operation = plan["operation"]
    rows = sheet.rows
    if plan.get("start") or plan.get("end"):
        index = column("dateColumn")
        start = date.fromisoformat(plan["start"]) if plan.get("start") else date.min
        end = date.fromisoformat(plan["end"]) if plan.get("end") else date.max
        if start >= end:
            invalid()
        rows = [row for row in rows if (day := date_value(row[index])) is not None and start <= day < end]
    if plan.get("filterColumn"):
        index = column("filterColumn")
        value = plan.get("filterValue")
        if value is None:
            invalid()
        rows = [row for row in rows if row[index] is not None and str(row[index]).casefold() == value.casefold()]
    if operation == "candles":
        return candlesticks(rows, column("dateColumn"), [column(key) for key in ("open", "high", "low", "close")])

    output = {"matched": len(rows), "missing": 0, "values": [], "statistics": {}, "chart": None}
    group_name = plan.get("group")
    group_index = column("group") if group_name else None
    measure = column("value") if operation != "count" else None
    if measure is not None:
        inferred = profile(sheet.headers[measure], [row[measure] for row in sheet.rows])
        if inferred["kind"] not in ("number", "mixed"):
            invalid()
    second = column("secondValue") if operation in ("correlation", "regression") else None
    if second is not None and profile(sheet.headers[second], [row[second] for row in sheet.rows])["kind"] not in ("number", "mixed"):
        invalid()

    grouped = defaultdict(list)
    pairs = []
    for row in rows:
        value = 1 if measure is None else numeric(row[measure])
        other = numeric(row[second]) if second is not None else None
        if (value is None or (second is not None and other is None) or
                (operation in ("anova", "compare") and group_index is not None and row[group_index] is None)):
            output["missing"] += 1
            continue
        if group_index is None:
            label = "Total"
        elif plan.get("period"):
            day = date_value(row[group_index])
            if day is None:
                output["missing"] += 1
                continue
            label = day.isoformat()[:7 if plan["period"] == "month" else 4]
        else:
            label = str(json_cell(row[group_index]) if row[group_index] is not None else "(blank)")
        grouped[label].append(value)
        if second is not None:
            pairs.append((value, other))

    numbers = np.array([value for values in grouped.values() for value in values])
    reducers = {"count": len, "sum": np.sum, "mean": np.mean, "median": np.median, "min": np.min, "max": np.max}
    if operation in reducers:
        output["values"] = [{"label": name[:150], "value": float(reducers[operation](values))}
                            for name, values in sorted(grouped.items())[:100]]
        output["groupCount"] = len(grouped)
    if operation == "describe" and len(numbers):
        quantiles = np.percentile(numbers, [5, 25, 50, 75, 95])
        q1, q3 = quantiles[1], quantiles[3]
        iqr = q3 - q1
        statistics = dict(zip(("p05", "q1", "median", "q3", "p95"), map(float, quantiles)))
        statistics.update(n=len(numbers), mean=float(numbers.mean()), min=float(numbers.min()), max=float(numbers.max()),
                          range=float(np.ptp(numbers)), iqr=float(iqr),
                          outliers=int(((numbers < q1 - 1.5 * iqr) | (numbers > q3 + 1.5 * iqr)).sum()))
        if len(numbers) > 1:
            statistics["std"] = float(numbers.std(ddof=1))
            statistics["variance"] = float(numbers.var(ddof=1))
        if len(numbers) >= 30 and float(numbers.std()) > 0:
            # Percentile bootstrap for independent observations.
            rng = np.random.default_rng(17)
            means = [rng.choice(numbers, size=len(numbers), replace=True).mean() for _ in range(399)]
            statistics["meanCiLow"], statistics["meanCiHigh"] = map(float, np.percentile(means, [2.5, 97.5]))
        output["statistics"] = statistics
    if operation == "correlation":
        output["statistics"]["n"] = len(pairs)
        if len(pairs) >= 3:
            x, y = np.array(pairs).T
            if x.std() and y.std():
                output["statistics"]["pearsonR"] = float(np.clip(np.corrcoef(x, y)[0, 1], -1, 1))
    if operation == "regression":
        output["statistics"] = regression(pairs)
    if operation == "anova":
        output["statistics"], output["values"] = anova(grouped)
    if operation == "compare":
        if len(grouped) != 2 or any(len(values) < 3 for values in grouped.values()):
            invalid()
        (first_name, first_raw), (second_name, second_raw) = sorted(grouped.items())
        first, second_group = np.array(first_raw), np.array(second_raw)
        n_first, n_second = len(first), len(second_group)
        difference = float(first.mean() - second_group.mean())
        rng = np.random.default_rng(23)
        pooled = np.concatenate((first, second_group))
        extreme = 0
        for _ in range(999):
            shuffled = rng.permutation(pooled)
            extreme += abs(shuffled[:n_first].mean() - shuffled[n_first:].mean()) >= abs(difference)
        stats = {"difference": difference, "permutationP": (1 + extreme) / 1000}
        pooled_variance = ((n_first - 1) * first.var(ddof=1) + (n_second - 1) * second_group.var(ddof=1)) / (n_first + n_second - 2)
        if pooled_variance > 0:
            correction = 1 - 3 / (4 * (n_first + n_second) - 9)
            stats["hedgesG"] = float(correction * difference / np.sqrt(pooled_variance))
        if min(n_first, n_second) >= 15:
            diffs = [rng.choice(first, size=n_first).mean() - rng.choice(second_group, size=n_second).mean() for _ in range(399)]
            stats["differenceCiLow"], stats["differenceCiHigh"] = map(float, np.percentile(diffs, [2.5, 97.5]))
        output["statistics"] = stats
        output["values"] = [{"label": first_name[:150], "value": float(first.mean()), "n": n_first},
                            {"label": second_name[:150], "value": float(second_group.mean()), "n": n_second}]

    chart = plan.get("chart")
    series = output["values"]
    if chart in ("bar", "line", "pie") and 2 <= len(series) <= 20 and len(grouped) == len(series):
        labels = [item["label"] for item in series]
        values = [item["value"] for item in series]
        if chart == "pie" and (operation not in ("count", "sum") or len(series) > 6 or min(values) < 0 or sum(values) <= 0):
            chart = "bar"
        if chart == "line" and not plan.get("period") and any(date_value(label) is None for label in labels):
            chart = "bar"
        fig, ax = figure()
        positions = list(range(1, len(labels) + 1))
        if chart == "pie":
            ax.pie(values, labels=positions)
        elif chart == "line":
            ax.plot(positions, values, marker="o")
            ax.set_xticks(positions)
        else:
            ax.bar(positions, values)
            ax.set_xticks(positions)
        output["chart"] = {"kind": chart, "png": png(fig)}
    elif chart in ("histogram", "box") and operation == "describe" and len(numbers) >= 3:
        fig, ax = figure()
        if chart == "histogram":
            ax.hist(numbers, bins=min(24, max(4, int(np.sqrt(len(numbers))))))
        else:
            ax.boxplot(numbers)
        output["chart"] = {"kind": chart, "png": png(fig)}
    elif chart == "box" and operation in ("compare", "anova") and grouped:
        fig, ax = figure()
        ax.boxplot([values for _, values in sorted(grouped.items())])
        output["chart"] = {"kind": chart, "png": png(fig)}
    elif chart == "scatter" and operation in ("correlation", "regression") and len(pairs) >= 3:
        fig, ax = figure()
        x, y = np.array(pairs).T
        ax.scatter(x, y, s=10, alpha=.5)
        if operation == "regression" and "slope" in output["statistics"]:
            endpoints = np.array([x.min(), x.max()])
            ax.plot(endpoints, output["statistics"]["intercept"] + output["statistics"]["slope"] * endpoints, color="#008f87")
        output["chart"] = {"kind": chart, "png": png(fig)}
    return output
