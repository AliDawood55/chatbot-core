FROM python:3.13.11-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MPLBACKEND=Agg MPLCONFIGDIR=/tmp/matplotlib
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
COPY apps/data-worker/requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt
COPY apps/data-worker/dataset.py apps/data-worker/charts.py apps/data-worker/model.py apps/data-worker/query.py apps/data-worker/research.py apps/data-worker/server.py ./
USER 65532:65532
EXPOSE 8000
CMD ["python", "server.py"]
