# Cultural and historical memory review

**368 entries reviewed · 368 at or above 90 · 91–99 · mean 94.62/100**

[Read the DM guide](../../world/memory/README.md) · [Find an entry](../../world/memory/index.md) · [Inspect all ten marks and the review note for every entry](scorecard.csv)

These are editorial judgments about the written material. They measure readiness to use at the table. They do not measure player reactions, how often the DM will use an entry, or the success of a live campaign. The numerical threshold applies to each entry, including each smaller community. A high chapter average cannot offset a low entry.

## Coverage

| Chapter | Entries | Low | High | Mean |
| --- | ---: | ---: | ---: | ---: |
| Cultures and peoples | 46 | 94 | 98 | 95.72 |
| Historical events and eras | 56 | 92 | 99 | 94.84 |
| Faiths and religious life | 44 | 91 | 96 | 93.98 |
| Houses | 21 | 93 | 98 | 95.29 |
| Networks and other communities | 17 | 93 | 99 | 95.88 |
| Cities | 34 | 93 | 97 | 94.71 |
| Smaller communities | 150 | 92 | 96 | 94.13 |

The [political records](../../world/politics/start-here.md) and [shared setting inventory](../../world/baselines/new-unnamed-world-v2.json) define the scope. The categories overlap. A citizen can belong to a city, a family, a country and a religious community at once.

- The [culture](../../world/memory/cultures.md), [house](../../world/memory/houses.md) and [network](../../world/memory/networks.md) chapters cover all 65 named factions in the shared inventory, with additional accounts for residents, dissenters and people outside formal states. The house chapter covers seventeen custodial houses and four Vhalzareth houses.
- [Historical memory](../../world/memory/events.md) follows all 35 [timeline](../../world/politics/history.md) rows in order, including the handoff to each game. Another 21 entries separate grouped, regional and undated subjects, including five distinct captures of Great Wyrms. Open questions about dates, killers, motives and agreements stay open.
- [Faith and religious life](../../world/memory/faiths.md) covers the twelve figures in the [divine status register](../../world/politics/foundations-divinity.md#divine-status), eleven additional names in regional accounts and open questions, and 21 practices or religious experiences. The names Kelemvor, Tempus and Beshaba remain conditional. Counting these as 44 established religions would misrepresent the setting.
- The [city entries](../../world/memory/cities.md) cover 26 cities and eight city-states, each with an existing mapped district. The [150 smaller communities](../../world/memory/locals.md) follow the [adopted register](../../world/politics/minor-polities.md) in order, including host and political status. A comparison with an event gives context. It does not establish that a settlement took part.

## Rubric

| Criterion | Points | Question for the editor |
| --- | ---: | --- |
| Historical consistency and continuity | 15 | Do dates, locations, institutions, divine status and open questions agree with the sources? |
| Believable cultural memory | 10 | Who could have passed this on? How far can this person remember directly? |
| Distinct historical perspectives | 15 | What does each speaker keep, lose or dispute, and why? |
| Political and social consequences | 10 | Whose power, obligations, safety or belonging can change? |
| Influence on everyday life | 10 | Where does this appear when someone eats, works, prays, travels or raises a child? |
| Physical evidence and cultural traditions | 10 | What survives in a place, tool, gesture, rite or repeated custom? |
| Witnesses and magical discovery | 5 | What can a witness, a trace or an applicable spell actually establish? |
| Adventure and exploration potential | 10 | Could the player act on this, discover another route or make a meaningful refusal? |
| Emotional and human significance | 10 | Which particular person has something to lose, hope for or regret? |
| Clear, natural and understandable writing | 5 | Can a reader follow the speaker, cause, risk and choice on the first read? |

## How the review worked

Read each passage with its linked context. A local example can use the chapter’s guidance on magic or the linked culture’s longer history. The shorter passages still need a concrete local detail, a credible way of knowing it and a reason it matters. Award full credit for a clear, usable answer. Deduct for thin support, ambiguity, a generic choice or a weak connection to the setting. A contradiction, impossible witness or disclosure of campaign knowledge calls for revision regardless of the sum.

Drafting and review included comparison across chapters for repeated situations, a separate read of the smaller communities, and a second scoring pass on cultures, faiths and houses. The following six drafts fell below 90 in that second pass. Each was rewritten and assessed again. These are selected revision records. The scorecard contains final marks for the entire collection.

| Entry | Draft | Revised | What changed |
| --- | ---: | ---: | --- |
| [C16 · The Honeymeads](../../world/memory/cultures.md#c16--the-honeymeads) | 87 | 96 | A child saw a ladder on the commons. She cannot place the widow at the emptied hive. The swarm can still be saved. |
| [C24 · Vhalzareth](../../world/memory/cultures.md#c24--vhalzareth) | 87 | 98 | A woven stripe records each generation. The dyer recognizes her brother’s limp in the dark and needs light to see the flag’s color. |
| [R04 · Lolth](../../world/memory/faiths.md#r04--lolth-and-the-food-under-the-cover) | 89 | 95 | A familiar way of saving bread gives the cook hope. A kitchen boy knows which guard returned the dish. |
| [R20 · Selûne](../../world/memory/faiths.md#r20--selûne-and-the-second-bearing) | 88 | 94 | A deckhand can spot drift by the moon and headland in time to warn sleeping fishers. |
| [H08 · House Sareth](../../world/memory/houses.md#h08--house-sareth) | 87 | 93 | A secretary heard a reply but missed the question. A second witness could change the envoy’s fate. |
| [H14 · House Ulvek](../../world/memory/houses.md#h14--house-ulvek) | 88 | 95 | A worker’s injury and a merchant’s hoped-for profit give two meanings to a single splash. A trial can take place away from the captive. |

Other revisions separated inherited accounts of the Failed Western Campaign from what a veteran can estimate today. The Boundary Wars now survive in hinges fitted to new tables. In Chainwater a widow’s key opens her yard so people can reach the gate. In Tidegate the pilot’s debt explains why he might risk lending the spare sail. The lowest final scores belong to two conditional traditions, R22 and R23. Evidence for organized worship remains deliberately limited.

## Use and maintenance

The [live guidance](../../runtime/LIVE_DM_FAST_PATH.md#distinguishing-people-in-play) gives a short retrieval and portrayal rule. The [full procedure](../../campaign/continuity/rules-dm-procedures.md#cultural-and-historical-memory) explains knowledge, discovery, consequences and retellings. No example constitutes a played event. Existing saves retain their chosen references until a compatible edition is selected.

Run `python3 automation/verify_cultural_memory.py` at the repository root. The [check](../../automation/verify_cultural_memory.py) compares inventory names, timeline order, mapped districts, local status, links, review notes, scores and line ranges. Each row identifies the reviewed text by SHA-256 over UTF-8 from its heading to the final nonblank line, with LF separators and no final newline. When revising an entry, read its sources, reassess the text, update the affected index ranges and review rows, then rerun the check. It cannot judge prose, detect every new subject introduced in another source or substitute for editorial review.
