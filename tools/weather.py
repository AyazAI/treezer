"""Makes the umbrella tables from NOAA's daily weather records (public domain).

Get a station file first, for example:
  curl -O https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/USW00024233.csv
  python3 tools/weather.py USW00024233.csv 2016 2025 > data/seattle.csv
"""
import csv, sys
from datetime import date, timedelta

path, first, last = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
days = {}
for row in csv.reader(open(path)):
    if row[1][:4].isdigit() and first <= int(row[1][:4]) <= last + 1 and row[5] == "":
        days.setdefault(row[1], {})[row[2]] = float(row[3]) / 10

WET = 1.0  # millimetres in a day; less than this won't soak you
out = csv.writer(sys.stdout, lineterminator="\n")
out.writerow(["month", "rain_today", "rain_yesterday", "high_c", "low_c", "warmer_than_yesterday", "wind_kmh", "rain_tomorrow"])
day = date(first, 1, 2)
yn = lambda b: "yes" if b else "no"
while day <= date(last, 12, 31):
    get = lambda n: days.get((day + timedelta(n)).strftime("%Y%m%d"), {})
    a, b, c = get(-1), get(0), get(1)
    if all("PRCP" in d and "TMAX" in d for d in (a, b, c)) and "TMIN" in b and "AWND" in b:
        out.writerow([day.strftime("%B"), yn(b["PRCP"] >= WET), yn(a["PRCP"] >= WET), round(b["TMAX"]), round(b["TMIN"]),
                      yn(b["TMAX"] > a["TMAX"]), round(b["AWND"] * 3.6), yn(c["PRCP"] >= WET)])
    day += timedelta(1)
