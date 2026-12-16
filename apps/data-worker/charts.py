from __future__ import annotations

import base64
import io
from collections import Counter, defaultdict
from datetime import date, datetime

from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from matplotlib.ticker import MaxNLocator
import numpy as np

from dataset import IDENTIFIER, LEADING_ZERO, NUMBER, Sheet, json_cell
from model import analyze_model
import math
import statistics

PALETTE = ["#4c49c5", "#008f87", "#ec7540", "#5371df", "#ad4778", "#477c4b", "#8173ad", "#0797bc"]
INK = "#243653"
GRID = "#e6ebf4"
ARABIC_NUMERIC = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹٫−", "01234567890123456789.-")


def numeric(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, str):
        value = value.translate(ARABIC_NUMERIC)
        if "٬" in value:
            integer, dot, fraction = value.partition(".")
            groups = integer.lstrip("+-").split("٬")
            if not (1 <= len(groups[0]) <= 3 and all(len(group) == 3 for group in groups[1:])):
                return None
            value = integer.replace("٬", "") + dot + fraction
        if LEADING_ZERO.match(value) or not NUMBER.fullmatch(value):
            return None
        if value.lstrip("+-").isdigit() and len(value.lstrip("+-")) > 15:
            return None
    if not isinstance(value, (str, int, float)):
        return None
    try:
        number = float(value)
    except (ValueError, OverflowError):
        return None
    return number if math.isfinite(number) and abs(number) <= 1e100 else None


def date_value(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str) and len(value) >= 10 and value[4:5] == "-" and value[7:8] == "-":
        try:
            return date.fromisoformat(value) if len(value) == 10 else datetime.fromisoformat(value).date()
        except ValueError:
            return None
    return None


def rounded(value):
    return float(f"{value:.8g}")


def profile(title, values):
    present = [value for value in values if value is not None]
    summary = {"name": title, "kind": "text", "missing": len(values) - len(present),
               "unique": len({(type(value), value) for value in present})}
    if not present:
        summary["kind"] = "empty"
    elif IDENTIFIER.search(title):
        summary["identifier"] = True
    elif all(isinstance(value, bool) or isinstance(value, str) and value.casefold() in ("true", "false")
             for value in present):
        summary["kind"] = "boolean"
    elif all(date_value(value) is not None for value in present):
        summary["kind"] = "date"
    else:
        numbers = [number for value in present if (number := numeric(value)) is not None]
        if numbers:
            summary["numericValues"] = len(numbers)
            summary["kind"] = "number" if len(numbers) == len(present) else "mixed"
        if summary["kind"] == "number":
            low, high = np.quantile(numbers, [.25, .75])
            spread = high - low
            outliers = sum(value < low - 1.5 * spread or value > high + 1.5 * spread for value in numbers)
            summary.update(min=rounded(min(numbers)), max=rounded(max(numbers)),
                           mean=rounded(statistics.mean(numbers)), median=rounded(statistics.median(numbers)),
                           outliers=int(outliers) if len(numbers) >= 8 else 0,
                           q1=rounded(low), q3=rounded(high), iqr=rounded(high - low))
            if len(numbers) > 1:
                summary["std"] = rounded(statistics.stdev(numbers))
    return summary


def figure():
    fig = Figure(figsize=(7.6, 3.45), dpi=115, facecolor="#ffffff", layout="constrained")
    FigureCanvasAgg(fig)
    ax = fig.subplots()
    ax.set_facecolor("#f8faff")
    for edge in ("top", "right"):
        ax.spines[edge].set_visible(False)
    for edge in ("left", "bottom"):
        ax.spines[edge].set_color("#cbd6e9")
    ax.tick_params(colors=INK, labelsize=9, length=3)
    ax.set_axisbelow(True)
    return fig, ax


def png(fig):
    stream = io.BytesIO()
    fig.savefig(stream, format="png", facecolor=fig.get_facecolor(), pad_inches=.15)
    fig.clear()
    return base64.b64encode(stream.getvalue()).decode("ascii")


