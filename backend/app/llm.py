"""Language model access behind a small interface, with a local Ollama implementation."""

from typing import Any, Protocol

import httpx


class LLMUnavailableError(Exception):
    """The model server could not be reached, timed out or returned an error status."""


class LLMResponseError(Exception):
    """The model server answered, but not in the expected shape."""


class LLMClient(Protocol):
    """What the generation step needs from a language model."""

    model_name: str

    def complete(self, system: str, user: str, json_schema: dict[str, Any]) -> str:
        """Return the model's reply as text. The reply should be JSON matching the schema."""
        ...


class OllamaClient:
    """Calls a model served by Ollama on this machine. No text leaves the computer."""

    def __init__(
        self,
        base_url: str,
        model_name: str,
        timeout_seconds: float,
        temperature: float,
        context_tokens: int,
        max_output_tokens: int,
    ) -> None:
        self.model_name = model_name
        self._client = httpx.Client(base_url=base_url, timeout=timeout_seconds)
        self._options = {
            # Temperature 0 makes the model pick the most likely token, so answers
            # are as repeatable as possible.
            "temperature": temperature,
            "num_ctx": context_tokens,
            # Upper bound on the reply, so a runaway generation cannot block a request.
            "num_predict": max_output_tokens,
        }

    def complete(self, system: str, user: str, json_schema: dict[str, Any]) -> str:
        payload = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "stream": False,
            # Structured output: Ollama constrains the reply to this JSON schema.
            "format": json_schema,
            "options": self._options,
        }
        try:
            response = self._client.post("/api/chat", json=payload)
            response.raise_for_status()
        except httpx.HTTPError as error:
            raise LLMUnavailableError(str(error)) from error
        try:
            content = response.json()["message"]["content"]
        except (ValueError, KeyError, TypeError) as error:
            raise LLMResponseError("Unexpected response from the model server") from error
        if not isinstance(content, str):
            raise LLMResponseError("Unexpected response from the model server")
        return content
