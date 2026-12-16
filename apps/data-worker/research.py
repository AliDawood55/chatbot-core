from collections import Counter

import numpy as np
from matplotlib.patches import Rectangle

from charts import date_value, figure, numeric, png
from dataset import DatasetError


def anova(grouped):
    groups = sorted(grouped.items())
    if not 3 <= len(groups) <= 20 or min(len(group) for _, group in groups) < 3:
        raise DatasetError("DATASET_QUERY_INVALID")
    sizes = np.array([len(group) for _, group in groups])
    pooled = np.concatenate([group for _, group in groups])
    centered = pooled - pooled.mean()
    total = float(centered @ centered)
    starts = np.r_[0, sizes.cumsum()[:-1]]
    between = float(np.sum(np.add.reduceat(centered, starts) ** 2 / sizes))
    residual = max(0, total - between)
    numerator_df, denominator_df = len(groups) - 1, len(pooled) - len(groups)
    statistics = {"n": len(pooled), "anovaDfBetween": numerator_df, "anovaDfWithin": denominator_df}
    if total > 0:
        statistics["etaSquared"] = min(1, between / total)
        if residual > 0:
            statistics["anovaF"] = (between / numerator_df) / (residual / denominator_df)
        rng = np.random.default_rng(41)
        # With fixed group sizes, the between-group sum of squares is monotonic in F.
        extreme = 0
        for _ in range(999):
            shuffled = rng.permutation(centered)
            score = np.sum(np.add.reduceat(shuffled, starts) ** 2 / sizes)
            extreme += score >= between - np.finfo(float).eps * total * 8
        statistics["permutationP"] = (1 + extreme) / 1000
    values = [{"label": name[:150], "value": float(np.mean(group)), "n": len(group)} for name, group in groups]
    return statistics, values


def regression(pairs):
    if len(pairs) < 3:
        return {"n": len(pairs)}
    x, y = np.array(pairs, dtype=float).T
    centered_x, centered_y = x - x.mean(), y - y.mean()
    x_ss = centered_x @ centered_x
    y_ss = centered_y @ centered_y
    if not x_ss:
        return {"n": len(pairs)}
    slope = float(centered_x @ centered_y / x_ss)
    intercept = float(y.mean() - slope * x.mean())
    residuals = centered_y - slope * centered_x
    residual_ss = float(residuals @ residuals)
    stats = {"n": len(pairs), "slope": slope, "intercept": intercept,
             "residualStd": float(np.sqrt(residual_ss / (len(pairs) - 2)))}
    if y_ss > 0:
        stats["rSquared"] = min(1, max(0, float(1 - residual_ss / y_ss)))
    return stats


def candlesticks(rows, date_index, measures):
    candles = []
    for row in rows:
        day = date_value(row[date_index])
        opening, high, low, close = (numeric(row[index]) for index in measures)
        if day is None or None in (opening, high, low, close) or low > min(opening, close) or high < max(opening, close):
            continue
        candles.append((day, opening, high, low, close))
    dates = Counter(day for day, *_ in candles)
    if len(dates) < 2 or any(count > 1 for count in dates.values()):
        raise DatasetError("DATASET_QUERY_INVALID")
    candles.sort()
    visible = candles[-120:]
    fig, ax = figure()
    for index, (_, opening, high, low, close) in enumerate(visible):
        color = "#008f87" if close >= opening else "#b64256"
        ax.vlines(index, low, high, color=color, linewidth=1.2)
        if opening == close:
            ax.hlines(opening, index - .3, index + .3, color=color, linewidth=2)
        else:
            ax.add_patch(Rectangle((index - .3, min(opening, close)), .6, abs(opening - close), color=color))
    ax.autoscale_view()
    ticks = sorted(set(np.linspace(0, len(visible) - 1, min(6, len(visible)), dtype=int)))
    ax.set_xticks(ticks, [visible[index][0].isoformat() for index in ticks], rotation=20)
    return {
        "matched": len(rows), "missing": len(rows) - len(candles), "values": [],
        "statistics": {"n": len(candles), "candlesDisplayed": len(visible),
                       "highestHigh": max(row[2] for row in candles), "lowestLow": min(row[3] for row in candles)},
        "chart": {"kind": "candles", "png": png(fig)},
    }
