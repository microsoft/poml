from pathlib import Path

from poml.integration.langchain import LangchainPomlTemplate


def test_output_schema_object_keys_are_not_langchain_variables(tmp_path: Path, monkeypatch):
    template_file = tmp_path / "prompt.poml"
    template_file.write_text("""<poml>
        <system-msg>Extract the event information.</system-msg>
        <human-msg>Alice and Bob are going to a science fair on Friday.</human-msg>
        <output-schema>
            z.object({
                name: z.string(),
                date: z.string(),
                participants: z.array(z.string()),
            });
        </output-schema>
        </poml>""")
    monkeypatch.setattr("poml.integration.langchain.poml_formatter", lambda *args, **kwargs: [])

    template = LangchainPomlTemplate.from_file(template_file)

    assert template.input_variables == []
    assert template.invoke({}).messages == []


def test_poml_expressions_remain_langchain_variables():
    template = LangchainPomlTemplate.from_template("<human-msg>{{name}}</human-msg>")

    assert template.input_variables == ["name"]
