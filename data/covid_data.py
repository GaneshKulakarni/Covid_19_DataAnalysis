import numpy as np
import pandas as pd
from datetime import datetime, timedelta

# ─────────────────────────────────────────────
#  Realistic COVID-19 dataset generator
# ─────────────────────────────────────────────

COUNTRIES = {
    "USA":          {"pop": 331_000_000, "peak_factor": 1.0,  "vaccine_rate": 0.67},
    "India":        {"pop": 1_380_000_000,"peak_factor": 0.85, "vaccine_rate": 0.44},
    "Brazil":       {"pop": 214_000_000, "peak_factor": 0.75, "vaccine_rate": 0.80},
    "France":       {"pop": 67_000_000,  "peak_factor": 0.60, "vaccine_rate": 0.78},
    "Germany":      {"pop": 83_000_000,  "peak_factor": 0.55, "vaccine_rate": 0.75},
    "UK":           {"pop": 67_000_000,  "peak_factor": 0.65, "vaccine_rate": 0.73},
    "Italy":        {"pop": 60_000_000,  "peak_factor": 0.58, "vaccine_rate": 0.80},
    "Russia":       {"pop": 144_000_000, "peak_factor": 0.70, "vaccine_rate": 0.53},
    "Spain":        {"pop": 47_000_000,  "peak_factor": 0.62, "vaccine_rate": 0.85},
    "South Korea":  {"pop": 52_000_000,  "peak_factor": 0.40, "vaccine_rate": 0.82},
}

CONTINENT_MAP = {
    "USA": "Americas", "Brazil": "Americas",
    "India": "Asia", "South Korea": "Asia",
    "France": "Europe", "Germany": "Europe", "UK": "Europe",
    "Italy": "Europe", "Spain": "Europe",
    "Russia": "Europe",
}


def _wave_signal(dates, peaks, widths, heights):
    """Superimpose Gaussian waves to simulate COVID waves."""
    x = np.arange(len(dates))
    signal = np.zeros(len(dates))
    for p, w, h in zip(peaks, widths, heights):
        signal += h * np.exp(-0.5 * ((x - p) / w) ** 2)
    return np.clip(signal, 0, None)


def generate_timeseries():
    start = datetime(2020, 1, 22)
    end   = datetime(2023, 12, 31)
    dates = pd.date_range(start, end)
    n     = len(dates)
    records = []

    for country, meta in COUNTRIES.items():
        pf   = meta["peak_factor"]
        pop  = meta["pop"]
        vrax = meta["vaccine_rate"]

        # Daily new cases  –  multiple waves
        new_cases = _wave_signal(
            dates,
            peaks   = [80,  280, 500, 680, 830],
            widths  = [25,   40,  35,  45,  55],
            heights = [pf*3000, pf*8000, pf*14000, pf*30000, pf*22000],
        )
        noise = np.random.normal(0, new_cases * 0.08 + 50)
        new_cases = np.clip(new_cases + noise, 0, None).astype(int)

        # Cumulative cases / deaths / recoveries
        cum_cases  = np.cumsum(new_cases)
        cfr        = np.clip(np.linspace(0.035, 0.012, n) + np.random.normal(0, 0.001, n), 0.005, 0.05)
        cum_deaths = np.round(cum_cases * cfr).astype(int)
        cum_rec    = np.round(cum_cases * np.linspace(0.70, 0.96, n)).astype(int)
        cum_rec    = np.minimum(cum_rec, cum_cases - cum_deaths)

        # Vaccinations  (start mid-2021)
        vax_start  = 365 + 150
        vax_signal = np.zeros(n)
        if n > vax_start:
            vax_len = n - vax_start
            vax_signal[vax_start:] = np.clip(
                np.linspace(0, vrax * pop, vax_len) + np.random.normal(0, pop * 0.002, vax_len),
                0, vrax * pop
            )

        for i, d in enumerate(dates):
            records.append({
                "date":             d,
                "country":          country,
                "continent":        CONTINENT_MAP[country],
                "population":       pop,
                "new_cases":        int(new_cases[i]),
                "total_cases":      int(cum_cases[i]),
                "total_deaths":     int(cum_deaths[i]),
                "total_recovered":  int(cum_rec[i]),
                "vaccinated":       int(vax_signal[i]),
                "new_deaths":       int(max(0, cum_deaths[i] - (cum_deaths[i-1] if i > 0 else 0))),
            })

    df = pd.DataFrame(records)
    df["active_cases"]     = df["total_cases"] - df["total_deaths"] - df["total_recovered"]
    df["cases_per_million"]= (df["total_cases"] / df["population"] * 1_000_000).round(2)
    df["death_rate"]       = (df["total_deaths"] / df["total_cases"].replace(0, np.nan) * 100).round(3)
    df["recovery_rate"]    = (df["total_recovered"] / df["total_cases"].replace(0, np.nan) * 100).round(3)
    df["vax_pct"]          = (df["vaccinated"] / df["population"] * 100).round(2)
    return df


