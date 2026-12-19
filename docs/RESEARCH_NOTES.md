# Research Notes

These are short notes on the guidance that shaped the categories, weights and tips. Sources are a
mix of dating-app guidance, photography practice and image-processing literature. Several are
secondary or commercial sources, flagged below. None of them validates a numeric scoring formula;
the weights are a reasoned judgment call (see *Limitations* in `SCORING_METHODOLOGY.md`).

## Sources and findings used

1. **Hinge: profile refresh guide and "Top Photo"**
   - https://hinge.co/press/profile-refresh-guide
   - https://help.hinge.co/hc/en-us/articles/26558052212627-What-is-Top-Photo
   - Finding: Hinge ranks a user's own photos with an ML model (Top Photo). Guidance stresses that
     photos should represent you accurately.
   - Used for: the *authenticity/naturalness* category, and the decision to rank only a user's own
     photos against each other in the comparison feature.

2. **Hinge's Director of Relationship Science, via a profile checklist (secondary)**
   - https://theeverygirl.com/hinge-expert-dating-app-profile-checklist/
   - Finding: lead with a clear solo shot; keep stylized shots (e.g. sunglasses) and group photos for
     later in the profile; too many group photos is a common mistake.
   - Used for: the *group photo* rule (flag plus cap, "use a solo photo as primary") and treating
     sunglasses as a note and suggestion rather than a penalty.

3. **Dating-photo photographer guide (practitioner)**
   - https://eddie-hernandez.com/online-dating-photos-intro/
   - Finding: don't use a group photo as the main photo.
   - Used for: confirms the group-photo rule.

4. **Snappr analysis of 3,000 dating photos (commercial, secondary)**
   - https://www.snappr.com/blog/bathing-suits-pets-sunglasses-how-men-and-women-have-different-dating-profile-pics
   - Finding: about 8% of main photos use sunglasses, and eye contact is a large part of what a face
     photo communicates.
   - Used for: the *expression & eye contact* category (10 points) and the "eyes not visible" explanation.

5. **First-impression research on profile images**
   - White, Sutherland & Burton (2017), *Choosing face: The curse of self in profile image selection*,
     Cognitive Research: Principles and Implications.
     https://link.springer.com/article/10.1186/s41235-017-0058-3
   - Finding: people often choose sub-optimal photos of themselves, while others pick more favorable
     images of them.
   - Used for: the case for an external, explainable second opinion, and the multi-photo
     comparison feature.
   - Psychology Today, *First Impressions*:
     https://www.psychologytoday.com/nz/blog/why-bad-looks-good/201711/why-you-should-smile-in-your-online-photo
   - Finding: smiling photos tend to be rated as more approachable, but first impressions largely
     reflect viewer biases.
   - Used for: a gentle "try a natural smile" tip, and the explicit limitation that the score is not
     a judgment of the person.

6. **Natural-light portrait technique**
   - https://digital-photography-school.com/portraits-with-window-light
   - https://www.fujifilm-x.com/en-gb/stories/shooting-window-light-portraits/
   - https://www.adorama.com/alc/natural-light-portrait-and-headshots
   - Findings: large, soft window light gives natural-looking shading; place the subject at about
     45° to the window; avoid direct sun and strong backlight; harsh shadows hide detail.
   - Used for: *lighting* is the second-heaviest category (15), and the default lighting tip
     ("face a window, open shade or golden hour; avoid strong light behind you").

7. **Blur detection (variance of the Laplacian)**
   - Pech-Pacheco et al. (2000), *Diatom autofocusing in brightfield microscopy: a comparative study*,
     ICPR. Summarized with code in https://pyimagesearch.com/2015/09/07/blur-detection-with-opencv/
   - Finding: the variance of the Laplacian is a simple focus measure. A threshold of about 100 is
     commonly cited, but it is content-dependent and must be tuned.
   - Used for: the local blur check. Our thresholds are applied on a 1024 px normalized copy and kept
     conservative (20/50), and they can only *cap* the AI's sharpness level.

8. **Gemini structured output and image understanding (implementation)**
   - https://ai.google.dev/gemini-api/docs/vision
   - https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/control-generated-output
   - Finding: `responseMimeType: application/json` plus `responseSchema` constrains output. Put the
     schema in the schema field and not duplicated in the prompt.
   - Used for: the provider sends the schema via `responseSchema`. The prompt carries field
     *semantics* only, and the response is still validated with Pydantic.

## How the findings map to the weights

| Finding | Category | Weight decision |
|---|---|---|
| Clear, unobstructed solo face is the top recurring advice (1, 2, 3) | Face visibility | Highest (20) |
| Soft, even light is the most common fixable technical issue (6) | Lighting | 15 |
| Blur and low resolution read as low effort and are objectively measurable (7) | Sharpness | 15 |
| Framing and camera angle strongly shape the first impression (5, 6) | Composition | 15 |
| Visible eyes and a relaxed expression help approachability, but are culturally variable (4, 5) | Expression | 10 (moderate) |
| Clutter competes with the subject; plain is fine (2, 6) | Background | 10 |
| Accurate, lightly edited photos (1) | Naturalness | 5 |
| Apps crop and upscale | Dimensions | 5 |
| Guideline compliance and privacy | Safety | 5 + verdict override |
