# Stage 1: Build React frontend
FROM node:22-slim AS client

WORKDIR /client

COPY frontend/package*.json ./

RUN npm ci --no-fund --no-audit

COPY frontend/ ./

RUN npm run build


# Stage 2: Python FastAPI backend
FROM python:3.12-slim

WORKDIR /game

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV PORT=8000
ENV DATABASE_URL=sqlite:////game/data/punju.db

COPY backend/requirements.txt requirements.txt

RUN python -m pip install --upgrade pip setuptools wheel

RUN python -m pip install --no-cache-dir -r requirements.txt

RUN useradd -m player

COPY backend/ backend/

COPY --from=client /client/dist frontend/dist

COPY --from=client /client/src/catalog.json frontend/src/catalog.json

COPY --from=client /client/src/signatures.json frontend/src/signatures.json

# Create database directory and grant permissions
RUN mkdir -p /game/data && \
    chown -R player:player /game

# Run as non-root user
USER player

EXPOSE 8000

CMD ["sh", "-c", "exec python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --ws-max-size 2048 --no-access-log"]