"""Reproduce the frozen independent field check. Uses NOAA GML SURFRAD UTC minutes."""

import datetime as dt
import json
from pathlib import Path
import requests
from zoneinfo import ZoneInfo

OUT = Path(__file__).resolve().parents[1] / "site"
STATIONS = [
    ("tbl", "Boulder_CO", "Table Mountain", "America/Denver"),
    ("fpk", "Fort_Peck_MT", "Fort Peck", "America/Denver"),
    ("dra", "Desert_Rock_NV", "Desert Rock", "America/Los_Angeles"),
    ("bon", "Bondville_IL", "Bondville", "America/Chicago"),
    ("gwn", "Goodwin_Creek_MS", "Goodwin Creek", "America/Chicago"),
    ("sxf", "Sioux_Falls_SD", "Sioux Falls", "America/Chicago"),
    ("psu", "Penn_State_PA", "Penn State", "America/New_York"),
]
BASE = "https://gml.noaa.gov/aftp/data/radiation/surfrad/"


def pull(prefix, path, name, tz):
    records = {}
    urls = []
    for j in range(346, 352):
        url = f"{BASE}{path}/2026/{prefix}26{j}.dat"
        urls.append(url)
        r = requests.get(url, timeout=35)
        r.raise_for_status()
        lines = r.text.splitlines()
        lat, lon = map(float, lines[1].split()[:2])
        for row in lines[2:]:
            x = row.split()
            if len(x) < 10 or int(x[9]) != 0:
                continue
            if int(x[0]) != 2026 or int(x[1]) != j:
                raise ValueError(url)
            stamp = dt.datetime(2026, *map(int, x[2:6]), tzinfo=dt.timezone.utc)
            # SURFRAD timestamps END the 1-minute averaging intervals.
            start = (stamp - dt.timedelta(minutes=1)).astimezone(ZoneInfo(tz))
            if not 12 <= start.day <= 16:
                continue
            if start in records:
                raise ValueError("duplicate minute")
            flux = float(x[8])
            if -50 < flux < 1700:
                records[start] = max(0, flux)
    days = {}
    for d in range(12, 17):
        start = dt.datetime(2026, 12, d, tzinfo=ZoneInfo(tz))
        values = [records.get(start + dt.timedelta(minutes=m)) for m in range(1440)]
        valid = [v for v in values if v is not None]
        # Complete cases only. Never fill a missing daylight minute with zero.
        days[start.date().isoformat()] = [
            round(sum(valid) / 60, 3) if len(valid) == 1440 else None,
            len(valid),
        ]
    print(name, lat, lon, days, flush=True)
    return dict(name=name, lat=lat, lon=lon, zone=tz, obs=days, files=urls)


if __name__ == "__main__":
    out = [pull(*s) for s in STATIONS]
    (OUT / "stations.js").write_text(
        "window.stations=" + json.dumps(out, indent=2) + ";\n"
    )
