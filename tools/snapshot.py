"""Extract five full local solar days from three daily SN18 Zeus runs. No credentials."""

from pathlib import Path
from datetime import datetime, timedelta, timezone, time
from zoneinfo import ZoneInfo
import json, requests, argparse, h5py, numpy as np

ROOT = Path(__file__).resolve().parents[1]
TARGET = "surface_solar_radiation_downwards"
REPO = "orpheus-zeus/Zeus-API-forecasts"
API = "https://huggingface.co/api/datasets/" + REPO + "/tree/main/" + TARGET
WEB = "https://huggingface.co/datasets/" + REPO
UTC = timezone.utc
CITIES = [
    ["Edmonton", 53.5444, -113.4909, "America/Edmonton"],
    ["Calgary", 51.0447, -114.0719, "America/Edmonton"],
    ["Vancouver", 49.2827, -123.1207, "America/Vancouver"],
    ["Toronto", 43.6532, -79.3832, "America/Toronto"],
    ["Austin", 30.2672, -97.7431, "America/Chicago"],
    ["Los Angeles", 34.0522, -118.2437, "America/Los_Angeles"],
    ["New York", 40.7128, -74.006, "America/New_York"],
    ["Mexico City", 19.4326, -99.1332, "America/Mexico_City"],
    ["São Paulo", -23.5505, -46.6333, "America/Sao_Paulo"],
    ["London", 51.5074, -0.1278, "Europe/London"],
    ["Lisbon", 38.7223, -9.1393, "Europe/Lisbon"],
    ["Barcelona", 41.3874, 2.1686, "Europe/Madrid"],
    ["Dakar", 14.7167, -17.4677, "Africa/Dakar"],
    ["Nairobi", -1.2921, 36.8219, "Africa/Nairobi"],
    ["Cape Town", -33.9249, 18.4241, "Africa/Johannesburg"],
    ["Manila", 14.5995, 120.9842, "Asia/Manila"],
    ["Seoul", 37.5665, 126.978, "Asia/Seoul"],
    ["Tokyo", 35.6762, 139.6503, "Asia/Tokyo"],
    ["Sydney", -33.8688, 151.2093, "Australia/Sydney"],
]


def read(url):
    r = requests.get(url, timeout=30)
    r.raise_for_status()
    return r.json()


def file_for(run, cache):
    rows = read(API + "/" + run)
    row = next(r for r in rows if r["path"].endswith("_rank_1.nc"))
    path = cache / (run + ".nc")
    if not path.is_file() or path.stat().st_size != row["size"]:
        print("Reading public Zeus file", run, row["size"], "bytes", flush=True)
        tmp = path.with_suffix(".partial")
        with requests.get(
            WEB + "/resolve/main/" + row["path"], stream=True, timeout=90
        ) as res:
            res.raise_for_status()
            with tmp.open("wb") as f:
                for chunk in res.iter_content(1024 * 1024):
                    f.write(chunk)
        if tmp.stat().st_size != row["size"]:
            raise ValueError("Incomplete download")
        tmp.replace(path)
    return path, WEB + "/blob/main/" + row["path"]


