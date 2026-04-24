from flask import Flask, render_template, jsonify, request
import sys, os, io
import pandas as pd
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from data.covid_data import (
    get_global_summary, get_country_summary, get_timeseries,
    get_weekly_trend, get_continent_breakdown, get_top_countries,
    get_correlation_data, get_monthly_heatmap_data, get_countries_list
)

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB max

# ── Column alias maps (auto-detect common CSV formats) ──────────────────────
ALIAS = {
    'date':           ['date','Date','DATE','observation_date','report_date','Last_Update'],
    'country':        ['country','Country','country_region','Country_Region','location','Location','COUNTRY'],
    'total_cases':    ['total_cases','Confirmed','confirmed','TotalCases','cases','Cases','cumulative_cases'],
    'new_cases':      ['new_cases','new_cases_smoothed','NewCases','daily_cases','DailyCases'],
    'total_deaths':   ['total_deaths','Deaths','deaths','TotalDeaths','cumulative_deaths'],
    'new_deaths':     ['new_deaths','new_deaths_smoothed','NewDeaths','daily_deaths'],
    'total_recovered':['recovered','Recovered','total_recovered','TotalRecovered'],
    'active_cases':   ['active','Active','active_cases','ActiveCases'],
    'vaccinated':     ['people_vaccinated','total_vaccinations','Vaccinated','vaccinated'],
    'population':     ['population','Population','pop'],
}

def detect_col(df, key):
    """Return first matching column name or None."""
    for alias in ALIAS.get(key, []):
        if alias in df.columns:
            return alias
    return None

def analyze_uploaded_csv(file_bytes):
    """Parse uploaded CSV and return structured analysis."""
    try:
        df = pd.read_csv(io.BytesIO(file_bytes))
    except Exception as e:
        return {"error": f"Could not parse CSV: {str(e)}"}

    # ── Basic info ──────────────────────────────────────────────────────────
    col_map   = {k: detect_col(df, k) for k in ALIAS}
    info = {
        "rows":    len(df),
        "columns": list(df.columns),
        "col_map": {k: v for k, v in col_map.items() if v},
        "dtypes":  {c: str(df[c].dtype) for c in df.columns},
        "missing": {c: int(df[c].isna().sum()) for c in df.columns},
        "sample":  df.head(5).fillna('').astype(str).to_dict('records'),
    }

    result = {"info": info, "charts": {}}

    # ── Convert detected numeric cols ───────────────────────────────────────
    for key in ['total_cases','new_cases','total_deaths','new_deaths',
                'total_recovered','active_cases','vaccinated','population']:
        c = col_map[key]
        if c:
            df[c] = pd.to_numeric(df[c].astype(str).str.replace(',',''), errors='coerce')

    # ── Summary stats ────────────────────────────────────────────────────────
    numeric_cols = df.select_dtypes(include='number').columns.tolist()
    stats = df[numeric_cols].describe().round(2).to_dict()
    result["stats"] = stats

    # ── Country-level aggregation ────────────────────────────────────────────
    country_col = col_map['country']
    cases_col   = col_map['total_cases']
    deaths_col  = col_map['total_deaths']
    rec_col     = col_map['total_recovered']
    vax_col     = col_map['vaccinated']
    new_col     = col_map['new_cases']

    if country_col and cases_col:
        grp = df.groupby(country_col)[cases_col].max().nlargest(15).reset_index()
        result["charts"]["top_countries"] = {
            "labels": grp[country_col].tolist(),
            "values": grp[cases_col].fillna(0).astype(int).tolist(),
            "label":  "Total Cases by Country",
        }

    if country_col and deaths_col:
        grp2 = df.groupby(country_col)[deaths_col].max().nlargest(15).reset_index()
        result["charts"]["top_deaths"] = {
            "labels": grp2[country_col].tolist(),
            "values": grp2[deaths_col].fillna(0).astype(int).tolist(),
            "label":  "Total Deaths by Country",
        }

    # ── Time-series ──────────────────────────────────────────────────────────
    date_col = col_map['date']
    if date_col:
        try:
            df[date_col] = pd.to_datetime(df[date_col], errors='coerce')
            df = df.dropna(subset=[date_col])
            ts_agg = {}
            for metric_key, metric_col in [('total_cases', cases_col), ('total_deaths', deaths_col),
                                            ('new_cases', new_col), ('vaccinated', vax_col)]:
                if metric_col and metric_col in df.columns:
                    ts = df.groupby(date_col)[metric_col].sum().reset_index()
                    ts = ts.sort_values(date_col)
                    ts_agg[metric_key] = {
                        "dates":  ts[date_col].dt.strftime('%Y-%m-%d').tolist(),
                        "values": ts[metric_col].fillna(0).astype(int).tolist(),
                    }
            result["charts"]["timeseries"] = ts_agg
        except Exception:
            pass

    # ── Outcomes pie ─────────────────────────────────────────────────────────
    if cases_col and deaths_col and rec_col:
        tot_c = int(df[cases_col].max() if country_col not in df.columns else
                    df.groupby(country_col)[cases_col].max().sum())
        tot_d = int(df[deaths_col].fillna(0).max() if country_col not in df.columns else
                    df.groupby(country_col)[deaths_col].max().sum())
        tot_r = int(df[rec_col].fillna(0).max() if country_col not in df.columns else
                    df.groupby(country_col)[rec_col].max().sum())
        result["charts"]["outcomes"] = {
            "recovered": max(0, tot_r),
            "deaths":    max(0, tot_d),
            "active":    max(0, tot_c - tot_d - tot_r),
        }

    # ── CFR & Vax stats ──────────────────────────────────────────────────────
    quick = {}
    if cases_col:
        tot = df.groupby(country_col)[cases_col].max().sum() if country_col else df[cases_col].max()
        quick['total_cases'] = int(tot) if not np.isnan(tot) else 0
    if deaths_col:
        tot = df.groupby(country_col)[deaths_col].max().sum() if country_col else df[deaths_col].max()
        quick['total_deaths'] = int(tot) if not np.isnan(tot) else 0
    if rec_col:
        tot = df.groupby(country_col)[rec_col].max().sum() if country_col else df[rec_col].max()
        quick['total_recovered'] = int(tot) if not np.isnan(tot) else 0
    if vax_col:
        tot = df.groupby(country_col)[vax_col].max().sum() if country_col else df[vax_col].max()
        quick['total_vaccinated'] = int(tot) if not np.isnan(tot) else 0
    if quick.get('total_cases') and quick.get('total_deaths'):
        quick['cfr'] = round(quick['total_deaths'] / quick['total_cases'] * 100, 3)
    result["quick"] = quick

    # ── Correlation matrix (numeric cols) ────────────────────────────────────
    if len(numeric_cols) >= 2:
        corr = df[numeric_cols[:8]].corr().round(3).fillna(0)
        result["charts"]["correlation"] = {
            "labels": list(corr.columns),
            "matrix": corr.values.tolist(),
        }

    # ── Distribution of new cases (histogram bins) ───────────────────────────
    if new_col and new_col in df.columns:
        vals = df[new_col].dropna()
        if len(vals) > 0:
            counts, edges = np.histogram(vals.clip(lower=0), bins=20)
            result["charts"]["distribution"] = {
                "bins":   [round(float(e),1) for e in edges[:-1]],
                "counts": counts.tolist(),
            }

    return result

