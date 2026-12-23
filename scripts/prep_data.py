#!/usr/bin/env python3
"""Turns the readings saved by fetch_year.py into public/data/pond.json (one row per hour).

Alan = sensors in the pond until Dec 17, 2026, AlanT = the sensor that replaced it,
Odin = weather station. We drop impossible values, remove sensor spikes, fill short
gaps and leave long gaps empty. Each water sensor is cleaned on its own, so nothing
gets blended across the swap.
"""
import json, math, os, statistics
from collections import defaultdict
from datetime import datetime, timedelta, timezone

RAW = os.path.join(os.path.dirname(__file__), "..", "data", "raw", "api")
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "data", "pond.json")
START = datetime(2026, 1, 1, 5, tzinfo=timezone.utc)  # midnight Jan 1, Eastern

WATER = {"Temp": (0, 40), "DOpct": (1, 200), "Turb": (0.05, 1000), "pH": (4, 10), "Cond": (50, 3000), "TDS": (1, 5000)}
# same order as COLS in src/lib/data.js
COLUMNS = ["Temp", "DOpct", "Turb", "pH", "Cond", "Rain", "WindSpeed", "AirTemp", "Lightning", "WindDir", "TDS"]
WEATHER = {"Rain": None, "WindSpeed": (0, 150), "AirTemp": (-30, 45), "LightningStrikes": (0, 5000), "WindDir": (0, 360)}


def mean_direction(degrees):
    """Average directions on a circle: 350 and 10 should give north, not south."""
    x = sum(math.sin(math.radians(d)) for d in degrees)
    y = sum(math.cos(math.radians(d)) for d in degrees)
    return math.degrees(math.atan2(x, y)) % 360


def hour_key(ts):
    # "2026-01-01T00:15:00Z" -> that hour
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).replace(minute=0, second=0, microsecond=0)


FROZEN = []  # (first, last) reading time of each frozen-wind stretch, for the problems chart
IMPOSSIBLE = defaultdict(set)  # (station, column) -> hours that had a reading outside LIMITS


def unfreeze_wind(rows, columns, min_hours=5):
    """Wind at the exact same speed for 5+ hours is a frozen sensor (calm at 0 can be real).
    Blank the speed and direction of those readings. Returns how many were blanked."""
    w, d = columns.index("WindSpeed") + 1, columns.index("WindDir") + 1
    t = lambda r: datetime.fromisoformat(r[0].replace("Z", "+00:00"))
    blanked, i = 0, 0
    while i < len(rows):
        j = i
        while j + 1 < len(rows) and rows[j + 1][w] == rows[i][w]:
            j += 1
        if rows[i][w] and (t(rows[j]) - t(rows[i])) >= timedelta(hours=min_hours):
            for k in range(i, j + 1):
                rows[k][w] = rows[k][d] = None
            blanked += j - i + 1
            FROZEN.append((rows[i][0], rows[j][0]))
        i = j + 1
    return blanked


def read_hourly(station, cols, limits, agg, before=None):
    """Hourly values from one station's saved readings (only readings before `before`, if given)."""
    saved = json.load(open(os.path.join(RAW, f"{station}.json")))
    if "WindSpeed" in saved["columns"]:
        print("frozen wind readings blanked:", unfreeze_wind(saved["rows"], saved["columns"]))
    idx = {c: saved["columns"].index(c) + 1 for c in cols if c in saved["columns"]}
    buckets = defaultdict(lambda: defaultdict(list))
    for row in saved["rows"]:
        if before and row[0] >= before:
            continue
        k = hour_key(row[0])
        for c, i in idx.items():
            x = row[i]
            if not isinstance(x, (int, float)):
                continue
            lim = limits.get(c)
            if lim and not (lim[0] <= x <= lim[1]):
                IMPOSSIBLE[(station, c)].add(k)
                continue
            buckets[k][c].append(x)
    return {k: {c: agg[c](v) for c, v in d.items() if v} for k, d in buckets.items()}


def unstick(vals, hours=6, tolerance=0.15):
    """Oxygen always moves during the day, so 6 flat hours = stuck sensor. Blank them."""
    res = list(vals)
    for i in range(len(vals) - hours + 1):
        w = vals[i:i + hours]
        if all(v is not None for v in w) and max(w) - min(w) <= tolerance:
            for k in range(i, i + hours):
                res[k] = None
    return res


def despike(vals, win=5, k=4.0, floor=0.0):
    """Blank out readings way off from their neighbors (sensor glitches)."""
    n = len(vals)
    res = list(vals)
    for i in range(n):
        if vals[i] is None:
            continue
        w = [v for v in vals[max(0, i - win): i + win + 1] if v is not None]
        if len(w) < 4:
            continue
        med = statistics.median(w)
        mad = statistics.median([abs(v - med) for v in w]) or 1e-9
        if abs(vals[i] - med) > max(k * 1.4826 * mad * 3, floor):
            res[i] = None
    return res


def fill_short(vals, max_gap=6):
    """Draw a straight line across short gaps. Long gaps stay empty."""
    n = len(vals)
    res = list(vals)
    i = 0
    while i < n:
        if res[i] is None:
            j = i
            while j < n and res[j] is None:
                j += 1
            if i > 0 and j < n and (j - i) <= max_gap:
                a, b = res[i - 1], res[j]
                for t in range(i, j):
                    res[t] = a + (b - a) * (t - i + 1) / (j - i + 1)
            i = j
        else:
            i += 1
    return res


