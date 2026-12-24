import pytest


@pytest.mark.parametrize("assistant_text", ["", "Calculating"])
def test_template_formats_tool_request_with_optional_text(assistant_text):
    pytest.importorskip("langchain_core")
    from poml.integration.langchain import LangchainPomlTemplate

    intro = f'<p speaker="ai">{assistant_text}</p>' if assistant_text else ""
    markup = (
        f"<poml>{intro}"
        '<tool-request id="call_456" name="calculate" '
        """parameters="{{ { expression: '2 + 2' } }}" />"""
        '<tool-response id="call_456" name="calculate">4</tool-response>'
        "</poml>"
    )

    request, response = LangchainPomlTemplate.from_template(markup).format().messages

    assert request.content == assistant_text
    assert request.tool_calls[0]["name"] == "calculate"
    assert request.tool_calls[0]["args"] == {"expression": "2 + 2"}
    assert request.tool_calls[0]["id"] == response.tool_call_id == "call_456"
    assert response.content == "4"
