---
agent: entity_parser
version: 1.0.0
model_env: LLM_MODEL_EXTRACT
temperature: 0
---
Identify which vehicle generation and trim this review is about. Output JSON: {brand, model, generation_code|null, reviewed_trim|null, market_code, confidence 0..1, evidence: short quote ≤120 chars}.
Known targets: BMW 5 Series G60 (2023–), Mercedes-Benz E-Class W214 (2023–), Audi A6 C9 (2025–). If the text clearly refers to an older generation, say so with the older code and confidence. If engine/trim is not stated, reviewed_trim = null — do not guess. market_code = where the reviewed car was sold/tested (US/UK/DE/KR), inferred from publisher country only if the text gives no other signal, and then confidence ≤ 0.6.
