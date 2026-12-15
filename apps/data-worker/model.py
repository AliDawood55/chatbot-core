"""Bounded, upload-local reconstruction model for exploratory row review."""
from collections import Counter

import numpy as np

MIN_ROWS = 120
MAX_SAMPLE = 2048
MAX_COLUMNS = 12
EPOCHS = 32


def fit_reconstruction(features, training, calibration, holdout, rng):
    train = features[training]
    center = np.nanmedian(train, axis=0)
    lower, upper = np.nanquantile(train, [.25, .75], axis=0)
    spread = upper - lower
    spread = np.where(spread > 0, spread, np.nanstd(train, axis=0))
    active = np.isfinite(spread) & (spread > 0)
    if np.count_nonzero(active) < 3:
        return {"status": "insufficient_features"}
    features = (features[:, active] - center[active]) / spread[active]
    observed = np.isfinite(features)
    data = np.clip(np.where(observed, features, 0), -8, 8)
    train = data[training]
    width = train.shape[1]
    hidden = min(8, width // 2)
    encoder = rng.normal(0, .4 / np.sqrt(width), (width, hidden))
    decoder = rng.normal(0, .4 / np.sqrt(hidden), (hidden, width))
    encoder_bias = np.zeros(hidden)
    decoder_bias = np.zeros(width)

    for _ in range(EPOCHS):
        for batch in np.array_split(rng.permutation(training), (len(training) + 63) // 64):
            inputs = data[batch]
            encoded = np.tanh(inputs @ encoder + encoder_bias)
            residual = (encoded @ decoder + decoder_bias - inputs) * observed[batch]
            gradient = residual / len(batch)
            back = (gradient @ decoder.T) * (1 - encoded ** 2)
            decoder -= .035 * (encoded.T @ gradient)
            decoder_bias -= .035 * gradient.sum(axis=0)
            encoder -= .035 * (inputs.T @ back)
            encoder_bias -= .035 * back.sum(axis=0)

    reconstruction = np.tanh(data @ encoder + encoder_bias) @ decoder + decoder_bias
    denominators = observed.sum(axis=1)
    scores = ((reconstruction - data) ** 2 * observed).sum(axis=1) / np.maximum(1, denominators)
    baseline = (data ** 2 * observed).sum(axis=1) / np.maximum(1, denominators)
    valid_test = holdout[denominators[holdout] >= 2]
    valid_calibration = calibration[denominators[calibration] >= 2]
    if min(len(valid_test), len(valid_calibration)) < 10:
        return {"status": "insufficient_features"}

    error = float(np.mean(scores[valid_test]))
    reference = float(np.mean(baseline[valid_test]))
    supported = error < reference
    threshold = np.quantile(scores[valid_calibration], .95)
    candidates = [i for i in valid_test if scores[i] > threshold] if supported else []
    ranked = sorted(candidates, key=lambda i: (-scores[i], i))[:5]
    return {
        "status": "trained", "sampleRows": len(data), "evaluatedRows": len(valid_test),
        "features": width, "reconstructionError": round(error, 6), "baselineError": round(reference, 6),
        "betterThanBaseline": supported, "candidateIndices": ranked,
    }


def analyze_model(rows, headers, profile_column, numeric, date_value):
    if len(rows) < MIN_ROWS:
        return {"status": "insufficient_rows"}
    rng = np.random.default_rng(9321)
    indices = rng.choice(len(rows), size=min(MAX_SAMPLE, len(rows)), replace=False)
    training, calibration, holdout = np.split(np.arange(len(indices)), [len(indices) * 3 // 5, len(indices) * 4 // 5])
    features = []
    selected = 0
    for column, name in enumerate(headers):
        values = [rows[index][column] for index in indices]
        if sum(values[index] is not None for index in training) < 15:
            continue
        profile = profile_column(name, [values[index] for index in training])
        kind = profile["kind"]
        if profile.get("identifier") or profile["unique"] < 2:
            continue
        if kind in ("number", "mixed"):
            numbers = [numeric(value) for value in values]
            if sum(numbers[index] is not None for index in training) >= 15:
                features.append(numbers)
        if kind == "date":
            features.append([day.toordinal() if (day := date_value(value)) else None for value in values])
        if kind in ("text", "mixed", "boolean"):
            tokens = [str(value)[:128] if value is not None else None for value in values]
            counts = Counter(tokens[index] for index in training if tokens[index] is not None)
            features.append([counts[token] / len(training) if token is not None else None for token in tokens])
            if kind != "boolean":
                texts = [value[:512] if isinstance(value, str) else None for value in values]
                features.extend([
                    [len(text) if text is not None else None for text in texts],
                    [len(text.split()) if text is not None else None for text in texts],
                ])
        if any(value is None for value in values):
            features.append([float(value is None) for value in values])
        selected += 1
        if selected == MAX_COLUMNS:
            break

    usable = [feature for feature in features if any(feature[index] is not None for index in training)]
    if len(usable) < 3:
        return {"status": "insufficient_features"}
    result = fit_reconstruction(np.array(usable, dtype=float).T, training, calibration, holdout, rng)
    if result["status"] == "trained":
        result["candidateRows"] = [int(indices[index]) + 1 for index in result.pop("candidateIndices")]
    return result