# ─── Pages ───────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")

# ─── API Endpoints ───────────────────────────

@app.route("/api/summary")
def api_summary():
    return jsonify(get_global_summary())

@app.route("/api/countries")
def api_countries():
    return jsonify(get_country_summary())

@app.route("/api/timeseries")
def api_timeseries():
    country = request.args.get("country", "Global")
    return jsonify(get_timeseries(country))

@app.route("/api/weekly")
def api_weekly():
    country = request.args.get("country", "Global")
    return jsonify(get_weekly_trend(country))

@app.route("/api/continents")
def api_continents():
    return jsonify(get_continent_breakdown())

@app.route("/api/top")
def api_top():
    metric = request.args.get("metric", "total_cases")
    n      = int(request.args.get("n", 10))
    return jsonify(get_top_countries(metric, n))

@app.route("/api/correlation")
def api_correlation():
    return jsonify(get_correlation_data())

@app.route("/api/heatmap")
def api_heatmap():
    country = request.args.get("country", "USA")
    return jsonify(get_monthly_heatmap_data(country))

@app.route("/api/countries_list")
def api_countries_list():
    return jsonify(get_countries_list())

# ─── Upload Page & API ────────────────────────
@app.route("/upload")
def upload_page():
    return render_template("upload.html")

@app.route("/api/upload", methods=["POST"])
def api_upload():
    if 'file' not in request.files:
        return jsonify({"error": "No file part in request"}), 400
    f = request.files['file']
    if f.filename == '':
        return jsonify({"error": "No file selected"}), 400
    if not f.filename.lower().endswith('.csv'):
        return jsonify({"error": "Only CSV files are supported"}), 400
    try:
        result = analyze_uploaded_csv(f.read())
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
