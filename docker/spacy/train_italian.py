"""Build the pinned Italian spaCy pipeline from verified Universal Dependencies data."""

import hashlib
import os
import random
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

# Prevent BLAS from oversubscribing the cores of the build machine.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["VECLIB_MAXIMUM_THREADS"] = "1"

import spacy
from spacy.training import Example
from spacy.training.converters import conllu_to_docs
from spacy.util import fix_random_seed, minibatch


VERSION = "1.0.0"
UD_RELEASE = "r2.18"
MODEL_PATH = Path(sys.prefix, "share", "arsnova", f"it_arsnova_pos-{VERSION}")
SOURCE = "https://raw.githubusercontent.com/UniversalDependencies"
CORPORA = {
    "MarkIT": "4f6fc3423acb00d49e1e167bd21b11ebbc23e22275fd6f5eeb4d75cfbbccc5c6",
    "ParlaMint": "2b83d41e5eacfab1511245e9032a12a412d273cbb153bcdef2cc5ac793d91aea",
}


def corpus(corpus_name, sha256, split="train", data_dir=None):
    name = corpus_name.lower()
    cached = Path(data_dir, f"{name}-{split}.conllu") if data_dir else None
    if cached is not None:
        data = cached.read_bytes()
    else:
        url = f"{SOURCE}/UD_Italian-{corpus_name}/{UD_RELEASE}/it_{name}-ud-{split}.conllu"
        with urlopen(url, timeout=30) as response:
            data = response.read(4_000_000)
    if hashlib.sha256(data).hexdigest() != sha256:
        raise ValueError(f"Checksum mismatch for UD Italian {corpus_name} {split}")
    return data.decode("utf-8")


def train(target, data_dir=None):
    fix_random_seed(42)
    nlp = spacy.blank("it")
    nlp.meta.update(name="arsnova_pos", version=VERSION, license="CC BY-SA 4.0")
    nlp.add_pipe("morphologizer")
    nlp.add_pipe("trainable_lemmatizer")
    examples = []
    for name, sha256 in CORPORA.items():
        for doc in conllu_to_docs(corpus(name, sha256, data_dir=data_dir), n_sents=1, no_print=True):
            predicted = nlp.make_doc(doc.text)
            examples.append(Example(predicted, doc))

    optimizer = nlp.initialize(lambda: examples)
    for _ in range(18):
        random.shuffle(examples)
        for batch in minibatch(examples, size=32):
            nlp.update(batch, sgd=optimizer, drop=0.15)

    with tempfile.TemporaryDirectory(dir=target.parent) as build:
        model = Path(build, "model")
        nlp.to_disk(model)
        model.replace(target)


if __name__ == "__main__":
    if not (MODEL_PATH / "meta.json").is_file():
        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        train(MODEL_PATH, sys.argv[1] if len(sys.argv) > 1 else None)
