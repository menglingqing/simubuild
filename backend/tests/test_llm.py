from app.agents.llm import parse_json_response, LLMFormatError

def test_parse_json_plain():
    result = parse_json_response('{"key": "value"}')
    assert result == {"key": "value"}

def test_parse_json_with_markdown_fence():
    result = parse_json_response('```json\n{"key": "value"}\n```')
    assert result == {"key": "value"}

def test_parse_json_garbage_raises():
    try:
        parse_json_response("not json at all")
        assert False, "Should have raised"
    except LLMFormatError:
        pass
