FROM node:22-slim AS client
WORKDIR /client
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /game
COPY backend/requirements.txt requirements.txt
RUN python -m pip install --no-cache-dir -r requirements.txt && useradd -m player
COPY backend/ backend/
COPY --from=client /client/dist frontend/dist
COPY --from=client /client/src/catalog.json frontend/src/catalog.json
COPY --from=client /client/src/signatures.json frontend/src/signatures.json
USER player
EXPOSE 8000
CMD ["python","-m","uvicorn","backend.main:app","--host","0.0.0.0","--port","8000","--workers","1","--ws-max-size","2048","--no-access-log"]