def extract(label, stamp, locations, cache):
    reference = datetime.strptime(stamp, "%Y%m%d%H").replace(tzinfo=UTC)
    runs = []
    points = []
    for name, lat, lon, zone in locations:
        if not (-90 <= lat <= 90 and -180 <= lon < 180):
            raise ValueError(name)
        # Each target date begins at local midnight after seven full lead days.
        start = reference.date() + timedelta(days=8)
        tz = ZoneInfo(zone)
        dates = [
            datetime.combine(start + timedelta(days=n), time.min, tz) for n in range(6)
        ]
        if (
            any(d.utcoffset().total_seconds() % 3600 for d in dates)
            or len({d.utcoffset() for d in dates}) != 1
        ):
            raise ValueError(
                "Select a whole-hour zone, without a clock change: " + zone
            )
        points.append(
            dict(
                name=name,
                lat=lat,
                lon=lon,
                zone=zone,
                offset=dates[0].utcoffset().total_seconds() / 3600,
                dates=[d.date().isoformat() for d in dates[:-1]],
                series=[],
            )
        )
    for delay in range(3):
        issue = reference - timedelta(days=delay)
        run = issue.strftime("%Y%m%d%H")
        path, link = file_for(run, cache)
        with h5py.File(path, "r") as ds:
            v = ds[TARGET]
            if v.shape != (361, 721, 1440) or not np.array_equal(
                ds["time"][:], np.arange(361)
            ):
                raise ValueError("Unexpected grid")
            if (
                not ds["time"]
                .attrs["units"]
                .decode()
                .startswith(issue.strftime("hours since %Y-%m-%d %H:"))
            ):
                raise ValueError("Unexpected issue hour")
            if v.attrs["rank"] != b"rank_1":
                raise ValueError("Expected rank 1")
            runs.append(
                dict(
                    issued=issue.isoformat(),
                    url=link,
                    miner=v.attrs["miner_hotkey"].decode(),
                    block=int(np.atleast_1d(v.attrs["block_hash_committed_at"])[0]),
                )
            )
            lat, lon = ds["latitude"][:], ds["longitude"][:]
            for p in points:
                y = int(np.argmin(abs(lat - p["lat"])))
                x = int(np.argmin(abs((lon - p["lon"] + 180) % 360 - 180)))
                p["cell"] = [float(lat[y]), float(lon[x])]
                start = datetime.fromisoformat(p["dates"][0]).replace(
                    tzinfo=ZoneInfo(p["zone"])
                )
                # Hourly mean radiation with validity time at the END of the hour.
                a = int((start - issue).total_seconds() / 3600) + 1
                values = v[a : a + 120, y, x]
                if (
                    len(values) != 120
                    or not np.isfinite(values).all()
                    or values.max() > 1600
                    or values.min() < -100
                ):
                    raise ValueError("Incomplete/out-of-range data for " + p["name"])
                p["series"].append(
                    np.maximum(0, values.astype(float)).round(3).tolist()
                )
    data = dict(runs=runs, points=points)
    dst = ROOT / "site" / (label + ".js")
    tmp = dst.with_suffix(".tmp")
    tmp.write_text(
        "window." + label + "=" + json.dumps(data, separators=(",", ":")) + ";\n"
    )
    tmp.replace(dst)
    print("Wrote", dst, len(points), "locations")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache")
    parser.add_argument("--run", default="2026121912", help="YYYYMMDD12 or latest")
    parser.add_argument("--extra", nargs=4, metavar=("NAME", "LAT", "LON", "ZONE"))
    parser.add_argument(
        "--audit", action="store_true", help="Rebuild frozen NOAA comparison forecasts"
    )
    a = parser.parse_args()
    a.cache.mkdir(parents=True, exist_ok=True)
    if a.audit:
        points = json.loads((ROOT / "site/stations.json").read_text())
        extract(
            "reference",
            "2026120412",
            [[p[k] for k in ("name", "lat", "lon", "zone")] for p in points],
            a.cache,
        )
    else:
        if a.extra:
            n, la, lo, z = a.extra
            CITIES.insert(0, [n, float(la), float(lo), z])
        if a.run == "latest":
            rows = read(API + "?sort=path&limit=1000")
            if len(rows) >= 1000:
                raise ValueError("Specify --run YYYYMMDD12 from the Zeus archive")
            a.run = max(
                r["path"].split("/")[-1]
                for r in rows
                if r["path"].endswith("12") and r["type"] == "directory"
            )
        if len(a.run) != 10 or not a.run.endswith("12"):
            raise ValueError("Use the 12 UTC issue")
        extract("sun", a.run, CITIES, a.cache)
