#!/usr/bin/env python3
"""Saves every Blue CoLab reading since Jan 1, 2026 to data/raw/api/ (one file per station).

The API only hands out 5 weeks per request, and live mode only looks back 7 days, so
this is how old readings get kept. Run it again any time: it picks up where it left off.
Then run prep_data.py to rebuild the replay file.
"""
import json, os, time, urllib.request
from datetime import datetime, timedelta, timezone

API = "https://colabprod01.pace.edu/api/mneme/sensordata"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "raw", "api")
START = datetime(2026, 1, 1, tzinfo=timezone.utc)
CHUNK = timedelta(days=28)  # API limit is 5 weeks

STATIONS = {
    "Alan": ["Temp", "DOpct", "Turb", "pH", "Cond"],  # old water station, until Dec 17, 2026
    "AlanT": ["Temp", "DOpct", "Turb", "pH", "Cond", "TDS", "NO3", "NH3", "Phycoc"],  # its replacement
    "Odin": ["Rain", "WindSpeed", "AirTemp", "LightningStrikes", "WindDir"],  # weather, on the shore
}


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def get(station, cols, a, b):
    url = f"{API}/{station}?start_date={iso(a)}&stop_date={iso(b)}&sensors={','.join(cols)}"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=180) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:  # no readings in this window
                return []
            err = e
        except Exception as e:  # network hiccup: wait and retry
            err = e
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"{station} {iso(a)}: {err}")


def main():
    os.makedirs(OUT, exist_ok=True)
    now = datetime.now(timezone.utc)
    for station, cols in STATIONS.items():
        path = os.path.join(OUT, f"{station}.json")
        saved = json.load(open(path)) if os.path.exists(path) else {"columns": cols, "rows": []}
        rows = {r[0]: r for r in saved["rows"]}
        # start a little before the newest saved reading, in case it arrived late
        a = max(START, datetime.fromisoformat(max(rows).replace("Z", "+00:00")) - timedelta(days=1)) if rows else START
        while a < now:
            b = min(a + CHUNK, now)
            for rec in get(station, cols, a, b):
                s = rec.get("sensors") or {}
                rows[rec["time"]] = [rec["time"]] + [s.get(c) for c in cols]
            print(f"{station:6s} {iso(a)[:10]} .. {iso(b)[:10]}  total {len(rows)}", flush=True)
            a = b
        with open(path, "w") as f:
            json.dump({"columns": cols, "rows": [rows[t] for t in sorted(rows)]}, f, separators=(",", ":"))
        print(f"{station}: {len(rows)} readings saved, {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    main()
