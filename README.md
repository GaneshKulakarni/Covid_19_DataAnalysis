# ☣ COVID-19 Data Analysis & Visualization Dashboard
### Flask-based Data Science Mini-Project

> An end-to-end analytical web dashboard built with Flask, Pandas, NumPy, and Chart.js  
> covering time-series trends, country comparisons, statistical correlations, and heatmaps.

---

## 📁 Project Structure

```
covid19_analysis/
├── app.py                  # Flask application & API routes
├── requirements.txt        # Python dependencies
├── README.md
├── data/
│   ├── __init__.py
│   └── covid_data.py       # Data generation & analysis engine
├── templates/
│   └── index.html          # Single-page dashboard template
└── static/
    ├── css/
    │   └── style.css       # Dark industrial theme
    └── js/
        └── charts.js       # Chart.js visualizations
```

---

## 🛠 Tech Stack

| Layer        | Technology                         |
|-------------|-------------------------------------|
| Backend      | Python 3.x, Flask 3.0              |
| Data Science | Pandas, NumPy, SciPy               |
| Visualization| Chart.js 4.4 (CDN)                 |
| Styling      | Custom CSS3, Google Fonts          |
| Data         | Simulated realistic COVID patterns |

---

## ⚙️ Setup & Installation

### 1. Clone / Download the project
```bash
cd covid19_analysis
```

### 2. Create a virtual environment (recommended)
```bash
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Mac/Linux:
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the application
```bash
python app.py
```

### 5. Open in browser
```
http://127.0.0.1:5000
```

---

## 📊 Features & Visualizations

| # | Feature                          | Chart Type              |
|---|----------------------------------|-------------------------|
| 1 | Global KPI Summary Cards         | Animated counters       |
| 2 | Time-Series Case/Death Trends    | Line Chart (gradient)   |
| 3 | Weekly Aggregation               | Bar Chart               |
| 4 | Top 10 Countries Ranking         | Horizontal Bar          |
| 5 | Continental Breakdown            | Doughnut Chart          |
| 6 | Country Stats Table              | Interactive HTML Table  |
| 7 | Vaccination vs Recovery Rate     | Scatter Plot            |
| 8 | Multi-Country Profile            | Radar Chart             |
| 9 | Monthly Case Heatmap             | Custom CSS Heatmap      |
|10 | Death Rate vs Cases/Million      | Bubble Chart            |
|11 | Global Case Outcomes             | Pie Chart               |
|12 | Vaccination Progress             | Horizontal Bar          |

---

## 🔌 REST API Endpoints

| Endpoint             | Method | Description                       |
|----------------------|--------|-----------------------------------|
| `/`                  | GET    | Main dashboard page               |
| `/api/summary`       | GET    | Global totals                     |
| `/api/countries`     | GET    | Per-country statistics            |
| `/api/timeseries`    | GET    | Date-wise data (?country=USA)     |
| `/api/weekly`        | GET    | Weekly aggregation (?country=...)  |
| `/api/continents`    | GET    | Continent-level breakdown         |
| `/api/top`           | GET    | Top N countries (?metric=...&n=10)|
| `/api/correlation`   | GET    | Correlation dataset               |
| `/api/heatmap`       | GET    | Monthly heatmap (?country=USA)    |
| `/api/countries_list`| GET    | List of all country names         |

---

## 📈 Data Science Concepts Used

- **Wave Modeling** — Gaussian superposition for simulating epidemic waves
- **Time-Series Analysis** — Rolling aggregations, weekly resampling
- **Statistical Metrics** — CFR (Case Fatality Rate), Cases/Million, Vax%
- **Correlation Analysis** — Vaccination rate vs recovery rate scatter
- **Normalization** — Radar chart multi-metric normalization
- **Data Aggregation** — Continent-level groupby and reduce

---

## 🎓 Academic Notes

This project demonstrates:
- RESTful API design with Flask
- Data pipeline with Pandas + NumPy
- Frontend-backend separation via JSON APIs
- Responsive dashboard design
- Multiple chart types for different analytical perspectives

*Data is synthetically generated to simulate realistic COVID-19 patterns  
for educational/academic purposes.*
