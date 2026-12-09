# =============================================================================
# arsnova.eu – optionaler Word-Cloud-Encoder (Story 1.14c Stufe 1)
#
# Separates Python-Image, nicht der Node-App-Container.
# Modell: intfloat/multilingual-e5-small, ONNX über Xenova. Siehe NOTICE.
#
# Basisimage: Multi-Arch-Index python:3.12-slim-bookworm, geprüft 2026-11-29 via
#   docker buildx imagetools inspect python:3.12-slim-bookworm
# =============================================================================

FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64 AS prepared

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    WORD_CLOUD_ENCODER_SOCKET_PATH=/run/wordcloud-encoder/encoder.sock \
    WORD_CLOUD_ENCODER_MODEL_DIR=/models/e5-small \
    HF_HUB_DISABLE_TELEMETRY=1

RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --gid 1000 encoder \
    && useradd --uid 1000 --gid 1000 --system --home-dir /tmp --no-create-home encoder \
    && mkdir -p /run/wordcloud-encoder /models/e5-small \
    && chown encoder:encoder /run/wordcloud-encoder /models/e5-small

COPY requirements.txt NOTICE model.sha256 ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt \
    && python -c "from pathlib import Path; from huggingface_hub import snapshot_download; snapshot_download(repo_id='Xenova/multilingual-e5-small', revision='761b726dd34fb83930e26aab4e9ac3899aa1fa78', local_dir='/models/e5-small', allow_patterns=[line.split()[1] for line in Path('model.sha256').read_text().splitlines()])" \
    && (cd /models/e5-small && sha256sum --strict --check /app/model.sha256) \
    && rm -rf /root/.cache/pip /tmp/huggingface /tmp/huggingface_hub /models/e5-small/.cache \
    && python -m pip uninstall -y setuptools \
    && python -m pip check \
    && python -m pip uninstall -y pip \
    && chown -R encoder:encoder /models/e5-small

COPY --chown=encoder:encoder embed.py server.py healthcheck.py ./
RUN chmod 0755 server.py healthcheck.py embed.py

# Debian-Sicherheitspakete nach den cachebaren Python- und Modellschichten aktualisieren.
FROM prepared AS runtime

# DLA-4975-1 (glibc) und DLA-4976-1 (util-linux) setzen die Mindestversionen.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libc6)" ge 2.36-9+deb12u15 \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' util-linux)" ge 2.38.1-5+deb12u4 \
    && rm -rf /var/lib/apt/lists/*

USER 1000:1000

HEALTHCHECK --interval=15s --timeout=3s --start-period=120s --retries=5 \
    CMD python /app/healthcheck.py

CMD ["python", "/app/server.py"]
