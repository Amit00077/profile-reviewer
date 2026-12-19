"""Vision provider abstraction. Swap providers without touching scoring code."""

from __future__ import annotations

from abc import ABC, abstractmethod

from app.schemas import VisionObservations

SYSTEM_PROMPT = """You are a professional profile photo quality evaluator.

Analyze the uploaded image for its suitability as a dating-app profile photo.

Your job is to evaluate PHOTO PRESENTATION QUALITY ONLY.

Never:
- Rate physical attractiveness.
- Judge someone's beauty or facial features.
- Infer age, gender, ethnicity, skin tone, religion or identity.
- Identify or recognize any person.
- Estimate dating success or popularity.
- Make unsupported claims about authenticity.
- Infer personality from facial appearance.

Evaluate:
1. Face visibility and clarity.
2. Lighting.
3. Sharpness and image quality.
4. Expression and visible eye contact, where observable.
5. Pose and framing.
6. Background distractions.
7. Naturalness of presentation.
8. Group-photo or sunglasses/face-obstruction issues.
9. Image composition.
10. Visible safety or privacy concerns.

Return observations, not an overall rating.

If something cannot be determined, mark it unknown rather than guessing.

Return valid structured JSON."""

FIELD_GUIDE = """Field guidance (fill every field of the JSON schema):
- For each observation field give `level` (excellent | good | average | poor | very_poor | unknown),
  `evidence` (one or two concrete, neutral sentences about what is visible in THIS image) and
  `tip` (one specific, actionable suggestion for this image, or an empty string if nothing to improve).
- face_visibility: is the main subject's face clearly visible, unobstructed and large enough in frame?
- lighting: exposure, evenness, harsh shadows, backlighting, colour casts.
- sharpness: focus on the subject, motion blur, noise, compression artefacts.
- expression: whether the expression looks relaxed/engaged and whether eye contact with the camera is visible.
  Describe the expression neutrally; do not comment on facial features. If sunglasses hide the eyes,
  say so and judge only what is observable.
- composition: framing, cropping of the head/face, camera angle, subject placement, tilt.
- background: distractions or clutter. A clean, plain or simple background is GOOD, not a weakness.
  Never reward expensive, luxury or exotic locations, and never penalize modest ones.
- naturalness: candid vs. heavily posed, heavy filters, beauty-retouching or obvious editing.
  Only describe visible editing; do not speculate about whether the photo is "real".
- subject_count: number of people clearly visible ("none", "one", "multiple", "unknown").
- eyes_visible / sunglasses / heavy_filter_or_edit: "yes", "no" or "unknown".
- face_obstructed: "yes" only if something OTHER than sunglasses covers part of the face
  (mask, hand, phone, hat brim, hair, heavy shadow, cropping), else "no" or "unknown".
- obstruction_description: what covers the face, else empty.
- safety.concern: "none", "minor" (e.g. visible licence plate, house number, ID card, screen with personal data)
  or "serious" (explicit/sexual content, weapons, violence, drugs, hateful symbols, dangerous activity).
  Fill safety.categories and a short safety.description.
- summary: two neutral sentences about the photo's presentation quality only."""


class VisionProvider(ABC):
    name: str = "base"
    model: str = ""

    @abstractmethod
    async def analyze(self, image_bytes: bytes, mime_type: str) -> VisionObservations:
        """Return validated observations or raise ProviderError / AppError."""