# ─── Pre-compute on import ───────────────────
_DF = generate_timeseries()


def get_global_summary():
    latest = _DF.groupby("country").last().reset_index()
    return {
        "total_cases":     int(latest["total_cases"].sum()),
        "total_deaths":    int(latest["total_deaths"].sum()),
        "total_recovered": int(latest["total_recovered"].sum()),
        "total_vaccinated":int(latest["vaccinated"].sum()),
        "countries":       len(latest),
        "global_cfr":      round(latest["total_deaths"].sum() / latest["total_cases"].sum() * 100, 2),
    }


def get_country_summary():
    latest = _DF.groupby("country").last().reset_index()
    return latest[[
        "country","continent","population","total_cases","total_deaths",
        "total_recovered","active_cases","vaccinated","cases_per_million",
        "death_rate","recovery_rate","vax_pct"
    ]].sort_values("total_cases", ascending=False).to_dict("records")


def get_timeseries(country=None):
    df = _DF.copy()
    if country and country != "Global":
        df = df[df["country"] == country]
    else:
        df = df.groupby("date").agg({
            "new_cases":"sum","total_cases":"sum","total_deaths":"sum",
            "total_recovered":"sum","vaccinated":"sum","new_deaths":"sum",
            "active_cases":"sum"
        }).reset_index()
    df["date"] = df["date"].dt.strftime("%Y-%m-%d")
    return df.to_dict("records")


def get_weekly_trend(country=None):
    df = _DF.copy()
    if country and country != "Global":
        df = df[df["country"] == country]
    df = df.set_index("date").resample("W")["new_cases"].sum().reset_index()
    df["date"] = df["date"].dt.strftime("%Y-%m-%d")
    return df.to_dict("records")


def get_continent_breakdown():
    latest = _DF.groupby(["country","continent"]).last().reset_index()
    cont   = latest.groupby("continent").agg(
        total_cases=("total_cases","sum"),
        total_deaths=("total_deaths","sum"),
        total_recovered=("total_recovered","sum"),
        vaccinated=("vaccinated","sum"),
    ).reset_index()
    cont["death_rate"]    = (cont["total_deaths"] / cont["total_cases"] * 100).round(2)
    cont["recovery_rate"] = (cont["total_recovered"] / cont["total_cases"] * 100).round(2)
    return cont.to_dict("records")


def get_top_countries(metric="total_cases", n=10):
    latest = _DF.groupby("country").last().reset_index()
    return latest.nlargest(n, metric)[["country", metric]].to_dict("records")


def get_correlation_data():
    latest = _DF.groupby("country").last().reset_index()
    return latest[[
        "country","cases_per_million","death_rate","recovery_rate","vax_pct","population"
    ]].to_dict("records")


def get_monthly_heatmap_data(country="USA"):
    df = _DF[_DF["country"] == country].copy()
    df["month"] = df["date"].dt.month
    df["year"]  = df["date"].dt.year
    heat = df.groupby(["year","month"])["new_cases"].sum().reset_index()
    return heat.to_dict("records")


def get_countries_list():
    return ["Global"] + sorted(_DF["country"].unique().tolist())
