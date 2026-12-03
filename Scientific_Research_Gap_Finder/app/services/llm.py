from app.config import settings


def llm_status() -> dict:
    if settings.gemini_api_key:
        return {"enabled": True, "provider": "google-gemini", "model": settings.gemini_model}
    if settings.openai_api_key:
        return {"enabled": True, "provider": "openai", "model": settings.openai_model}
    return {"enabled": False, "provider": "local-hybrid-engine", "model": "deterministic-rag"}


def generate(prompt: str) -> str | None:
    if settings.gemini_api_key:
        # Support both google.genai (new SDK) and google.generativeai (installed SDK)
        try:
            from google import genai  # type: ignore

            client = genai.Client(api_key=settings.gemini_api_key)
            response = client.models.generate_content(model=settings.gemini_model, contents=prompt)
            return getattr(response, "text", None)
        except ImportError:
            pass
        except Exception as exc:
            return "LLM_ERROR: " + str(exc)

        try:
            import google.generativeai as genai_legacy  # type: ignore

            genai_legacy.configure(api_key=settings.gemini_api_key)
            model = genai_legacy.GenerativeModel(settings.gemini_model)
            response = model.generate_content(prompt)
            return getattr(response, "text", None)
        except Exception as exc:
            return "LLM_ERROR: " + str(exc)

    if settings.openai_api_key:
        try:
            from openai import OpenAI

            client = OpenAI(api_key=settings.openai_api_key)
            resp = client.chat.completions.create(
                model=settings.openai_model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.25,
            )
            return resp.choices[0].message.content
        except Exception as exc:
            return "LLM_ERROR: " + str(exc)

    return None
