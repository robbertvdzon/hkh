FROM python:3.13-slim AS cms
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["sh","-ec","python cms.py && exec gunicorn --bind 0.0.0.0:8080 --threads 4 --timeout 120 cms:app"]

FROM cms AS export
RUN python render.py /site

FROM nginxinc/nginx-unprivileged:stable-alpine AS web
COPY --from=export /site /opt/seed
COPY admin /opt/admin
COPY nginx.conf /etc/nginx/conf.d/default.conf

