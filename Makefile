.PHONY: all data pipeline screenshots deliverables dashboard-screenshots frontend-data test clean api web web-live templates

all: data pipeline

data:
	python data/generate_data.py

pipeline:
	python -m close_pack

screenshots:
	python docs/generate_screenshots.py

deliverables: pipeline
	mkdir -p deliverables
	cp output/kpi_dashboard.xlsx output/variance_analysis.xlsx output/close_checklist.xlsx deliverables/

dashboard-screenshots: deliverables
	python docs/generate_dashboard_screenshots.py

frontend-data: deliverables
	python scripts/export_frontend_data.py

test:
	python -m unittest discover -s tests -v

clean:
	rm -f data/close_pack.db
	rm -rf output/*.xlsx

# --- V2: live report generation (local) -------------------------------------
# Terminal 1:  make api         (stateless Python API on http://localhost:8000)
# Terminal 2:  make web-live    (Vite on http://localhost:5173, pointed at the API)
# `make web` runs the static, sample-only app (no API configured).

API_PORT ?= 8000

api:
	python -m uvicorn app.main:app --host 127.0.0.1 --port $(API_PORT)

web:
	cd frontend && npm run dev

web-live:
	cd frontend && VITE_REPORT_API_URL=http://localhost:$(API_PORT) npm run dev

templates:
	python scripts/generate_input_templates.py
