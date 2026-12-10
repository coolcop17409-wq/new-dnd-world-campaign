# Player-facing atlas descriptions

**Editorial standard v3 — ADS-1 · December 10, 2026.** The owner directed a complete review and revision using the [Atlas Description Rubric](rubric.md). Apply it at each entry's own scale. Edition 76 is the starting point for this application; preserve its intervening corrections.

A good description makes a place understandable, imaginable, distinctive and worth knowing. It helps the reader recognize, interpret, orient, choose or act. Ordinary places can excel through precise local context and credible daily life. Additional length, names, dangers and magical effects earn no points by themselves.

## Writing and information hierarchy

Lead with identity. Select tangible details and independent activity grounded in the place's environment and community. Connect relevant history, culture, ecology and power to understandable consequences. Explain unfamiliar names by their role.

Retain useful routes, hazards, access limits and uncertainty. Where substantial dated evidence crowds the enduring description, place it in a clearly headed **Known history** paragraph. Critical limitations remain visible. A past visit, private arrangement or planned journey must not become a guaranteed public service.

Cut obvious explanations, repeated conclusions and generic visitor advice. Read city, district and location together so each level adds information. A collection should offer the range of work, leisure, faith, relationships, environment, history and public fantasy supported by its actual sources. No entry requires a forced quest or secret.

## Ten criteria

| ID | Criterion | Weight |
|---|---|---:|
| A01 | Immediate identity and function | 15 |
| A02 | Distinctive local identity | 15 |
| A03 | Tangible physical character | 10 |
| A04 | Independent life and activity | 10 |
| A05 | Causal and geographic integration | 10 |
| A06 | Relevant cultural, historical or environmental meaning | 10 |
| A07 | Reader usefulness and agency | 10 |
| A08 | Interest and emotional resonance | 5 |
| A09 | Prose quality, focus and hierarchy | 10 |
| A10 | Canon, map and knowledge integrity | 5 |

Score 0–5 using [ADS-1's detailed anchors](rubric.md). Weighted points equal weight × rating / 5. Publication requires at least 85/100, A01–A09 each at least 3, A10 at 5 and all applicable gates passed. Aim for 95 for flagship profiles and major landmarks without padding or invented detail.

Missing material evidence is **UNVERIFIED**: leave that criterion unscored and report only a provisional subtotal for the reviewed weights. Do not rescale it into a final /100 score. A profile score never certifies its children, and an atlas average cannot override a weak entry or monotonous collection.

## Source and independent review

1. Read the current record, parent, neighbors and relevant owning sources. Preserve identities, aliases, geometry, images, accepted history and player knowledge. Unsupported factual development cannot enter through a stylistic rewrite.
2. Review every entry in scope. Revise weaknesses; retain excellent wording when another change would lower quality. Record a concrete reason for either decision.
3. Have a different reviewer read every resulting entry in full against its baseline and applicable sources. Assess all ten criteria, factual boundaries and neighboring entries. Automated scores and hash equality cannot replace this reading.
4. Correct failures and review the corrected wording. Preserve uncertainty where the evidence remains uncertain.
5. Store author, independent reviewer, exact baseline/final prose hashes, source references, individual ratings, literal excerpts, a text-specific finding and failed gates in `reviews/`.
6. Run `python automation/check_atlas_descriptions.py`. It verifies coverage, reviewer independence, exact text, scoring arithmetic and declared gates. It does not judge prose or prove source accuracy.
7. Publish through the existing [atlas procedure](../../automation/jobs/definitions/atlas.md#publish-the-interactive-atlas), with the same master, Site, available city pack and guarded writes.

## Hard failures and collection checks

Hold material contradictions with canon, accepted play, geography or established capabilities; unsupported consequential assertions; private truths exposed to the player; invented accepted events; predetermined player decisions or outcomes; and material causal/spatial contradictions. Missing optional atmosphere is an editorial weakness, not a continuity failure. Honest uncertainty can pass.

Read collections for new information at each level, local differentiation, subject and emotional range, repeated syntax, geographic consistency and the balance between enduring identity and campaign history. These are editorial judgments rather than word bans, sensory checklists or encounter quotas.

City prose lives in [city overlays](../city-maps/). [polities.json](polities.json) owns political/geographic profiles; [world.json](world.json) owns regional and journey text. [ADS-1](rubric.md) contains the full anchors, scale guidance and evaluation sheet. Earlier assessments remain historical in Git; present readiness depends on the exact current wording and its independent review.

