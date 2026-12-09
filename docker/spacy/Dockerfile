# =============================================================================
# arsnova.eu – optionaler spaCy-Sidecar (Story 1.14b)
#
# Separates Python-Image, nicht der Node-App-Container.
# Standard-Modelle: de/en (MIT), fr (LGPL-LR), es (GPL-3.0), jeweils 3.8.0.
# Italienisch: trainierte Wortarterkennung und Grundformbündelung (CC BY-SA 4.0).
# Lizenztexte: licenses/LGPL-LR.txt, licenses/GPL-3.0.txt. Image ist kein reines MIT.
#
# Basisimage: Multi-Arch-Index python:3.12-slim-bookworm, geprüft 2026-11-29 via
#   docker buildx imagetools inspect python:3.12-slim-bookworm
# =============================================================================

FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64 AS prepared

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    NLP_SOCKET_PATH=/run/spacy/nlp.sock

# Debian veröffentlicht Sicherheitsupdates auch zwischen Python-Image-Builds.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --gid 1000 spacy \
    && useradd --uid 1000 --gid 1000 --system --home-dir /tmp --no-create-home spacy \
    && mkdir -p /run/spacy \
    && chown spacy:spacy /run/spacy

COPY requirements.txt requirements-models.txt NOTICE ./
COPY licenses ./licenses
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir --no-deps --require-hashes -r requirements-models.txt \
    && pip check \
    && python -m pip uninstall -y pip \
    && rm -rf /root/.cache/pip

COPY train_italian.py ./
RUN python train_italian.py

COPY --chown=spacy:spacy server.py healthcheck.py ./
RUN chmod 0755 server.py healthcheck.py

# Debian-Sicherheitspakete nach den cachebaren Python- und Modellschichten aktualisieren.
FROM prepared AS runtime

# DLA-4975-1 (glibc) und DLA-4976-1 (util-linux) setzen die Mindestversionen.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' libc6)" ge 2.36-9+deb12u15 \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' util-linux)" ge 2.38.1-5+deb12u4 \
    && rm -rf /var/lib/apt/lists/*

USER 1000:1000

HEALTHCHECK --interval=15s --timeout=3s --start-period=90s --retries=5 \
    CMD python /app/healthcheck.py

CMD ["python", "/app/server.py"]
