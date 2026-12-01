from eccho_ai.core.variables import _AppVars


def test_openrouter_defaults():
    v = _AppVars()
    assert v.OPENROUTER_BASE_URL == "https://openrouter.ai/api/v1"
    # google/gemini-2.5-flash left OpenRouter on 2026-12-01.
    assert v.GUARDRAIL_MODEL == "z-ai/glm-5.3-flash"
    # DeepSeek Flash: about 3x faster than GLM 5.3 Flash on the classifier, same results.
    assert v.CLASSIFIER_MODEL == "~deepseek/deepseek-flash-latest"
    assert v.EXTRACT_MODEL == "z-ai/glm-5.3-flash"
    assert v.VISION_MODEL == "z-ai/glm-5.3-flash"
    assert v.IMAGE_MODEL == "google/gemini-2.5-flash-image"
    assert not hasattr(v, "CUSTOMER_CLASSIFIER_PROVIDER")
