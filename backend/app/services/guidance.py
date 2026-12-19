"""Plain-language guidance text, grounded in docs/RESEARCH_NOTES.md.

WHY_IT_MATTERS explains a weakness; DEFAULT_TIPS is used only when a category
was measured as weak but the model gave no image-specific tip.
"""

WHY_IT_MATTERS: dict[str, str] = {
    "face_visibility": "Viewers look for a clear view of your face first; when it's small, hidden or cut off, the photo tells them less about you.",
    "lighting": "Soft, even light shows your face naturally. Harsh shadows, backlighting or very dark exposure hide detail.",
    "sharpness": "Blur, noise or low resolution make a photo look careless or outdated, especially on large phone screens.",
    "composition": "Framing decides where the eye goes. Awkward crops, tilted angles or a tiny subject weaken the first impression.",
    "expression": "A relaxed expression and visible eye contact make a photo feel approachable; this is about presentation, not looks.",
    "background": "A busy background competes with you for attention. Simple backgrounds keep the focus on the subject.",
    "naturalness": "Heavy filters or retouching can make a photo feel less genuine and set mismatched expectations.",
    "dimensions": "Very small or oddly shaped images get upscaled or cropped by apps, which can cut off or soften your face.",
    "safety": "Some content can break app guidelines or reveal private information (plates, addresses, IDs).",
}

DEFAULT_TIPS: dict[str, str] = {
    "face_visibility": "Make your face the clear focus: fill roughly a third of the frame and keep it unobstructed.",
    "lighting": "Face a window or shoot in open shade or golden hour for soft, even light; avoid strong light behind you.",
    "sharpness": "Retake with a steady hand or timer, tap to focus on your face, and clean the lens.",
    "composition": "Keep the camera at about eye level and leave a little space above your head; avoid cropping your face.",
    "expression": "Try a relaxed, natural smile and look toward the lens.",
    "background": "Choose a less distracting background, such as a plain wall, greenery or an uncluttered room.",
    "naturalness": "Use light or no filters so the photo looks like you on a normal day.",
    "dimensions": "Upload the original photo (ideally at least 1080 px on the short side) in portrait or square orientation.",
    "safety": "Remove or crop out anything unsafe or private, such as licence plates, documents, house numbers or weapons.",
}

LEVEL_WORDS: dict[str, str] = {
    "excellent": "excellent",
    "good": "good",
    "average": "average",
    "poor": "poor",
    "very_poor": "very poor",
    "unknown": "not determinable",
}
