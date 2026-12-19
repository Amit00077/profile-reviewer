# Scoring Methodology

PhotoScore measures **photo presentation quality**. It never measures attractiveness, never infers
demographics (age, gender, ethnicity, skin tone, religion) and never identifies anyone.

All numbers below live in one file: [`backend/app/scoring_config.py`](../backend/app/scoring_config.py).

## 1. Who decides what

| Step | Done by | Output |
|---|---|---|
| Image validation, dimensions, blur, brightness | Deterministic Python (Pillow) | `ImageMetrics` |
| Visual observations | Vision model (Gemini) | A quality **level** + evidence + tip per aspect, plus flags. **No score.** |
| Rules, caps, overrides | Deterministic Python | Final level per category |
| Points, total, verdict, target range | Deterministic Python | The score you see |

The model's output is validated against a strict Pydantic schema (`VisionObservations`). If it's
invalid, the request is retried once and then fails with `INVALID_MODEL_RESPONSE`. A score is never
fabricated.

## 2. Weights (100 points)

| Category | Weight | Source |
|---|---:|---|
| Face visibility & clarity | 20 | AI + subject/obstruction rules |
| Lighting | 15 | AI + brightness check |
| Sharpness & resolution | 15 | AI + blur + resolution caps (hybrid) |
| Composition & framing | 15 | AI + group-photo rule |
| Expression & eye contact | 10 | AI (sunglasses explained, not penalized) |
| Background quality | 10 | AI |
| Authenticity & natural presentation | 5 | AI + heavy-filter cap |
| Image dimensions | 5 | Local only |
| Safety & moderation | 5 | AI safety observation |

## 3. Level scale

| Level | Share of weight |
|---|---:|
| Excellent | 100% |
| Good | 80% |
| Average | 60% |
| Poor | 30% |
| Very poor | 0% |

`points = weight × share`, `total = Σ points`, `score = round(total / 10, 1)`.

**Unknown observations** are scored as *Average* (60%). That isn't a reward and isn't a severe
penalty. Unknown categories are listed in a notice and never shown as "weaknesses" with made-up
evidence. If 3 or more AI categories are unknown, the verdict is capped at "Recommended with improvements".

## 4. Category rules (deterministic)

| Rule | Effect |
|---|---|
| `subject_count = none` | Face visibility → Very poor; verdict override → Not recommended |
| `subject_count = multiple` | Face visibility and composition capped at Average; `MULTIPLE_PEOPLE` warning; a "Recommended" verdict is downgraded to "Recommended with improvements" |
| `face_obstructed = yes` (anything except sunglasses) | Face visibility lowered one level |
| `sunglasses = yes` | **No automatic penalty.** Expression notes that the eyes aren't visible; an info notice and a gentle suggestion |
| Laplacian variance < 20 | Sharpness capped at Poor; `BLUR_DETECTED` |
| Laplacian variance < 50 | Sharpness capped at Average |
| Short side < 320 / 480 / 720 px | Sharpness capped at Poor / Average / Good |
| Mean brightness < 40 or > 230 | Lighting capped at Average |
| `heavy_filter_or_edit = yes` | Naturalness capped at Average |
| Dimensions | Short side ≥1080 Excellent, ≥720 Good, ≥480 Average, ≥320 Poor, else Very poor; aspect ratio outside 0.5–1.5 lowers it one level |
| Safety `none` / `minor` / `serious` / `unknown` | Excellent / Average (+ privacy warning) / Very poor (+ verdict override) / Average |

Caps only ever **lower** an AI level. Local checks can't inflate a score.

Background guidance given to the model: a clean, plain background is *good*, and expensive or luxury
locations must never be rewarded.

## 5. Verdict

| Score | Verdict |
|---|---|
| 8.0 – 10 | Recommended |
| 6.0 – 7.9 | Recommended with improvements |
| < 6.0 | Not recommended as a primary profile photo |

Overrides, in priority order (each is flagged `overridden: true` with a stated reason):

1. Serious safety or moderation concern → Not recommended.
2. No person visible → Not recommended.
3. Group photo → at best "Recommended with improvements".
4. 3 or more unknown AI categories → at best "Recommended with improvements".

## 6. Recommendations and target range

- Rule-driven actions come first (safety, group photo, measured blur), followed by the weakest
  categories ordered by **points lost**. Each action is the model's image-specific tip when one exists,
  otherwise a researched default tip for that category. Good-but-not-excellent categories only get a
  tip if the model saw something specific. The list is capped at 6.
- **Target range**: *low* = current total + gain from raising the top 3 priority categories by one
  level; *high* = gain from raising every category by one level (capped at 10). It's presented as an
  estimate, not a promise.

## 7. Comparison ranking (bonus)

Each photo is analyzed independently by the same pipeline. The sort key is: not blocked by a
safety/no-person override → score → face-visibility points → sharpness + lighting points → upload
order. Explanations list the categories with the largest point differences. No face recognition or
identity matching is used, and the system never claims the photos show the same person.

## 8. Blur heuristic

Variance of the Laplacian (Pech-Pacheco et al., 2000), computed on a grayscale copy downscaled to
1024 px on the long side so the value doesn't depend on resolution. A 3×3 kernel is applied with
Pillow (`offset=128`, results clipped to 0–255, which slightly compresses very strong edges). The
thresholds (20 / 50) are deliberately conservative so shallow depth-of-field portraits (blurred
background, sharp face) aren't punished. This is a heuristic, which is why it can only cap the AI's
judgment.

## 9. Fairness considerations

- The prompt forbids attractiveness, beauty, demographic inference, identity, personality inference and
  popularity prediction.
- The evaluated categories are things the user can change: light, framing, focus, background, filters.
- Expression is about visible engagement, not facial features; sunglasses aren't penalized.
- Location, clothing cost or luxury are never rewarded.
- The UI always shows the fairness statement and the raw observations behind the score.

## 10. Limitations

- Vision models can still be inconsistent or wrong. Temperature is low (0.2) but results can vary
  slightly between runs of the same photo. The deterministic layer makes the *math* reproducible, not
  the observations.
- The weights come from photography guidance and expert advice, not from an outcome study. The score
  doesn't predict matches or dating success.
- The blur and brightness thresholds were calibrated on synthetic images and common photo-quality
  heuristics, not on a labeled dataset.
- Cultural norms around expression and presentation vary. "Natural smile" advice isn't universal.
- The safety screening depends on the model and isn't a full moderation system.
