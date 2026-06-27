import json
from typing import Optional
from langchain_openai import ChatOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from langchain_core.messages import SystemMessage, HumanMessage

from app.core.config import config


class LLMFormatError(Exception):
    pass


class LLMTimeoutError(Exception):
    pass


def get_llm(temperature: float = 0.3) -> ChatOpenAI:
    return ChatOpenAI(
        model=config.deepseek_model,
        api_key=config.deepseek_api_key,
        base_url=config.deepseek_base_url,
        temperature=temperature,
        max_tokens=65536,
        timeout=120,
    )


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=30),
    retry=retry_if_exception_type((LLMTimeoutError,))
)
async def invoke_structured(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.3,
) -> str:
    """Call LLM and return raw string content. Retries on timeout only."""
    llm = get_llm(temperature=temperature)
    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=user_prompt),
    ]
    try:
        response = await llm.ainvoke(messages)
        return response.content
    except Exception as e:
        if "timeout" in str(e).lower() or "timed out" in str(e).lower():
            raise LLMTimeoutError(f"LLM timeout: {e}")
        raise


def parse_json_response(raw: str) -> dict:
    """Extract JSON object from LLM response — handles markdown code fences."""
    content = raw.strip()
    if content.startswith("```"):
        lines = content.split("\n")
        # Remove ```json and trailing ```
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].startswith("```"):
            lines = lines[:-1]
        content = "\n".join(lines)
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        # Try to find JSON object boundaries
        start = content.find("{")
        end = content.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(content[start:end+1])
        raise LLMFormatError("Failed to parse JSON from LLM response")
