# Monta as telas com Node e serve tudo, telas e API, pelo mesmo endereço.
FROM node:22-alpine AS telas
WORKDIR /telas
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=telas /telas/dist ./static
RUN useradd --no-create-home lsa
USER lsa
EXPOSE 4340
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-4340}"]
