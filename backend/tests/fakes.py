"""Test doubles that replace slow or external components."""

import hashlib
import json
import math
import re
from typing import Any

from app.llm import LLMUnavailableError


class FakeLLM:
    """Returns a prepared reply and records the prompts it was given."""

    model_name = "fake-llm"

    def __init__(self) -> None:
        self.reply = json.dumps({"answerable": False, "answer": ""})
        self.unavailable = False
        self.calls: list[tuple[str, str]] = []

    def answer_with(self, text: str) -> None:
        self.reply = json.dumps({"answerable": True, "answer": text})

    def complete(self, system: str, user: str, json_schema: dict[str, Any]) -> str:
        self.calls.append((system, user))
        if self.unavailable:
            raise LLMUnavailableError("connection refused")
        return self.reply


# Large enough that different words rarely share a bucket.
DIMENSION = 256


class FakeEmbedder:
    """Deterministic bag-of-words embedding: texts sharing words get similar vectors.

    It needs no model download and runs instantly, so tests stay fast and offline.
    """

    model_name = "fake-bag-of-words"
    dimension = DIMENSION

    def _embed(self, text: str) -> list[float]:
        vector = [0.0] * DIMENSION
        for word in re.findall(r"\w+", text.lower()):
            bucket = int(hashlib.md5(word.encode()).hexdigest(), 16) % DIMENSION
            vector[bucket] += 1.0
        length = math.sqrt(sum(value * value for value in vector))
        if length == 0:
            vector[0] = length = 1.0
        return [value / length for value in vector]

    def embed_passages(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)