def bars(items, kind, column=None):
    fig, ax = figure()
    items = list(reversed(items))
    positions = range(len(items))
    values = [value for _, value in items]
    ax.barh(positions, values, color=[PALETTE[i % len(PALETTE)] for i in positions], height=.66)
    ax.set_yticks(list(positions), list(range(len(items), 0, -1)))
    ax.set_xlim(0, max(values) * 1.19)
    ax.xaxis.set_major_locator(MaxNLocator(integer=True, nbins=6))
    ax.grid(axis="x", color=GRID)
    for index, value in enumerate(values):
        ax.text(value + max(values) * .025, index, f"{value:,}", va="center", fontsize=9, color=INK)
    return {"kind": kind, "column": column, "png": png(fig),
            "labels": [{"label": title, "value": value} for title, value in reversed(items)]}


def distribution(values, column):
    fig, ax = figure()
    _, _, patches = ax.hist(values, bins=min(14, max(4, round(math.sqrt(len(values))))), edgecolor="white", linewidth=1.2)
    for index, patch in enumerate(patches):
        patch.set_facecolor(PALETTE[index % 4])
    average = statistics.mean(values)
    ax.axvline(average, color="#192a60", linestyle="--", linewidth=1.7)
    ax.grid(axis="y", color=GRID)
    ax.yaxis.set_major_locator(MaxNLocator(integer=True, nbins=6))
    return {"kind": "distribution", "column": column, "png": png(fig), "mean": rounded(average)}


def trend(rows, date_index, numeric_index, profiles):
    grouped = defaultdict(list)
    for row in rows:
        day = date_value(row[date_index])
        number = numeric(row[numeric_index])
        if day is not None and number is not None:
            grouped[day].append(number)
    if len(grouped) < 3:
        return None
    days, values = zip(*((day, statistics.mean(grouped[day])) for day in sorted(grouped)))
    fig, ax = figure()
    ax.plot(days, values, color=PALETTE[0], linewidth=2.1, marker="o" if len(days) <= 15 else None, markersize=4)
    ax.grid(color=GRID)
    fig.autofmt_xdate(rotation=22)
    return {"kind": "trend", "column": profiles[numeric_index]["name"], "dateColumn": profiles[date_index]["name"],
            "png": png(fig), "periods": len(days)}


def analyze_sheet(sheet: Sheet):
    columns = list(zip(*sheet.rows)) if sheet.rows else [() for _ in sheet.headers]
    profiles = [profile(header, values) for header, values in zip(sheet.headers, columns)]
    charts = []
    missing = sorted(((item["name"], item["missing"]) for item in profiles if item["missing"]),
                     key=lambda item: item[1], reverse=True)[:8]
    if missing:
        charts.append(bars(missing, "missing"))

    numbers = next((i for i, item in enumerate(profiles)
                    if item["kind"] == "number" and len({numeric(v) for v in columns[i] if v is not None}) >= 3), None)
    if numbers is not None:
        values = [numeric(value) for value in columns[numbers] if value is not None]
        charts.append(distribution(values, profiles[numbers]["name"]))
    date_index = next((i for i, item in enumerate(profiles) if item["kind"] == "date" and item["unique"] >= 3), None)
    if date_index is not None and numbers is not None:
        time_chart = trend(sheet.rows, date_index, numbers, profiles)
        if time_chart:
            charts.append(time_chart)
    category = next((i for i, item in enumerate(profiles)
                     if item["kind"] in ("text", "boolean") and 2 <= item["unique"] <= 30 and not item.get("identifier")), None)
    if category is not None:
        counts = Counter(str(value) for value in columns[category] if value is not None)
        charts.append(bars(counts.most_common(8), "categories", profiles[category]["name"]))
    return {
        "name": sheet.name, "originalRows": sheet.original_rows, "cleanedRows": len(sheet.rows),
        "blankRows": sheet.blank_rows, "duplicateRows": sheet.duplicate_rows,
        "normalizedCells": sheet.normalized_cells, "renamedHeaders": sheet.renamed_headers,
        "missingCells": sum(item["missing"] for item in profiles),
        "profiles": profiles, "preview": [[json_cell(value) for value in row] for row in sheet.rows[:8]], "charts": charts,
        "model": analyze_model(sheet.rows, sheet.headers, profile, numeric, date_value),
    }