def main():
    mean = lambda v: sum(v) / len(v)
    agg = {c: mean for c in WATER}
    newer = json.load(open(os.path.join(RAW, "AlanT.json")))["rows"]
    swap = newer[0][0] if newer else None  # AlanT's first reading
    old_water = read_hourly("Alan", list(WATER), WATER, agg, before=swap)
    new_water = read_hourly("AlanT", list(WATER), WATER, agg)
    weather = read_hourly("Odin", list(WEATHER), WEATHER,
                          {"Rain": sum, "WindSpeed": mean, "AirTemp": mean, "LightningStrikes": sum, "WindDir": mean_direction})
    end = max([*old_water, *new_water])
    hours = []
    t = START
    while t <= end:
        hours.append(t)
        t += timedelta(hours=1)
    cut = next((i for i, h in enumerate(hours) if swap and h >= hour_key(swap)), len(hours))

    cols = {}
    floors = {"Temp": 1.5, "DOpct": 15, "Turb": 40, "pH": 0.35, "Cond": 120, "TDS": 100}
    index = {h: i for i, h in enumerate(hours)}

    # every problem we find, for the "Sensor problems" chart: [kind, sensor, first hour, hour after last]
    issues = []

    def mark(kind, sensor, flags, offset=0):
        """Turn per-hour True/False into stretches."""
        start = None
        for i, f in enumerate(list(flags) + [False]):
            if f and start is None:
                start = i
            if not f and start is not None:
                issues.append([kind, sensor, offset + start, offset + i])
                start = None

    def clean(c, raw, station, offset):
        if not any(v is not None for v in raw):  # this station has no such sensor
            mark("absent", c, [True] * len(raw), offset)
            return raw
        mark("offline", c, [v is None for v in raw], offset)
        unstuck = unstick(raw) if c == "DOpct" else raw
        mark("stuck", c, [a is not None and b is None for a, b in zip(raw, unstuck)], offset)
        despiked = despike(unstuck, floor=floors[c])
        bad = {index[h] - offset for h in IMPOSSIBLE[(station, c)] if h in index}
        mark("glitch", c, [(a is not None and b is None) or i in bad for i, (a, b) in enumerate(zip(unstuck, despiked))], offset)
        return fill_short(despiked)

    for c in WATER:
        before = [old_water.get(h, {}).get(c) for h in hours[:cut]]
        after = [new_water.get(h, {}).get(c) for h in hours[cut:]]
        cols[c] = clean(c, before, "Alan", 0) + clean(c, after, "AlanT", cut)  # each sensor cleaned on its own

    # weather station offline, and frozen wind
    mark("offline", "Weather", [weather.get(h, {}).get("AirTemp") is None for h in hours])
    frozen = [False] * len(hours)
    for a, b in FROZEN:
        for k in range(index.get(hour_key(a), 0), index.get(hour_key(b), len(hours) - 1) + 1):
            frozen[k] = True
    mark("frozen", "WindSpeed", frozen)

    # AlanT's newer sensors: nitrate over 100 mg/L is impossible for a pond, and ammonia/algae stuck at 0 aren't working
    extra = read_hourly("AlanT", ["NO3", "NH3", "Phycoc"], {}, {c: mean for c in ("NO3", "NH3", "Phycoc")})
    for c in ("NO3", "NH3", "Phycoc"):
        mark("absent", c, [True] * cut)
        vals = [extra.get(h, {}).get(c) for h in hours[cut:]]
        if c == "NO3":
            mark("unusable", c, [v is not None and not (0 <= v <= 100) for v in vals], cut)
        elif all(not v for v in vals):
            mark("unusable", c, [True] * len(vals), cut)
    if swap:
        issues.append(["swap", None, cut, cut])
    for c in ("Rain", "WindSpeed", "AirTemp"):
        raw = [weather.get(h, {}).get(c) for h in hours]
        cols[c] = fill_short(raw, 12) if c != "Rain" else [0 if v is None else v for v in raw]
    # lightning strikes per hour (0 if none)
    cols["Lightning"] = [weather.get(h, {}).get("LightningStrikes") or 0 for h in hours]
    # where the wind comes from, 0 = north
    cols["WindDir"] = [weather.get(h, {}).get("WindDir") for h in hours]

    def r(v, d=2):
        return None if v is None else round(v, d)

    data = {
        "station": "Alan, then AlanT, Choate Pond, Pace University Pleasantville",
        "source": "Blue CoLab API (colabprod01.pace.edu), saved by scripts/fetch_year.py",
        "start": hours[0].isoformat(),
        "swap": swap,  # when AlanT replaced Alan
        "stepHours": 1,
        "columns": COLUMNS,
        "rows": [[r(cols[c][i], 3 if c == "pH" else 2) for c in COLUMNS] for i in range(len(hours))],
        "issues": issues,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"{len(hours)} hours, {hours[0]} .. {hours[-1]}")
    for i, c in enumerate(data["columns"]):
        v = [row[i] for row in data["rows"] if row[i] is not None] or [0]
        miss = 100 * (1 - len(v) / len(hours))
        print(f"{c:10s} min {min(v):8.2f} max {max(v):8.2f} missing {miss:4.1f}%")
    print("size KB:", os.path.getsize(OUT) // 1024)


if __name__ == "__main__":
    main()
