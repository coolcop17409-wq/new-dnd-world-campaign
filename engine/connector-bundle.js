(function createCampaignConnector(tools,repo,profile,ruleFiles){
  "use strict";
  const supplied=profile!==undefined&&profile!==null;
  if(supplied&&!ruleFiles)throw Error("Explicit campaign profile requires its own exact ruleset sources");
  profile=profile||{"schema_version":1,"repository":"coolcop17409-wq/new-dnd-world-campaign","campaign_id":"valenthia","live_root":"campaigns/valenthia/live","activation_path":"engine/activation.json","player_id":"v","required_actor_ids":["v","cirren","fenar","mara"],"rest_progress_limit":6,"character_names":{"v":"Valenthia","cirren":"Cirren","fenar":"Fenar"},"supplies":{"ration_days":{"actor_id":"v","item":"Rations (1 day)"},"feed_days":{"actor_id":"v","item":"Feed (1 day)"}},"owner_checkpoint":"campaign/continuity/campaign-state.md","context_paths":["campaign/continuity/session-log.md","campaign/continuity/quests.md","campaign/continuity/npcs.md"],"scheme_paths":["data/npcs/schemes.csv","prep/dm-only/npcs/schemes.csv"],"owner_prefixes":["campaign/continuity/","data/characters/","data/estate/","data/npcs/","trackers/csv/","world/politics/","prep/dm-only/"],"recovery_root":"automation/recovery/chunks","active_recovery":"automation/recovery/active.json","boundary_root":"automation/recovery/boundaries","news_catalog":"prep/dm-only/quest-delivery/arcs.csv","news_channels":"prep/dm-only/quest-delivery/news-channels.csv","boundary_index":"automation/recovery/boundary-index.json","history_page_size":64,"recovery_partition_root":"automation/recovery/partitions","information_network":"prep/dm-only/world-development/information-channels.csv","world_event_catalog":"prep/dm-only/world-development/event-opportunities.csv","faction_catalog":"prep/dm-only/world-development/faction-plans.csv","portfolio_catalog":"prep/dm-only/world-development/portfolios.csv","shared_world_root":"world","shared_content_root":"content","timeline_root":"campaigns/valenthia","ruleset_path":"campaigns/valenthia/ruleset.json","ruleset_id":"valenthia-2014-homebrew","effective_rule_sources":["campaign/continuity/rules.md","campaign/continuity/rules-combat-recovery.md","campaign/continuity/rules-travel-communication.md","campaign/continuity/rules-dm-procedures.md","campaign/continuity/rules-quest-design.md","campaign/continuity/rules-estate-economy.md","campaign/continuity/rules-adjudication-integrity.md","runtime/LIVE_DM_FAST_PATH.md","runtime/SCOPED_RULES_INDEX.md","world/politics/foundations-divinity.md","world/politics/languages-magic-trade.md","trackers/csv/v/v-martial.csv","trackers/csv/fenar/fenar-features.csv"],"experience_path":"campaigns/valenthia/experience.json","instance_manifest_path":"campaigns/valenthia/timeline-manifest.json","discovery_path":"campaigns/valenthia/atlas-discovery.json","player_view_actor_ids":["v","cirren","fenar","mara"],"geography_catalog":"world/geography/hierarchy-v1.json"};
  ruleFiles=ruleFiles||{"campaigns/valenthia/ruleset.json":"{\n  \"schema_version\": 1,\n  \"id\": \"valenthia-2014-homebrew\",\n  \"campaign_id\": \"valenthia\",\n  \"base\": \"rulesets/dnd5e-2014/base.json\",\n  \"setting\": \"world/setting-rules/new-unnamed-world.json\",\n  \"modules\": [\n    \"rulesets/homebrew/weighted-resting/module.json\",\n    \"rulesets/homebrew/martial-points/module.json\",\n    \"rulesets/homebrew/revival/module.json\",\n    \"rulesets/homebrew/rage-duration/module.json\",\n    \"rulesets/homebrew/item-recharge/module.json\",\n    \"rulesets/homebrew/travel-encounters/module.json\",\n    \"rulesets/homebrew/economic-policy/module.json\",\n    \"rulesets/homebrew/solo-procedures/module.json\"\n  ],\n  \"character_overrides\": \"campaigns/valenthia/character-overrides.json\",\n  \"status\": \"active-selection\",\n  \"notes\": \"All previously adopted mechanics retained. Later explicit rulings and accepted play outrank old copies; changes to compiled rules require guarded pin/activation refresh and actual owner authorization.\"\n}\n","rulesets/dnd5e-2014/base.json":"{\n  \"schema_version\": 1,\n  \"id\": \"dnd5e-2014\",\n  \"edition\": \"2014\",\n  \"parameters\": {\n    \"rest\": {\n      \"mode\": \"standard\",\n      \"progress_limit\": 1,\n      \"short_minutes\": {\n        \"wilderness\": 60,\n        \"secure_town\": 60\n      },\n      \"reborn_short_minutes\": null,\n      \"reborn_motionless\": false,\n      \"minimum_long_minutes\": 480,\n      \"minimum_sleep_minutes\": 360,\n      \"max_light_activity_minutes\": 120,\n      \"min_interval_minutes\": 1440\n    },\n    \"martial\": null,\n    \"revival\": null,\n    \"rage\": {\n      \"duration_minutes\": 1,\n      \"ends_on_inactivity\": true,\n      \"recharge\": \"long\"\n    },\n    \"item_recharge\": {\n      \"dawn_event\": \"dawn\"\n    },\n    \"travel\": null,\n    \"economy\": null,\n    \"solo_procedures\": null\n  },\n  \"sources\": [\n    \"https://www.dndbeyond.com/sources/dnd/basic-rules-2014/adventuring\",\n    \"https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes\"\n  ],\n  \"notes\": \"2014 core rules; permitted later 2014-compatible supplements are selected separately. Class/species exceptions and spell/item details remain source-specific. No homebrew by default.\"\n}\n","world/setting-rules/new-unnamed-world.json":"{\n  \"schema_version\": 1,\n  \"id\": \"new-unnamed-world\",\n  \"scope\": \"setting\",\n  \"parameters\": {\n    \"calendar\": {\n      \"days_per_year\": 360,\n      \"workweek_days\": 6\n    },\n    \"healing_potions\": false,\n    \"teleportation\": {\n      \"permanent_circle_ward_miles\": 1,\n      \"long_distance_over_feet\": 500,\n      \"associated_object_days\": 180\n    },\n    \"source_limits\": {\n      \"ordinary_cross_species_reproduction\": false,\n      \"ordinary_clerics_of_dead_gods_lose_magic\": true\n    }\n  },\n  \"source_rules\": [\n    {\n      \"path\": \"world/politics/foundations-divinity.md\",\n      \"sections\": [\n        \"Species and reproduction\",\n        \"Gods, the Convergence and divine death\"\n      ],\n      \"note\": \"Specific lineage and demigod exceptions are campaign/character records, not a universal grant.\"\n    },\n    {\n      \"path\": \"world/politics/languages-magic-trade.md\",\n      \"sections\": [\n        \"Magic everyday society and trade\",\n        \"Homing-bird courier services\"\n      ],\n      \"note\": \"No healing potions; established magic, travel, infrastructure and knowledge limits.\"\n    },\n    {\n      \"path\": \"campaign/continuity/rules-travel-communication.md\",\n      \"sections\": [\n        \"OOC-D431-CIRCLE-WARD-001\",\n        \"OOC-D397-STANDING-TELEPORT-ANCHOR-EXCHANGE-001\",\n        \"Communication and messenger birds\"\n      ],\n      \"note\": \"Ward rules are setting-wide; specific estate anchor collection orders are V-specific.\"\n    },\n    {\n      \"path\": \"campaign/continuity/rules-estate-economy.md\",\n      \"sections\": [\n        \"D356-WT-G2G-TAX-LEDGER-003\"\n      ],\n      \"note\": \"360-day year/six-day workweek; actual Tower tax schedules and accounts stay instance-specific.\"\n    }\n  ],\n  \"notes\": \"Same-world campaigns explicitly select this setting layer. Removing a campaign homebrew module does not automatically remove world canon. Changing setting physics requires separate owner authorization and a setting variant. These are source-grounded rules, not a complete automated world simulator.\"\n}\n","rulesets/homebrew/weighted-resting/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"weighted-resting\",\n  \"settings\": {\n    \"rest\": {\n      \"mode\": \"weighted_overnight\",\n      \"progress_limit\": 6,\n      \"short_minutes\": {\n        \"wilderness\": 480,\n        \"secure_town\": 240\n      },\n      \"reborn_short_minutes\": {\n        \"wilderness\": 240,\n        \"secure_town\": 120\n      },\n      \"reborn_motionless\": true,\n      \"wilderness_units\": 1,\n      \"secure_town_units\": 2,\n      \"wilderness_damage_resets\": true,\n      \"wilderness_significant_adventuring_spend_resets\": true,\n      \"routine_administrative_communication_exempt\": true\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"anchors\": [\n        \"Rest and recovery\",\n        \"LATEST EXPLICIT PLAYER RULING DAY205\",\n        \"D238-241-RETHWYN-SECURE-LONGREST-001\",\n        \"Day180 OOC correction\",\n        \"Day172\"\n      ]\n    }\n  ],\n  \"notes\": \"Consecutive qualifying overnights only; 6 wild, 3 secure, or mixed to 6. Actual secure classification and qualifying rest are DM evidence; a roof alone does not qualify. Ordinary day travel without damage/significant adventuring spend can preserve wilderness progress; routine administrative communication exempt. Earlier seven-night, 30-minute and 4-minute SR rules are superseded prospectively; already accepted rests stand. Actual actor feature recovery and spending still require actual authorization and sources.\"\n}\n","rulesets/homebrew/martial-points/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"martial-points\",\n  \"settings\": {\n    \"martial\": {\n      \"pool_name\": \"Martial Points\",\n      \"classes\": [\n        \"Barbarian\",\n        \"Fighter\",\n        \"Monk\",\n        \"Rogue\"\n      ],\n      \"points_per_class_level\": 1,\n      \"recovery\": [\n        \"short\",\n        \"long\"\n      ],\n      \"catalogue_path\": \"rulesets/homebrew/martial-points/exploits.json\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"anchors\": [\n        \"V: attacks, psionics and martial homebrew\",\n        \"Day281 explicit Figure It Out correction\"\n      ]\n    },\n    {\n      \"path\": \"trackers/csv/v/v-martial.csv\",\n      \"anchors\": [\n        \"MARTIAL EXPLOITS (SOURCE REFERENCE)\"\n      ]\n    },\n    {\n      \"path\": \"trackers/csv/fenar/fenar-features.csv\",\n      \"anchors\": [\n        \"MARTIAL POINTS & EXPLOITS\"\n      ]\n    }\n  ],\n  \"notes\": \"Enrollment is explicit for each actor; not every martial actor automatically gains this system. Existing V/Fenar pools remain owner values. The PDF 20-charge representation is not live resource. All adopted costs/statuses from V-Martial and latest D281 correction; Fenar's older +2 copy is superseded. No grant of Battle Master maneuvers or superiority dice by this module.\",\n  \"depends_on\": []\n}\n","rulesets/homebrew/martial-points/exploits.json":"{\n  \"schema_version\": 1,\n  \"id\": \"martial-exploits-current\",\n  \"source\": {\n    \"path\": \"trackers/csv/v/v-martial.csv\",\n    \"section\": \"MARTIAL EXPLOITS (SOURCE REFERENCE)\",\n    \"supersession\": {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"section\": \"Day281 explicit Figure It Out correction\"\n    },\n    \"secondary\": \"trackers/csv/fenar/fenar-features.csv\"\n  },\n  \"notes\": \"Authoritative shared current catalogue for approved statuses, cost and summarized effects; actual detailed prior adopted rules remain source authority where summaries omit timing/DC/limits. Drafts blocked; partially unresolved options require exact approved portion, not invented or automatically granted. Do not use stale availability columns or character-level notes as live counters.\",\n  \"exploits\": [\n    {\n      \"id\": \"weapon-mastery\",\n      \"name\": \"Weapon Mastery\",\n      \"cost\": 1,\n      \"status\": \"adopted\",\n      \"effect\": \"One mastery property for an attack; Nick never creates an extra attack.\"\n    },\n    {\n      \"id\": \"human-shield\",\n      \"name\": \"Human Shield\",\n      \"cost\": 1,\n      \"status\": \"adopted\",\n      \"effect\": \"Reaction: redirect incoming attack toward grappled creature on failed Dex save.\"\n    },\n    {\n      \"id\": \"target-on-my-back\",\n      \"name\": \"Target on My Back\",\n      \"cost\": 2,\n      \"status\": \"adopted\",\n      \"effect\": \"Bonus action; restrict enemy movement away on failed Charisma save.\"\n    },\n    {\n      \"id\": \"outrageous-athleticism\",\n      \"name\": \"Outrageous Athleticism\",\n      \"cost\": 2,\n      \"status\": \"adopted\",\n      \"effect\": \"Speed +30 ft, jump distance +30 ft until end of turn; carry willing ally.\"\n    },\n    {\n      \"id\": \"overwatch\",\n      \"name\": \"Overwatch\",\n      \"cost\": 3,\n      \"status\": \"not_final\",\n      \"effect\": \"Concept only; exact geometry/triggers/attacks unresolved. Do not use.\"\n    },\n    {\n      \"id\": \"lead-by-example\",\n      \"name\": \"Lead by Example\",\n      \"cost\": 3,\n      \"status\": \"adopted\",\n      \"effect\": \"Share d20 result with up to 3 allies for one roll of same type within 1 minute.\"\n    },\n    {\n      \"id\": \"flashback\",\n      \"name\": \"Flashback\",\n      \"cost\": 5,\n      \"status\": \"adopted\",\n      \"effect\": \"Retroactive preparation cannot contradict established facts.\"\n    },\n    {\n      \"id\": \"no-you-dont\",\n      \"name\": \"No, You Don't\",\n      \"cost\": 5,\n      \"status\": \"not_final\",\n      \"effect\": \"Unfinalized interrupt concept; no use until complete trigger, save/reliability and timing approved.\"\n    },\n    {\n      \"id\": \"legendary-resistance\",\n      \"name\": \"Legendary Resistance\",\n      \"cost\": 9,\n      \"status\": \"adopted\",\n      \"effect\": \"Spend 9 MP to succeed at failed save or end permitted condition.\"\n    },\n    {\n      \"id\": \"supernatural-senses\",\n      \"name\": \"Supernatural Senses\",\n      \"cost\": 9,\n      \"status\": \"partially_unresolved\",\n      \"effect\": \"Past / Present / Future powers; Future may need use limit. Require exact approved sub-option and mechanics; do not infer missing details.\"\n    },\n    {\n      \"id\": \"impossible-feat\",\n      \"name\": \"Impossible Feat\",\n      \"cost\": 13,\n      \"status\": \"partially_unresolved\",\n      \"effect\": \"Destroy, Move, Carry, Endure, Precision; some limits unsettled. Require exact approved sub-option and mechanics.\"\n    },\n    {\n      \"id\": \"figure-it-out\",\n      \"name\": \"Figure It Out\",\n      \"cost\": 1,\n      \"status\": \"adopted\",\n      \"effect\": \"Up to 10 MP; +1 per MP on nonproficient skill check. D281 later correction supersedes +2 copy. Revoked historical 7-MP use remains revoked.\",\n      \"variable_cost\": {\n        \"min\": 1,\n        \"max\": 10,\n        \"bonus_per_point\": 1,\n        \"requires_nonproficient_skill\": true\n      },\n      \"effective\": \"Day281 explicit correction\"\n    }\n  ]\n}\n","rulesets/homebrew/revival/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"revival\",\n  \"settings\": {\n    \"revival\": {\n      \"initial_dc\": 10,\n      \"success_increment\": 2,\n      \"ties_succeed\": true,\n      \"failure_requires\": \"Wish\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"anchors\": [\n        \"Health and revival\"\n      ]\n    }\n  ],\n  \"notes\": \"Actual resurrection spell/conditions/expense and unresolved timing remain source-grounded. No roll unless an actual eligible revival attempt. No automatic resurrection.\"\n}\n","rulesets/homebrew/rage-duration/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"rage-duration\",\n  \"settings\": {\n    \"rage\": {\n      \"duration_minutes\": 10,\n      \"ends_on_inactivity\": false,\n      \"recharge\": \"long\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"anchors\": [\n        \"BARBARIAN RAGE HOUSE RULE\",\n        \"D246-FENAR-RAGE-RECOVERY-REMOVED-001\"\n      ]\n    }\n  ],\n  \"notes\": \"All other applicable 2014 requirements/ending conditions remain. No active/passive Fenar Rage Recovery, no universal extension of other features.\"\n}\n","rulesets/homebrew/item-recharge/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"item-recharge\",\n  \"settings\": {\n    \"item_recharge\": {\n      \"dawn_event\": \"long_rest\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-combat-recovery.md\",\n      \"anchors\": [\n        \"OOC-D394-DAWN-RECHARGE-LONG-REST-001\",\n        \"OOC-D394-SENDING-STONES-LONG-REST-001\"\n      ]\n    },\n    {\n      \"path\": \"campaign/continuity/rules-travel-communication.md\",\n      \"anchors\": [\n        \"Current Sending Stones rule\"\n      ]\n    }\n  ],\n  \"notes\": \"Normal per-dawn game-mechanical recharge moves to a qualifying completed Long Rest, including both matched stone pairs. Preserve actual recharge die, cap, attunement/custody, use and separate pairs; do not simulate extra dawns or automatically refresh an acquired depleted item.\"\n}\n","rulesets/homebrew/travel-encounters/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"travel-encounters\",\n  \"settings\": {\n    \"travel\": {\n      \"die_sides\": 100,\n      \"rates\": {\n        \"patrolled\": [\n          7,\n          3\n        ],\n        \"trade\": [\n          15,\n          7\n        ],\n        \"frontier\": [\n          30,\n          20\n        ],\n        \"remote\": [\n          40,\n          30\n        ],\n        \"monster\": [\n          50,\n          40\n        ]\n      },\n      \"max_consecutive_days\": 2,\n      \"leg_cap_numerator\": 7,\n      \"leg_cap_denominator\": 10,\n      \"single_day_exception\": true,\n      \"rolling_window_days\": 10,\n      \"rolling_window_cap\": 7,\n      \"one_per_day\": true,\n      \"skip_secured_night\": true\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-travel-communication.md\",\n      \"anchors\": [\n        \"TRAVEL ENCOUNTER D100\",\n        \"OOC-SITUATION-VARIETY-D390-001\",\n        \"OOC-DYNAMIC-ENCOUNTER-REACHABILITY-D384-001\"\n      ]\n    }\n  ],\n  \"notes\": \"Ordinary travel only; known enemies, authored encounters and independent events not suppressed. Set risk before real rolls. One encounter per day, protected quiet day after two, floor 70% on known multi-day legs; one-day exception, open-ended rolling ten-day cap. Dynamic creature/situation selection retains own source-bound engine. No reroll or artificial leg split.\"\n}\n","rulesets/homebrew/economic-policy/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"economic-policy\",\n  \"settings\": {\n    \"economy\": {\n      \"basis\": \"Grain Into Gold-inspired\",\n      \"economic_rules\": \"campaign/continuity/rules-estate-economy.md\",\n      \"quest_funding_rules\": \"campaign/continuity/rules-quest-design.md\",\n      \"scope\": \"source_grounded\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-estate-economy.md\",\n      \"anchors\": [\n        \"Grain Into Gold\",\n        \"D231-ESTATE-NO-RESERVES-001\"\n      ]\n    },\n    {\n      \"path\": \"campaign/continuity/rules-quest-design.md\",\n      \"anchors\": [\n        \"Quest rewards grounded in the economy\"\n      ]\n    }\n  ],\n  \"notes\": \"No universal assumed income or arbitrary reward minimum. Instance-specific wages, tax policies, no-reserves orders, business authority, actual accounts and event-specific variance are source-grounded and cannot transfer to another player.\"\n}\n","rulesets/homebrew/solo-procedures/module.json":"{\n  \"schema_version\": 1,\n  \"id\": \"solo-procedures\",\n  \"settings\": {\n    \"solo_procedures\": {\n      \"dm_rules\": \"campaign/continuity/rules-dm-procedures.md\",\n      \"quest_rules\": \"campaign/continuity/rules-quest-design.md\",\n      \"integrity_rules\": \"campaign/continuity/rules-adjudication-integrity.md\",\n      \"scope\": \"source_grounded\"\n    }\n  },\n  \"sources\": [\n    {\n      \"path\": \"campaign/continuity/rules-dm-procedures.md\",\n      \"anchors\": [\n        \"Play, agency and dice\",\n        \"Gameplay-first creative direction\",\n        \"OOC-DM-INDEPENDENCE-20261208-001\"\n      ]\n    },\n    {\n      \"path\": \"campaign/continuity/rules-quest-design.md\",\n      \"anchors\": [\n        \"Played-experience quality review\",\n        \"OOC-WORLD-NEWS-20261208-001\"\n      ]\n    }\n  ],\n  \"notes\": \"Optional reusable solo-DM procedure; read scope carefully. No mechanical override, automatic player delegation, plot-specific knowledge, or transfer of V's actual history. Detailed narrative policies remain owner instructions, not executable game mechanics.\"\n}\n","campaigns/valenthia/character-overrides.json":"{\n  \"schema_version\": 1,\n  \"campaign_id\": \"valenthia\",\n  \"characters\": {\n    \"v\": {\n      \"martial_enrolled\": true,\n      \"pre_short_rest\": {\n        \"psi_recovery\": true,\n        \"second_wind\": true\n      },\n      \"reborn_short_rest\": true,\n      \"selected_standard_maneuvers\": {\n        \"source\": \"Tasha's Cauldron of Everything (2020), 2014-compatible\",\n        \"names\": [\n          \"Quick Toss\",\n          \"Commanding Presence\",\n          \"Tactical Assessment\"\n        ],\n        \"resource\": \"Superiority Dice\",\n        \"separate_from_martial_points\": true\n      },\n      \"rules\": [\n        {\n          \"id\": \"v-sword-channel\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"V: attacks, psionics and martial homebrew\",\n          \"summary\": \"Inherited tangible floating silver sword channels all weapon/supernatural attacks; nonattack psionics need no sword; no extra mechanical benefit.\"\n        },\n        {\n          \"id\": \"v-archery-psychic\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Explicit Archery exception\",\n          \"summary\": \"+2 ranged/thrown psionic attacks only.\"\n        },\n        {\n          \"id\": \"v-whispers\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Day171 player ruling\",\n          \"summary\": \"Psychic Whispers includes non-language creatures; their responses are limited to emotions/instincts/impressions.\"\n        },\n        {\n          \"id\": \"v-darts\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Day182\",\n          \"summary\": \"Unlimited untracked physical dart ammunition; Quick Toss still uses a Superiority Die and not native Psychic Blade.\"\n        },\n        {\n          \"id\": \"v-underwater\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"UNDERWATER PSYCHIC BLADES\",\n          \"summary\": \"Only underwater disadvantage removed for Psychic Blades; other conditions remain.\"\n        },\n        {\n          \"id\": \"v-post-combat-pickup\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"POST-COMBAT MAGICAL THROWN-ITEM RECOVERY\",\n          \"summary\": \"Routine safe recovery of actual owned physical thrown magic items; no auto-return or dangerous action.\"\n        },\n        {\n          \"id\": \"v-psionic-order\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"D416-V-KNACK-BEFORE-PAST-LIFE-RESOURCE-ORDER-CORRECTION-001\",\n          \"summary\": \"Use latest explicit scoped resource order and authority; don't invent spending.\"\n        },\n        {\n          \"id\": \"v-delegations\",\n          \"source\": \"campaign/continuity/rules-dm-procedures.md\",\n          \"anchor\": \"Play, agency and dice\",\n          \"summary\": \"Latest exact V dice delegation and standing routine Help only; not unlimited action, speech or spend.\"\n        },\n        {\n          \"id\": \"v-divinity\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Cosmology and demigod progression\",\n          \"summary\": \"Specific Severing and inherited identity; no free divine features.\"\n        },\n        {\n          \"id\": \"v-anchor-collection\",\n          \"source\": \"campaign/continuity/rules-travel-communication.md\",\n          \"anchor\": \"OOC-D397-STANDING-TELEPORT-ANCHOR-EXCHANGE-001\",\n          \"summary\": \"Existing site/object collection policy; actual custody/departure evidence required.\"\n        }\n      ]\n    },\n    \"fenar\": {\n      \"martial_enrolled\": true,\n      \"reborn_short_rest\": false,\n      \"pre_short_rest\": {},\n      \"rules\": [\n        {\n          \"id\": \"fenar-rage\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"D246-FENAR-RAGE-RECOVERY-REMOVED-001\",\n          \"summary\": \"Retired Rage Recovery absent; normal Rage and Shift long-rest recharge; preserve actual current counters.\"\n        },\n        {\n          \"id\": \"fenar-claw-flavor\",\n          \"source\": \"trackers/csv/fenar/fenar-features.csv\",\n          \"anchor\": \"PREFERRED COMBAT\",\n          \"summary\": \"Double-Claw Rend is mechanically greataxe, one attack; distinct Beast Claws and Longtooth fangs.\"\n        },\n        {\n          \"id\": \"fenar-tactics\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Standing combat priorities\",\n          \"summary\": \"Independent tactics, Outrageous Athleticism when applicable, Reckless when appropriate; legal action economy.\"\n        },\n        {\n          \"id\": \"fenar-scent\",\n          \"source\": \"trackers/csv/fenar/fenar-features.csv\",\n          \"anchor\": \"Keen Smell / Vaishnavi scent\",\n          \"summary\": \"Smell-dependent advantage and recognized trace only; no fixed range or automatic success.\"\n        },\n        {\n          \"id\": \"fenar-divinity\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Cosmology and demigod progression\",\n          \"summary\": \"Specific hereditary Severing; no extra celestial form.\"\n        }\n      ]\n    },\n    \"cirren\": {\n      \"martial_enrolled\": false,\n      \"reborn_short_rest\": false,\n      \"pre_short_rest\": {},\n      \"rules\": [\n        {\n          \"id\": \"cirren-guidance\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"GUIDANCE — STANDING PLAYER REMINDER\",\n          \"summary\": \"Proactively consider eligible actual Guidance; touch, action, consent, concentration and other conditions.\"\n        },\n        {\n          \"id\": \"cirren-divinity\",\n          \"source\": \"campaign/continuity/rules-combat-recovery.md\",\n          \"anchor\": \"Cosmology and demigod progression\",\n          \"summary\": \"Specific Severing and self-divinity; preserve chosen Knowledge Cleric features.\"\n        }\n      ]\n    },\n    \"mara\": {\n      \"martial_enrolled\": false,\n      \"reborn_short_rest\": false,\n      \"pre_short_rest\": {},\n      \"rules\": []\n    }\n  },\n  \"instance_procedures\": [\n    {\n      \"path\": \"campaign/continuity/rules-estate-economy.md\",\n      \"scope\": \"All specific estate policies, wages, contracts, accounts, authorized spending, tax and shop records; do not inherit by enabling economy.\"\n    },\n    {\n      \"path\": \"campaign/continuity/rules-dm-procedures.md\",\n      \"scope\": \"Actual delegated player choices, campaign tone, current tactical orders and established NPC independence; not universal class features.\"\n    },\n    {\n      \"path\": \"campaign/continuity/rules-quest-design.md\",\n      \"scope\": \"V's campaign spine and specific storyline readiness only.\"\n    },\n    {\n      \"path\": \"campaign/continuity/rules-travel-communication.md\",\n      \"scope\": \"Actual V/Tamsin and V/Meret pairs, estate anchors, travel history and actual route facts; no transfer to other campaign.\"\n    }\n  ],\n  \"notes\": \"Character-specific permissions and selected build details, not automatically conferred by base modules. Live level, actual current resources, inventory, relationship, conditions and delegation updates remain in owning records. No change to accepted history.\"\n}\n"};
  return (function createConnectorFactory(tools,repo,profile,ruleFiles){
  "use strict";
  if(!profile||!ruleFiles||repo!==profile.repository)throw Error("Explicit campaign profile and ruleset required");
  const K=(function createRulesetLoader(){
  "use strict";
  const req=(ok,m)=>{if(!ok)throw Error(m)},obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),int=Number.isSafeInteger,nn=x=>int(x)&&x>=0,pos=x=>int(x)&&x>0,txt=x=>typeof x==="string"&&x.trim().length>0;
  const id=x=>txt(x)&&/^[a-z0-9][a-z0-9-]*$/.test(x),path=x=>txt(x)&&!x.startsWith("/")&&!x.includes("\\")&&!x.split("/").some(s=>!s||s==="."||s===".."||["__proto__","constructor","prototype"].includes(s));
  const clone=x=>JSON.parse(JSON.stringify(x)),own=(x,k)=>Object.hasOwn(x,k),bool=x=>typeof x==="boolean";
  const canon=x=>Array.isArray(x)?x.map(canon):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
  const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
  const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
  const kindsByModule={"weighted-resting":"rest","martial-points":"martial","revival":"revival","rage-duration":"rage","item-recharge":"item_recharge","travel-encounters":"travel","economic-policy":"economy","solo-procedures":"solo_procedures"};
  const kinds=Object.values(kindsByModule),mins=x=>obj(x)&&pos(x.wilderness)&&pos(x.secure_town);
  function parameters(p){
    req(obj(p)&&Object.keys(p).length===kinds.length&&kinds.every(k=>own(p,k)),"Incomplete or unknown ruleset parameters");
    const r=p.rest;
    req(obj(r)&&["standard","weighted_overnight"].includes(r.mode)&&pos(r.progress_limit)&&mins(r.short_minutes)&&bool(r.reborn_motionless)&&(r.reborn_short_minutes===null||mins(r.reborn_short_minutes)),"Invalid rest policy");
    if(r.mode==="standard")req(r.progress_limit===1&&r.reborn_short_minutes===null&&!r.reborn_motionless&&pos(r.minimum_long_minutes)&&nn(r.minimum_sleep_minutes)&&nn(r.max_light_activity_minutes)&&r.minimum_sleep_minutes<=r.minimum_long_minutes&&pos(r.min_interval_minutes),"Invalid standard rest policy");
    else req(r.progress_limit>=2&&pos(r.wilderness_units)&&pos(r.secure_town_units)&&r.wilderness_units<=r.progress_limit&&r.secure_town_units<=r.progress_limit&&bool(r.wilderness_damage_resets)&&bool(r.wilderness_significant_adventuring_spend_resets)&&bool(r.routine_administrative_communication_exempt),"Invalid weighted rest policy");
    const m=p.martial;
    req(m===null||obj(m)&&m.pool_name==="Martial Points"&&Array.isArray(m.classes)&&m.classes.length&&m.classes.every(txt)&&new Set(m.classes).size===m.classes.length&&pos(m.points_per_class_level)&&Array.isArray(m.recovery)&&m.recovery.length&&new Set(m.recovery).size===m.recovery.length&&m.recovery.every(x=>["short","long"].includes(x))&&path(m.catalogue_path),"Invalid martial module");
    const v=p.revival;
    req(v===null||obj(v)&&pos(v.initial_dc)&&pos(v.success_increment)&&bool(v.ties_succeed)&&txt(v.failure_requires),"Invalid revival module");
    req(obj(p.rage)&&pos(p.rage.duration_minutes)&&bool(p.rage.ends_on_inactivity)&&p.rage.recharge==="long","Invalid Rage policy");
    req(obj(p.item_recharge)&&["dawn","long_rest"].includes(p.item_recharge.dawn_event),"Invalid item recharge policy");
    const t=p.travel;
    if(t!==null){
      req(obj(t)&&pos(t.die_sides)&&obj(t.rates)&&Object.keys(t.rates).length&&Object.values(t.rates).every(a=>Array.isArray(a)&&a.length===2&&a.every(n=>nn(n)&&n<=t.die_sides)),"Invalid travel risk rates");
      req(pos(t.max_consecutive_days)&&nn(t.leg_cap_numerator)&&pos(t.leg_cap_denominator)&&t.leg_cap_numerator<=t.leg_cap_denominator&&bool(t.single_day_exception)&&pos(t.rolling_window_days)&&nn(t.rolling_window_cap)&&t.rolling_window_cap<=t.rolling_window_days&&t.one_per_day===true&&bool(t.skip_secured_night),"Invalid travel encounter limits");
    }
    for(const k of ["economy","solo_procedures"])req(p[k]===null||obj(p[k])&&p[k].scope==="source_grounded","Invalid source-grounded policy "+k);
    return p;
  }
  function compile(selectionPath,sources){
    req(path(selectionPath)&&obj(sources),"Explicit ruleset source selection required");
    const used=new Set();
    function get(p){req(path(p)&&own(sources,p)&&typeof sources[p]==="string","Missing selected source "+p);used.add(p);const x=JSON.parse(sources[p]);req(obj(x)&&x.schema_version===1,"Unsupported ruleset schema "+p);return x}
    const s=get(selectionPath);
    req(id(s.id)&&id(s.campaign_id)&&path(s.base)&&s.base.startsWith("rulesets/dnd5e-2014/")&&Array.isArray(s.modules)&&new Set(s.modules).size===s.modules.length&&(s.setting===null||path(s.setting)&&s.setting.startsWith("world/setting-rules/"))&&(s.character_overrides===null||path(s.character_overrides)&&s.character_overrides.startsWith("campaigns/"+s.campaign_id+"/")),"Invalid ruleset selection");
    const base=get(s.base);req(base.id==="dnd5e-2014"&&base.edition==="2014","Only explicit 2014 core is supported");
    req(base.parameters.martial===null&&base.parameters.revival===null&&base.parameters.travel===null&&base.parameters.economy===null&&base.parameters.solo_procedures===null&&base.parameters.rest.mode==="standard","Core base cannot embed optional modules");
    const p=clone(parameters(base.parameters)),selected=[],seen=new Set(),overrides=new Set(),moduleDeps=[];
    for(const file of s.modules){
      req(path(file)&&file.startsWith("rulesets/homebrew/"),"Invalid module route");
      const m=get(file);req(id(m.id)&&file==="rulesets/homebrew/"+m.id+"/module.json"&&!seen.has(m.id)&&own(kindsByModule,m.id)&&obj(m.settings)&&Array.isArray(m.sources)&&m.sources.length,"Unknown or duplicated module");
      const k=kindsByModule[m.id];req(Object.keys(m.settings).length===1&&own(m.settings,k)&&!overrides.has(k),"Overlapping or unrelated module settings");
      req(m.sources.every(a=>obj(a)&&path(a.path)&&Array.isArray(a.anchors)&&a.anchors.length&&a.anchors.every(txt)),"Module requires scoped rule provenance");
      seen.add(m.id);overrides.add(k);p[k]=clone(m.settings[k]);selected.push(m.id);
      const deps=m.depends_on||[];req(Array.isArray(deps)&&deps.every(id)&&new Set(deps).size===deps.length&&!deps.includes(m.id),"Invalid module dependency");moduleDeps.push(...deps);
    }
    req(moduleDeps.every(k=>seen.has(k)),"Missing enabled module dependency");parameters(p);
    const world=s.setting===null?null:get(s.setting);
    if(world){const w=world.parameters;req(id(world.id)&&world.scope==="setting"&&obj(w)&&obj(w.calendar)&&pos(w.calendar.days_per_year)&&pos(w.calendar.workweek_days)&&bool(w.healing_potions)&&obj(w.teleportation)&&pos(w.teleportation.permanent_circle_ward_miles)&&pos(w.teleportation.long_distance_over_feet)&&pos(w.teleportation.associated_object_days)&&Array.isArray(world.source_rules),"Invalid selected world rules")}
    const actorFile=s.character_overrides===null?null:get(s.character_overrides),characters=actorFile?actorFile.characters:{};
    req(!actorFile||actorFile.campaign_id===s.campaign_id&&obj(characters),"Character overrides cannot cross campaign identity");
    for(const [k,a] of Object.entries(characters)){
      req(id(k)&&obj(a)&&bool(a.martial_enrolled)&&bool(a.reborn_short_rest)&&obj(a.pre_short_rest)&&Object.keys(a.pre_short_rest).every(k=>["psi_recovery","second_wind"].includes(k)&&bool(a.pre_short_rest[k]))&&Array.isArray(a.rules),"Invalid actor rule overrides");
      req(!a.martial_enrolled||p.martial!==null,"Actor Martial Points enrollment requires selected module");
      req(!a.reborn_short_rest||p.rest.reborn_short_minutes!==null,"Actor Reborn Short Rest override requires its selected rest module");
      if(a.selected_standard_maneuvers)req(a.selected_standard_maneuvers.separate_from_martial_points===true&&a.selected_standard_maneuvers.resource==="Superiority Dice"&&Array.isArray(a.selected_standard_maneuvers.names),"Separate standard maneuver resource required");
    }
    let catalogue=null;
    if(p.martial){
      req(p.martial.catalogue_path==="rulesets/homebrew/martial-points/exploits.json","Unexpected martial catalogue");catalogue=get(p.martial.catalogue_path);
      req(Array.isArray(catalogue.exploits)&&catalogue.exploits.length,"Empty martial exploit catalogue");const ids=new Set();
      for(const e of catalogue.exploits){req(id(e.id)&&!ids.has(e.id)&&txt(e.name)&&pos(e.cost)&&["adopted","not_final","partially_unresolved"].includes(e.status)&&txt(e.effect),"Invalid martial exploit");ids.add(e.id);if(e.variable_cost){const v=e.variable_cost;req(e.status==="adopted"&&pos(v.min)&&pos(v.max)&&v.min===e.cost&&v.max>=v.min&&pos(v.bonus_per_point)&&bool(v.requires_nonproficient_skill),"Invalid variable exploit cost")}}
    }
    req(Object.keys(sources).length===used.size&&Object.keys(sources).every(k=>used.has(k)),"Unselected ruleset source included");
    return freeze({schema_version:1,id:s.id,campaign_id:s.campaign_id,edition:base.edition,selection_path:selectionPath,modules:selected,parameters:p,world:world?clone(world):null,characters:clone(characters),catalogue:catalogue?clone(catalogue):null,instance_procedures:actorFile?clone(actorFile.instance_procedures||[]):[],source_paths:[...used].sort()});
  }
  function collect(selectionPath,read){
    const files={},get=p=>{req(path(p),"Invalid ruleset source path");if(!own(files,p)){const raw=read(p);req(typeof raw==="string","Missing ruleset source "+p);files[p]=raw}return JSON.parse(files[p])};
    const s=get(selectionPath);get(s.base);if(s.setting!==null)get(s.setting);for(const p of s.modules){const m=get(p);if(m.settings?.martial)get(m.settings.martial.catalogue_path)}
    if(s.character_overrides!==null)get(s.character_overrides);return {files,rules:compile(selectionPath,files)};
  }
  function profileCheck(profile,rules){
    req(profile.campaign_id===rules.campaign_id&&profile.ruleset_id===rules.id&&profile.ruleset_path===rules.selection_path&&profile.rest_progress_limit===rules.parameters.rest.progress_limit,"Campaign profile and ruleset selection disagree");
    req(Object.keys(rules.characters).every(k=>profile.required_actor_ids.includes(k)),"Character overrides do not belong to selected campaign actors");return true;
  }
  function pins(files,hashBlob){return Object.fromEntries(Object.keys(files).sort().map(p=>[p,hashBlob(files[p])]))}
  function verifyActivation(profile,rules,files,activation,tree,hashBlob){
    profileCheck(profile,rules);const expected=pins(files,hashBlob);
    req(activation.ruleset_path===rules.selection_path&&activation.ruleset_id===rules.id&&equal(activation.ruleset_pins,expected),"Activation ruleset selection or pins differ");
    req(Object.entries(expected).every(([p,h])=>tree[p]===h),"Selected ruleset sources changed; refresh approved ruleset activation before play");return true;
  }
  // Exact selected bytes plus the controlling detailed rule/engine versions.
  // Source revisions are not retroactive; old accepted originals retain their receipts.
  function effectiveReceipt(profile,rules,files,activation,tree,hashBlob,hash){
    verifyActivation(profile,rules,files,activation,tree,hashBlob);
    const selected=pins(files,hashBlob),paths=profile.effective_rule_sources;
    req(Array.isArray(paths)&&paths.length&&new Set(paths).size===paths.length&&paths.every(path),"Explicit effective rule source inventory required");
    const detail=Object.fromEntries([...paths].sort().map(p=>{req(/^[a-f0-9]{40}$/.test(tree[p]||""),"Missing exact detailed rule source "+p);return [p,tree[p]]}));
    req(path(activation.profile_path)&&tree[activation.profile_path]===activation.profile_blob&&/^[a-f0-9]{40}$/.test(activation.profile_blob),"Profile identity missing");
    req(/^[a-f0-9]{40}$/.test(activation.connector_bundle_blob)&&tree["engine/connector-bundle.js"]===activation.connector_bundle_blob,"Executable bundle identity changed");
    const body={schema_version:2,campaign_id:profile.campaign_id,id:rules.id,selection_pin:selected[rules.selection_path],selected_pins:selected,detailed_rule_pins:detail,engine_blob:activation.connector_bundle_blob,profile_blob:activation.profile_blob};
    return {...body,effective_sha256:hash(body)};
  }
  function describe(r){return {id:r.id,campaign_id:r.campaign_id,edition:r.edition,setting:r.world?.id||null,modules:[...r.modules],rest_mode:r.parameters.rest.mode,rest_progress_limit:r.parameters.rest.progress_limit,martial_enabled:r.parameters.martial!==null,revival_enabled:r.parameters.revival!==null,character_override_ids:Object.keys(r.characters),source_paths:[...r.source_paths]}}
  return {compile,collect,profileCheck,pins,verifyActivation,effectiveReceipt,describe};
})(), rules=K.compile(profile.ruleset_path,ruleFiles);
  K.profileCheck(profile,rules);
  const R=(function createRuntime(){
  "use strict";
  const fail=m=>{throw Error(m)};
  const require=(x,m)=>{if(!x)fail(m)};
  const own=(x,k)=>x!==null&&typeof x==="object"&&Object.hasOwn(x,k);
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const str=x=>typeof x==="string"&&x.trim().length>0;
  const integer=x=>Number.isSafeInteger(x);
  const nonneg=x=>integer(x)&&x>=0;
  const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x);
  const eventId=x=>typeof x==="string"&&/^EVT-V2-[A-Z0-9-]{1,120}$/.test(x);
  const canon=x=>{
    if(x===null||typeof x==="boolean"||typeof x==="string")return JSON.stringify(x);
    if(typeof x==="number"){require(Number.isFinite(x),"Non-finite JSON number");return JSON.stringify(x)}
    if(Array.isArray(x))return "["+x.map(canon).join(",")+"]";
    require(obj(x),"Unsupported JSON value");
    return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canon(x[k])).join(",")+"}";
  };
  const equal=(a,b)=>canon(a)===canon(b);
  const clone=x=>JSON.parse(canon(x));
  const json=x=>JSON.stringify(x,null,2)+"\n";
  const time=t=>{require(obj(t)&&integer(t.day)&&t.day>=0&&integer(t.minute)&&t.minute>=0&&t.minute<1440,"Invalid fictional clock");return t.day*1440+t.minute};
  const position=p=>{require(obj(p)&&integer(p.x)&&integer(p.y)&&(!own(p,"z")||integer(p.z)),"Invalid position");return p};
  const actor=(s,k)=>{require(id(k)&&own(s.actors,k),"Unknown actor: "+k);return s.actors[k]};
  function validateHead(h){
    require(obj(h)&&h.schema_version===1&&["shadow","synthetic"].includes(h.mode),"Unactivated or invalid runtime mode");
    require(id(h.campaign_id)&&nonneg(h.revision)&&str(h.last_event_id)&&str(h.checkpoint),"Invalid runtime identity");
    require(obj(h.state)&&obj(h.state.actors)&&obj(h.state.supplies)&&obj(h.state.positions)&&obj(h.state.scene),"Missing state");
    const s=h.state;time(s.clock);require(str(s.scene.id)&&str(s.scene.location)&&str(s.scene.description)&&str(s.scene.pending),"Incomplete scene/pending decision");
    require(Array.isArray(s.scene.present)&&new Set(s.scene.present).size===s.scene.present.length,"Invalid party list");
    for(const k of s.scene.present)actor(s,k);
    require(Array.isArray(h.applied_ids)&&new Set(h.applied_ids).size===h.applied_ids.length&&h.applied_ids.every(eventId),"Invalid event history");
    require(Array.isArray(h.rng_batch_ids)&&new Set(h.rng_batch_ids).size===h.rng_batch_ids.length&&h.rng_batch_ids.every(x=>/^[0-9a-f]{32}$/.test(x)),"Invalid RNG history");
    for(const [k,a] of Object.entries(s.actors)){
      require(id(k)&&obj(a)&&str(a.name)&&["player","dm"].includes(a.controller),"Invalid actor");
      if(a.hp!==null)require(obj(a.hp)&&nonneg(a.hp.current)&&nonneg(a.hp.max)&&a.hp.current<=a.hp.max&&a.hp.max>0,"HP bounds");
      require(a.purse_cp===null||nonneg(a.purse_cp),"Purse bounds");
      require(obj(a.resources),"Missing resource map");
      for(const [n,r] of Object.entries(a.resources))require(str(n)&&obj(r)&&nonneg(r.current)&&nonneg(r.max)&&r.current<=r.max,"Resource bounds");
    }
    for(const [k,v] of Object.entries(s.supplies))require(id(k)&&nonneg(v),"Supply bounds");
    for(const [k,p] of Object.entries(s.positions)){actor(s,k);position(p)}
    require(s.queue===null||Array.isArray(s.queue),"Invalid event queue");
    if(s.queue!==null)validateQueue(s.queue);
    canon(h);return h;
  }
  function validateQueue(queue){
    const seen=new Set();
    for(const e of queue){
      require(obj(e)&&id(e.id)&&!seen.has(e.id)&&["pending","closed"].includes(e.status)&&str(e.source),"Invalid queue record");
      seen.add(e.id);require(e.at===null||nonneg(e.at),"Invalid queue time");
      require(Array.isArray(e.wake_on)&&e.wake_on.every(id),"Invalid queue signal");
      require(e.at!==null||e.wake_on.length||e.status==="closed","Unreachable queue record");
      require(Array.isArray(e.requires)&&e.requires.every(id),"Invalid queue prerequisites");
    }
    for(const e of queue)require(e.requires.every(k=>seen.has(k)&&k!==e.id),"Unknown/self queue dependency");
    const map=new Map(queue.map(e=>[e.id,e])),visiting=new Set(),done=new Set();
    function visit(k){if(done.has(k))return;require(!visiting.has(k),"Queue dependency cycle");visiting.add(k);for(const d of map.get(k).requires)visit(d);visiting.delete(k);done.add(k)}
    for(const k of seen)visit(k);
  }
  function selectDue(queue,through,signals=[]){
    validateQueue(queue);require(nonneg(through)&&Array.isArray(signals)&&signals.every(id),"Invalid queue cutoff/signals");
    const closed=new Set(queue.filter(e=>e.status==="closed").map(e=>e.id));
    return queue.filter(e=>e.status==="pending"&&((e.at!==null&&e.at<=through)||e.wake_on.some(k=>signals.includes(k)))).map(e=>({id:e.id,at:e.at,effective_at:e.at!==null&&e.at<=through?e.at:through,source:e.source,blocked_by:e.requires.filter(k=>!closed.has(k))})).sort((a,b)=>a.effective_at-b.effective_at||(a.id<b.id?-1:a.id>b.id?1:0));
  }
  function reviewTime(s,event,to){
    const changed=to>time(s.clock);
    if(!changed&&!event.world_review)return;
    require(s.queue!==null,"World-clock integration not migrated; use existing DM procedure");
    const r=event.world_review;
    require(obj(r)&&r.through===to&&Array.isArray(r.signals)&&Array.isArray(r.checks),"Missing world review");
    const due=selectDue(s.queue,to,r.signals),map=new Map(s.queue.map(x=>[x.id,x]));
    require(equal(r.checks.map(x=>x.id),due.map(x=>x.id)),"Missing/out-of-order world check");
    for(const check of r.checks){
      const q=map.get(check.id);require(str(check.evidence)&&["held","resolved","choice"].includes(check.outcome),"Invalid world disposition");
      require(!q.requires.some(k=>map.get(k).status!=="closed")||check.outcome==="held","Unmet world prerequisite");
      if(check.outcome==="choice")require(check.at===to,"Cannot pass a reachable decision");
      if(check.outcome==="resolved"){q.status="closed";continue}
      require(check.next_at===null||integer(check.next_at)&&check.next_at>to,"Invalid next world check");
      require(Array.isArray(check.wake_on)&&check.wake_on.every(id),"Missing next trigger");
      q.at=check.next_at;q.wake_on=clone(check.wake_on);
    }
    validateQueue(s.queue);
  }
  function validateRng(h,r){
    require(obj(r)&&["rolled","no_rolls"].includes(r.status),"Missing RNG evidence");
    if(r.status==="no_rolls"){require(str(r.reason)&&!own(r,"receipts"),"Invalid no-roll receipt");return []}
    require(Array.isArray(r.receipts)&&r.receipts.length>0,"Empty roll receipt");
    const seen=new Set(h.rng_batch_ids),rolls=new Set(),added=[];
    for(const b of r.receipts){
      require(obj(b)&&b.schema_version===1&&b.generator==="python.secrets.randbelow"&&typeof b.batch_id==="string"&&/^[0-9a-f]{32}$/.test(b.batch_id)&&!seen.has(b.batch_id),"Invalid or reused RNG batch");
      seen.add(b.batch_id);added.push(b.batch_id);require(Array.isArray(b.rolls)&&b.rolls.length,"Empty rolls");
      for(const roll of b.rolls){require(str(roll.id)&&!rolls.has(roll.id)&&integer(roll.sides)&&roll.sides>=2&&Array.isArray(roll.faces)&&roll.faces.length&&roll.faces.every(f=>integer(f)&&f>=1&&f<=roll.sides),"Invalid or duplicated roll");rolls.add(roll.id)}
    }
    return added;
  }
  function authorize(a,op,allowConsequence=false){
    require(str(op.evidence),"Missing operation evidence");
    if(a.controller==="player"){
      require(obj(op.authorization)&&str(op.authorization.evidence),"Missing player authorization");
      require(["player","standing_delegation",...(allowConsequence?["rules_consequence"]:[])].includes(op.authorization.kind),"Unauthorized player action");
    }
  }
  function operation(s,o){
    require(obj(o)&&str(o.evidence),"Missing typed operation evidence");
    if(o.type==="hp"){
      const a=actor(s,o.actor);require(a.hp!==null&&a.hp.current===o.before,"HP before mismatch");
      require(integer(o.amount)&&o.amount>0&&["damage","healing"].includes(o.kind),"Invalid adjudicated HP effect");
      require(a.hp.current>0,"Zero-HP mechanics are not implemented");
      const target=o.kind==="damage"?Math.max(0,a.hp.current-o.amount):Math.min(a.hp.max,a.hp.current+o.amount);
      require(target>0,"Zero-HP mechanics are not implemented");
      require(target===o.after,"HP arithmetic mismatch");a.hp.current=target;
    }else if(o.type==="resource"){
      const a=actor(s,o.actor);authorize(a,o);
      require(str(o.resource)&&own(a.resources,o.resource),"Unknown resource");
      const r=a.resources[o.resource];require(r.max>0&&r.current===o.before,"Resource before mismatch or retired feature");
      require(integer(o.amount)&&o.amount>0&&["spend","recover"].includes(o.kind),"Invalid resource amount");
      if(o.kind==="recover")require(str(o.recovery_basis),"Recovery must have verified qualifying basis");
      const target=r.current+(o.kind==="spend"?-o.amount:o.amount);
      require(nonneg(target)&&target<=r.max&&target===o.after,"Resource range/arithmetic mismatch");r.current=target;
    }else if(o.type==="currency"){
      const a=actor(s,o.actor);authorize(a,o,true);
      require(a.purse_cp!==null&&a.purse_cp===o.before&&integer(o.delta),"Currency before mismatch");
      const target=a.purse_cp+o.delta;require(nonneg(target)&&target===o.after,"Currency arithmetic mismatch");a.purse_cp=target;
    }else if(o.type==="supply"){
      require(id(o.supply)&&own(s.supplies,o.supply)&&s.supplies[o.supply]===o.before&&integer(o.delta),"Supply before mismatch");
      require(obj(o.authorization)&&str(o.authorization.evidence)&&["player","rules_consequence","standing_delegation"].includes(o.authorization.kind),"Missing supply authorization");
      const target=o.before+o.delta;require(nonneg(target)&&target===o.after,"Supply arithmetic mismatch");s.supplies[o.supply]=target;
    }else if(o.type==="position"){
      const a=actor(s,o.actor);authorize(a,o,true);
      require(own(s.positions,o.actor)&&equal(s.positions[o.actor],o.before),"Position before mismatch");position(o.after);s.positions[o.actor]=clone(o.after);
    }else fail("Unsupported operation: "+o.type);
  }
  function applyTurn(head,event){
    validateHead(head);
    require(obj(event)&&event.schema_version===1&&event.mode===head.mode&&event.campaign_id===head.campaign_id,"Event mode/campaign mismatch");
    require(eventId(event.event_id)&&!head.applied_ids.includes(event.event_id),"Duplicate or invalid event ID");
    require(event.expected_revision===head.revision&&event.predecessor===head.last_event_id&&event.source_checkpoint===head.checkpoint,"Stale revision/predecessor");
    require(str(event.evidence)&&str(event.destination_checkpoint)&&event.destination_checkpoint!==head.checkpoint&&obj(event.scene)&&Array.isArray(event.operations),"Incomplete typed turn");
    require(str(event.scene.id)&&str(event.scene.location)&&str(event.scene.description)&&str(event.scene.pending)&&Array.isArray(event.scene.present),"Incomplete destination scene");
    require(Array.isArray(event.player_rolls)&&event.player_rolls.every(r=>str(r.evidence)&&integer(r.sides)&&r.sides>=2&&Array.isArray(r.faces)&&r.faces.length>0&&r.faces.every(f=>integer(f)&&f>=1&&f<=r.sides)),"Invalid player roll evidence");
    const batches=validateRng(head,event.rng_evidence),next=clone(head);
    const t=time(event.clock);require(t>=time(next.state.clock),"Cannot reverse time");
    reviewTime(next.state,event,t);
    for(const op of event.operations)operation(next.state,op);
    next.state.clock=clone(event.clock);next.state.scene=clone(event.scene);
    next.checkpoint=event.destination_checkpoint;next.last_event_id=event.event_id;next.revision++;
    next.applied_ids.push(event.event_id);next.rng_batch_ids.push(...batches);
    if(next.baseline_context)next.baseline_context.current=false;
    validateHead(next);return next;
  }
  function planCommit(head,event,existing,branch){
    validateHead(head);
    require(typeof branch==="string"&&/^runtime-v2\/[a-z0-9][a-z0-9-]*$/.test(branch),"Shadow/synthetic transaction cannot target live main");
    require(head.mode==="synthetic"||head.mode==="shadow","Live activation absent");
    require(eventId(event?.event_id),"Invalid event file ID");
    const root=head.mode==="synthetic"?"campaigns/_runtime-smoke":"campaigns/"+head.campaign_id;
    if(existing!==null){
      require(equal(existing,event)&&head.last_event_id===event.event_id&&head.applied_ids.includes(event.event_id),"Conflicting or old event; inspect durable state");
      return {status:"idempotent",head:clone(head),tree_elements:[]};
    }
    const next=applyTurn(head,event);
    return {status:"prepared",head:next,tree_elements:[{path:root+"/events/"+event.event_id+".json",mode:"100644",type:"blob",content:json(event)},{path:root+"/live/head.json",mode:"100644",type:"blob",content:json(next)}]};
  }
  function resolveEntity(index,key,role="dm"){
    require(obj(index)&&obj(index.entities)&&id(key)&&own(index.entities,key),"Unknown indexed entity");
    const e=index.entities[key];require(role==="dm"||role==="player","Invalid visibility role");
    require(role==="dm"||e.visibility==="player_known","Unrevealed or mixed record");
    return clone(e);
  }
  function checkPins(pins,tree){
    require(obj(pins)&&obj(tree),"Missing source pins/tree");
    const bad=Object.entries(pins).filter(([p,sha])=>!own(tree,p)||tree[p]!==sha).map(([p])=>p);
    return {ok:bad.length===0,changed:bad};
  }
  return {canon,equal,clone,json,validateHead,validateQueue,selectDue,applyTurn,planCommit,resolveEntity,checkPins};
})(), S=(function createShards(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(x,k)=>Object.hasOwn(x,k),clone=R.clone;
  // Portable SHA-256 of UTF-8, verified against Node crypto in CI. No network or randomness.
  function utf8(s){const a=[];for(const ch of s){const n=ch.codePointAt(0);if(n<128)a.push(n);else if(n<2048)a.push(192|n>>>6,128|n&63);else if(n<65536){const x=n>=0xd800&&n<=0xdfff?0xfffd:n;a.push(224|x>>>12,128|x>>>6&63,128|x&63)}else a.push(240|n>>>18,128|n>>>12&63,128|n>>>6&63,128|n&63)}return a}
  function sha256(s){
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const a=utf8(s),len=a.length*8,hi=Math.floor(len/4294967296),lo=len>>>0;a.push(128);while(a.length%64!==56)a.push(0);for(const v of [hi,lo])for(let i=3;i>=0;i--)a.push(v>>>8*i&255);
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],rr=(x,n)=>x>>>n|x<<32-n;
    for(let o=0;o<a.length;o+=64){const w=new Uint32Array(64);for(let j=0;j<16;j++)w[j]=(a[o+j*4]<<24|a[o+j*4+1]<<16|a[o+j*4+2]<<8|a[o+j*4+3])>>>0;for(let j=16;j<64;j++){const x=w[j-15],y=w[j-2];w[j]=(w[j-16]+(rr(x,7)^rr(x,18)^x>>>3)+w[j-7]+(rr(y,17)^rr(y,19)^y>>>10))>>>0}let [A,B,C,D,E,F,G,I]=H;for(let j=0;j<64;j++){const t1=(I+(rr(E,6)^rr(E,11)^rr(E,25))+((E&F)^(~E&G))+K[j]+w[j])>>>0,t2=((rr(A,2)^rr(A,13)^rr(A,22))+((A&B)^(A&C)^(B&C)))>>>0;I=G;G=F;F=E;E=(D+t1)>>>0;D=C;C=B;B=A;A=(t1+t2)>>>0}for(const [j,v] of [A,B,C,D,E,F,G,I].entries())H[j]=(H[j]+v)>>>0}
    return H.map(x=>x.toString(16).padStart(8,"0")).join("");
  }
  const key=s=>String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)+"-"+sha256(String(s)).slice(0,12);
  function split(domain,root){
    req(["campaigns/valenthia","campaigns/_runtime-smoke"].includes(root),"Unapproved state root");
    req(domain.mode==="shadow_domain_projection"&&domain.state&&typeof domain.checkpoint==="string","Invalid domain snapshot");
    const records=[],files={};
    const group={inventory:r=>r.owner,market:r=>r.settlement,relationships:r=>r.from_id,estates:(r,k)=>k};
    for(const [field,value] of Object.entries(domain.state)){
      if(own(group,field)){
        const buckets=Object.create(null);
        for(const [k,row] of Object.entries(value)){const bucket=group[field](row,k);req(typeof bucket==="string"&&bucket.length,"Missing shard identity");if(!own(buckets,bucket))buckets[bucket]=Object.create(null);buckets[bucket][k]=row}
        for(const [bucket,data] of Object.entries(buckets)){const path=root+"/state/shards/"+field+"/"+key(bucket)+".json",content=R.json(R.clone({field,bucket,data}));files[path]=content;records.push({field,bucket,path,sha256:sha256(content),count:Object.keys(data).length})}
        if(!Object.keys(buckets).length){const path=root+"/state/shards/"+field+"/empty.json",content=R.json(R.clone({field,bucket:null,data:{}}));files[path]=content;records.push({field,bucket:null,path,sha256:sha256(content),count:0})}
      }else{
        const path=root+"/state/shards/"+field+".json",content=R.json(R.clone({field,bucket:null,data:value}));files[path]=content;records.push({field,bucket:null,path,sha256:sha256(content),count:Array.isArray(value)?value.length:typeof value==="object"&&value!==null?Object.keys(value).length:1})
      }
    }
    records.sort((a,b)=>a.path.localeCompare(b.path));
    const meta=clone(domain);delete meta.state;
    const manifest={schema_version:1,mode:"shadow_sharded_projection",checkpoint:domain.checkpoint,meta,records};
    return {manifest,files};
  }
  function join(manifest,files){
    req(manifest.mode==="shadow_sharded_projection"&&manifest.checkpoint===manifest.meta.checkpoint&&Array.isArray(manifest.records),"Invalid manifest");
    const state=Object.create(null),seen=new Set(),grouped=new Set(["inventory","market","relationships","estates"]);
    for(const r of manifest.records){
      req(!seen.has(r.path)&&own(files,r.path)&&sha256(files[r.path])===r.sha256,"Missing, duplicate or altered shard");
      seen.add(r.path);const d=JSON.parse(files[r.path]);req(d.field===r.field&&d.bucket===r.bucket,"Shard identity differs");
      req(!["__proto__","constructor","prototype"].includes(r.field),"Unsafe field");
      if(grouped.has(r.field)){if(!own(state,r.field))state[r.field]=Object.create(null);for(const [k,v] of Object.entries(d.data)){req(!own(state[r.field],k),"Duplicate shard record");state[r.field][k]=v}}
      else{req(!own(state,r.field),"Repeated whole-field shard");state[r.field]=d.data}
    }
    return {...clone(manifest.meta),state};
  }
  function changed(oldManifest,next,root){
    const prior=new Map(oldManifest.records.map(r=>[r.path,r.sha256])),files=Object.entries(next.files).filter(([p,raw])=>prior.get(p)!==sha256(raw)).map(([path,content])=>({path,mode:"100644",type:"blob",content}));
    // A shard that leaves the manifest remains immutable historical bytes; it is no longer read.
    return [{path:root+"/state/manifest.json",mode:"100644",type:"blob",content:R.json(next.manifest)},...files];
  }
  return {sha256,split,join,changed};
})(R), A=(function createLegacyAdapter(){
  "use strict";
  const assert=(x,m)=>{if(!x)throw Error(m)};
  const own=(a,k)=>Object.hasOwn(a,k);
  function csv(raw){
    assert(typeof raw==="string","CSV required");
    const rows=[];let row=[],field="",quoted=false,afterQuote=false;
    const finishField=()=>{row.push(field);field="";afterQuote=false};
    const finishRow=()=>{finishField();if(row.length!==1||row[0]!=="")rows.push(row);row=[]};
    for(let i=0;i<raw.length;i++){
      const c=raw[i];
      if(quoted){if(c==='"'){if(raw[i+1]==='"'){field+='"';i++}else{quoted=false;afterQuote=true}}else field+=c;continue}
      if(c===","){finishField();continue}
      if(c==="\n"||c==="\r"){if(c==="\r"&&raw[i+1]==="\n")i++;finishRow();continue}
      assert(!afterQuote,"Unexpected character after CSV quote");
      if(c==='"'){assert(field==="","Misplaced CSV quote");quoted=true}else field+=c;
    }
    assert(!quoted,"Unclosed CSV quote");if(row.length||field.length||afterQuote)finishRow();
    assert(rows.length>0,"Empty CSV");
    const header=rows.shift();assert(new Set(header).size===header.length&&header.every(Boolean),"Invalid CSV header");
    return rows.map((r,i)=>{assert(r.length===header.length,"CSV width mismatch row "+(i+2));return Object.fromEntries(header.map((k,j)=>[k,r[j]]))});
  }
  const moment=s=>{const m=/^D(\d{1,5})T([01]\d|2[0-3]):([0-5]\d)$/.exec(s);assert(m,"Invalid scheme time: "+s);return Number(m[1])*1440+Number(m[2])*60+Number(m[3])};
  const parseSchemes=(tables)=>{
    const result=Object.create(null);
    for(const [path,content] of Object.entries(tables))for(const row of csv(content)){
      const key=row.scheme_id;
      assert(key&&!own(result,key),"Duplicate scheme "+key);
      assert(row.last_review&&row.wake_on?.trim(),"Missing scheme review/trigger "+key);
      if(!["signal","closed"].includes(row.next_check))moment(row.next_check);
      result[key]={...row,owner_path:path};
    }
    return result;
  };
  function isDue(row,through,signals=[]){
    const cutoff=moment(through);
    return row.next_check!=="closed"&&(row.next_check!=="signal"&&moment(row.next_check)<=cutoff||row.wake_on.split(/\s+/).some(x=>signals.includes(x)));
  }
  function buildDueIndex(schemes){
    const timed=[],bySignal=Object.create(null);
    for(const row of Object.values(schemes)){
      if(row.next_check==="closed")continue;
      if(row.next_check!=="signal")timed.push({id:row.scheme_id,at:moment(row.next_check)});
      for(const tag of new Set(row.wake_on.split(/\s+/).filter(Boolean)))(bySignal[tag]??=[]).push(row.scheme_id);
    }
    timed.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
    return {timed,bySignal};
  }
  function selectDue(schemes,index,through,signals=[]){
    const cutoff=moment(through),ids=new Set();
    let lo=0,hi=index.timed.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(index.timed[mid].at<=cutoff)lo=mid+1;else hi=mid}
    for(let i=0;i<lo;i++)ids.add(index.timed[i].id);
    for(const signal of new Set(signals))for(const id of index.bySignal[signal]||[])ids.add(id);
    return [...ids].map(id=>{
      const row=schemes[id],date=row.next_check==="signal"?null:moment(row.next_check);
      return {id,effective_at:date!==null&&date<=cutoff?date:cutoff,actor:row.actor_id,source:row.owner_path,previous:row.last_review,next_check:row.next_check};
    }).sort((a,b)=>a.effective_at-b.effective_at||(a.id<b.id?-1:a.id>b.id?1:0));
  }
  function due(schemes,through,signals=[]){return selectDue(schemes,buildDueIndex(schemes),through,signals)}
  function buildIndex(tree,sources,source_commit){
    const entities=Object.create(null),missing=[];
    const known=(p)=>own(tree,p);
    function add(k,path,kind,visibility,extra={}){
      assert(!own(entities,k),"Duplicate indexed identity "+k);
      if(!known(path)){missing.push({id:k,path,reason:"owner path not in pinned tree; unresolved"});return}
      entities[k]={path,blob:tree[path],kind,visibility,...extra};
    }
    for(const [p,sha] of Object.entries(tree)){
      if(/^world\/politics\/[^/]+\.md$/.test(p))add("world."+p.split("/").pop().slice(0,-3),p,"world_canon","mixed");
      else if(/^campaign\/continuity\/rules(?:-[^/]+)?\.md$/.test(p))add("rules."+p.split("/").pop().slice(0,-3),p,"rules","mixed");
      else if(/^prep\/dm-only\/[^/]+\.md$/.test(p))add("prep."+p.split("/").pop().slice(0,-3),p,"adventure_owner","dm");
    }
    for(const [path,prefix] of [["data/npcs/registry.csv","npc."],["prep/dm-only/npcs/registry.csv","private.npc."]]){
      for(const row of csv(sources[path])){
        const direct=row.profile&&known(row.profile)?row.profile:row.evidence_path?.split("#")[0];
        add(prefix+row.npc_id,direct,"npc",prefix==="npc."?"mixed":"dm",{name:row.name,tier:row.tier,lookup:row.lookup,evidence_path:row.evidence_path,registry:path});
      }
    }
    for(const row of csv(sources["prep/dm-only/quest-delivery/arcs.csv"]))add("quest."+row.id,row.owner,"quest","dm",{title:row.title,lookup:row.id,registry:"prep/dm-only/quest-delivery/arcs.csv"});
    for(const row of csv(sources["prep/dm-only/quest-delivery/hooks.csv"]))add("hook."+row.id,"prep/dm-only/quest-delivery/hooks.csv","hook","dm",{lookup:row.id,arc:row.arc,actor:row.actor,regions:row.regions});
    add("location.raukhars-rest","world/politics/dwarves-accord.md","location","mixed",{lookup:"Raukhar's Rest",prep:"prep/dm-only/dm-standing-story-directions.md"});
    add("location.silareth-ridges","world/politics/geography-seats.md","location","mixed",{lookup:"Silareth Ridges",context:"runtime/SCENE_CACHE.md"});
    return {schema_version:1,mode:"read_only_source_index",source_commit,entities,unresolved:missing,notes:"Stable locators, not new canon; mixed/private records are DM-only for retrieval. Not a complete atlas, no duplicate world authority."};
  }
  function party(dashboard){
    assert(dashboard.tracker_status==="PASS"&&Array.isArray(dashboard.party),"Dashboard tracker not verified");
    const result=Object.create(null),ids={Valenthia:"v",Cirren:"cirren",Fenar:"fenar"};
    for(const row of dashboard.party){
      const id=ids[row.name];assert(id&&!own(result,id),"Unexpected/duplicate party actor");
      const num=(x)=>{assert(typeof x==="string"&&x.trim()!==""&&Number.isSafeInteger(Number(x))&&Number(x)>=0||Number.isSafeInteger(x)&&x>=0,"Non-integer counter");return Number(x)};
      const resources=Object.create(null),statuses=Object.create(null);
      for(const r of row.resources){
        if(r.max!==""&&r.max!==null&&r.max!==undefined){assert(!own(resources,r.name),"Duplicate resource");resources[r.name]={current:num(r.current),max:num(r.max),recovery:r.recovery}}
        else statuses[r.name]=r.current;
      }
      result[id]={name:row.name,controller:id==="v"?"player":"dm",hp:{current:num(row.hp),max:num(row.max_hp)},ac:num(row.ac),level:num(row.level),initiative:Number(row.initiative),speed:row.speed===null?null:num(row.speed),purse_cp:row.purse_cp===null?null:num(row.purse_cp),resources,statuses};
    }
    assert(Object.keys(result).length===3,"Incomplete party");
    return result;
  }
  return {csv,moment,parseSchemes,due,isDue,buildDueIndex,selectDue,buildIndex,party};
})(), W=(function createWorldClock(R,A){
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0,clone=R.clone;
  const stamp=t=>"D"+t.day+"T"+String(Math.floor(t.minute/60)).padStart(2,"0")+":"+String(t.minute%60).padStart(2,"0");
  function resolve(domain,from,to,event){
    const start=A.moment(stamp(from)),cutoff=A.moment(stamp(to));req(cutoff>=start,"Cannot reverse world clock");
    const d=clone(domain),schemes=d.state.schemes,r=event.npc_review,accepted=new Set(event.accepted_ids);
    if(!r){req(cutoff===start,"Elapsed time requires an explicit global review, including quiet intervals");return {domain:d,checks:[]}}
    req(r.through===stamp(to)&&Array.isArray(r.signals)&&r.signals.every(txt)&&Array.isArray(r.checks),"NPC review cutoff or signals invalid");
    const initial=new Set(A.due(schemes,r.through,r.signals).map(x=>x.id)),seen=new Set(),ids=new Set();
    let previousAt=start;
    for(let i=0;i<r.checks.length;i++){
      const c=r.checks[i],row=schemes[c.scheme],at=A.moment(c.at);
      req(Object.hasOwn(schemes,c.scheme)&&row.next_check!=="closed"&&row.last_review===c.previous,"Stale, closed or unknown scheme");
      req(at>=previousAt&&at<=cutoff&&txt(c.basis),"Review outside actual interval or missing evidence");
      req(["acted","ended","reused","blocked","choice"].includes(c.outcome),"Unknown scheme outcome");
      if(c.outcome==="choice")req(at===cutoff&&txt(c.basis),"Passed a reachable player choice");
      if(c.outcome==="ended")req(c.next_check==="closed","Ended scheme not closed");
      if(c.next_check==="closed")req(["ended","reused"].includes(c.outcome),"Invalid closure");
      if(!["closed","signal"].includes(c.next_check))req(A.moment(c.next_check)>at,"Next timed review not after actual attempt");
      if(["acted","ended"].includes(c.outcome))req(accepted.has(c.event_id),"Actual scheme result needs accepted event");
      if(c.outcome==="reused")throw Error("Reused historical outcome requires exact external owner-evidence verifier; use legacy path");
      const currentDue=A.isDue(row,c.at,r.signals);
      req(currentDue,"Scheme not eligible at actual review time");
      const receipt=(event.legacy_entry?.request_id||event.event_id)+"/"+(i+1);
      req(!ids.has(receipt),"Duplicate review receipt");ids.add(receipt);
      row.next_check=c.next_check;row.last_review=receipt;
      if(c.wake_on!==undefined){req(Array.isArray(c.wake_on)&&c.wake_on.length&&c.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Bad replacement wake signals");row.wake_on=c.wake_on.join(" ")}
      if(["acted","ended"].includes(c.outcome)){row.last_verified_milestone=c.basis;row.last_event=c.event_id}
      previousAt=at;seen.add(c.scheme);
    }
    req([...initial].every(x=>seen.has(x))&&A.due(schemes,r.through).length===0,"Outstanding timed or signaled scheme review");
    return {domain:d,checks:clone(r.checks)};
  }
  return {stamp,resolve};
})(R,A), F=(function createInformationNetwork(A){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const categories=["political","military","supernatural","economic","religious","cultural","environmental","personal"];
  const modes=["firsthand","road","ship","official-courier","guild","temple","pigeon","magical"];
  function validate(report){
    const hops=report.hops;
    req(Array.isArray(hops)&&hops.length>0&&hops.length<=24,"An actual information route requires bounded recorded hops");
    let from=report.origin,previous=report.occurred_at?A.moment(report.occurred_at):null;
    for(const h of hops){
      req(h&&h.from===from&&txt(h.to)&&txt(h.sender)&&txt(h.recipient)&&txt(h.basis)&&modes.includes(h.mode),"Unknown or disconnected information hop");
      const departure=A.moment(h.departed_at),arrival=A.moment(h.arrived_at);
      req((previous===null||departure>=previous)&&arrival>=departure,"Information cannot precede its source or previous delivery");
      if(h.from!==h.to&&h.mode!=="magical")req(arrival>departure,"Nonmagical travel cannot be instantaneous");
      if(h.mode==="firsthand")req(h.from===h.to,"Firsthand observation is local, not remote transport");
      if(h.mode==="pigeon")req(txt(h.home_loft)&&h.home_loft===h.to&&txt(h.loft_basis),"Homing bird must return to an established trained home loft");
      if(h.mode==="magical")req(txt(h.channel_basis)&&txt(h.availability_basis),"Magical contact requires an established channel and actual availability");
      req(["confirmed","reported","rumor"].includes(h.certainty),"Preserve the epistemic status of each message");
      previous=arrival;from=h.to;
    }
    const first=hops[0],last=hops.at(-1);
    req(from===report.destination&&first.departed_at===report.departed_at&&last.arrived_at===report.arrived_at&&previous<=A.moment(report.heard_at),"Route endpoints/timestamps do not match actual delivery");
    req(last.recipient===report.speaker||txt(report.speaker_basis),"Show how the actual speaker learned the final report");
    const rank={rumor:0,reported:1,confirmed:2};
    if(report.certainty!=="rumor")req(hops.every(h=>rank[h.certainty]>=rank[report.certainty]||txt(h.corroboration_basis)),"An uncorroborated rumor/report cannot become confirmed by repetition");
    return {hops:hops.length,arrival:previous,category:report.category||null};
  }
  function select(rows,{regions=[],modes:allowed=[]}={}){
    req(Array.isArray(regions)&&Array.isArray(allowed),"Explicit local scope required");
    return rows.filter(r=>r.regions.split(/\s+/).some(x=>regions.includes(x))&&(!allowed.length||allowed.includes(r.mode)));
  }
  return {categories,modes,validate,select};
})(A), N=(function createWorldNews(R,A,W,F){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),text=x=>typeof x==="string"&&x.trim().length>0;
  const empty=()=>({schema_version:1,pending:[],delivered:[]});
  const stamp=t=>A.moment(W.stamp(t));
  const cpTime=cp=>{const m=/^D(\d+)-([01]\d|2[0-3])([0-5]\d)-/.exec(cp);req(m,"News source has no exact clock");return Number(m[1])*1440+Number(m[2])*60+Number(m[3])};
  function validate(s){
    req(s&&s.schema_version===1&&Array.isArray(s.pending)&&Array.isArray(s.delivered),"Invalid world-news cursor");
    const ids=new Set(),reports=new Set();
    for(const x of s.pending){req(text(x.closure)&&text(x.arc)&&Number.isSafeInteger(x.day)&&!ids.has(x.closure)&&(!own(x,"next_trigger")||text(x.next_trigger)&&text(x.reason)&&text(x.last_review_scene)),"Invalid/duplicate pending quest closure");ids.add(x.closure)}
    for(const x of s.delivered){req(text(x.news_id)&&text(x.source_event)&&text(x.heard_event)&&text(x.arc)&&Array.isArray(x.closures)&&(x.closures.length||x.ordinary===true)&&!reports.has(x.news_id),"Invalid/duplicate delivered world news");reports.add(x.news_id);for(const id of x.closures){req(text(id)&&!ids.has(id),"Quest closure delivered twice");ids.add(id)}}
    return s;
  }
  function closureRows(entry,events){
    const out=new Map();
    for(const scene of entry.quest_delivery.scenes)for(const row of scene.checks||[])if(row.outcome==="closed"){
      const eid=row.event||scene.event;req(events.has(eid)&&text(row.arc),"Quest closure needs accepted event");out.set(eid,{closure:eid,arc:row.arc,day:scene.day,scene:scene.event});
    }
    // Covers local quests outside the major arc register using the existing typed quest effect.
    for(const op of entry.runtime_v2.operations)if(op.path?.[0]==="domain_facts"&&op.after?.kind==="quest"&&op.after.value?.status==="closed"){
      const eid=op.event_id,arc=op.after.value.arc;
      req(events.has(eid)&&text(arc),"Local quest closure needs accepted event");
      if(out.has(eid)){req(out.get(eid).arc===arc,"Quest closure arc mismatch");continue}
      const scene=entry.quest_delivery.scenes.find(s=>s.event===eid||(s.untracked||[]).includes(eid)||(s.checks||[]).some(c=>(c.event||s.event)===eid));
      req(scene,"Local quest closure needs an actual delivery scene");out.set(eid,{closure:eid,arc,day:scene.day,scene:scene.event});
    }
    return out;
  }
  function source(report,entry,head,history,events,tree,context,profile){
    req(["confirmed","reported","rumor"].includes(report.certainty),"Report certainty must be explicit");
    if(report.certainty==="rumor"){
      req(report.source_event===report.heard_event&&!own(report,"occurred_at"),"A rumor is actual testimony, not a confirmed world event");return;
    }
    req(text(report.occurred_at)&&text(report.source_event)&&report.source_event!==report.heard_event,"A factual development needs a distinct actual occurrence and event");
    const occurrence=A.moment(report.occurred_at),heard=A.moment(report.heard_at);
    req(text(report.departed_at)&&text(report.arrived_at)&&text(report.channel),"Factual news needs an actual communication route and timestamps");
    const depart=A.moment(report.departed_at),arrive=A.moment(report.arrived_at);
    req(occurrence<=depart&&depart<=arrive&&arrive<=heard,"News cannot precede its cause or reach V before the transmission");
    req(report.origin===report.destination||arrive>depart||report.channel==="established-instant-magical-channel","Distant news requires elapsed transit or established instant magical communication");
    if(events.has(report.source_event)){
      req(occurrence>=stamp(head.state.clock)&&occurrence<=stamp(entry.runtime_v2.clock),"New occurrence outside actual turn");return;
    }
    req(history.events.includes(report.source_event)||head.new_event_ids.includes(report.source_event),"News source is not accepted history");
    const p=report.source_path,f=context.evidence_files?.[p];
    req(text(p)&&p.startsWith(profile.recovery_root+"/")&&p.endsWith(".json")&&f&&f.sha===tree[p]&&f.sha===report.source_pin,"News requires the exact accepted original and pin");
    req(history.accepted_interval_paths.includes(p)||head.turns.some(t=>t.path===p&&t.event_ids.includes(report.source_event)),"Reserved or voided historical evidence cannot establish a news event");
    const raw=JSON.parse(f.content);
    req(raw.mode==="accepted_play"&&raw.events.some(e=>e.event_id===report.source_event&&e.accepted===true),"Actual news cause missing from source");
    req(occurrence>=cpTime(raw.source_checkpoint)&&occurrence<=cpTime(raw.destination_checkpoint),"News occurrence outside verified source interval");
  }
  function apply(head,entry,events,history,tree,context,profile){
    const prior=head.world_news||empty();validate(prior);
    const state=R.clone(prior),closures=closureRows(entry,events),review=entry.runtime_v2.news_review||[],used=new Set();
    req(Array.isArray(review),"Invalid news review");
    const rows=new Map();for(const r of review){req(r&&text(r.scene_event)&&!rows.has(r.scene_event),"Duplicate news scene review");rows.set(r.scene_event,r)}
    for(const scene of entry.quest_delivery.scenes){
      const additions=[...closures.values()].filter(c=>c.scene===scene.event);
      for(const c of additions){req(!state.pending.some(p=>p.closure===c.closure)&&!state.delivered.some(p=>p.closures.includes(c.closure)),"Repeated quest closure news obligation");state.pending.push({closure:c.closure,arc:c.arc,day:c.day})}
      const triggers=scene.triggers||[],r=rows.get(scene.event),eligible=state.pending.length&&(additions.length||triggers.some(t=>["arrival","return","planning","rest"].includes(t))&&scene.focus==="open");
      if(!eligible&&!r)continue;
      const ordinary=r?.scope==="ordinary";
      req(r&&(state.pending.length||ordinary)&&events.has(scene.event),"Quest completion/next compatible scene requires news review");
      if(ordinary)req(scene.focus==="open"&&triggers.some(t=>["arrival","return","planning","rest","journey","npc"].includes(t))&&r.outcome==="delivered","Ordinary news requires a compatible actual open scene and delivery");
      used.add(scene.event);
      req(["delivered","deferred","protected"].includes(r.outcome)&&text(r.reason),"News review needs actual disposition and reason");
      if(r.outcome!=="delivered"){
        req(text(r.next_trigger)&&!own(r,"report"),"Carry pending news with a concrete next opportunity");for(const p of state.pending){p.last_review_scene=scene.event;p.next_trigger=r.next_trigger;p.reason=r.reason}continue;
      }
      const n=r.report;
      req(n&&text(n.arc)&&text(n.news_id)&&text(n.heard_event)&&text(n.speaker)&&text(n.origin)&&text(n.destination)&&text(n.route_basis)&&text(n.statement)&&text(n.heard_at),"Incomplete delivered news evidence");
      req(scene.focus==="open"&&Array.isArray(scene.actors)&&scene.actors.includes(n.speaker)&&Array.isArray(scene.access)&&scene.access.includes(n.speaker)&&events.has(n.heard_event),"Report must actually reach party through an accessible scene source");
      const delivery=events.get(n.heard_event);
      req(delivery.owner_paths.some(p=>p.startsWith("campaign/continuity/")),"Private-only event cannot establish heard news");
      req(n.heard_event===scene.event||(scene.checks||[]).some(c=>(c.event||scene.event)===n.heard_event)||(scene.untracked||[]).includes(n.heard_event),"Report must be linked to the actual scene");
      const heard=A.moment(n.heard_at);req(heard>=stamp(head.state.clock)&&heard<=stamp(entry.runtime_v2.clock)&&Math.floor(heard/1440)===scene.day,"News heard outside played interval");
      const catalog=context.news_catalog;req(catalog&&catalog.sha===tree[profile.news_catalog],"Missing exact major-arc register");
      const major=A.csv(catalog.content).some(a=>a.id===n.arc&&a.scale==="major");
      req(major||ordinary&&n.arc==="world","Closure news must develop a major registered arc");
      if(ordinary){req(F&&F.categories.includes(n.category),"Ordinary news needs an explicit supported world-event category");if(n.certainty!=="rumor")req(Array.isArray(n.hops)&&n.hops.length,"Ordinary factual news needs actual information hops")}
      if(n.hops!==undefined){req(F,"Information network validator unavailable");F.validate(n)}
      req(n.news_id===n.arc+":"+n.source_event&&!state.delivered.some(x=>x.news_id===n.news_id||x.source_event===n.source_event),"Repeated news is not a new development");
      source(n,entry,head,history,events,tree,context,profile);
      const resolved=state.pending.filter(c=>c.arc!==n.arc);
      const credited=major?resolved:[];
      req(credited.length>0||ordinary,"Closure news must concern another major arc or separately registered sequel");
      state.delivered.push({news_id:n.news_id,source_event:n.source_event,heard_event:n.heard_event,arc:n.arc,closures:credited.map(c=>c.closure),...(ordinary?{ordinary:true,category:n.category}:{})});
      const done=new Set(credited.map(c=>c.closure));state.pending=state.pending.filter(c=>!done.has(c.closure));
    }
    req(used.size===rows.size,"News review outside actual eligible scene");
    validate(state);return R.equal(state,prior)?head.world_news:state;
  }
  return {empty,validate,apply};
})(R,A,W,F), I=(function createHistoryIndex(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},clone=R.clone,eq=R.equal;
  const isBoundary=(p,profile)=>p.startsWith(profile.boundary_root+"/")&&p.endsWith(".json");
  function pins(tree,profile){return Object.fromEntries(Object.entries(tree).filter(([p])=>isBoundary(p,profile)).sort((a,b)=>a[0].localeCompare(b[0])))}
  function build(files,tree,profile){
    const source=pins(tree,profile),bySource=Object.create(null),raw=Object.create(null);
    req(eq(Object.keys(files).sort(),Object.keys(source).sort()),"Incomplete boundary inventory");
    for(const [path,file] of Object.entries(files).sort((a,b)=>a[0].localeCompare(b[0]))){
      req(file.sha===source[path],"Boundary blob changed");raw[path]=file.content;const d=JSON.parse(file.content);
      req(d.schema_version===2&&d.ready===true&&typeof d.source_checkpoint==="string"&&Array.isArray(d.records)&&d.records.length,"Invalid immutable boundary");
      (bySource[d.source_checkpoint]??=[]).push({path,destination:d.destination_checkpoint,records:d.records.map(r=>r.path)});
    }
    return {schema_version:2,pins:source,raw,by_source:bySource};
  }
  function valid(index,tree,profile,hashBlob){
    try{
      if(!index||index.schema_version!==2||!eq(index.pins,pins(tree,profile))||!index.raw||typeof hashBlob!=="function")return false;
      const files=Object.fromEntries(Object.entries(index.raw).map(([path,content])=>[path,{sha:hashBlob(content),content}]));
      return eq(build(files,tree,profile),index);
    }catch(e){return false}
  }
  function overlap(index,boundary,pending){
    const paths=new Set(pending.map(x=>x.path));
    return Object.values(index.by_source).flat().find(r=>r.records.some(p=>paths.has(p)))||null;
  }
  function append(index,path,boundary,blob,raw){
    req(!Object.hasOwn(index.pins,path),"Duplicate boundary index entry");
    const i=clone(index);i.pins[path]=blob;i.raw[path]=raw;(i.by_source[boundary.source_checkpoint]??=[]).push({path,destination:boundary.destination_checkpoint,records:boundary.records.map(r=>r.path)});i.by_source[boundary.source_checkpoint].sort((a,b)=>a.path.localeCompare(b.path));return i;
  }
  function historyPage(head,after=0,limit=64,max=64){
    req(Number.isSafeInteger(after)&&after>=0&&after<=head.revision&&Number.isSafeInteger(limit)&&limit>0&&limit<=max,"Invalid history page");
    const rows=head.turns.slice(after,after+limit),next=after+rows.length;
    return {revision:head.revision,checkpoint:head.checkpoint,after,through:next,has_more:next<head.revision,turns:clone(rows)};
  }
  function segmentPlan(head,coveredCheckpoint,size=64){
    req(Number.isSafeInteger(size)&&size>0&&size<=256,"Invalid segment size");
    const end=coveredCheckpoint===head.baseline_checkpoint?0:head.turns.findIndex(t=>t.destination_checkpoint===coveredCheckpoint)+1;
    req(coveredCheckpoint===head.baseline_checkpoint||end>0,"Owner checkpoint outside accepted history");
    const segments=[];
    for(let start=0;start+size<=end;start+=size){const rows=head.turns.slice(start,start+size);segments.push({schema_version:1,campaign_id:head.campaign_id,first_revision:start+1,last_revision:start+size,source_checkpoint:rows[0].source_checkpoint,destination_checkpoint:rows.at(-1).destination_checkpoint,turns:clone(rows)})}
    return {covered_revision:end,segments,uncompacted_tail:end%size,compatibility_head_retained:true};
  }
  function pendingPlan(head,pending){
    const explicit=[...pending].reverse().find(t=>t.sync_reason)?.sync_reason;
    return {pending_count:pending.length,first_request:pending[0]?.request_id||null,last_request:pending.at(-1)?.request_id||null,eligible_reason:explicit||(pending.length>=8?"substantive_exchanges":null),maintenance_pickup_allowed:pending.length>0};
  }
    function sealPlan(head,coveredCheckpoint,tree,profile,hashBlob,json){
    const result=segmentPlan(head,coveredCheckpoint,profile.history_page_size),root=profile.live_root+"/history-segments";
    const elements=[],sealed=[];
    for(const segment of result.segments){
      const path=root+"/revisions-"+String(segment.first_revision).padStart(8,"0")+"-"+String(segment.last_revision).padStart(8,"0")+".json",content=json(segment),sha=hashBlob(content);
      if(Object.hasOwn(tree,path))req(tree[path]===sha,"Sealed history segment conflicts with accepted history");
      else elements.push({path,mode:"100644",type:"blob",content});
      sealed.push({path,sha,first_revision:segment.first_revision,last_revision:segment.last_revision});
    }
    const manifest={schema_version:1,campaign_id:head.campaign_id,covered_revision:result.covered_revision-result.uncompacted_tail,segments:sealed,derived_only:true,compatibility_head_retained:true};
    const path=root+"/manifest.json",content=json(manifest);
    if(tree[path]!==hashBlob(content)&&sealed.length)elements.push({path,mode:"100644",type:"blob",content});
    return {manifest,covered_revision:result.covered_revision,elements};
  }
  return {pins,build,valid,overlap,append,historyPage,segmentPlan,sealPlan,pendingPlan};
})(R), C=(function createTurnComposer(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),text=x=>typeof x==="string"&&x.trim().length>0,clone=R.clone;
  function compose(packet,spec){
    req(packet&&Number.isSafeInteger(packet.revision)&&text(packet.ref)&&text(packet.checkpoint)&&text(packet.last_request_id)&&text(packet.last_event_id),"Exact hot packet required");
    req(spec&&Array.isArray(spec.effects)&&Array.isArray(spec.events)&&spec.events.length&&text(spec.request_id)&&text(spec.destination_checkpoint)&&text(spec.pending_action)&&text(spec.source_evidence),"Explicit adjudicated turn required");
    req(spec.player_decision&&spec.clock&&spec.rng_evidence&&spec.quest_delivery&&Array.isArray(spec.roll_uses)&&Array.isArray(spec.dispositions)&&Array.isArray(spec.owner_dispositions),"Explicit evidence and dispositions required");
    const state=clone(packet.state),ops=[];
    for(const x of spec.effects){
      req(Array.isArray(x.path)&&x.path.length&&x.path.every(k=>text(k)&&!["__proto__","prototype","constructor"].includes(k))&&["add","set","remove"].includes(x.op),"Invalid effect path/operation");
      req(text(x.event_id)&&text(x.owner_path)&&own(packet.source_pins,x.owner_path)&&text(x.basis)&&text(x.rule_source)&&x.authorization&&typeof x.player_choice==="boolean","Effect requires exact owner pin, rule, evidence and authority");
      let parent=state;for(const k of x.path.slice(0,-1)){req(own(parent,k)&&parent[k]&&typeof parent[k]==="object"&&!Array.isArray(parent[k]),"Unknown state parent");parent=parent[k]}
      const k=x.path.at(-1),exists=own(parent,k);req(x.op==="add"?!exists:exists,"Effect path existence mismatch");
      const before=exists?clone(parent[k]):null;
      if(own(x,"before"))req(R.equal(x.before,before),"Adjudicated before value differs from packet");
      let after;
      if(x.op==="remove"){req(!own(x,"delta")&&(!own(x,"after")||x.after===null),"Removal cannot change another value");after=null;delete parent[k]}
      else{
        req(own(x,"after")||own(x,"delta"),"Explicit effect result or delta required");
        if(own(x,"delta")){req(x.op==="set"&&Number.isSafeInteger(before)&&Number.isSafeInteger(x.delta)&&Number.isSafeInteger(before+x.delta),"Invalid explicit numeric effect");after=before+x.delta;if(own(x,"after"))req(x.after===after,"Conflicting delta and result")}
        else after=clone(x.after);
        parent[k]=clone(after);
      }
      const op={event_id:x.event_id,owner_path:x.owner_path,source_pin:packet.source_pins[x.owner_path],path:x.path,op:x.op,before,after,basis:x.basis,rule_source:x.rule_source,authorization:x.authorization,player_choice:x.player_choice};
      if(typeof before==="number"&&typeof after==="number")op.delta=after-before;
      ops.push(op);
    }
    req(state.scene.pending===spec.pending_action,"Explicit pending scene must match adjudicated effect");
    const v={schema_version:1,expected_revision:packet.revision,predecessor:packet.last_event_id,clock:spec.clock,player_decision:spec.player_decision,operations:ops,dispositions:spec.dispositions,owner_dispositions:spec.owner_dispositions,roll_uses:spec.roll_uses};
    if(packet.ruleset)v.ruleset=clone(packet.ruleset);
    for(const k of ["news_review","sync_reason","fixture"])if(own(spec,k))v[k]=clone(spec[k]);
    const entry={schema_version:1,mode:"accepted_play",request_id:spec.request_id,base_commit:packet.ref,source_checkpoint:packet.checkpoint,destination_checkpoint:spec.destination_checkpoint,source_evidence:spec.source_evidence,pending_action:spec.pending_action,depends_on:[...new Set([packet.last_request_id,...(spec.depends_on||[])])],events:spec.events,rng_evidence:spec.rng_evidence,quest_delivery:spec.quest_delivery,runtime_v2:v};
    if(own(spec,"npc_review"))entry.npc_review=clone(spec.npc_review);
    return clone(entry);
  }
  return {compose};
})(R), H=(function createStorageLayout(R,S){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},clone=R.clone,eq=R.equal,hash=x=>S.sha256(R.canon(x));
  function partitionInventory(tree,profile){
    const root=profile.recovery_root+"/",groups=Object.create(null);
    for(const [path,sha] of Object.entries(tree)){
      if(!path.startsWith(root)||!path.endsWith(".json"))continue;
      const m=/^D(\d+)\//.exec(path.slice(root.length));
      const group=m?"D"+String(Math.floor(Number(m[1])/30)*30).padStart(5,"0"):"legacy";
      (groups[group]??=Object.create(null))[path]=sha;
    }
    return groups;
  }
  function partitionPlan(tree,profile,hashBlob,json){
    const root=profile.recovery_partition_root,groups=partitionInventory(tree,profile),parts=[],elements=[];
    for(const key of Object.keys(groups).sort()){
      const pins=groups[key],path=root+"/"+key+".json",doc={schema_version:1,campaign_id:profile.campaign_id,partition:key,count:Object.keys(pins).length,digest:hash(pins),pins},content=json(doc),sha=hashBlob(content);
      parts.push({key,path,sha,count:doc.count,digest:doc.digest});
      if(tree[path]!==sha)elements.push({path,mode:"100644",type:"blob",content});
    }
    const manifest={schema_version:1,campaign_id:profile.campaign_id,original_count:parts.reduce((n,p)=>n+p.count,0),partitions:parts,inventory_digest:hash(Object.assign({},...Object.values(groups)))};
    const path=root+"/manifest.json",content=json(manifest);
    if(tree[path]!==hashBlob(content))elements.push({path,mode:"100644",type:"blob",content});
    return {manifest,elements};
  }
  function verifyPartitions(tree,profile,hashBlob,json,expected){
    const p=partitionPlan(tree,profile,hashBlob,json);
    req(p.manifest.original_count===expected.count&&p.manifest.inventory_digest===expected.sha256,"Partition inventory differs from accepted recovery fingerprint");
    req(p.elements.length===0,"Partition index stale or corrupted");
    return p.manifest;
  }
  function historyDigest(head){return hash({turns:head.turns,new_event_ids:head.new_event_ids,new_rng_batch_ids:head.new_rng_batch_ids})}
  function pack(head,storage){
    if(!storage)return clone(head);
    const h=clone(head),m=clone(storage);
    req(m.schema_version===1&&m.campaign_id===head.campaign_id&&m.prefix_revision<=head.revision&&m.prefix_event_count<=head.new_event_ids.length&&m.prefix_rng_count<=head.new_rng_batch_ids.length,"Invalid history storage prefix");
    m.full_digest=historyDigest(head);h.turns=h.turns.slice(m.prefix_revision);h.new_event_ids=h.new_event_ids.slice(m.prefix_event_count);h.new_rng_batch_ids=h.new_rng_batch_ids.slice(m.prefix_rng_count);h.history_storage=m;return h;
  }
  async function hydrate(raw,read,tree,profile,hashBlob){
    if(!raw.history_storage)return clone(raw);
    const m=raw.history_storage;req(m.schema_version===1&&m.campaign_id===profile.campaign_id&&Array.isArray(m.segments)&&m.segments.length&&Number.isSafeInteger(m.prefix_revision)&&m.prefix_revision>0,"Invalid compact history manifest");
    const turns=[],events=[],rng=[];let last=0;
    for(const d of m.segments){
      req(d.first_revision===last+1&&d.last_revision>=d.first_revision&&d.path.startsWith(profile.live_root+"/compact-history/")&&tree[d.path]===d.sha,"Missing or reordered compact history segment");
      const f=await read(d.path);req(f.sha===d.sha&&hashBlob(f.content)===d.sha,"Compact history blob mismatch");
      const p=JSON.parse(f.content);req(p.schema_version===1&&p.campaign_id===profile.campaign_id&&p.first_revision===d.first_revision&&p.last_revision===d.last_revision&&p.turns.length===d.last_revision-d.first_revision+1&&eq(p.event_ids,p.turns.flatMap(t=>t.event_ids))&&Array.isArray(p.rng_batch_ids),"Compact segment contents mismatch");
      for(const t of p.turns)req(tree[t.path]===t.blob,"Compact original pin drift");
      turns.push(...p.turns);events.push(...p.event_ids);rng.push(...p.rng_batch_ids);last=d.last_revision;
    }
    req(last===m.prefix_revision&&events.length===m.prefix_event_count&&rng.length===m.prefix_rng_count,"Compact prefix count mismatch");
    const h=clone(raw);delete h.history_storage;h.turns=[...turns,...h.turns];h.new_event_ids=[...events,...h.new_event_ids];h.new_rng_batch_ids=[...rng,...h.new_rng_batch_ids];
    req(h.turns.length===h.revision&&historyDigest(h)===m.full_digest,"Lossless history hydration mismatch");return h;
  }
  async function compactPlan(head,raw,covered,tree,profile,read,hashBlob,json){
    const n=profile.history_page_size,cut=covered===head.baseline_checkpoint?0:head.turns.findIndex(t=>t.destination_checkpoint===covered)+1;
    req(covered===head.baseline_checkpoint||cut>0,"Owner cutoff outside exact accepted chain");
    const end=Math.floor(cut/n)*n,previous=raw.history_storage;
    req(!previous||previous.prefix_revision<=end,"Owner coverage cannot roll back sealed history");
    if(!end||previous?.prefix_revision===end)return {elements:[],raw,covered_revision:cut,compacted_revision:previous?.prefix_revision||0};
    const segments=clone(previous?.segments||[]),elements=[],prefixEvents=head.new_event_ids.slice(0,previous?.prefix_event_count||0),prefixRng=head.new_rng_batch_ids.slice(0,previous?.prefix_rng_count||0);
    for(let start=previous?.prefix_revision||0;start<end;start+=n){
      const turns=head.turns.slice(start,start+n),event_ids=[],rng_batch_ids=[];
      for(const t of turns){
        const f=await read(t.path),e=JSON.parse(f.content);
        req(f.sha===t.blob&&tree[t.path]===t.blob&&hashBlob(f.content)===t.blob&&hash(e)===t.digest&&e.request_id===t.request_id&&e.source_checkpoint===t.source_checkpoint&&e.destination_checkpoint===t.destination_checkpoint&&eq(e.events.map(x=>x.event_id),t.event_ids),"Compaction original does not match accepted turn");
        event_ids.push(...t.event_ids);rng_batch_ids.push(...(e.rng_evidence?.receipts||[]).map(r=>r.batch_id));
      }
      const p={schema_version:1,campaign_id:head.campaign_id,first_revision:start+1,last_revision:start+n,turns,event_ids,rng_batch_ids},path=profile.live_root+"/compact-history/revisions-"+String(start+1).padStart(8,"0")+"-"+String(start+n).padStart(8,"0")+".json",content=json(p),sha=hashBlob(content);
      req(!Object.hasOwn(tree,path)||tree[path]===sha,"Immutable compact segment conflict");
      if(!Object.hasOwn(tree,path))elements.push({path,mode:"100644",type:"blob",content});
      segments.push({path,sha,first_revision:p.first_revision,last_revision:p.last_revision});prefixEvents.push(...event_ids);prefixRng.push(...rng_batch_ids);
    }
    req(eq(prefixEvents,head.new_event_ids.slice(0,prefixEvents.length))&&eq(prefixRng,head.new_rng_batch_ids.slice(0,prefixRng.length)),"Compaction must preserve all duplicate guards");
    const m={schema_version:1,campaign_id:head.campaign_id,prefix_revision:end,prefix_event_count:prefixEvents.length,prefix_rng_count:prefixRng.length,segments};
    const packed=pack(head,m);elements.push({path:profile.live_root+"/current.json",mode:"100644",type:"blob",content:json(packed)});
    const nextTree={...tree,...Object.fromEntries(elements.map(e=>[e.path,hashBlob(e.content)]))},newFiles=Object.fromEntries(elements.map(e=>[e.path,{sha:nextTree[e.path],content:e.content}]));
    const restored=await hydrate(packed,p=>newFiles[p]||read(p),nextTree,profile,hashBlob);
    req(eq(restored,head),"Compaction failed exact logical state round-trip");
    return {elements,raw:packed,covered_revision:cut,compacted_revision:end};
  }
  return {partitionInventory,partitionPlan,verifyPartitions,historyDigest,pack,hydrate,compactPlan};
})(R,S), G=(function createGeography(){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const norm=x=>x.trim().toLowerCase().replace(/\s+/g,"-");
  const safe=p=>txt(p)&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x===".");
  function compile(doc,tree){
    req(doc&&doc.schema_version===1&&Array.isArray(doc.nodes)&&doc.nodes.length,"Invalid geographic hierarchy");
    const nodes=new Map(),aliases=new Map(),ancestors=new Map();
    function pin(source){
      req(source&&safe(source.path)&&/^[a-f0-9]{40}$/.test(source.blob||"")&&txt(source.anchor),"Geography requires exact source evidence");
      if(tree)req(tree[source.path]===source.blob,"Geography source pin changed: "+source.path);
    }
    function alias(name,id){const key=norm(name),set=aliases.get(key)||new Set();set.add(id);aliases.set(key,set)}
    for(const n of doc.nodes){
      req(n&&txt(n.id)&&txt(n.name)&&txt(n.kind)&&!nodes.has(n.id)&&Array.isArray(n.parent_ids)&&Array.isArray(n.aliases),"Invalid or duplicate geographic identity");
      req(n.parent_ids.every(txt)&&new Set(n.parent_ids).size===n.parent_ids.length&&n.aliases.every(txt),"Invalid geographic parents or aliases");
      pin(n.source);
      if(n.identity_source)pin(n.identity_source);
      if(n.city_map)pin(n.city_map);
      if(n.parent_sources)for(const source of Object.values(n.parent_sources))pin(source);
      nodes.set(n.id,n);alias(n.name,n.id);for(const name of n.aliases)alias(name,n.id);
    }
    for(const n of nodes.values())for(const id of n.parent_ids)req(nodes.has(id)&&id!==n.id,"Unknown or self geographic parent: "+n.id);
    function visit(id,active=new Set()){
      req(!active.has(id),"Geographic containment cycle: "+id);
      if(ancestors.has(id))return ancestors.get(id);
      const next=new Set(active);next.add(id);const found=new Set();
      for(const parent of nodes.get(id).parent_ids){found.add(parent);for(const p of visit(parent,next))found.add(p)}
      ancestors.set(id,found);return found;
    }
    for(const id of nodes.keys())visit(id);
    function resolve(value){
      req(txt(value),"Geographic scope requires nonempty names or IDs");
      if(nodes.has(value))return {id:value,key:norm(value),known:true};
      const key=norm(value),hits=aliases.get(key);
      req(!hits||hits.size===1,"Ambiguous geographic alias; use a stable ID: "+value);
      return hits?{id:[...hits][0],key,known:true}:{id:null,key,known:false};
    }
    function relation(query,location){
      const q=typeof query==="string"?resolve(query):query,l=typeof location==="string"?resolve(location):location;
      if(q.known&&l.known){
        if(q.id===l.id)return "same_location";
        if(ancestors.get(l.id).has(q.id))return "within_requested_area";
        if(ancestors.get(q.id).has(l.id))return "containing_area";
        return null;
      }
      return !q.known&&!l.known&&q.key===l.key?"exact_unmapped_tag":null;
    }
    function select(rows,regions,{emptyMatchesAll=false}={}){
      req(Array.isArray(rows)&&Array.isArray(regions),"Explicit geographic rows and scope required");
      const queries=regions.map(input=>({input,resolved:resolve(input)})),matches=[],selected=[];
      for(const row of rows){
        const locations=Array.isArray(row.location_ids)?row.location_ids:typeof row.regions==="string"?row.regions.trim().split(/\s+/).filter(Boolean):[];
        const reasons=[];
        if(!queries.length&&emptyMatchesAll){selected.push(row);matches.push({id:row.id,matches:[],scope:"unfiltered_inventory"});continue}
        for(const location of locations){const resolved=resolve(location);for(const q of queries){const why=relation(q.resolved,resolved);if(why)reasons.push({query:q.input,requested_id:q.resolved.id,location,location_id:resolved.id,relation:why})}}
        if(reasons.length){selected.push(row);matches.push({id:row.id,matches:reasons})}
      }
      return {rows:selected,matches};
    }
    return {resolve,relation,select,node_count:nodes.size};
  }
  return {compile};
})(), X=(function createInterfaces(A,F,G){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0;
  const types=["faction","event","information","portfolio"];
  const eligibilityChecks=["current scenario and actor state","actual knowledge and willingness","travel and physical access","readiness, prerequisites and fictional time"];
  function describe(profile){return {schema_version:1,campaign_id:profile.campaign_id,shared:{world:profile.shared_world_root,content:profile.shared_content_root,geography:profile.geography_catalog||null},timeline:{root:profile.timeline_root,live:profile.live_root,recovery:profile.recovery_root},catalogues:{faction:profile.faction_catalog,event:profile.world_event_catalog,information:profile.information_network,portfolio:profile.portfolio_catalog},semantics:"Conditional design/read-only source discovery; geographic relevance is not accessibility, knowledge, readiness, introduction or actual news. Only accepted original plus current state may advance this timeline"}}
  function geography(source,tree){req(G,"Geographic resolver unavailable");return G.compile(JSON.parse(source),tree)}
  function regional(rows,regions=[],resolver=null,emptyMatchesAll=false){
    req(Array.isArray(regions)&&regions.every(txt),"Explicit names or stable geographic IDs required");
    if(resolver)return resolver.select(rows,regions,{emptyMatchesAll});
    return {rows:rows.filter(r=>!regions.length&&emptyMatchesAll||r.regions?.split(/\s+/).some(x=>regions.includes(x))),matches:[]};
  }
  function select(kind,source,scope={},resolver=null){
    req(types.includes(kind)&&typeof source==="string"&&scope&&typeof scope==="object","Unknown interface or source");
    const all=A.csv(source),ids=new Set();
    for(const row of all){req(txt(row.id)&&!ids.has(row.id)&&txt(row.source),"Catalogue row lacks stable source or identity");ids.add(row.id)}
    const result=regional(all,scope.regions||[],resolver,kind!=="information");
    if(kind==="information"){
      req(Array.isArray(scope.modes||[]),"Explicit information modes required");
      if(scope.modes?.length){result.rows=result.rows.filter(r=>scope.modes.includes(r.mode));const kept=new Set(result.rows.map(r=>r.id));result.matches=result.matches.filter(m=>kept.has(m.id))}
    }
    return result;
  }
  function rows(kind,source,scope={},resolver=null){return select(kind,source,scope,resolver).rows}
  return {types,describe,rows,select,regional,geography,eligibilityChecks};
})(A,F,G), M=(function createMechanics(rules){
  "use strict";
  const fail=m=>{throw Error(m)},req=(x,m)=>{if(!x)fail(m)};
  const int=x=>Number.isSafeInteger(x),nn=x=>int(x)&&x>=0,positive=x=>int(x)&&x>0;
  const text=x=>typeof x==="string"&&x.trim().length>0;
  const clone=x=>JSON.parse(JSON.stringify(x));
  req(rules&&rules.edition==="2014"&&rules.parameters&&rules.characters,"Explicit compiled 2014 ruleset required");
  const cfg=rules.parameters,rest=cfg.rest;
  function actorRules(actor_id){return Object.hasOwn(rules.characters,actor_id)?rules.characters[actor_id]:null}
  const die=(x,s)=>int(x)&&x>=1&&x<=s;
  const keys=new Set(["blinded","charmed","deafened","exhaustion","frightened","grappled","incapacitated","invisible","paralyzed","petrified","poisoned","prone","restrained","stunned","unconscious"]);
  const types=new Set(["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"]);
  function d20(faces,mode="normal"){
    req(["normal","advantage","disadvantage"].includes(mode),"Roll mode");
    req(Array.isArray(faces)&&faces.length===(mode==="normal"?1:2)&&faces.every(f=>die(f,20)),"Invalid d20 faces");
    return mode==="advantage"?Math.max(...faces):mode==="disadvantage"?Math.min(...faces):faces[0];
  }
  function check({faces,mode="normal",modifier,dc}){
    req(int(modifier)&&int(dc),"Invalid check modifiers/DC");const face=d20(faces,mode);
    return {face,total:face+modifier,success:face+modifier>=dc};
  }
  function attack({faces,mode="normal",modifier,ac,cover=0,crit=20}){
    req(int(modifier)&&positive(ac)&&[0,2,5].includes(cover)&&[19,20].includes(crit),"Invalid attack inputs");
    const face=d20(faces,mode),critical=face>=crit,hit=face!==1&&(critical||face+modifier>=ac+cover);
    return {face,total:face+modifier,ac:ac+cover,hit,critical:hit&&critical};
  }
  function damageRoll({groups,flat=0,critical=false}){
    req(Array.isArray(groups)&&int(flat)&&typeof critical==="boolean","Invalid damage input");
    let total=flat;
    for(const g of groups){req(positive(g.count)&&positive(g.sides)&&g.sides>=2&&typeof g.double_on_crit==="boolean"&&Array.isArray(g.faces)&&g.faces.length===g.count*(critical&&g.double_on_crit?2:1)&&g.faces.every(x=>die(x,g.sides)),"Damage dice count or face mismatch");total+=g.faces.reduce((a,b)=>a+b,0)}
    return Math.max(0,total);
  }
  function adjustDamage({amount,type,immune=false,resistant=false,vulnerable=false,save="none",flat_reduction=0}){
    req(nn(amount)&&types.has(type)&&[immune,resistant,vulnerable].every(x=>typeof x==="boolean")&&["none","half","negates"].includes(save)&&nn(flat_reduction),"Damage adjustment inputs");
    let n=save==="negates"?0:save==="half"?Math.floor(amount/2):amount;
    n=Math.max(0,n-flat_reduction);
    if(immune)return 0;if(resistant)n=Math.floor(n/2);if(vulnerable)n*=2;return n;
  }
  function validateCreature(a){
    req(a&&a.hp&&positive(a.hp.max)&&nn(a.hp.current)&&a.hp.current<=a.hp.max&&nn(a.temp_hp)&&["conscious","dying","stable","dead"].includes(a.life)&&typeof a.death_saves==="boolean","Invalid creature");
    req(a.death&&nn(a.death.successes)&&a.death.successes<=3&&nn(a.death.failures)&&a.death.failures<=3,"Invalid death counters");
    req(a.life==="conscious"?a.hp.current>0:a.hp.current===0,"HP/life contradiction");
    req(Array.isArray(a.conditions)&&a.conditions.every(c=>c&&keys.has(c.kind)&&text(c.source)),"Unknown condition");
    req(a.concentration===null||a.concentration&&text(a.concentration.spell)&&text(a.concentration.source),"Invalid concentration");
    return a;
  }
  function removeCondition(a,kind,source){a.conditions=a.conditions.filter(c=>c.kind!==kind||(source&&source!==c.source))}
  function addUnconscious(a){if(!a.conditions.some(c=>c.kind==="unconscious"&&c.source==="zero_hp"))a.conditions.push({kind:"unconscious",source:"zero_hp"})}
  function stopConcentration(a){const prior=a.concentration;a.concentration=null;return prior}
  function hurt(creature,{amount,critical=false,nonlethal=false,melee=false,concentration_save=null}){
    const a=clone(validateCreature(creature));req(nn(amount)&&typeof critical==="boolean"&&typeof nonlethal==="boolean"&&typeof melee==="boolean","Invalid damage");
    req(a.life!=="dead","Cannot adjudicate dead creature");req(!nonlethal||melee,"2014 knockout requires melee attack");
    if(amount===0){req(concentration_save===null,"Unneeded concentration roll");return {actor:a,damage:0,concentration_dc:null,concentration_ended:null}}
    const temp=Math.min(a.temp_hp,amount);a.temp_hp-=temp;const loss=amount-temp;
    const before=a.hp.current;a.hp.current=Math.max(0,before-loss);let ended=null,dc=null;
    if(a.hp.current===0){
      const leftover=loss-before;
      if(leftover>=a.hp.max){a.life="dead";a.death.failures=3}
      else if(before>0&&nonlethal){a.life="stable";a.death={successes:0,failures:0}}
      else if(!a.death_saves){a.life="dead"}
      else if(before>0){a.life="dying";a.death={successes:0,failures:0}}
      else if(loss>0){a.life="dying";a.death.successes=0;a.death.failures=Math.min(3,a.death.failures+(critical?2:1));if(a.death.failures===3)a.life="dead"}
      addUnconscious(a);ended=stopConcentration(a);req(concentration_save===null,"No concentration save after incapacitation");
    }else if(a.concentration){
      dc=Math.max(10,Math.floor(amount/2));req(concentration_save!==null,"Concentration saving throw required");
      const r=check({...concentration_save,dc});if(!r.success)ended=stopConcentration(a);
    }else req(concentration_save===null,"Unexpected concentration save");
    validateCreature(a);return {actor:a,damage:amount,temp_absorbed:temp,hp_lost:before-a.hp.current,concentration_dc:dc,concentration_ended:ended};
  }
  function heal(creature,amount){
    const a=clone(validateCreature(creature));req(positive(amount)&&a.life!=="dead","Healing cannot revive a dead creature");a.hp.current=Math.min(a.hp.max,a.hp.current+amount);
    if(a.hp.current>0){a.life="conscious";a.death={successes:0,failures:0};removeCondition(a,"unconscious","zero_hp")}
    return validateCreature(a);
  }
  function deathSave(creature,{faces,mode="normal",modifier=0}){
    const a=clone(validateCreature(creature));req(a.life==="dying"&&a.death_saves&&int(modifier),"Death save not due");
    const face=d20(faces,mode);
    if(face===20)return {actor:heal(a,1),face,total:face+modifier};
    if(face===1)a.death.failures=Math.min(3,a.death.failures+2);
    else if(face+modifier>=10)a.death.successes++;
    else a.death.failures++;
    if(a.death.failures>=3)a.life="dead";
    else if(a.death.successes>=3){a.life="stable";a.death={successes:0,failures:0}}
    return {actor:validateCreature(a),face,total:face+modifier};
  }
  function stabilize(creature){const a=clone(validateCreature(creature));req(a.life==="dying","Not dying");a.life="stable";a.death={successes:0,failures:0};return validateCreature(a)}
  function condition(creature,{kind,source,remove=false,expires=null}){
    const a=clone(validateCreature(creature));req(keys.has(kind)&&text(source)&&(expires===null||nn(expires)),"Invalid condition");
    if(remove){req(!(kind==="unconscious"&&source==="zero_hp"&&a.hp.current===0),"Cannot remove zero-HP unconsciousness");removeCondition(a,kind,source)}
    else {req(!a.conditions.some(c=>c.kind===kind&&c.source===source),"Duplicate condition");a.conditions.push({kind,source,expires});if(["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(kind))stopConcentration(a)}
    return validateCreature(a);
  }
  function startConcentration(creature,spell,source){const a=clone(validateCreature(creature));req(text(spell)&&text(source)&&a.life==="conscious"&&!a.conditions.some(c=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(c.kind)),"Cannot concentrate");const ended=stopConcentration(a);a.concentration={spell,source};return {actor:a,ended}}
  function expireConditions(creature,at){const a=clone(validateCreature(creature));req(nn(at),"Invalid effect time");a.conditions=a.conditions.filter(c=>c.expires===null||c.expires===undefined||c.expires>at);return validateCreature(a)}
  function initiative(entries,explicitOrder){
    req(Array.isArray(entries)&&entries.length&&Array.isArray(explicitOrder)&&explicitOrder.length===entries.length&&new Set(explicitOrder).size===entries.length,"Initiative requires complete tie order");
    const map=new Map(entries.map(e=>{req(text(e.id)&&int(e.modifier),"Invalid initiative entry");return [e.id,d20(e.faces,e.mode||"normal")+e.modifier]}));
    req(map.size===entries.length&&explicitOrder.every(id=>map.has(id)),"Duplicate/missing initiative combatant");
    for(let i=1;i<explicitOrder.length;i++)req(map.get(explicitOrder[i-1])>=map.get(explicitOrder[i]),"Initiative order contradicts totals");
    return {order:explicitOrder.map(id=>({id,total:map.get(id)})),round:1,index:0};
  }
  function turnBudget(speed){req(nn(speed),"Invalid speed");return {action:1,bonus:1,reaction:1,movement:speed,cast:[],surge_used:false}}
  function spendBudget(b,kind,amount=1){const n=clone(b);req(["action","bonus","reaction","movement"].includes(kind)&&positive(amount)&&nn(n[kind])&&n[kind]>=amount,"Action/movement budget exhausted");n[kind]-=amount;return n}
  function actionSurge(b,authorized){req(authorized===true&&!b.surge_used,"Action Surge must be authorized and available");const n=clone(b);n.action++;n.surge_used=true;return n}
  function castSpell(b,{slot_level,casting_time,spell,cantrip=false}){
    req(text(spell)&&nn(slot_level)&&slot_level<=9&&typeof cantrip==="boolean"&&(cantrip=== (slot_level===0))&&["action","bonus","reaction"].includes(casting_time),"Unsupported casting time/slot");
    const n=clone(b),prior=n.cast||[];
    const isBA=casting_time==="bonus",hadBA=prior.some(x=>x.casting_time==="bonus");
    if(isBA)req(prior.every(x=>x.cantrip&&x.casting_time==="action"),"2014 bonus-action spell restriction");
    if(hadBA)req(cantrip&&casting_time==="action","2014 bonus-action spell restriction");
    const result=spendBudget(n,casting_time);result.cast.push({spell,slot_level,casting_time,cantrip});return result;
  }
  function nextTurn(combat){const c=clone(combat);req(c.order.length>0&&nn(c.index)&&c.index<c.order.length&&positive(c.round),"Invalid initiative cursor");c.index++;if(c.index===c.order.length){c.index=0;c.round++}return c}
  function restUnits({progress,setting,completed_overnight,interrupted=false,wilderness_disruption=false}){
    req(rest.mode==="weighted_overnight","Weighted resting module is not selected");
    req(nn(progress)&&progress<rest.progress_limit&&["wilderness","secure_town"].includes(setting)&&[completed_overnight,interrupted,wilderness_disruption].every(x=>typeof x==="boolean"),"Rest evidence invalid");
    if(interrupted||setting==="wilderness"&&wilderness_disruption)return {progress:0,complete:false,earned:0};
    if(!completed_overnight)return {progress,complete:false,earned:0};
    const earned=setting==="secure_town"?rest.secure_town_units:rest.wilderness_units,total=progress+earned;return {progress:total>=rest.progress_limit?0:total,complete:total>=rest.progress_limit,earned};
  }
  function shortRestEligible({setting,reborn=false,actor_id=null,minutes,motionless=false,qualifying}){
    req(["secure_town","wilderness"].includes(setting)&&typeof reborn==="boolean"&&nn(minutes)&&typeof motionless==="boolean"&&typeof qualifying==="boolean","Short-rest inputs");
    req(!reborn||actor_id!==null||rest.reborn_short_minutes===null,"Explicit actor required for a selected Reborn Short Rest exception");
    const reduced=reborn&&actorRules(actor_id)?.reborn_short_rest===true;
    if(reduced)req(rest.reborn_short_minutes!==null,"Selected ruleset lacks actor rest override");
    const needed=reduced?rest.reborn_short_minutes[setting]:rest.short_minutes[setting];
    return qualifying&&(!reduced||!rest.reborn_motionless||motionless)&&minutes>=needed;
  }
  function standardLongRestEligible({minutes,sleep_minutes,light_activity_minutes,interrupted,qualifying,start_hp,since_last_benefit_minutes=null}){
    req(rest.mode==="standard","Standard Long Rest helper is not selected");
    req(nn(minutes)&&nn(sleep_minutes)&&nn(light_activity_minutes)&&sleep_minutes+light_activity_minutes<=minutes&&typeof interrupted==="boolean"&&typeof qualifying==="boolean"&&nn(start_hp)&&(since_last_benefit_minutes===null||nn(since_last_benefit_minutes)),"Actual ordinary 2014 rest evidence required");
    return qualifying&&!interrupted&&start_hp>0&&minutes>=rest.minimum_long_minutes&&sleep_minutes>=rest.minimum_sleep_minutes&&light_activity_minutes<=rest.max_light_activity_minutes&&(since_last_benefit_minutes===null||since_last_benefit_minutes>=rest.min_interval_minutes);
  }
  function revival({personal_dc,face}){
    const v=cfg.revival;req(v!==null,"Escalating revival module is not selected; use the applicable 2014 spell");
    req(int(personal_dc)&&personal_dc>=v.initial_dc&&(personal_dc-v.initial_dc)%v.success_increment===0&&die(face,20),"Invalid revival receipt");
    const success=v.ties_succeed?face>=personal_dc:face>personal_dc;
    return {success,next_dc:success?personal_dc+v.success_increment:personal_dc,wish_required:!success&&v.failure_requires==="Wish"};
  }
  function martialMaximum({actor_id,class_levels}){
    const m=cfg.martial;req(m&&actorRules(actor_id)?.martial_enrolled===true,"Martial Points not enabled for this actor");
    req(class_levels&&typeof class_levels==="object"&&!Array.isArray(class_levels)&&Object.values(class_levels).every(nn),"Explicit actual class levels required");
    return m.classes.reduce((n,k)=>n+(class_levels[k]||0),0)*m.points_per_class_level;
  }
  function martialPlan({actor_id,exploit_id,pool,points=null,proficient=null}){
    req(cfg.martial&&actorRules(actor_id)?.martial_enrolled===true&&rules.catalogue,"Martial Points not enabled for this actor");
    const e=rules.catalogue.exploits.find(x=>x.id===exploit_id);req(e&&e.status==="adopted","Exploit unavailable for automatic planning; check approved sub-option or unfinished rule");
    const v=e.variable_cost,cost=points===null?e.cost:points;
    req(positive(cost)&&(!v?cost===e.cost:cost>=v.min&&cost<=v.max&&(!v.requires_nonproficient_skill||proficient===false)),"Exploit cost or eligibility mismatch");
    const after=resourceDelta(pool,-cost);return {id:e.id,cost,before:pool.current,after:after.current,bonus:v?cost*v.bonus_per_point:null,effect:e.effect,requires_actual_authorization_and_adjudication:true};
  }
  function ragePolicy(){return clone(cfg.rage)}
  function rechargeEvent(source_event){req(text(source_event),"Actual source recharge trigger required");return source_event==="dawn"?cfg.item_recharge.dawn_event:source_event}
  function healingPotionAllowed(){return rules.world?.parameters.healing_potions!==false}
  function resourceDelta(pool,delta){req(pool&&nn(pool.current)&&nn(pool.max)&&pool.current<=pool.max&&int(delta),"Exact resource pool/delta required");const current=pool.current+delta;req(nn(current)&&current<=pool.max,"Resource debit or recovery outside verified bounds");return {...clone(pool),current}}
  function restorePools(pools,authorizedKeys){req(pools&&Array.isArray(authorizedKeys)&&new Set(authorizedKeys).size===authorizedKeys.length,"Explicit qualifying recovery keys required");const next=clone(pools);for(const k of authorizedKeys){req(Object.hasOwn(next,k),"Unknown recovery pool");next[k]=resourceDelta(next[k],next[k].max-next[k].current)}return next}
  function movementCost({feet,difficult=false,crawl=false,extra_per_foot=0}){req(nn(feet)&&typeof difficult==="boolean"&&typeof crawl==="boolean"&&nn(extra_per_foot),"Explicit movement conditions required");return feet*(1+(difficult?1:0)+(crawl?1:0)+extra_per_foot)}
  function tempHP(actor,offered,accept){const a=clone(validateCreature(actor));req(nn(offered)&&typeof accept==="boolean"&&a.life!=="dead","Invalid temporary HP decision");if(accept)a.temp_hp=offered;return validateCreature(a)}
  function travelOccurrence({risk,phase,leg_days=null,days_with_occurrence,streak,rolling_days=null,day_occurred=false,secured=false,day_face=null,face=null}){
    const t=cfg.travel;req(t!==null,"Campaign travel occurrence module is not selected");const rates=t.rates,sides=t.die_sides;
    req(Object.hasOwn(rates,risk)&&["day","night"].includes(phase)&&(leg_days===null||positive(leg_days))&&nn(days_with_occurrence)&&nn(streak)&&typeof day_occurred==="boolean"&&typeof secured==="boolean","Explicit actual travel context required");
    let cap,count;if(leg_days!==null){cap=leg_days===1&&t.single_day_exception?1:Math.floor(t.leg_cap_numerator*leg_days/t.leg_cap_denominator);count=days_with_occurrence}
    else {req(Array.isArray(rolling_days)&&rolling_days.length<=t.rolling_window_days-1&&rolling_days.every(x=>typeof x==="boolean"),"Exact prior rolling travel window required");cap=t.rolling_window_cap;count=rolling_days.filter(Boolean).length}
    const quiet=streak>=t.max_consecutive_days,capReached=count>=cap,nightIneligible=phase==="night"&&(t.skip_secured_night&&secured||t.one_per_day&&day_occurred);
    if(phase==="night")req(nightIneligible||quiet||capReached||die(day_face,sides)&&day_face>rates[risk][0],"Night check requires actual eligible no-occurrence day");
    const reason=quiet?"quiet_after_two":capReached?"leg_cap":nightIneligible?"night_ineligible":null;
    if(reason){req(face===null,"No roll on an ineligible occurrence check");return {eligible:false,reason,cap,occurred:false}}
    const threshold=rates[risk][phase==="day"?0:1];if(face===null)return {eligible:true,threshold,cap,occurred:null};
    req(die(face,sides),"Use actual occurrence die face only");return {eligible:true,threshold,cap,occurred:face<=threshold};
  }
  function dailySupplies(supplies,{ration_days,feed_days}){req(nn(ration_days)&&nn(feed_days)&&nn(supplies.ration_days)&&nn(supplies.feed_days),"Actual consumed quantities required");req(ration_days<=supplies.ration_days&&feed_days<=supplies.feed_days,"Insufficient known supplies; adjudicate actual shortfall");return {...clone(supplies),ration_days:supplies.ration_days-ration_days,feed_days:supplies.feed_days-feed_days}}
  function resolveAttack({attack_input,damage_input=null,target=null,adjustments=null,hurt_input={}}){
    const result=attack(attack_input);if(!result.hit){req(damage_input===null&&adjustments===null,"Do not pre-roll damage for a missed attack");return {attack:result,damage:null,actor:target?clone(validateCreature(target)):null}}
    req(damage_input&&adjustments,"Actual hit requires supplied damage and typed defenses");
    const rolled=damageRoll({...damage_input,critical:result.critical}),amount=adjustDamage({...adjustments,amount:rolled});
    return {attack:result,rolled,damage:amount,...(target?hurt(target,{...hurt_input,amount,critical:result.critical}):{})};
  }
  return {rules,actorRules,d20,check,attack,damageRoll,adjustDamage,validateCreature,hurt,heal,deathSave,stabilize,condition,startConcentration,expireConditions,initiative,turnBudget,spendBudget,actionSurge,castSpell,nextTurn,restUnits,shortRestEligible,standardLongRestEligible,revival,martialMaximum,martialPlan,ragePolicy,rechargeEvent,healingPotionAllowed,resourceDelta,restorePools,movementCost,tempHP,travelOccurrence,dailySupplies,resolveAttack};
})(rules), Y=(function createActions(R,M,profile){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o&&Object.hasOwn(o,k),txt=x=>typeof x==="string"&&x.trim().length>0,nn=x=>Number.isSafeInteger(x)&&x>=0,pos=x=>nn(x)&&x>0,clone=R.clone,eq=R.equal;
  const moment=x=>{req(x&&nn(x.day)&&nn(x.minute)&&x.minute<1440,"Exact fictional clock required");return x.day*1440+x.minute};
  function plan(packet,actions,rng,clock){
    req(packet&&packet.state&&Array.isArray(actions)&&actions.length>0&&actions.length<=32,"Explicit bounded action list required");
    const state=clone(packet.state),effects=[],roll_uses=[],results=[],seen=new Set(),rolls=new Map(),used=new Set();
    for(const b of rng?.receipts||[])for(const r of b.rolls||[]){const ref=b.batch_id+"/"+r.id;req(!rolls.has(ref),"Duplicate supplied roll");rolls.set(ref,r)}
    let elapsed=null;
    function actor(id){req(own(state.actors,id),"Unknown actor "+id);return state.actors[id]}
    function emit(a,path,after,owner=a.owner_path){
      req(txt(owner)&&own(packet.source_pins,owner),"Action owner must be pinned");
      let parent=state;for(const k of path.slice(0,-1)){req(own(parent,k)&&parent[k]&&typeof parent[k]==="object","Unknown action state path");parent=parent[k]}
      const k=path.at(-1),exists=own(parent,k),before=exists?clone(parent[k]):null;
      if(exists&&eq(before,after))return;
      effects.push({event_id:a.event_id,owner_path:owner,path,op:exists?"set":"add",before,after:clone(after),basis:a.basis,rule_source:a.rule_source,authorization:clone(a.authorization),player_choice:a.player_choice});
      parent[k]=clone(after);
    }
    function take(a,ref,sides,calculation){
      const r=rolls.get(ref);req(r&&r.sides===sides&&!used.has(ref),"Missing, reused or wrong die reference");used.add(ref);
      roll_uses.push({ref,event_id:a.event_id,calculation,rule_source:a.rule_source});return clone(r.faces)
    }
    function authority(a,id){if(actor(id).controller==="player")req(["player","standing_delegation","explicit_correction"].includes(a.authorization.kind),"Actual player authority required for this action")}
    function time(a){req(elapsed===null&&pos(a.elapsed_minutes)&&moment(clock)-moment(state.clock)===a.elapsed_minutes,"Elapsed action must match the single accepted interval");elapsed=a.elapsed_minutes}
    function recover(a,id,kind){
      const ac=actor(id);req(ac.hp&&ac.hp.current>0&&!ac.combat&&state.combat===null,"Rest recovery requires noncombat living actor");
      const short=new Set(["Second Wind","Action Surge","Psi Recovery","Superiority Dice","Channel Divinity"]),long=new Set([...short,"Psionic Energy Dice","Knowledge from Past Life","Psychic Whispers free use","Rage","Shift","Harness Divine Power"]);
      const expected=[];
      for(const [k,p] of Object.entries(ac.resources)){
        if(!p.max||k==="Prepared Spells"||k.includes("RETIRED")||k==="Hit Dice")continue;
        if(k==="Martial Points"){const mp=M.rules.parameters.martial;req(mp&&M.actorRules(id)?.martial_enrolled===true,"Unenrolled MP");if(mp.recovery.includes(kind))expected.push(k)}
        else if(short.has(k)||kind==="long"&&(long.has(k)||/^Spell Slots \(/.test(k)))expected.push(k);
      }
      req(Array.isArray(a.recover_keys)&&eq([...a.recover_keys].sort(),expected.sort()),"List every supported qualifying recovery pool exactly");
      const recovered=M.restorePools(ac.resources,expected);for(const k of expected)emit(a,["actors",id,"resources",k,"current"],recovered[k].current);
      if(kind==="long"){
        emit(a,["actors",id,"hp","current"],ac.hp.max);
        const hd=ac.resources["Hit Dice"];req(nn(a.hit_dice_restore)&&(!hd?a.hit_dice_restore===0:a.hit_dice_restore===Math.min(hd.max-hd.current,Math.max(1,Math.floor(hd.max/2)))),"Exact 2014 Hit Dice recovery required");
        if(hd)emit(a,["actors",id,"resources","Hit Dice","current"],hd.current+a.hit_dice_restore);
      }else req(a.hit_dice_restore===undefined||a.hit_dice_restore===0,"Short Rest cannot restore Hit Dice");
      return expected;
    }
    for(const a of actions){
      req(a&&txt(a.id)&&!seen.has(a.id)&&txt(a.event_id)&&txt(a.owner_path)&&txt(a.basis)&&txt(a.rule_source)&&a.authorization&&txt(a.authorization.evidence)&&typeof a.player_choice==="boolean","Action requires identity, event, owner, source and actual authority");seen.add(a.id);
      if(a.kind==="currency_transfer"){
        req(a.from!==a.to&&pos(a.amount_cp)&&txt(a.agreement_basis),"Exact agreed transfer required");authority(a,a.from);const x=actor(a.from),y=actor(a.to);req(nn(x.purse_cp)&&nn(y.purse_cp)&&x.purse_cp>=a.amount_cp&&Number.isSafeInteger(y.purse_cp+a.amount_cp),"Known funded balances required");
        emit(a,["actors",a.from,"purse_cp"],x.purse_cp-a.amount_cp);emit(a,["actors",a.to,"purse_cp"],y.purse_cp+a.amount_cp,a.recipient_owner_path||a.owner_path);results.push({id:a.id,amount_cp:a.amount_cp});
      }else if(a.kind==="ability_use"){
        authority(a,a.actor);const ac=actor(a.actor);req(own(ac.resources,a.pool)&&pos(a.cost)&&!a.pool.includes("RETIRED")&&!["Prepared Spells","Hit Dice"].includes(a.pool),"Known spendable resource required");
        if(a.pool==="Martial Points"){const mp=M.martialPlan({actor_id:a.actor,exploit_id:a.exploit_id,pool:ac.resources[a.pool],points:a.cost,proficient:a.proficient??null});emit(a,["actors",a.actor,"resources",a.pool,"current"],mp.after);results.push({id:a.id,...mp})}
        else{req(txt(a.eligibility_basis),"Actual ability eligibility required");const next=M.resourceDelta(ac.resources[a.pool],-a.cost);emit(a,["actors",a.actor,"resources",a.pool,"current"],next.current);results.push({id:a.id,cost:a.cost,remaining:next.current})}
      }else if(a.kind==="single_attack"){
        req(a.actor!==a.target&&txt(a.tactical_basis)&&txt(a.defenses_basis)&&a.whole_action_or_single_bonus_reaction===true,"Supported single attack needs actual tactical and defense basis; no Extra Attack inference");authority(a,a.actor);
        const attacker=actor(a.actor),target=actor(a.target),c=state.combat,b=c?.budgets?.[a.actor];
        req(c&&b&&["action","bonus","reaction"].includes(a.budget)&&target.combat&&eq(target.hp,target.combat.hp)&&nn(target.ac)&&target.ac>0,"Exact initialized combat/AC/budget required");
        if(a.budget!=="reaction")req(c.order[c.index].id===a.actor,"Not the actor's turn");
        req(attacker.hp&&attacker.hp.current>0,"Attacker unavailable");if(attacker.combat)req(attacker.combat.life==="conscious"&&!attacker.combat.conditions.some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x.kind)),"Attacker incapacitated");
        const atk={faces:take(a,a.attack_ref,20,"Attack check"),mode:a.mode||"normal",modifier:a.modifier,ac:target.ac,cover:a.cover??0,crit:a.crit??20},check=M.attack(atk);
        let damage=null,save=null;
        if(check.hit){req(a.damage&&Array.isArray(a.damage.groups)&&a.adjustments,"Actual hit needs damage evidence");damage={...a.damage,groups:a.damage.groups.map(g=>({count:g.count,sides:g.sides,double_on_crit:g.double_on_crit,faces:take(a,g.ref,g.sides,"Damage dice")}))};if(a.concentration_save)save={...a.concentration_save,faces:take(a,a.concentration_save.ref,20,"Concentration save")}}
        else req(a.damage==null&&a.concentration_save==null,"Do not use damage/save rolls on a miss");
        const r=M.resolveAttack({attack_input:atk,damage_input:damage,target:target.combat,adjustments:check.hit?a.adjustments:null,hurt_input:{nonlethal:a.nonlethal===true,melee:a.melee===true,concentration_save:save}});
        const nextBudget=M.spendBudget(b,a.budget);
        emit(a,["combat","budgets",a.actor,a.budget],nextBudget[a.budget]);
        if(check.hit){req(r.actor&&r.actor.hp,"Missing resolved creature");emit(a,["actors",a.target,"hp","current"],r.actor.hp.current,a.target_owner_path||a.owner_path);emit(a,["actors",a.target,"combat"],r.actor,a.target_owner_path||a.owner_path)}
        results.push({id:a.id,attack:r.attack,damage:r.damage});
      }else if(a.kind==="rest"){
        time(a);req(state.combat===null&&Array.isArray(a.participants)&&a.participants.length>0&&new Set(a.participants.map(x=>x.actor)).size===a.participants.length&&txt(a.qualification_basis),"Actual rest participants and qualification required");
        for(const x of a.participants){
          const id=x.actor,ac=actor(id),r=state.rest[id],cfg=M.rules.parameters.rest;
          req(r&&ac.hp&&ac.hp.current>0&&!ac.combat&&own(packet.source_pins,x.owner_path),"Known eligible resting actor and owner required");
          authority(a,id);const e={...a,...x,id:a.id,event_id:a.event_id,kind:a.kind,basis:a.basis,rule_source:a.rule_source,authorization:a.authorization,player_choice:a.player_choice};
          let complete=false,progress=r.progress;
          if(x.rest_kind==="short"){req(M.shortRestEligible({...x.eligibility,actor_id:id,minutes:a.elapsed_minutes}),"Short Rest not qualified");recover(e,id,"short")}
          else if(x.rest_kind==="overnight"){
            req(cfg.mode==="weighted_overnight","Weighted overnight module required");const rr=M.restUnits({...x.eligibility,progress});progress=rr.progress;complete=rr.complete;emit(e,["rest",id,"progress"],progress);
            if(complete)recover(e,id,"long");else if(x.qualifies_short===true){req(M.shortRestEligible({...x.eligibility,actor_id:id,minutes:a.elapsed_minutes,qualifying:true}),"Overnight Short Rest not qualified");recover(e,id,"short")}
          }else if(x.rest_kind==="long"){req(M.standardLongRestEligible({...x.eligibility,minutes:a.elapsed_minutes,start_hp:ac.hp.current}),"Standard Long Rest not qualified");complete=true;recover(e,id,"long")}
          else throw Error("Unknown rest type");
          if(complete){emit(e,["rest",id,"last_full_day"],clock.day);emit(e,["rest",id,"progress"],0)}
          results.push({id:a.id,actor:id,progress,complete});
        }
      }else if(a.kind==="travel_interval"){
        time(a);req(txt(a.route_basis)&&txt(a.actual_supply_basis)&&state.combat===null,"Actual accepted travel and supplies required");authority(a,profile.player_id);
        const after=M.dailySupplies(state.supplies,a.consumed);
        for(const k of ["ration_days","feed_days"])emit(a,["supplies",k],after[k]);
        if(a.occurrence){const o=a.occurrence,day_face=o.day_ref?take(a,o.day_ref,100,"Day travel occurrence")[0]:null,face=o.ref?take(a,o.ref,100,"Travel occurrence")[0]:null;req(!o.day_ref||rolls.get(o.day_ref).faces.length===1,"Single d100 required");req(!o.ref||rolls.get(o.ref).faces.length===1,"Single d100 required");const checked=M.travelOccurrence({...o,day_face,face});req(checked.occurred!==null&&checked.occurred===o.occurred,"Actual occurrence result mismatch");results.push({id:a.id,occurrence:checked})}else results.push({id:a.id,elapsed_minutes:a.elapsed_minutes});
      }else if(a.kind==="quest_milestone"){
        req(txt(a.record_id)&&txt(a.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(a.status)&&["dm","mixed","player_known"].includes(a.visibility)&&txt(a.prior_basis),"Exact quest disposition required");
        if(["accepted","declined","deferred","resumed"].includes(a.status))authority(a,profile.player_id);
        if(a.visibility==="player_known")req(txt(a.disclosure),"Actual player disclosure required");
        const prior=state.domain_facts[a.record_id],before=prior?clone(prior.value):clone(a.before??null);
        req(!prior||prior.kind==="quest"&&prior.value.arc===a.arc,"Quest identity conflict");const fact={kind:"quest",owner_path:a.owner_path,record_id:a.record_id,event_id:a.event_id,visibility:a.visibility,basis:a.basis,before,value:{arc:a.arc,status:a.status}};
        if(a.visibility==="player_known")fact.disclosure=a.disclosure;
        emit(a,["domain_facts",a.record_id],fact);results.push({id:a.id,arc:a.arc,status:a.status});
      }else throw Error("Unsupported action kind");
    }
    return {effects,roll_uses,results};
  }
  function opsFromEffects(effects,pins){return effects.map(e=>{const {before,after,...other}=e,o={...other,before,after,source_pin:pins[e.owner_path]};if(typeof before==="number"&&typeof after==="number")o.delta=after-before;return o})}
  function compose(C,packet,spec){
    const a=plan(packet,spec.actions,spec.rng_evidence,spec.clock);
    const entry=C.compose(packet,{...spec,effects:[...a.effects,...(spec.effects||[])],roll_uses:[...a.roll_uses,...(spec.roll_uses||[])]});
    entry.runtime_v2.action_plan=clone(spec.actions);return entry;
  }
  function verify(head,entry,tree){
    const v=entry.runtime_v2;if(v.action_plan===undefined)return true;
    const pins=Object.fromEntries(entry.events.flatMap(e=>e.owner_paths).map(p=>[p,tree[p]||null]));
    const p=plan({state:head.state,source_pins:pins},v.action_plan,entry.rng_evidence,v.clock),expected=opsFromEffects(p.effects,pins);
    req(eq(expected,v.operations.slice(0,expected.length)),"Executable action effects differ from exact replay");
    req(eq(p.roll_uses,v.roll_uses.slice(0,p.roll_uses.length)),"Executable action roll accounting differs");
    const overlap=(a,b)=>a.every((x,i)=>b[i]===x)||b.every((x,i)=>a[i]===x);
    req(!v.operations.slice(expected.length).some(o=>expected.some(x=>overlap(x.path,o.path))),"Manual operation overlaps executable action effect");
    return true;
  }
  return {plan,compose,verify};
})(R,M,profile), V=(function createPlayerView(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},nn=x=>Number.isSafeInteger(x)&&x>=0,txt=x=>typeof x==="string"&&x.trim().length>0;
  function project(head,profile,knowledge){
    req(head.campaign_id===profile.campaign_id&&knowledge?.campaign_id===profile.campaign_id&&knowledge.schema_version===1&&Array.isArray(knowledge.discoveries),"Exact instance player knowledge required");
    const s=head.state,allowed=profile.player_view_actor_ids;
    req(Array.isArray(allowed)&&allowed.includes(profile.player_id)&&new Set(allowed).size===allowed.length&&allowed.every(id=>profile.required_actor_ids.includes(id)),"Player view actor allowlist missing");
    const party=allowed.filter(id=>Object.hasOwn(s.actors,id)).map(id=>{const a=s.actors[id],r=s.rest[id];return {name:a.name,level:nn(a.level)?a.level:null,hp:a.hp?{current:a.hp.current,max:a.hp.max}:null,ac:nn(a.ac)?a.ac:null,purse_cp:id===profile.player_id&&nn(a.purse_cp)?a.purse_cp:null,rest:r?{progress:r.progress,limit:profile.rest_progress_limit}:null,resources:Object.entries(a.resources).filter(([name,p])=>!name.includes("RETIRED")&&nn(p.current)&&nn(p.max)).map(([name,p])=>({name,current:p.current,max:p.max}))}});
    const places=new Map();
    for(const d of knowledge.discoveries){req(txt(d.id)&&txt(d.name)&&txt(d.region)&&d.status==="known"&&txt(d.basis)&&!places.has(d.id),"Invalid or repeated known atlas entry");places.set(d.id,{name:d.name,region:d.region})}
    const quests=[],inventory=[],journal=[],estates=[];
    for(const f of Object.values(s.domain_facts)){
      if(f.visibility!=="player_known"||!txt(f.disclosure))continue;
      const v=f.value||{};
      if(f.kind==="quest"&&txt(v.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(v.status))quests.push({status:v.status,description:f.disclosure});
      else if(f.kind==="character_inventory"&&txt(v.item)&&txt(v.holder)&&nn(v.quantity))inventory.push({item:v.item,holder:v.holder,quantity:v.quantity});
      else if(f.kind==="world"&&v.record_type==="atlas_discovery"&&txt(v.location_id)&&txt(v.name)&&txt(v.region))places.set(v.location_id,{name:v.name,region:v.region});
      else if(f.kind==="estate")estates.push({description:f.disclosure});
      else if(["world","communication","relationship","npc_knowledge","adjudicated"].includes(f.kind))journal.push({description:f.disclosure});
    }
    return {schema_version:1,campaign_id:profile.campaign_id,revision:head.revision,clock:{day:s.clock.day,minute:s.clock.minute},location:s.scene.location,party,atlas:[...places.values()].sort((a,b)=>a.name.localeCompare(b.name)),quests,inventory,estates,journal,coverage:"Allowlisted current party and explicit player-known facts only. Legacy quest, inventory, estate and journal details not automatically imported. No raw private data or access token."};
  }
  return {project};
})(R), J=(function createAdventurePackages(R){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},obj=x=>x&&typeof x==="object"&&!Array.isArray(x),txt=x=>typeof x==="string"&&x.trim().length>0;
  const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(x)&&!["constructor","prototype","__proto__"].includes(x);
  const hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x),clone=R.clone;
  const roles=["support","world","rules","geography","actors","factions"];
  const fields={
    actors:["id","name","description","motive","means","world_actor_id"],
    factions:["id","name","description","objective"],
    sites:["id","name","geography_id","description"],
    arcs:["id","title","scale","description","geography_ids","actor_ids"],
    hooks:["id","arc_id","actor_id","geography_id","trigger","opening"],
    schemes:["id","actor_id","objective","means_and_dependencies","in_game_trigger","possible_consequences","wake_on"],
    relationships:["id","from_actor","to_actor","disposition","knowledge","basis"]
  };
  function sharedPath(path){
    req(txt(path)&&!path.includes("\\")&&!path.startsWith("/")&&!path.split("/").some(x=>x===".."||x==="."||!x)&&/^(content|world|rulesets)\//.test(path),"Unsafe or campaign-owned shared dependency: "+path);
    return path;
  }
  function pin(row){req(obj(row)&&hex(row.blob),"Exact shared source pin required");sharedPath(row.path);return {path:row.path,blob:row.blob}}
  function unique(rows,key,label){
    req(Array.isArray(rows),"Missing "+label);const result=new Set();
    for(const row of rows){req(obj(row)&&id(row[key])&&!result.has(row[key]),"Duplicate or invalid "+label+": "+row?.[key]);result.add(row[key])}
    return result;
  }
  function noExtra(row,allowed,label){req(obj(row)&&Object.keys(row).every(k=>allowed.includes(k)),"Unsupported or historical field in "+label)}
  function localTarget(from,target){
    if(target.startsWith("#"))return from;
    if(/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target)||target.startsWith("//"))return null;
    const clean=decodeURIComponent(target.split(/[?#]/)[0]);
    req(clean&&!clean.startsWith("/")&&!clean.includes("\\"),"Unsafe shared link: "+target);
    const parts=from.split("/").slice(0,-1);
    for(const part of clean.split("/")){if(!part||part===".")continue;if(part===".."){req(parts.length,"Link leaves repository: "+target);parts.pop()}else parts.push(part)}
    return parts.join("/");
  }
  function references(raw){
    const found=[],definitions=new Map(),label=x=>x.trim().replace(/\s+/g," ").toLowerCase();
    const inline=/\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+["'][^\n]*?["'])?\s*\)/g;
    for(const m of raw.matchAll(inline))found.push(m[1]||m[2]);
    // Unsupported complex inline destinations must hold readiness, not disappear.
    req(!/\]\s*\(/.test(raw.replace(inline,"")),"Unsupported inline Markdown link; make its dependency explicit");
    for(const m of raw.matchAll(/^ {0,3}\[([^\]\n]+)\]:\s*(?:<([^>\n]+)>|(\S+))/gm)){
      const key=label(m[1]),target=m[2]||m[3];req(!definitions.has(key)||definitions.get(key)===target,"Conflicting Markdown reference definition");definitions.set(key,target);found.push(target);
    }
    for(const m of raw.matchAll(/\[([^\]\n]+)\]\s*\[([^\]\n]*)\]/g))req(definitions.has(label(m[2]||m[1])),"Unresolved Markdown reference link");
    for(const m of raw.matchAll(/<([a-zA-Z][a-zA-Z0-9+.-]*:[^<>\s]+)>/g))found.push(m[1]);
    for(const m of raw.matchAll(/<(?:a|img|iframe|source|link)\b[^>]*\b(?:href|src)=["']([^"']+)["'][^>]*>/gi))found.push(m[1]);
    return [...new Set(found)];
  }
  function hasAnchor(raw,target){
    if(!target.includes("#")||!target.split("#")[1])return true;
    const wanted=decodeURIComponent(target.split("#").slice(1).join("#")),seen=new Map(),anchors=new Set();
    for(const line of raw.split(/\r?\n/)){
      const heading=/^ {0,3}#{1,6}\s+(.+?)(?:\s+#+\s*)?$/.exec(line);
      if(heading){const base=heading[1].trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu,"").replace(/ /g,"-"),n=seen.get(base)||0;seen.set(base,n+1);anchors.add(base+(n?"-"+n:""))}
      for(const match of line.matchAll(/<(?:a|span)\s+[^>]*(?:id|name)=["']([^"']+)["']/gi))anchors.add(match[1]);
    }
    return anchors.has(wanted);
  }
  function validateDefinition(doc,template,baseline){
    req(obj(doc)&&doc.schema_version===1&&doc.template_id===template,"Wrong initial definition identity");
    noExtra(doc,["schema_version","template_id",...Object.keys(fields)],"initial definition");
    const known=new Set(baseline.geography.map(x=>x.id));
    for(const [kind,allowed] of Object.entries(fields)){
      unique(doc[kind],"id",kind);
      for(const row of doc[kind]){
        noExtra(row,allowed,kind);
        for(const key of allowed.filter(k=>!["world_actor_id","geography_ids","actor_ids","wake_on"].includes(k)))req(txt(row[key]),"Missing initial "+kind+" "+key);
        if(kind==="actors"){
          if(row.world_actor_id!==undefined)req(row.world_actor_id===row.id&&baseline.actors.some(x=>x.id===row.world_actor_id),"Shared actor must retain its canonical identity");
          else req(!baseline.actors.some(x=>x.id===row.id),"Canonical shared actor requires explicit world_actor_id");
        }
        if(kind==="sites"||kind==="hooks")req(known.has(row.geography_id),"Unknown initial geography: "+row.geography_id);
        if(kind==="arcs"){
          req(["local","major"].includes(row.scale),"Unsupported initial arc scale");
          req(Array.isArray(row.geography_ids)&&row.geography_ids.length&&new Set(row.geography_ids).size===row.geography_ids.length&&row.geography_ids.every(x=>known.has(x)),"Unknown or duplicate arc geography");
          req(Array.isArray(row.actor_ids)&&new Set(row.actor_ids).size===row.actor_ids.length&&row.actor_ids.every(id),"Explicit initial arc actors required");
        }
        if(kind==="schemes")req(Array.isArray(row.wake_on)&&row.wake_on.length&&new Set(row.wake_on).size===row.wake_on.length&&row.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Explicit initial scheme signals required");
      }
    }
    return doc;
  }
  function prepare(spec,{read,tree,hashBlob,hash,baseCommit,repository}){
    req(obj(spec)&&/^[a-z][a-z0-9-]{1,47}$/.test(spec.campaign_id||"")&&!["valenthia","constructor","prototype"].includes(spec.campaign_id)&&["fixture","staged"].includes(spec.mode),"Isolated staged/fixture campaign required");
    req(obj(spec.player)&&id(spec.player.id),"Explicit protagonist identity required");
    req(hex(baseCommit)&&txt(repository)&&!Object.keys(tree).some(p=>p==="campaigns/"+spec.campaign_id||p.startsWith("campaigns/"+spec.campaign_id+"/")),"Preparation cannot overwrite an existing campaign");
    const request=spec.preparation_request;
    req(obj(request)&&request.schema_version===1&&obj(request.era)&&id(request.era.id)&&txt(request.era.basis),"Explicit era and preparation request required");
    req(obj(request.approval)&&txt(request.approval.basis)&&request.approval.scope==="staged_preparation"&&["owner","synthetic_fixture"].includes(request.approval.kind),"Explicit staged preparation approval required");
    req(request.approval.kind==="owner"||spec.mode==="fixture","Synthetic approval cannot initialize a real staged campaign");
    const sources=new Map(),raws=new Map();
    const exact=row=>{
      const p=pin(row),previous=sources.get(p.path);req(!previous||previous.blob===p.blob,"Conflicting shared source versions: "+p.path);
      req(tree[p.path]===p.blob,"Missing or stale selected source: "+p.path);
      if(!raws.has(p.path)){const raw=read(p.path);req(typeof raw==="string"&&hashBlob(raw)===p.blob,"Changed selected source bytes: "+p.path);raws.set(p.path,raw)}
      sources.set(p.path,p);return raws.get(p.path);
    };
    const baselinePin=pin(request.baseline),baseline=JSON.parse(exact(baselinePin));
    req(baseline.id===spec.setting_baseline&&baselinePin.path===(spec.baseline_path||"world/baselines/"+spec.setting_baseline+".json"),"Preparation baseline differs from selected setting");
    for(const k of ["geography","actors","factions"])unique(baseline[k],"id","baseline "+k);
    req(Array.isArray(request.geography_ids)&&request.geography_ids.length&&new Set(request.geography_ids).size===request.geography_ids.length&&request.geography_ids.every(g=>baseline.geography.some(x=>x.id===g)),"Explicit allowed starting geography required");
    const startingSite=baseline.geography.find(x=>x.id===request.starting_location_id);
    req(startingSite&&request.geography_ids.includes(startingSite.id)&&[startingSite.id,startingSite.name].includes(spec.scene?.location),"Starting location must match an explicitly approved geography identity");
    // V1 geography predates the kind field. Resolve its unchanged stable IDs
    // through an exact current hierarchy pin, never guess a type from a name.
    const hierarchyPath="world/geography/hierarchy-v1.json";
    const hierarchyPin=baseline.geography_catalog||(!startingSite.kind&&tree[hierarchyPath]?{path:hierarchyPath,blob:tree[hierarchyPath]}:null);
    const hierarchy=hierarchyPin?JSON.parse(exact(hierarchyPin)):null;
    let startingKind=startingSite.kind;
    if(hierarchy){
      req(Array.isArray(hierarchy.nodes),"Invalid pinned geography hierarchy");
      const matches=hierarchy.nodes.filter(n=>n.id===startingSite.id||(n.aliases||[]).includes(startingSite.id));
      req(matches.length===1&&(!startingKind||startingKind===matches[0].kind),"Starting location kind differs from pinned geography");startingKind=matches[0].kind;
    }
    req(["city","district","site","place"].includes(startingKind),"Starting location must be a specific city, district, site or place");
    const indexPin={path:"content/adventure-templates/index.json",blob:tree["content/adventure-templates/index.json"]},catalogue=JSON.parse(exact(indexPin));
    unique(catalogue.templates,"id","template catalogue");const byId=new Map(catalogue.templates.map(x=>[x.id,x]));
    unique(request.packages,"template_id","selected package");unique(spec.starting_adventures,"id","starting adventure");
    req(R.equal([...request.packages.map(x=>x.template_id)].sort(),[...spec.starting_adventures.map(x=>x.id)].sort()),"Selected packages differ from starting opportunities");
    const packages=new Map(),visiting=new Set(),definitions=Object.fromEntries(Object.keys(fields).map(k=>[k,new Map()]));
    function visit(selection){
      req(obj(selection)&&id(selection.template_id),"Package selection identity required");
      const packagePin=pin(selection);req(packagePin.path.startsWith("content/adventure-templates/")&&packagePin.path.endsWith(".dependencies.json"),"Dependency manifest path required");
      const prior=packages.get(selection.template_id);
      if(prior){req(prior.source.path===packagePin.path&&prior.source.blob===packagePin.blob,"Conflicting package revisions");return}
      req(!visiting.has(selection.template_id),"Cyclic package dependency: "+selection.template_id);visiting.add(selection.template_id);
      const manifest=JSON.parse(exact(packagePin));
      req(manifest.schema_version===2&&manifest.template_id===selection.template_id&&txt(manifest.version)&&manifest.status==="adoption_ready","Selected package is held or unsupported: "+selection.template_id);
      const indexed=byId.get(manifest.template_id);req(indexed&&R.equal(pin(manifest.root),pin(indexed.source)),"Package root differs from catalogue");
      req(Array.isArray(manifest.unresolved_operational_links)&&!manifest.unresolved_operational_links.length&&Array.isArray(manifest.review_required)&&!manifest.review_required.length,"Unresolved package readiness");
      req(obj(manifest.review)&&manifest.review.status==="approved"&&txt(manifest.review.basis)&&manifest.review.complete_dependency_review===true&&manifest.review.initial_definition_review===true,"Explicit complete source and initial-definition review required");
      exact(manifest.root);
      req(Array.isArray(manifest.shared_dependencies),"Explicit shared dependencies required");
      const depPaths=new Set();for(const dep of manifest.shared_dependencies){req(!depPaths.has(dep.path)&&dep.path!==manifest.root.path&&roles.includes(dep.role),"Duplicate/self/unknown dependency role");depPaths.add(dep.path);exact(dep)}
      unique(manifest.package_dependencies,"template_id","package dependency");for(const dep of manifest.package_dependencies)visit(dep);
      req(obj(manifest.initial_definition),"Reviewed initial definition required");
      const definition=validateDefinition(JSON.parse(exact(manifest.initial_definition)),manifest.template_id,baseline);
      req(definition.actors.every(row=>row.id!==spec.player.id),"Prepared independent actor cannot replace or control the protagonist");
      const closure=new Set([packagePin.path,manifest.root.path,manifest.initial_definition.path,...manifest.shared_dependencies.map(x=>x.path)]);
      for(const dep of manifest.package_dependencies)for(const p of packages.get(dep.template_id).source_paths)closure.add(p);
      const identityClosure=Object.fromEntries(Object.keys(fields).map(k=>[k,new Set(definition[k].map(row=>row.id))]));
      for(const dep of manifest.package_dependencies)for(const kind of Object.keys(fields))for(const value of packages.get(dep.template_id).definition_ids[kind])identityClosure[kind].add(value);
      // Structured references obey the same declared closure as document links.
      // Selecting an unrelated package must not conceal a missing dependency.
      for(const row of definition.arcs)req(row.actor_ids.every(a=>identityClosure.actors.has(a)),"Arc actor outside declared package closure");
      for(const row of definition.hooks)req(identityClosure.arcs.has(row.arc_id)&&identityClosure.actors.has(row.actor_id),"Hook identity outside declared package closure");
      for(const row of definition.schemes)req(identityClosure.actors.has(row.actor_id),"Scheme actor outside declared package closure");
      for(const row of definition.relationships)req(identityClosure.actors.has(row.from_actor)&&identityClosure.actors.has(row.to_actor),"Relationship actor outside declared package closure");
      for(const kind of Object.keys(fields))for(const row of definition[kind]){
        const previous=definitions[kind].get(row.id);
        req(!previous||R.equal(previous.definition,row),"Conflicting initial "+kind+" identity: "+row.id);
        if(!previous)definitions[kind].set(row.id,{definition:clone(row),sources:[pin(manifest.initial_definition)],templates:[manifest.template_id]});
        else {previous.sources.push(pin(manifest.initial_definition));previous.templates.push(manifest.template_id)}
      }
      req(Array.isArray(manifest.reference_reviews),"Explicit reference review required");
      const refs=new Map();for(const row of manifest.reference_reviews){
        req(obj(row)&&txt(row.from)&&txt(row.target)&&["provenance","external_reference"].includes(row.kind)&&txt(row.basis),"Invalid reference review");
        const key=row.from+"\n"+row.target;req(!refs.has(key),"Duplicate reference review");refs.set(key,row);
      }
      // Only this package's owned documents need this review. Transitive packages
      // independently review their own exact documents; no inherited approval.
      const used=new Set();for(const path of [manifest.root.path,...manifest.shared_dependencies.map(x=>x.path)])if(path.endsWith(".md")){
        for(const target of references(raws.get(path))){
          const key=path+"\n"+target,review=refs.get(key),resolved=localTarget(path,target);
          if(review){used.add(key);if(review.kind==="external_reference")req(resolved===null,"Local operational reference cannot be marked external");continue}
          req(resolved!==null&&closure.has(resolved),"Unresolved operational or unreviewed external link: "+path+" -> "+target);
          if(resolved.endsWith(".md"))req(hasAnchor(raws.get(resolved),target),"Missing operational section anchor: "+path+" -> "+target);
        }
      }
      req(used.size===refs.size,"Reference review does not match exact package text");
      visiting.delete(manifest.template_id);packages.set(manifest.template_id,{template_id:manifest.template_id,version:manifest.version,source:packagePin,root:pin(manifest.root),initial_definition:pin(manifest.initial_definition),source_paths:[...closure].sort(),definition_ids:Object.fromEntries(Object.entries(identityClosure).map(([kind,ids])=>[kind,[...ids].sort()]))});
    }
    for(const selection of request.packages)visit(selection);
    const records=Object.fromEntries(Object.entries(definitions).map(([kind,rows])=>[kind,[...rows.values()].sort((a,b)=>a.definition.id.localeCompare(b.definition.id))]));
    const actors=new Set(records.actors.map(x=>x.definition.id)),arcs=new Set(records.arcs.map(x=>x.definition.id)),allowed=new Set(request.geography_ids);
    req(!actors.has(spec.player.id),"Prepared independent actor cannot replace or control the protagonist");
    for(const x of records.arcs){req(x.definition.actor_ids.every(a=>actors.has(a)),"Arc references unknown prepared actor");req(x.definition.geography_ids.every(g=>allowed.has(g)),"Arc outside approved starting geography")}
    for(const x of records.sites)req(allowed.has(x.definition.geography_id),"Site outside approved starting geography");
    for(const x of records.hooks){const h=x.definition;req(arcs.has(h.arc_id)&&actors.has(h.actor_id)&&allowed.has(h.geography_id),"Hook has unknown arc, actor or approved geography")}
    for(const x of records.schemes)req(actors.has(x.definition.actor_id),"Scheme references unknown prepared actor");
    for(const x of records.relationships)req(actors.has(x.definition.from_actor)&&actors.has(x.definition.to_actor),"Relationship references unknown prepared actor");
    const input=clone(spec);delete input.preparation;
    return {schema_version:1,kind:"isolated_campaign_preparation",campaign_id:spec.campaign_id,status:"approved_staged",source_commit:baseCommit,seed_sha256:hash(input),baseline:{...baselinePin,id:baseline.id},era:clone(request.era),geography_ids:clone(request.geography_ids),starting_location_id:startingSite.id,starting_location_kind:startingKind,selected_packages:clone(request.packages),packages:[...packages.values()].sort((a,b)=>a.template_id.localeCompare(b.template_id)),source_pins:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),definitions:records,approval:clone(request.approval),no_gameplay:true};
  }
  function verify(spec,context){
    req(obj(spec.preparation),"Approved preparation receipt required before adventure initialization");
    const expected=prepare(spec,context);req(R.equal(expected,spec.preparation),"Stale, edited or differently approved preparation receipt");return expected;
  }
  return {prepare,verify,sharedPath,references,localTarget};
})(R), U=(function createInstances(R,K,H,J){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},txt=x=>typeof x==="string"&&x.trim().length>0,id=x=>typeof x==="string"&&/^[a-z][a-z0-9-]{1,47}$/.test(x)&&!["constructor","prototype","valenthia"].includes(x),nn=x=>Number.isSafeInteger(x)&&x>=0,clone=R.clone;
  const preferenceOptions={combat:["substantial_and_contextual","occasional","frequent"],tactics:["detailed","streamlined"],politics:["deep","light","balanced"],exploration:["open","guided"],economy:["detailed_when_relevant","light"],companions:["deep","light"],consequences:["persistent"],pacing:["decision_point"],narration:["immersive_concise","brief","detailed"],visuals:["existing_approved_at_transitions","minimal"],dice:["existing_exact_delegation","player_rolls","explicit_delegation_only"],romance:["consent_and_independent_npcs","not_featured"]};
  const invariants={fair_adjudication:true,player_agency:true,genuine_rolls:true,accepted_history:true,knowledge_boundary:true};
  function experience(campaign_id,preferences){
    req(preferences&&Object.keys(preferenceOptions).every(k=>preferenceOptions[k].includes(preferences[k]))&&Object.keys(preferences).length===Object.keys(preferenceOptions).length,"Explicit supported experience preferences required");
    return {schema_version:1,campaign_id,preferences:clone(preferences),immutable_constraints:clone(invariants)};
  }
  function validateExperience(doc,campaign_id){req(doc&&doc.schema_version===1&&doc.campaign_id===campaign_id&&R.equal(doc.immutable_constraints,invariants),"Experience may not disable invariant safeguards");experience(campaign_id,doc.preferences);return clone(doc)}
  function init(spec,{read,tree,hashBlob,hash,baseCommit,repository}){
    req(spec&&id(spec.campaign_id)&&["fixture","staged"].includes(spec.mode)&&txt(spec.approval_basis)&&txt(repository)&&/^[a-f0-9]{40}$/.test(baseCommit),"Explicit isolated initialization approval and exact base required");
    const cid=spec.campaign_id,root="campaigns/"+cid,files={},put=(path,value)=>{req(path.startsWith(root+"/")&&!Object.hasOwn(files,path),"Instance write outside root or repeated");files[path]=typeof value==="string"?value:R.json(value)};
    req(!Object.keys(tree).some(p=>p===root||p.startsWith(root+"/")),"Campaign already exists; initializer never overwrites");
    const exact=p=>{const raw=read(p);req(typeof raw==="string"&&tree[p]===hashBlob(raw),"Missing or stale shared source "+p);return raw};
    req(typeof spec.setting_baseline==="string"&&/^[a-z][a-z0-9-]*$/.test(spec.setting_baseline),"Explicit supported setting baseline required");
    const shared=spec.baseline_path||"world/baselines/"+spec.setting_baseline+".json";
    req(/^world\/baselines\/[a-z][a-z0-9-]*\.json$/.test(shared),"Curated shared baseline path required");
    const templates="content/adventure-templates/index.json",economy="world/economy-models/grain-into-gold-inspired-v1.json",seed=JSON.parse(exact(shared)),tpl=JSON.parse(exact(templates)),model=JSON.parse(exact(economy));
    req(spec.setting_baseline===seed.id&&Array.isArray(spec.modules)&&new Set(spec.modules).size===spec.modules.length,"Select exact setting and optional modules");
    req(spec.clock&&nn(spec.clock.day)&&nn(spec.clock.minute)&&spec.clock.minute<1440&&spec.clock.day<=9999,"Exact starting fictional clock required");
    req(spec.player&&id(spec.player.id)&&txt(spec.player.actor?.name)&&spec.player.actor.controller==="player"&&spec.player.actor.hp&&spec.player.actor.resources&&nn(spec.player.actor.purse_cp)&&txt(spec.character_basis),"Explicit approved starting actor, resources and basis required");
    req(spec.scene&&txt(spec.scene.id)&&txt(spec.scene.location)&&txt(spec.scene.description)&&txt(spec.scene.pending)&&txt(spec.scene.phase)&&R.equal(spec.scene.present,[spec.player.id])&&txt(spec.scene_basis),"Explicit starting scene with only the initialized protagonist required");
    req(spec.position&&Number.isSafeInteger(spec.position.x)&&Number.isSafeInteger(spec.position.y)&&spec.supplies&&Object.values(spec.supplies).every(nn),"Exact initial positions and supplies required");
    req(Array.isArray(spec.starting_discoveries)&&Array.isArray(spec.starting_factions)&&Array.isArray(spec.starting_npcs)&&Array.isArray(spec.starting_adventures),"Explicit starting knowledge and mutable conditions (empty lists permitted) required");
    const list=(rows,defs,kind)=>{const seen=new Set();return rows.map(r=>{req(r&&Object.keys(r).every(k=>["id","basis"].includes(k))&&defs.some(d=>d.id===r.id)&&!seen.has(r.id)&&txt(r.basis),"Unknown, repeated or unsupported starting "+kind);seen.add(r.id);return clone(r)})};
    const known=list(spec.starting_discoveries,seed.geography,"discovery").map(r=>{const d=seed.geography.find(x=>x.id===r.id);return {id:d.id,name:d.name,region:d.region,status:"known",basis:r.basis}});
    const factions=list(spec.starting_factions,seed.factions,"faction"),npcs=list(spec.starting_npcs,seed.actors,"NPC"),adventures=list(spec.starting_adventures,tpl.templates,"adventure");
    // Empty legacy synthetic fixtures remain usable. Every real staged seed and
    // every nonempty selected adventure must pass the same exact preparation gate.
    const needsPreparation=spec.mode==="staged"||adventures.length>0||spec.preparation!==undefined||spec.preparation_request!==undefined;
    req(!needsPreparation||J,"Adventure preparation verifier is required");
    const prepared=needsPreparation?J.verify(spec,{read,tree,hashBlob,hash,baseCommit,repository}):null;
    const definitions=prepared?.definitions||Object.fromEntries(["actors","factions","sites","arcs","hooks","schemes","relationships"].map(k=>[k,[]]));
    const owner=root+"/owners",prep=root+"/prep",rec=root+"/recovery",live=root+"/live",ruleset=root+"/ruleset.json",overrides=root+"/character-overrides.json",ep=root+"/experience.json",discovery=root+"/atlas-discovery.json",manifest=root+"/timeline-manifest.json";
    const mods=spec.modules.map(m=>{req(typeof m==="string"&&/^[a-z][a-z-]*$/.test(m),"Invalid module id");return "rulesets/homebrew/"+m+"/module.json"});
    const characters=spec.character_overrides===null?{}:{[spec.player.id]:clone(spec.character_overrides)};
    put(overrides,{schema_version:1,campaign_id:cid,characters,instance_procedures:[]});
    put(ruleset,{schema_version:1,id:cid+"-rules",campaign_id:cid,base:"rulesets/dnd5e-2014/base.json",setting:"world/setting-rules/new-unnamed-world.json",modules:mods,character_overrides:overrides,status:spec.mode});
    const selected=K.collect(ruleset,p=>Object.hasOwn(files,p)?files[p]:exact(p)),rules=selected.rules;
    const profile={schema_version:1,repository,campaign_id:cid,live_root:live,activation_path:root+"/activation.json",player_id:spec.player.id,required_actor_ids:[spec.player.id],rest_progress_limit:rules.parameters.rest.progress_limit,character_names:{[spec.player.id]:spec.player.actor.name},supplies:{},owner_checkpoint:owner+"/checkpoint.md",context_paths:[owner+"/journal.md",owner+"/quests.json",owner+"/actors.json"],scheme_paths:[prep+"/schemes.csv"],owner_prefixes:[owner+"/",prep+"/"],recovery_root:rec+"/chunks",active_recovery:rec+"/active.json",boundary_root:rec+"/boundaries",boundary_index:rec+"/boundary-index.json",history_page_size:64,recovery_partition_root:rec+"/partitions",news_catalog:prep+"/arcs.csv",news_channels:prep+"/news-channels.csv",information_network:prep+"/information.csv",world_event_catalog:prep+"/events.csv",faction_catalog:prep+"/factions.csv",portfolio_catalog:prep+"/portfolios.csv",shared_world_root:"world",shared_content_root:"content",timeline_root:root,ruleset_path:ruleset,ruleset_id:rules.id,effective_rule_sources:["rulesets/portable-adjudication.md"],experience_path:ep,instance_manifest_path:manifest,discovery_path:discovery,player_view_actor_ids:[spec.player.id]};
    if(seed.geography_catalog){req(seed.geography_catalog.path==="world/geography/hierarchy-v1.json"&&seed.geography_catalog.blob===tree[seed.geography_catalog.path],"Missing or stale selected geography hierarchy");exact(seed.geography_catalog.path);profile.geography_catalog=seed.geography_catalog.path}
    if(prepared){profile.preparation_path=prep+"/preparation.json";profile.hook_catalog=prep+"/hooks.csv";profile.context_paths.push(profile.preparation_path)}
    exact("rulesets/portable-adjudication.md");K.profileCheck(profile,rules);
    put(root+"/profile.json",profile);put(ep,experience(cid,spec.preferences));
    put(discovery,{schema_version:1,campaign_id:cid,source:{path:shared,blob:tree[shared]},discoveries:known});
    put(manifest,{schema_version:1,campaign_id:cid,shared_seed:shared,adventure_templates:templates,economy_model:economy,instance_owners:[owner+"/",prep+"/",live+"/",rec+"/",ruleset,overrides,discovery,ep],...(prepared?{preparation:profile.preparation_path,package_versions:prepared.packages}:{}),no_gameplay:true});
    const rows=kind=>definitions[kind].map(x=>({...clone(x.definition),definition_sources:clone(x.sources),template_ids:clone(x.templates),initialization_only:true}));
    put(owner+"/actors.json",{schema_version:1,campaign_id:cid,initial_npcs:npcs,prepared_definitions:rows("actors"),initial_relationships:rows("relationships"),relationships:[],knowledge:[]});
    put(owner+"/factions.json",{schema_version:1,campaign_id:cid,initial:factions,prepared_definitions:rows("factions"),schemes:[],events:[]});
    put(owner+"/quests.json",{schema_version:1,campaign_id:cid,initial_opportunities:adventures.map(x=>({...x,status:"unintroduced"})),outcomes:[]});
    put(owner+"/economy.json",{schema_version:1,campaign_id:cid,model:model.id,accounts:[],contracts:[],transactions:[]});
    put(owner+"/journal.md","# Initialized campaign — no accepted turns\n\n"+spec.approval_basis+"\n");
    const csv=(keys,values)=>keys.join(",")+"\n"+values.map(row=>keys.map(k=>{const s=String(row[k]??"");return /[,\"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(",")).map(x=>x+"\n").join("");
    const schemeRows=definitions.schemes.map(x=>({scheme_id:x.definition.id,actor_id:x.definition.actor_id,objective:x.definition.objective,state:"prepared",last_verified_milestone:"Initial preparation only; no attempt or outcome",next_attempt:"Await actual eligible trigger",in_game_trigger:x.definition.in_game_trigger,means_and_dependencies:x.definition.means_and_dependencies,possible_consequences:x.definition.possible_consequences,source:x.sources[0].path,next_check:"signal",wake_on:x.definition.wake_on.join(" "),last_review:"initialization:"+cid+":"+x.definition.id}));
    put(prep+"/schemes.csv",csv(["scheme_id","actor_id","objective","state","last_verified_milestone","next_attempt","in_game_trigger","means_and_dependencies","possible_consequences","source","next_check","wake_on","last_review"],schemeRows));
    put(prep+"/arcs.csv",csv(["id","title","scale","owner","chapter","blocker"],definitions.arcs.map(x=>({id:x.definition.id,title:x.definition.title,scale:x.definition.scale,owner:prep+"/adventures.json",chapter:"unintroduced",blocker:"Actual eligibility and encounter review before introduction"}))));
    put(prep+"/news-channels.csv","id,arc,regions,owner,condition\n");for(const n of ["information","events","factions","portfolios"])put(prep+"/"+n+".csv","id,regions,source\n");
    if(prepared){
      put(profile.preparation_path,prepared);
      put(prep+"/adventures.json",{schema_version:1,campaign_id:cid,arcs:rows("arcs"),hooks:rows("hooks").map(x=>({...x,status:"unintroduced"})),sites:rows("sites"),no_gameplay:true});
      put(profile.hook_catalog,csv(["id","arc","actor","regions","trigger","opening","status","source"],definitions.hooks.map(x=>({id:x.definition.id,arc:x.definition.arc_id,actor:x.definition.actor_id,regions:x.definition.geography_id,trigger:x.definition.trigger,opening:x.definition.opening,status:"unintroduced",source:x.sources[0].path}))));
    }
    put(rec+"/active.json",{schema_version:1,entries:[]});
    const day=String(spec.clock.day).padStart(3,"0"),hh=String(Math.floor(spec.clock.minute/60)).padStart(2,"0"),mm=String(spec.clock.minute%60).padStart(2,"0"),mark="INIT-"+cid.toUpperCase(),cp="D"+day+"-"+hh+mm+"-"+mark;
    put(owner+"/checkpoint.md","# Initial owner coverage (initialization marker, not gameplay)\n\nCURRENT EXACT PLAYED CHECKPOINT — "+cp+"; latest event "+mark+".\n\n"+spec.scene_basis+"\n");
    put(owner+"/initialization.json",{schema_version:1,campaign_id:cid,mode:spec.mode,initialization_only:true,approval_basis:spec.approval_basis,character_basis:spec.character_basis,scene_basis:spec.scene_basis,checkpoint:cp,shared_source_pins:{[shared]:tree[shared],[templates]:tree[templates],[economy]:tree[economy],...(prepared?Object.fromEntries(prepared.source_pins.map(x=>[x.path,x.blob])):{})},...(prepared?{preparation_sha256:hash(prepared)}:{}),no_gameplay:true});
    const schemePins={[profile.scheme_paths[0]]:hashBlob(files[profile.scheme_paths[0]])},recovery={count:0,sha256:hash({})},actorId=spec.player.id;
    const state={clock:clone(spec.clock),actors:{[actorId]:clone(spec.player.actor)},positions:{[actorId]:clone(spec.position)},scene:clone(spec.scene),supplies:clone(spec.supplies),rest:{[actorId]:{progress:0,last_full_day:spec.clock.day}},item_state:{},travel:{},context:{},domain_facts:{},schemes:Object.fromEntries(schemeRows.map(x=>[x.scheme_id,{...x,owner_path:profile.scheme_paths[0]}])),combat:null};
    const h={schema_version:2,mode:spec.mode==="fixture"?"fixture":"active",campaign_id:cid,revision:0,checkpoint:cp,last_event_id:mark,baseline_commit:baseCommit,baseline_checkpoint:cp,baseline_request_id:mark,baseline_original:owner+"/initialization.json",baseline_sources:{[profile.owner_checkpoint]:hashBlob(files[profile.owner_checkpoint]),[owner+"/initialization.json"]:hashBlob(files[owner+"/initialization.json"])},turns:[],new_event_ids:[],new_rng_batch_ids:[],recovery,scheme_pins:schemePins,state};
    const history={schema_version:1,checkpoint:cp,source_commit:baseCommit,recovery,requests:[mark],events:[mark],rng_batches:[],accepted_interval_paths:[]};
    put(live+"/current.json",h);put(live+"/history-index.json",history);
    const prospective={...tree,...Object.fromEntries(Object.entries(files).map(([p,s])=>[p,hashBlob(s)]))};
    for(const e of H.partitionPlan(prospective,profile,hashBlob,R.json).elements)put(e.path,e.content);
    const engine=tree["engine/connector-bundle.js"];req(/^[a-f0-9]{40}$/.test(engine||""),"Pinned shared executable required");
    const activation={schema_version:1,mode:spec.mode==="fixture"?"fixture":"staged",new_event_writes_on_main:false,entrypoint:live+"/current.json",baseline_checkpoint:cp,history_blob:hashBlob(files[live+"/history-index.json"]),profile_path:root+"/profile.json",profile_blob:hashBlob(files[root+"/profile.json"]),connector_bundle_blob:engine,ruleset_path:ruleset,ruleset_id:rules.id,ruleset_pins:K.pins(selected.files,hashBlob),recovery_partition_index:true,history_compaction_enabled:false,discovery_seed_blob:hashBlob(files[discovery]),initialization_only:true};
    put(profile.activation_path,activation);
    return {files,profile,rules,ruleFiles:selected.files,head:h,history,activation,initialization_only:true};
  }
  return {experience,validateExperience,init};
})(R,K,H,J), P=(function createProduction(R,S,A,W,profile,N,rules,Actions){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},own=(o,k)=>o!==null&&typeof o==="object"&&Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),txt=x=>typeof x==="string"&&x.trim().length>0,nn=x=>Number.isSafeInteger(x)&&x>=0;
  const eq=R.equal,clone=R.clone,json=R.json,hash=x=>S.sha256(R.canon(x)),hex=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
  const id=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,199}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x);
  const key=x=>typeof x==="string"&&x.length>0&&x.length<=300&&!["__proto__","prototype","constructor"].includes(x);
  req(obj(profile)&&profile.schema_version===1&&id(profile.campaign_id)&&id(profile.player_id)&&Array.isArray(profile.required_actor_ids)&&profile.required_actor_ids.includes(profile.player_id)&&new Set(profile.required_actor_ids).size===profile.required_actor_ids.length&&profile.required_actor_ids.every(id)&&nn(profile.rest_progress_limit)&&profile.rest_progress_limit>0,"Invalid campaign profile");
  req(rules&&rules.edition==="2014"&&rules.campaign_id===profile.campaign_id&&rules.id===profile.ruleset_id&&rules.selection_path===profile.ruleset_path&&rules.parameters.rest.progress_limit===profile.rest_progress_limit,"Explicit matching campaign ruleset required");
  profile=clone(profile);
  const pathOK=p=>typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.includes("\\")&&!p.split("/").some(x=>x==="."||x==="..");
  req([profile.live_root,profile.activation_path,profile.owner_checkpoint,profile.recovery_root,profile.active_recovery,profile.boundary_root,profile.news_catalog,profile.news_channels,profile.boundary_index,...profile.scheme_paths,...profile.context_paths,...profile.owner_prefixes].every(pathOK),"Invalid campaign source routing");
  const root=profile.live_root,headPath=root+"/current.json",historyPath=root+"/history-index.json",activationPath=profile.activation_path;
  const schemePaths=profile.scheme_paths,prefixes=profile.owner_prefixes;
  const ownerPath=p=>typeof p==="string"&&prefixes.some(x=>p.startsWith(x))&&!p.includes("\\")&&!p.split("/").some(x=>x===".."||x==="."||!x);
  const chunkPath=e=>{const m=/^PLAY-REC-D(\d{3,4})-V2-[A-Z0-9-]{1,140}$/.exec(e.request_id);req(m,"New runtime requires unique V2 recovery ID");return profile.recovery_root+"/D"+m[1]+"/"+e.request_id+".json"};
  const stamp=t=>{req(obj(t)&&nn(t.day)&&nn(t.minute)&&t.minute<1440,"Invalid fictional clock");return t.day*1440+t.minute};
  const checkTime=(cp,t)=>{const m=/^D(\d{1,5})-([01]\d|2[0-3])([0-5]\d)-[A-Z0-9-]+$/.exec(cp);req(m&&Number(m[1])===t.day&&Number(m[2])*60+Number(m[3])===t.minute,"Checkpoint clock mismatch")};
  function exactJson(x){
    if(x===null||typeof x==="boolean"||typeof x==="string")return;
    if(typeof x==="number"){req(Number.isSafeInteger(x),"Use exact integers or decimal strings in runtime transactions");return}
    if(Array.isArray(x)){for(const v of x)exactJson(v);return}
    req(obj(x),"Invalid JSON value");
    for(const [k,v] of Object.entries(x)){req(key(k)&&!/[^\u0000-\uFFFF]/u.test(k),"Unsafe JSON key");exactJson(v)}
  }
  function fingerprint(tree){const chunks=Object.fromEntries(Object.entries(tree).filter(([p])=>p.startsWith(profile.recovery_root+"/")&&p.endsWith(".json")));return {count:Object.keys(chunks).length,sha256:hash(chunks)}}
  function validateActor(a,k){
    req(obj(a)&&txt(a.name)&&["player","dm"].includes(a.controller)&&((k===profile.player_id)===(a.controller==="player")),"Actor identity/controller mismatch");
    req(a.hp===null||obj(a.hp)&&nn(a.hp.current)&&nn(a.hp.max)&&a.hp.max>0&&a.hp.current<=a.hp.max,"Invalid HP");
    req(a.purse_cp===null||nn(a.purse_cp),"Invalid purse");
    if(a.ac!==undefined&&a.ac!==null)req(Number.isSafeInteger(a.ac)&&a.ac>=0,"Invalid AC");
    req(obj(a.resources),"Missing actor resources");
    if(own(a.resources,"Martial Points"))req(rules.parameters.martial&&rules.characters[k]?.martial_enrolled===true,"Martial Points are not enabled for this campaign actor");
    for(const [k,p] of Object.entries(a.resources))req(key(k)&&obj(p)&&nn(p.current)&&nn(p.max)&&p.current<=p.max,"Invalid resource pool "+k);
    if(a.combat!==undefined&&a.combat!==null){req(obj(a.combat)&&eq(a.combat.hp,a.hp),"Combat HP mirror mismatch");req(nn(a.combat.temp_hp)&&["conscious","dying","stable","dead"].includes(a.combat.life)&&Array.isArray(a.combat.conditions),"Combat state missing");if(a.hp)req(a.hp.current>0?a.combat.life==="conscious":a.combat.life!=="conscious","HP/life contradiction")}
    if(a.hp&&a.hp.current===0)req(a.combat&&["dying","stable","dead"].includes(a.combat.life),"Zero HP needs explicit resolved life state");
  }
  function validateState(s){
    req(obj(s)&&obj(s.actors)&&obj(s.scene)&&obj(s.positions)&&obj(s.supplies)&&obj(s.rest)&&obj(s.item_state)&&obj(s.travel)&&obj(s.context)&&obj(s.domain_facts)&&obj(s.schemes),"Incomplete live state");
    stamp(s.clock);
    for(const [k,a] of Object.entries(s.actors)){req(id(k),"Invalid actor ID");validateActor(a,k)}
    for(const k of profile.required_actor_ids)req(own(s.actors,k),"Missing tracked companion record "+k);
    req(txt(s.scene.id)&&txt(s.scene.location)&&txt(s.scene.phase)&&txt(s.scene.description)&&txt(s.scene.pending)&&Array.isArray(s.scene.present)&&new Set(s.scene.present).size===s.scene.present.length&&s.scene.present.every(k=>own(s.actors,k)),"Incomplete actual scene");
    for(const [k,p] of Object.entries(s.positions))req(own(s.actors,k)&&obj(p)&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.y)&&(!own(p,"z")||Number.isSafeInteger(p.z)),"Invalid position "+k);
    for(const [k,v] of Object.entries(s.supplies))req(id(k)&&nn(v),"Invalid supply balance");
    for(const [k,r] of Object.entries(s.rest))req(own(s.actors,k)&&obj(r)&&nn(r.progress)&&r.progress<rules.parameters.rest.progress_limit&&nn(r.last_full_day)&&r.last_full_day<=s.clock.day,"Invalid rest counter");
    for(const [k,r] of Object.entries(s.item_state))req(key(k)&&obj(r)&&txt(r.custody)&&txt(r.source)&&(!own(r,"current")||nn(r.current)&&nn(r.max)&&r.current<=r.max),"Invalid item/charge state");
    for(const [k,r] of Object.entries(s.schemes))req(id(k)&&r.scheme_id===k&&txt(r.actor_id)&&ownerPath(r.owner_path)&&txt(r.last_review)&&txt(r.wake_on)&&(["closed","signal"].includes(r.next_check)||Number.isSafeInteger(A.moment(r.next_check))),"Invalid scheme cursor");
    if(s.combat!==null){
      const c=s.combat;req(obj(c)&&Array.isArray(c.order)&&c.order.length&&new Set(c.order.map(x=>x.id)).size===c.order.length&&c.order.every(x=>own(s.actors,x.id)&&Number.isSafeInteger(x.total))&&nn(c.index)&&c.index<c.order.length&&nn(c.round)&&c.round>0&&obj(c.budgets),"Invalid combat initiative");
      for(let i=1;i<c.order.length;i++)req(c.order[i-1].total>=c.order[i].total,"Initiative order mismatch");
      for(const [k,b] of Object.entries(c.budgets)){req(own(s.actors,k)&&obj(b),"Unknown combat budget");for(const x of ["action","bonus","reaction","movement"])req(nn(b[x]),"Invalid action budget")}
    }
    for(const [k,f] of Object.entries(s.domain_facts)){req(key(k)&&obj(f)&&ownerPath(f.owner_path)&&txt(f.record_id)&&id(f.event_id)&&["dm","mixed","player_known"].includes(f.visibility)&&txt(f.basis)&&own(f,"value"),"Invalid domain fact");if(f.visibility==="player_known")req(txt(f.disclosure),"Player-known fact needs actual disclosure");validateFact(f)}
    exactJson(s);return s;
  }
  function validateHead(h){
    req(obj(h)&&h.schema_version===2&&["active","fixture"].includes(h.mode)&&h.campaign_id===profile.campaign_id&&nn(h.revision)&&id(h.checkpoint)&&id(h.last_event_id)&&hex(h.baseline_commit)&&txt(h.baseline_checkpoint),"Invalid production head");
    validateState(h.state);checkTime(h.checkpoint,h.state.clock);
    req(obj(h.scheme_pins)&&schemePaths.every(p=>hex(h.scheme_pins[p])),"Missing scheme owner pins");
    req(obj(h.baseline_sources)&&Object.values(h.baseline_sources).every(hex),"Missing pinned historical source locators");
    req(obj(h.recovery)&&nn(h.recovery.count)&&/^[a-f0-9]{64}$/.test(h.recovery.sha256),"Missing recovery fingerprint");
    req(Array.isArray(h.turns)&&Array.isArray(h.new_event_ids)&&Array.isArray(h.new_rng_batch_ids)&&new Set(h.new_event_ids).size===h.new_event_ids.length&&new Set(h.new_rng_batch_ids).size===h.new_rng_batch_ids.length,"Invalid live event indexes");
    let cp=h.baseline_checkpoint;const requests=new Set();
    for(const r of h.turns){req(obj(r)&&id(r.request_id)&&!requests.has(r.request_id)&&r.source_checkpoint===cp&&id(r.destination_checkpoint)&&r.destination_checkpoint!==cp&&hex(r.blob)&&/^[a-f0-9]{64}$/.test(r.digest)&&chunkPath(r)===r.path,"Broken live turn chain");cp=r.destination_checkpoint;requests.add(r.request_id)}
    req(cp===h.checkpoint&&h.turns.length===h.revision,"Head revision/turn chain mismatch");
    req(eq(h.new_event_ids,h.turns.flatMap(t=>t.event_ids)),"Event index differs from exact turn receipts");
    if(h.revision)req(h.turns.at(-1).last_event_id===h.last_event_id,"Last event mismatch");
    if(h.world_news!==undefined){req(N,"World-news validator missing");N.validate(h.world_news)}
    exactJson(h);return h;
  }
  function validateHistory(history,h){
    req(history.schema_version===1&&history.checkpoint===h.baseline_checkpoint&&hex(history.source_commit)&&history.source_commit===h.baseline_commit&&Array.isArray(history.events)&&Array.isArray(history.requests)&&Array.isArray(history.rng_batches),"Wrong historical guard");
    req(history.recovery.count+h.revision===h.recovery.count&&Array.isArray(history.accepted_interval_paths),"Recovery count/guard mismatch");
    req([history.events,history.requests,history.rng_batches].every(a=>new Set(a).size===a.length),"Duplicate historical guard IDs");
    return history;
  }
  function checkOriginal(entry,head,history,base,tree){
    req(obj(entry)&&entry.schema_version===1&&entry.mode==="accepted_play"&&entry.base_commit===base,"Original mode/base mismatch");
    if(head.mode==="active")req(entry.runtime_v2?.fixture!==true,"Synthetic fixture prohibited in production");
    const path=chunkPath(entry);req(!own(tree,path),"Original path exists; retry exact bytes only");
    req(entry.source_checkpoint===head.checkpoint&&id(entry.destination_checkpoint)&&entry.destination_checkpoint!==head.checkpoint&&txt(entry.source_evidence)&&txt(entry.pending_action),"Original exact checkpoint/evidence missing");
    req(!history.requests.includes(entry.request_id)&&!head.turns.some(x=>x.request_id===entry.request_id),"Duplicate recovery ID");
    req(Array.isArray(entry.depends_on)&&entry.depends_on.every(id)&&new Set(entry.depends_on).size===entry.depends_on.length,"Invalid dependencies");
    const predecessor=head.turns.at(-1)?.request_id||head.baseline_request_id;req(entry.depends_on.includes(predecessor),"Missing causal predecessor");
    const knownRequests=new Set([...history.requests,...head.turns.map(x=>x.request_id)]);req(entry.depends_on.every(x=>knownRequests.has(x)),"Unknown recovery dependency");
    req(Array.isArray(entry.events)&&entry.events.length,"Accepted event list required");
    const seen=new Set([...history.events,...head.new_event_ids]),events=new Map();
    for(const ev of entry.events){req(obj(ev)&&id(ev.event_id)&&!seen.has(ev.event_id)&&ev.accepted===true&&txt(ev.before)&&txt(ev.after)&&txt(ev.evidence)&&Array.isArray(ev.owner_paths)&&ev.owner_paths.length&&new Set(ev.owner_paths).size===ev.owner_paths.length&&ev.owner_paths.every(ownerPath),"Invalid/duplicate original event");seen.add(ev.event_id);events.set(ev.event_id,ev)}
    const rd=entry.rng_evidence,rolls=new Set(),batches=[],known=new Set([...history.rng_batches,...head.new_rng_batch_ids]);
    req(obj(rd)&&["rolled","no_rolls"].includes(rd.status),"RNG declaration required");
    if(rd.status==="no_rolls")req(txt(rd.reason)&&(!own(rd,"receipts")||Array.isArray(rd.receipts)&&!rd.receipts.length),"Invalid no-roll declaration");
    else{req(Array.isArray(rd.receipts)&&rd.receipts.length,"Missing executed receipt");for(const b of rd.receipts){req(b.schema_version===1&&b.generator==="python.secrets.randbelow"&&/^[a-f0-9]{32}$/.test(b.batch_id)&&!known.has(b.batch_id)&&Array.isArray(b.rolls)&&b.rolls.length,"Invalid/reused RNG batch");known.add(b.batch_id);batches.push(b.batch_id);const names=new Set();for(const r of b.rolls){req(txt(r.id)&&!names.has(r.id)&&Number.isSafeInteger(r.sides)&&r.sides>=2&&Array.isArray(r.faces)&&r.faces.length&&r.faces.every(f=>Number.isSafeInteger(f)&&f>=1&&f<=r.sides),"Invalid die evidence");names.add(r.id);rolls.add(b.batch_id+"/"+r.id)}}}
    req(obj(entry.quest_delivery)&&Array.isArray(entry.quest_delivery.scenes),"Missing quest delivery evidence");if(!entry.quest_delivery.scenes.length)req(txt(entry.quest_delivery.ordinary),"Quiet exchange needs reason");
    exactJson(entry);
    return {path,events,batches,rolls};
  }
  function authorization(op,entry){
    const a=op.authorization;req(obj(a)&&["player","standing_delegation","dm_independent","rules_consequence","explicit_correction"].includes(a.kind)&&txt(a.evidence),"Missing authority basis");
    if(op.player_choice)req(["player","standing_delegation","explicit_correction"].includes(a.kind),"Unchosen V action/spend");
    const d=entry.runtime_v2.player_decision;req(obj(d)&&["explicit","standing","none","correction"].includes(d.kind)&&txt(d.evidence),"Missing exact player decision/delegation");
    if(a.kind==="player"||a.kind==="explicit_correction")req(["explicit","correction"].includes(d.kind),"No player decision for this operation");
    if(a.kind==="standing_delegation")req(["explicit","standing"].includes(d.kind)&&txt(a.scope),"Standing authority must be scoped");
  }
  const roots=new Set(["actors","positions","scene","supplies","rest","travel","item_state","context","combat","domain_facts"]);
  const roles=new Set(["character_inventory","custody","npc_knowledge","relationship","quest","communication","estate","market","world","adjudicated"]);
  function validateFact(f){
    req(roles.has(f.kind),"Unclassified domain change");
    req(own(f,"before")&&own(f,"value"),"Domain change needs exact prior and result");
    if(f.kind==="character_inventory"){req(obj(f.value)&&txt(f.value.item)&&txt(f.value.holder)&&nn(f.value.quantity)&&txt(f.value.title),"Inventory quantity/custody/title required")}
    if(f.kind==="npc_knowledge")req(obj(f.value)&&txt(f.value.holder)&&txt(f.value.statement)&&txt(f.value.learning_basis),"Individual knowledge needs actual learning basis");
    if(f.kind==="communication")req(obj(f.value)&&txt(f.value.sender)&&txt(f.value.recipient)&&["dispatched","in_transit","delivered","failed","cancelled"].includes(f.value.status)&&txt(f.value.actual_basis),"Communication state requires actual delivery basis");
    if(f.kind==="quest")req(obj(f.value)&&txt(f.value.arc)&&["introduced","accepted","progress","declined","deferred","resumed","closed","adjudicated"].includes(f.value.status),"Quest disposition required");
    if(f.kind==="estate"||f.kind==="market")req(obj(f.value)&&txt(f.value.record_type)&&txt(f.value.leg_id)&&txt(f.value.actual_basis),"Exact economic leg required, not a speculative balance");
  }
  function pathParent(state,path){
    req(Array.isArray(path)&&path.length>=1&&path.length<=8&&roots.has(path[0])&&path.every(key),"Unsupported state path");
    req(path.length>1||path[0]==="combat"||path[0]==="scene","Cannot replace entire state category");
    let p=state;for(const k of path.slice(0,-1)){req(own(p,k)&&obj(p[k]),"Missing or nonobject parent");p=p[k]}return [p,path.at(-1)];
  }
  function applyOperation(state,op,entry,events,tree){
    req(obj(op)&&id(op.event_id)&&events.has(op.event_id)&&txt(op.basis)&&txt(op.rule_source)&&["set","add","remove"].includes(op.op),"Unscoped operation");
    const event=events.get(op.event_id);req(ownerPath(op.owner_path)&&event.owner_paths.includes(op.owner_path),"State change missing owning event path");
    if(own(tree,op.owner_path))req(hex(op.source_pin)&&tree[op.owner_path]===op.source_pin,"Missing or stale owner pin for operation");else req(op.source_pin===null,"New owner path must explicitly be absent");
    authorization(op,entry);
    const [p,k]=pathParent(state,op.path),exists=own(p,k);
    if(op.path[0]==="actors"&&op.path[1]===profile.player_id||op.path[0]==="positions"&&op.path[1]===profile.player_id){
      const last=op.path.at(-1),resource=op.path[0]==="actors"&&op.path.includes("resources"),spend=resource&&typeof op.before==="number"&&typeof op.after==="number"&&op.after<op.before;
      if(spend||last==="purse_cp"&&typeof op.after==="number"&&op.after<op.before||op.path[0]==="positions"&&op.authorization.kind!=="rules_consequence"||resource&&op.path.length<5)req(["player","standing_delegation","explicit_correction"].includes(op.authorization.kind),"Player expenditure/movement needs actual authority");
      req(!(op.path[0]==="actors"&&op.path.length===2),"Do not replace/delete player actor record");
    }
    if(op.path[0]==="actors"&&op.path.length===2&&exists&&op.op==="set")throw Error("Update existing actor fields, not whole actor");
    if(op.path[0]==="actors"&&op.path.length>2){
      const field=op.path[2];
      req(!["controller","name"].includes(field)||op.authorization.kind==="explicit_correction","Actor identity is not a gameplay counter");
      if(field==="resources"&&op.path.length===3)throw Error("Update individual resource pools");
      if(field==="hp"&&op.path.length===3&&op.op==="set"&&op.before!==null&&op.after!==null)throw Error("Update numeric HP fields individually");
    }
    if(op.op==="add"){req(!exists&&op.before===null&&own(op,"after"),"Addition before mismatch");p[k]=clone(op.after)}
    else{req(exists&&own(op,"before")&&eq(p[k],op.before),"Before mismatch at "+op.path.join("/"));
      if(op.op==="remove"){req(op.after===null,"Removal must specify null");delete p[k]}
      else{req(own(op,"after"),"Missing after value");if(typeof op.before==="number"&&typeof op.after==="number")req(Number.isSafeInteger(op.delta)&&op.before+op.delta===op.after,"Numeric delta mismatch");p[k]=clone(op.after)}
    }
    if(op.path[0]==="domain_facts"){req(op.path.length===2&&op.op!=="remove"&&p[k].event_id===op.event_id&&p[k].owner_path===op.owner_path,"Domain fact must preserve accepted provenance");validateFact(p[k]);if(op.op==="set")req(eq(p[k].before,op.before.value),"Domain fact before differs from prior accepted value");if(p[k].kind==="quest"&&["accepted","declined","deferred","resumed"].includes(p[k].value.status))req(["player","standing_delegation","explicit_correction"].includes(op.authorization.kind),"Quest choice needs actual player authority")}
  }
  function schemeSnapshot(head,tree,context={}){
    const changed=schemePaths.some(p=>head.scheme_pins[p]!==tree[p]);
    if(!changed)return {schemes:clone(head.state.schemes),pins:clone(head.scheme_pins)};
    req(obj(context.scheme_tables)&&schemePaths.every(p=>context.scheme_tables[p]?.sha===tree[p]&&txt(context.scheme_tables[p].content)),"Scheme tables changed; reload both exact owners before review");
    const rows=A.parseSchemes(Object.fromEntries(schemePaths.map(p=>[p,context.scheme_tables[p].content])));
    const grouped=new Map();
    for(const t of head.turns)for(const [i,c] of (t.npc_review?.checks||[]).entries()){if(!grouped.has(c.scheme))grouped.set(c.scheme,[]);grouped.get(c.scheme).push({id:t.request_id+"/"+(i+1),check:c})}
    for(const [k,chain] of grouped){
      req(own(rows,k),"Reviewed scheme missing from owner table");
      const r=rows[k],i=chain.findIndex(x=>x.id===r.last_review),start=i<0?0:i+1;
      for(const x of chain.slice(start)){const c=x.check;req(r.last_review===c.previous&&r.next_check!=="closed","Forked or stale owner scheme review "+k);r.last_review=x.id;r.next_check=c.next_check;if(c.wake_on)r.wake_on=c.wake_on.join(" ");if(["acted","ended"].includes(c.outcome))r.last_verified_milestone=c.basis}
    }
    for(const k of Object.keys(head.state.schemes))req(own(rows,k),"Existing scheme removed; explicit reconciliation required");
    return {schemes:rows,pins:Object.fromEntries(schemePaths.map(p=>[p,tree[p]]))};
  }
  function evidenceFile(path,tree,context){const f=context.evidence_files?.[path];req(f&&f.sha===tree[path]&&txt(f.content),"Missing exact reused/earlier source "+path);return f.content}
  function checkpointMinute(cp){const m=/^D(\d+)-([01]\d|2[0-3])([0-5]\d)-/.exec(cp);req(m,"Earlier source has no verified clock");return Number(m[1])*1440+Number(m[2])*60+Number(m[3])}
  function reviewWorld(state,entry,events,tree,context,history,head){
    const from=state.clock,to=entry.runtime_v2.clock,review=entry.npc_review,changed=stamp(to)>stamp(from);
    req(stamp(to)>=stamp(from),"Cannot reverse fictional time without separate owner correction");
    if(!changed&&!review)return;
    req(review&&review.through===W.stamp(to)&&Array.isArray(review.signals)&&review.signals.every(txt)&&Array.isArray(review.checks),"Elapsed clock/changed signal needs original global review");
    const initial=new Set(A.due(state.schemes,review.through,review.signals).map(x=>x.id)),seen=new Set();
    let last=-1;
    for(const [i,c] of review.checks.entries()){
      const row=state.schemes[c.scheme],at=A.moment(c.at);
      req(own(state.schemes,c.scheme)&&row.next_check!=="closed"&&row.last_review===c.previous&&txt(c.basis),"Unknown, closed or forked scheme");
      req(at>=last&&at<=stamp(to),"World review out of actual causal order");
      if(at<stamp(from)){
        req(typeof c.earlier_source==="string"&&c.earlier_source.startsWith(profile.recovery_root+"/")&&/^D\d+\/PLAY-REC-[A-Z0-9-]+\.json$/.test(c.earlier_source.slice(profile.recovery_root.length+1)),"Earlier check requires original interval");
        const source=JSON.parse(evidenceFile(c.earlier_source,tree,context));
        req(source.mode==="accepted_play"&&history.accepted_interval_paths.includes(c.earlier_source)||source.mode==="accepted_play"&&head.turns.some(t=>t.path===c.earlier_source),"Earlier source is not verified accepted interval");
        req(checkpointMinute(source.source_checkpoint)<=at&&at<=checkpointMinute(source.destination_checkpoint),"Earlier check outside original elapsed interval");
        req(c.outcome!=="choice","Cannot invent missed reachable V decision");
      }
      req(["acted","ended","reused","blocked","choice"].includes(c.outcome),"Unknown scheme outcome");
      if(c.outcome==="choice")req(at===stamp(to),"Passed reachable choice");
      if(c.outcome==="ended")req(c.next_check==="closed","Ended scheme must close");
      if(c.next_check==="closed")req(["ended","reused"].includes(c.outcome),"Invalid closure");
      if(!["closed","signal"].includes(c.next_check))req(A.moment(c.next_check)>at,"Next check must follow actual attempt");
      if(["acted","ended"].includes(c.outcome))req(events.has(c.event_id),"Scheme outcome needs original accepted event");
      if(c.outcome==="reused"){
        const parts=String(c.source||"").split("#");req(parts.length===2&&txt(parts[1])&&(ownerPath(parts[0])||parts[0].startsWith(profile.recovery_root+"/")),"Invalid reuse source");
        const raw=evidenceFile(parts[0],tree,context);let found=false;
        if(parts[0].endsWith(".csv"))found=A.csv(raw).some(r=>["event_id","record_id","operation_id","request_id","effect_id","Event ID"].some(k=>r[k]===parts[1]));
        else if(parts[0].endsWith(".json")){const d=JSON.parse(raw);found=Array.isArray(d.events)&&d.events.some(e=>e.event_id===parts[1]&&e.accepted===true)}
        else {const escaped=parts[1].replace(/[.*+?^${}()|[\]\\]/g,"\\$&");found=new RegExp("(^|[^A-Za-z0-9_-])"+escaped+"($|[^A-Za-z0-9_-])").test(raw)}
        req(found,"Reused outcome is absent from exact source");
      }
      req(A.isDue(row,c.at,review.signals),"Scheme not eligible at actual review");
      if(c.wake_on!==undefined){req(Array.isArray(c.wake_on)&&c.wake_on.length&&c.wake_on.every(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)),"Invalid replacement wake signal");row.wake_on=c.wake_on.join(" ")}
      row.last_review=entry.request_id+"/"+(i+1);row.next_check=c.next_check;
      if(["acted","ended"].includes(c.outcome))row.last_verified_milestone=c.basis;
      last=at;seen.add(c.scheme);
    }
    req([...initial].every(x=>seen.has(x))&&A.due(state.schemes,review.through).length===0,"Outstanding due independent scheme");
  }
  function prepare(head,history,entry,base,tree,context={}){
    validateHead(head);validateHistory(history,head);
    req(hex(base)&&eq(fingerprint(tree),head.recovery),"Unindexed recovery exists or original changed; reconcile before play");
    const evidence=checkOriginal(entry,head,history,base,tree),v=entry.runtime_v2;
    req(obj(v)&&v.schema_version===1&&v.expected_revision===head.revision&&v.predecessor===head.last_event_id&&obj(v.clock)&&Array.isArray(v.operations)&&Array.isArray(v.dispositions)&&Array.isArray(v.roll_uses),"Missing runtime transaction or stale revision");
    if(context.effective_ruleset)req(eq(v.ruleset,context.effective_ruleset),"Effective rule version mismatch");
    if(v.action_plan!==undefined){req(Actions,"Executable action verifier unavailable");Actions.verify(head,entry,tree)}
    checkTime(entry.destination_checkpoint,v.clock);
    req(v.player_decision&&["explicit","standing","none","correction"].includes(v.player_decision.kind)&&txt(v.player_decision.evidence),"Missing player authority evidence");
    const uses=new Set();for(const r of v.roll_uses){req(obj(r)&&evidence.rolls.has(r.ref)&&!uses.has(r.ref)&&evidence.events.has(r.event_id)&&txt(r.calculation)&&txt(r.rule_source),"Raw roll must be accounted exactly once");uses.add(r.ref)}req(uses.size===evidence.rolls.size,"Unaccounted executed dice");
    const covered=new Set(v.operations.map(o=>o.event_id));for(const d of v.dispositions){req(evidence.events.has(d.event_id)&&txt(d.reason)&&!covered.has(d.event_id),"Invalid or duplicate narrative-only disposition");covered.add(d.event_id)}req(covered.size===evidence.events.size&&[...evidence.events.keys()].every(k=>covered.has(k)),"Missing accepted-event state disposition");
    req(Array.isArray(v.owner_dispositions),"Every affected legacy owner needs explicit projection treatment");
    const ownerKey=(eid,path)=>eid+"\u0000"+path,ownerCovered=new Set(v.operations.map(o=>ownerKey(o.event_id,o.owner_path)));
    for(const c of entry.npc_review?.checks||[]){if(c.event_id&&evidence.events.has(c.event_id)){const row=head.state.schemes[c.scheme];if(row)ownerCovered.add(ownerKey(c.event_id,row.owner_path))}}
    for(const d of v.owner_dispositions){const ev=evidence.events.get(d.event_id);req(ev&&ev.owner_paths.includes(d.owner_path)&&txt(d.reason)&&["narrative","reference_only","projection_from_head"].includes(d.kind),"Invalid owner disposition");const k=ownerKey(d.event_id,d.owner_path);req(!ownerCovered.has(k),"Duplicate owner disposition");ownerCovered.add(k)}
    for(const e of evidence.events.values())for(const path of e.owner_paths)req(ownerCovered.has(ownerKey(e.event_id,path)),"Missing explicit state/projection effect for "+path);
    const next=clone(head);
    if(stamp(v.clock)!==stamp(head.state.clock)||entry.npc_review){const source=schemeSnapshot(head,tree,context);next.state.schemes=source.schemes;next.scheme_pins=source.pins}
    reviewWorld(next.state,entry,evidence.events,tree,context,history,head);
    for(const op of v.operations)applyOperation(next.state,op,entry,evidence.events,tree);
    req(N,"Production news gate unavailable");const news=N.apply(head,entry,evidence.events,history,tree,context,profile);if(news!==undefined)next.world_news=news;
    if(v.sync_reason!==undefined)req(["combat_end","significant_exploration","qualifying_rest","major_transaction","quest_milestone","npc_milestone","substantive_exchanges","explicit_sync","pause","chat_handoff"].includes(v.sync_reason),"Unknown genuine sync reason");
    next.state.clock=clone(v.clock);req(next.state.scene.pending===entry.pending_action,"Current packet must preserve exact pending action");
    if(head.state.scene.id!==next.state.scene.id)req(v.operations.some(o=>o.path.length===1&&o.path[0]==="scene"),"New scene requires complete source-grounded scene packet");
    next.revision++;next.checkpoint=entry.destination_checkpoint;next.last_event_id=entry.events.at(-1).event_id;next.new_event_ids.push(...evidence.events.keys());next.new_rng_batch_ids.push(...evidence.batches);
    validateState(next.state);
    const raw=json(entry);return {next,entry,path:evidence.path,raw,digest:hash(entry)};
  }
  function finish(prepared,blob,tree){
    req(hex(blob)&&!own(tree,prepared.path),"Missing/overlapping original blob");
    const h=clone(prepared.next),e=prepared.entry;
    h.turns.push({request_id:e.request_id,path:prepared.path,blob,digest:prepared.digest,source_checkpoint:e.source_checkpoint,destination_checkpoint:e.destination_checkpoint,last_event_id:h.last_event_id,event_ids:e.events.map(x=>x.event_id),npc_review:e.npc_review||null,owner_paths:[...new Set(e.events.flatMap(x=>x.owner_paths))].sort()});
    if(e.runtime_v2.sync_reason)h.turns.at(-1).sync_reason=e.runtime_v2.sync_reason;
    if(e.runtime_v2.ruleset?.effective_sha256)h.turns.at(-1).effective_rules_sha256=e.runtime_v2.ruleset.effective_sha256;
    h.recovery=fingerprint({...tree,[prepared.path]:blob});validateHead(h);
    return {head:h,tree_elements:[{path:prepared.path,mode:"100644",type:"blob",sha:blob},{path:headPath,mode:"100644",type:"blob",content:json(h)}]};
  }
  function pending(head,ownerCheckpoint){
    validateHead(head);if(ownerCheckpoint===head.baseline_checkpoint)return clone(head.turns);
    const i=head.turns.findIndex(x=>x.destination_checkpoint===ownerCheckpoint);req(i>=0,"Owner checkpoint outside exact accepted chain");return clone(head.turns.slice(i+1));
  }
  function boundary(head,ownerCheckpoint,request_id,reason){
    const rows=pending(head,ownerCheckpoint);
    req(rows.length&&/^PLAY-[A-Z0-9-]+$/.test(request_id)&&["combat_end","significant_exploration","qualifying_rest","major_transaction","quest_milestone","npc_milestone","substantive_exchanges","explicit_sync","pause","chat_handoff"].includes(reason),"No real sync boundary");
    return {schema_version:2,ready:true,request_id,reason,source_checkpoint:rows[0].source_checkpoint,destination_checkpoint:rows.at(-1).destination_checkpoint,last_recovery_id:rows.at(-1).request_id,records:rows.map(r=>({path:r.path,digest:r.digest}))};
  }
  function pendingFacts(head,ownerCheckpoint){const ids=new Set(pending(head,ownerCheckpoint).flatMap(t=>t.event_ids));return Object.values(head.state.domain_facts).filter(f=>ids.has(f.event_id)).map(clone)}
  function route(head,tree,ownerCheckpoint){
    validateHead(head);req(eq(fingerprint(tree),head.recovery),"Unindexed or altered recovery; do not resume from stale head");
    return {checkpoint:head.checkpoint,revision:head.revision,state:clone(head.state),owner_checkpoint:ownerCheckpoint,pending_count:pending(head,ownerCheckpoint).length,pending_facts:pendingFacts(head,ownerCheckpoint),latest_original:head.turns.at(-1)?.path||head.baseline_original,world_news:head.world_news||{schema_version:1,pending:[],delivered:[]}};
  }
  return {profile,rules,root,headPath,historyPath,activationPath,chunkPath,fingerprint,validateHead,validateState,validateHistory,prepare,finish,pending,pendingFacts,boundary,route,schemeSnapshot,hash,json};
})(R,S,A,W,profile,N,rules,Y), L=(function createLiveWriter(P,R,A,W,I,C,H,X,K,ruleFiles,V,U){
  "use strict";
  const req=(x,m)=>{if(!x)throw Error(m)},eq=R.equal,hex=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
  const fixtureBranch=b=>/^runtime-v2\/production-fixture-[a-z0-9-]+$/.test(b);
  async function base(transport,branch,includeHistory=true){
    const ref=await transport.readRef(branch),tree=await transport.readTree(ref);
    req(hex(ref)&&tree&&hex(tree.sha)&&tree.files,"Exact branch tree required");
    async function read(path){const f=await transport.readFile(path,ref);req(f&&f.sha===tree.files[path]&&typeof f.content==="string","Pinned file mismatch "+path);return f}
    const [actFile,headFile,historyFile]=await Promise.all([read(P.activationPath),read(P.headPath),includeHistory?read(P.historyPath):Promise.resolve(null)]);
    const activation=JSON.parse(actFile.content),rawHead=JSON.parse(headFile.content),h=rawHead.history_storage?await H.hydrate(rawHead,read,tree.files,P.profile,transport.hashBlob):rawHead;
    req(branch==="main"&&activation.mode==="active"&&activation.new_event_writes_on_main===true&&h.mode==="active"||fixtureBranch(branch)&&h.mode==="fixture"&&activation.mode==="fixture","Writer not activated for this branch");
    req(activation.entrypoint===P.headPath&&activation.baseline_checkpoint===h.baseline_checkpoint,"Activation/head identity mismatch");
    req(activation.history_blob===tree.files[P.historyPath],"Historical guard changed");
    if(activation.profile_path){
      req(activation.profile_blob===tree.files[activation.profile_path],"Campaign profile pin changed");
      req(eq(JSON.parse((await read(activation.profile_path)).content),P.profile),"Campaign profile differs from trusted connector");
    }
    req(K&&ruleFiles,"Selected rule loader is missing");
    K.verifyActivation(P.profile,P.rules,ruleFiles,activation,tree.files,transport.hashBlob);
    const ruleReceipt=K.effectiveReceipt(P.profile,P.rules,ruleFiles,activation,tree.files,transport.hashBlob,P.hash);
    const history=historyFile?JSON.parse(historyFile.content):null;
    P.validateHead(h);if(history)P.validateHistory(history,h);req(eq(P.fingerprint(tree.files),h.recovery),"Recovery not indexed by atomic current state");
    if(activation.recovery_partition_index===true)H.verifyPartitions(tree.files,P.profile,transport.hashBlob,P.json,h.recovery);
    return {ref,tree,read,activation,head:h,rawHead,history,ruleReceipt};
  }
  async function open(transport,branch,requested=[]){
    const b=await base(transport,branch,false),[ownerFile,experienceFile]=await Promise.all([b.read(P.profile.owner_checkpoint),P.profile.experience_path?b.read(P.profile.experience_path):Promise.resolve(null)]),owner=ownerFile.content;
    const experience=experienceFile?(req(U,"Experience validator unavailable"),U.validateExperience(JSON.parse(experienceFile.content),P.profile.campaign_id)):null;
    const m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(owner);req(m,"Missing owner checkpoint");
    const pinPaths=[...new Set([...Object.keys(b.head.baseline_sources),...P.profile.context_paths,...P.rules.source_paths,...P.profile.effective_rule_sources,...requested])];
    const currentPins=Object.fromEntries(pinPaths.map(p=>[p,b.tree.files[p]||null]));
    return {...P.route(b.head,b.tree.files,m[1]),ref:b.ref,head_blob:b.tree.files[P.headPath],source_commit:b.head.baseline_commit,last_event_id:b.head.last_event_id,last_request_id:b.head.turns.at(-1)?.request_id||b.head.baseline_request_id,scheme_pins:b.head.scheme_pins,source_pins:currentPins,ruleset:b.ruleReceipt,experience:experience?{preferences:experience.preferences,source_pin:experienceFile.sha}:null,changed_baseline_sources:Object.keys(b.head.baseline_sources).filter(p=>b.head.baseline_sources[p]!==b.tree.files[p])};
  }
  function hotState(state){const {schemes,...hot}=state;return hot}
  function hotPacket(packet){
    const {schemes,...state}=packet.state;
    return {...packet,state,scheme_count:Object.keys(schemes).length,world_review_required:"Elapsed fictional time or changed signals require reviewDue and the original review receipt"};
  }
  async function openHot(transport,branch,requested=[]){return hotPacket(await open(transport,branch,requested))}
  async function reviewDue(transport,branch,through,signals=[],expectedRevision,expectedCheckpoint){
    const b=await base(transport,branch,false),h=b.head;
    req(Number.isSafeInteger(expectedRevision)&&expectedRevision===h.revision&&expectedCheckpoint===h.checkpoint,"Stale scene: reopen hot packet before world review");
    req(Array.isArray(signals)&&signals.every(s=>typeof s==="string"&&/^[a-z0-9-]+$/.test(s)),"Invalid changed signals");
    req(A.moment(through)>=A.moment(W.stamp(h.state.clock)),"Cannot review a proposed earlier clock without exact recovery evidence");
    const context={scheme_tables:{}};
    if(P.profile.scheme_paths.some(p=>b.tree.files[p]!==h.scheme_pins[p]))for(const p of P.profile.scheme_paths)context.scheme_tables[p]=await b.read(p);
    const snapshot=P.schemeSnapshot(h,b.tree.files,context),index=A.buildDueIndex(snapshot.schemes);
    const due=A.selectDue(snapshot.schemes,index,through,signals);
    return {ref:b.ref,revision:h.revision,checkpoint:h.checkpoint,through,signals:[...new Set(signals)],scheme_pins:snapshot.pins,total_schemes:Object.keys(snapshot.schemes).length,next_timed_review:index.timed[0]?.at??null,due:due.map(d=>({...d,row:R.clone(snapshot.schemes[d.id])})),read_only:true};
  }
  function turnPins(head,entry,tree){
    const paths=[...new Set([...Object.keys(head.baseline_sources),...P.profile.context_paths,...P.rules.source_paths,...P.profile.effective_rule_sources,...entry.events.flatMap(e=>e.owner_paths||[])])];
    return Object.fromEntries(paths.map(p=>[p,tree[p]||null]));
  }
  async function commitTurn(transport,branch,entry){
    req(branch==="main"||fixtureBranch(branch),"Unapproved branch");
    const b=await base(transport,branch),h=b.head,path=P.chunkPath(entry);
    req((h.mode==="fixture")===(entry.runtime_v2?.fixture===true),"Fixture/production mismatch");
    if(Object.hasOwn(b.tree.files,path)){
      const old=await b.read(path),record=h.turns.find(t=>t.path===path);
      req(record&&record.blob===old.sha&&record.digest===P.hash(JSON.parse(old.content))&&eq(JSON.parse(old.content),entry),"Conflicting retry; preserve exact original");
      return {status:"idempotent",commit:b.ref,head:h,head_blob:b.tree.files[P.headPath],original_path:path,original_blob:old.sha,source_pins:turnPins(h,entry,b.tree.files),ruleset:b.ruleReceipt};
    }
    req(eq(entry.runtime_v2?.ruleset,b.ruleReceipt),"Accepted turn must cite the current exact ruleset selection");
    req(entry.base_commit===b.ref,"Base changed; preserve accepted rolls, recheck relevant pins and rebind before publishing");
    const context={scheme_tables:{},evidence_files:{}};
    if(entry.npc_review){
      const tables=P.profile.scheme_paths;
      if(tables.some(p=>b.tree.files[p]!==h.scheme_pins[p]))for(const p of tables)context.scheme_tables[p]=await b.read(p);
      for(const c of entry.npc_review.checks){
        if(c.earlier_source&&!context.evidence_files[c.earlier_source])context.evidence_files[c.earlier_source]=await b.read(c.earlier_source);
        if(c.outcome==="reused"){const p=c.source.split("#")[0];if(!context.evidence_files[p])context.evidence_files[p]=await b.read(p)}
      }
    }
    const reports=(entry.runtime_v2?.news_review||[]).filter(r=>r.outcome==="delivered").map(r=>r.report);
    if(reports.length){
      context.news_catalog=await b.read(P.profile.news_catalog);
      const paths=[...new Set(reports.map(n=>n?.source_path).filter(Boolean))].filter(p=>!context.evidence_files[p]);
      for(const p of paths)context.evidence_files[p]=await b.read(p);
    }
    context.effective_ruleset=b.ruleReceipt;
    const prepared=P.prepare(h,b.history,entry,b.ref,b.tree.files,context);
    const originalBlob=transport.hashBlob(prepared.raw);
    const plan=P.finish(prepared,originalBlob,b.tree.files);
    const storedHead=b.rawHead.history_storage?H.pack(plan.head,b.rawHead.history_storage):plan.head;
    const elements=plan.tree_elements.map(x=>x.path===path?{path,mode:"100644",type:"blob",content:prepared.raw}:x.path===P.headPath?{path:P.headPath,mode:"100644",type:"blob",content:P.json(storedHead)}:x);
    if(b.activation.recovery_partition_index===true){
      const prospective={...b.tree.files,[path]:originalBlob};
      const parts=H.partitionPlan(prospective,P.profile,transport.hashBlob,P.json);
      req(parts.manifest.original_count===plan.head.recovery.count&&parts.manifest.inventory_digest===plan.head.recovery.sha256,"Partition plan disagrees with accepted recovery");
      elements.push(...parts.elements);
    }
    const tree=await transport.createTree(b.tree.sha,elements);
    const commit=await transport.createCommit(b.ref,tree,(h.mode==="fixture"?"SYNTHETIC ONLY: ":"Accepted play: ")+entry.request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Ref rejected: inspect exact prior outcome before any retry");
    const [published,original,headFile]=await Promise.all([transport.readTree(commit),transport.readFile(path,commit),transport.readFile(P.headPath,commit)]);
    req(original.sha===originalBlob&&published.files[path]===originalBlob&&original.content===prepared.raw&&headFile.sha===published.files[P.headPath]&&eq(JSON.parse(headFile.content),storedHead),"Atomic transaction readback mismatch");
    if(storedHead.history_storage)req(eq(await H.hydrate(storedHead,p=>transport.readFile(p,commit),published.files,P.profile,transport.hashBlob),plan.head),"Compacted head readback differs");
    req(eq(P.fingerprint(published.files),plan.head.recovery),"Published recovery index mismatch");
    if(b.activation.recovery_partition_index===true)H.verifyPartitions(published.files,P.profile,transport.hashBlob,P.json,plan.head.recovery);
    // Later unrelated maintenance commits do not invalidate the already verified durable turn.
    return {status:"verified",commit,head:plan.head,head_blob:headFile.sha,original_path:path,original_blob:originalBlob,source_pins:turnPins(plan.head,entry,published.files),ruleset:b.ruleReceipt};
  }
  async function queueBoundary(transport,branch,request_id,reason){
    const b=await base(transport,branch,false),active=JSON.parse((await b.read(P.profile.active_recovery)).content);
    req(active.entries.length===0,"Earlier projection is in progress; retain current playable state");
    const raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const pending=P.pending(b.head,m[1]);if(!pending.length)return {status:"already_projected"};
    if(request_id===null){request_id="PLAY-V2-PROJ-"+P.hash([m[1],pending[0].request_id,pending.at(-1).request_id]).slice(0,24).toUpperCase();reason=I.pendingPlan(b.head,pending).eligible_reason||"chat_handoff"}
    const boundary=P.boundary(b.head,m[1],request_id,reason),path=(P.profile.boundary_root+"/")+request_id+".json";
    if(Object.hasOwn(b.tree.files,path)){const f=await b.read(path);req(eq(JSON.parse(f.content),boundary),"Conflicting immutable boundary");return {status:"durable",path,commit:b.ref}}
    // Reuse only an exact boundary-inventory index; rebuild from immutable originals on drift.
    let index=null;
    if(Object.hasOwn(b.tree.files,P.profile.boundary_index)){index=JSON.parse((await b.read(P.profile.boundary_index)).content)}
    if(!I.valid(index,b.tree.files,P.profile,transport.hashBlob)){
      const paths=Object.keys(I.pins(b.tree.files,P.profile)),files={};
      for(let i=0;i<paths.length;i+=8){const batch=paths.slice(i,i+8),rows=await Promise.all(batch.map(p=>b.read(p)));batch.forEach((p,j)=>files[p]=rows[j])}
      index=I.build(files,b.tree.files,P.profile);
    }
    const prior=I.overlap(index,boundary,pending);
    if(prior)return {status:"earlier_boundary_exists",path:prior.path};
    const content=P.json(boundary),indexContent=P.json(I.append(index,path,boundary,transport.hashBlob(content),content));
    const tree=await transport.createTree(b.tree.sha,[{path,mode:"100644",type:"blob",content},{path:P.profile.boundary_index,mode:"100644",type:"blob",content:indexContent}]),commit=await transport.createCommit(b.ref,tree,"Queue existing accepted projection "+request_id);
    req(await transport.updateRef(branch,b.ref,commit)===true,"Boundary ref rejected");
    const [f,idx]=await Promise.all([transport.readFile(path,commit),transport.readFile(P.profile.boundary_index,commit)]);req(f.content===content&&idx.content===indexContent,"Boundary/index readback mismatch");
    return {status:"durable",path,commit};
  }
  async function projectionStatus(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    return {ref:b.ref,revision:b.head.revision,checkpoint:b.head.checkpoint,owner_checkpoint:m[1],...I.pendingPlan(b.head,P.pending(b.head,m[1]))};
  }
  async function historyPage(transport,branch,after=0,limit=P.profile.history_page_size){
    const b=await base(transport,branch,false);return I.historyPage(b.head,after,limit,P.profile.history_page_size);
  }
  async function planHistorySegments(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const p=I.segmentPlan(b.head,m[1],P.profile.history_page_size);return {covered_revision:p.covered_revision,segment_count:p.segments.length,uncompacted_tail:p.uncompacted_tail,compatibility_head_retained:true};
  }
  async function sealHistorySegments(transport,branch){
    const b=await base(transport,branch,false),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const plan=I.sealPlan(b.head,m[1],b.tree.files,P.profile,transport.hashBlob,P.json);
    if(!plan.elements.length)return {status:"no_change",covered_revision:plan.covered_revision,segments:plan.manifest.segments.length};
    const tree=await transport.createTree(b.tree.sha,plan.elements),commit=await transport.createCommit(b.ref,tree,"Seal derived verified history segments");
    req(await transport.updateRef(branch,b.ref,commit)===true,"History segment ref rejected");
    const published=await transport.readTree(commit);
    req(plan.elements.every(e=>published.files[e.path]===transport.hashBlob(e.content))&&published.files[P.headPath]===b.tree.files[P.headPath],"History segment readback mismatch");
    return {status:"verified",commit,covered_revision:plan.covered_revision,segments:plan.manifest.segments.length};
  }
  async function compactHistory(transport,branch){
    const b=await base(transport,branch,true),raw=(await b.read(P.profile.owner_checkpoint)).content,m=/CURRENT EXACT PLAYED CHECKPOINT\s*[—–-]\s*([A-Za-z0-9-]+)/.exec(raw);req(m,"Missing owner cutoff");
    const active=JSON.parse((await b.read(P.profile.active_recovery)).content);
    req(active.entries.length===0&&m[1]===b.head.checkpoint,"Physical compaction requires fully verified owner coverage and no in-flight projection");
    if(branch==="main"&&b.activation.history_compaction_enabled!==true)return {status:"held_for_real_downstream_parity",covered_revision:b.head.revision};
    const p=await H.compactPlan(b.head,b.rawHead,m[1],b.tree.files,P.profile,b.read,transport.hashBlob,P.json);
    if(!p.elements.length)return {status:"no_change",covered_revision:p.covered_revision,compacted_revision:p.compacted_revision};
    const tree=await transport.createTree(b.tree.sha,p.elements),commit=await transport.createCommit(b.ref,tree,"Lossless verified covered history compaction");
    req(await transport.updateRef(branch,b.ref,commit)===true,"Compaction ref rejected");
    const published=await transport.readTree(commit);
    req(p.elements.every(e=>published.files[e.path]===transport.hashBlob(e.content)),"Compaction readback pin mismatch");
    const headFile=await transport.readFile(P.headPath,commit),recovered=await H.hydrate(JSON.parse(headFile.content),x=>transport.readFile(x,commit),published.files,P.profile,transport.hashBlob);
    req(eq(recovered,b.head)&&eq(P.fingerprint(published.files),b.head.recovery),"Compaction changed logical state or accepted originals");
    return {status:"verified",commit,covered_revision:p.covered_revision,compacted_revision:p.compacted_revision};
  }
  async function geography(b){
    const path=P.profile.geography_catalog;
    if(!path)return {resolver:null,pin:null};
    const source=await b.read(path);
    return {resolver:X.geography(source.content,b.tree.files),pin:{path,blob:source.sha}};
  }
  async function catalogue(transport,branch,kind,scope,expectedRevision,expectedCheckpoint){
    const b=await base(transport,branch,false),h=b.head;
    req(h.revision===expectedRevision&&h.checkpoint===expectedCheckpoint,"Stale development lookup");
    const info=X.describe(P.profile),path=info.catalogues[kind];req(typeof path==="string","Unknown catalogue");
    const [source,geo]=await Promise.all([b.read(path),geography(b)]),selection=X.select(kind,source.content,scope,geo.resolver),rows=selection.rows;
    req(rows.every(r=>Object.hasOwn(b.tree.files,r.source)),"Catalogue owner source missing");
    return {campaign_id:P.profile.campaign_id,revision:h.revision,checkpoint:h.checkpoint,source_pin:source.sha,geography_pin:geo.pin,geographic_matches:selection.matches,kind,candidates:rows,read_only:true,conditional_only:true,eligibility_evaluated:false,required_checks:X.eligibilityChecks};
  }
  async function newsChannels(transport,branch,expectedRevision,expectedCheckpoint,regions=[]){
    const b=await base(transport,branch,false),h=b.head;
    req(h.revision===expectedRevision&&h.checkpoint===expectedCheckpoint,"Stale news review scene");
    req(Array.isArray(regions)&&regions.every(s=>typeof s==="string"&&s.length),"Actual regional scope required");
    const [channels,catalog,geo]=await Promise.all([b.read(P.profile.news_channels),b.read(P.profile.news_catalog),geography(b)]);
    const major=new Set(A.csv(catalog.content).filter(a=>a.scale==="major").map(a=>a.id));
    const selection=X.regional(A.csv(channels.content).filter(r=>major.has(r.arc)),regions,geo.resolver);
    return {revision:h.revision,checkpoint:h.checkpoint,source_pin:channels.sha,geography_pin:geo.pin,geographic_matches:selection.matches,pending:h.world_news?.pending||[],candidates:selection.rows,read_only:true,not_actual_news:true,eligibility_evaluated:false,required_checks:X.eligibilityChecks};
  }
  async function playerView(transport,branch){
    const b=await base(transport,branch,false);req(V&&P.profile.discovery_path,"Player projection is unavailable for this profile");
    const discovery=await b.read(P.profile.discovery_path);req(b.activation.discovery_seed_blob===discovery.sha,"Unapproved atlas discovery seed change");
    const knowledge=JSON.parse(discovery.content);
    return V.project(b.head,P.profile,knowledge);
  }
  async function commitTurnHot(transport,branch,entry){
    const {head,...receipt}=await commitTurn(transport,branch,entry);
    return {...receipt,ref:receipt.commit,revision:head.revision,checkpoint:head.checkpoint,last_event_id:head.last_event_id,last_request_id:head.turns.at(-1)?.request_id||head.baseline_request_id,state:hotState(head.state),scheme_pins:head.scheme_pins,scheme_count:Object.keys(head.state.schemes).length,world_news:head.world_news||{schema_version:1,pending:[],delivered:[]}};
  }
  return {open,openHot,playerView,reviewDue,newsChannels,commitTurn,commitTurnHot,queueBoundary,projectionStatus,historyPage,planHistorySegments,sealHistorySegments,compactHistory,catalogue,composeTurn:C.compose};
})(P,R,A,W,I,C,H,X,K,ruleFiles,V,U), T=(function createGitTransport(tools,repo){
  "use strict";
  const api="https://api.github.com/repos/"+repo;
  const get=async url=>JSON.parse((await tools.mcp__GitHub__fetch({url})).result.content);
  function hashBlob(s){
    const bytes=[];for(const x of s){let n=x.codePointAt(0);if(n>=0xd800&&n<=0xdfff)n=0xfffd;if(n<128)bytes.push(n);else if(n<2048)bytes.push(192|n>>>6,128|n&63);else if(n<65536)bytes.push(224|n>>>12,128|n>>>6&63,128|n&63);else bytes.push(240|n>>>18,128|n>>>12&63,128|n>>>6&63,128|n&63)}
    const a=[...("blob "+bytes.length+"\0")].map(c=>c.charCodeAt(0)).concat(bytes),len=a.length*8;a.push(128);while(a.length%64!==56)a.push(0);for(const n of [Math.floor(len/4294967296),len>>>0])for(let i=3;i>=0;i--)a.push(n>>>8*i&255);
    let H=[0x67452301,0xefcdab89,0x98badcfe,0x10325476,0xc3d2e1f0];const rol=(x,n)=>x<<n|x>>>32-n;
    for(let o=0;o<a.length;o+=64){const w=new Uint32Array(80);for(let j=0;j<16;j++)w[j]=(a[o+j*4]<<24|a[o+j*4+1]<<16|a[o+j*4+2]<<8|a[o+j*4+3])>>>0;for(let j=16;j<80;j++)w[j]=rol(w[j-3]^w[j-8]^w[j-14]^w[j-16],1);let [A,B,C,D,E]=H;for(let j=0;j<80;j++){let f,k;if(j<20){f=(B&C)|(~B&D);k=0x5a827999}else if(j<40){f=B^C^D;k=0x6ed9eba1}else if(j<60){f=(B&C)|(B&D)|(C&D);k=0x8f1bbcdc}else{f=B^C^D;k=0xca62c1d6}const t=(rol(A,5)+f+E+k+w[j])>>>0;E=D;D=C;C=rol(B,30);B=A;A=t}H=H.map((h,i)=>(h+[A,B,C,D,E][i])>>>0)}
    return H.map(h=>h.toString(16).padStart(8,"0")).join("");
  }
  // Cache immutable objects only, never a moving branch ref. Failed requests are
  // evicted. A fresh process safely falls back to the full authoritative reads.
  const trees=new Map(),files=new Map();
  function memo(cache,key,limit,read){
    if(cache.has(key))return cache.get(key);
    const pending=Promise.resolve().then(read);cache.set(key,pending);
    pending.catch(()=>{if(cache.get(key)===pending)cache.delete(key)});
    while(cache.size>limit)cache.delete(cache.keys().next().value);
    return pending;
  }
  return {
    hashBlob,
    readRef:async b=>(await get(api+"/git/ref/heads/"+b)).object.sha,
    readTree:async commit=>{if(!/^[a-f0-9]{40}$/.test(commit))throw Error("Exact commit required");const x=await memo(trees,commit,4,async()=>{const c=await get(api+"/git/commits/"+commit),t=await get(api+"/git/trees/"+c.tree.sha+"?recursive=1");if(t.truncated)throw Error("Incomplete tree");return {sha:c.tree.sha,files:Object.fromEntries(t.tree.filter(x=>x.type==="blob").map(x=>[x.path,x.sha]))}});return {sha:x.sha,files:{...x.files}}},
    readFile:async (path,ref)=>{const load=async()=>(await tools.mcp__GitHub__fetch_file({repository_full_name:repo,path,ref})).result;if(!/^[a-f0-9]{40}$/.test(ref))return load();const f=await memo(files,ref+"\u0000"+path,48,load);return {...f}},
    createTree:async (base,els)=>(await tools.mcp__GitHub__create_tree({repository_full_name:repo,base_tree_sha:base,tree_elements:els})).result.sha,
    createCommit:async (parent,tree,message)=>(await tools.mcp__GitHub__create_commit({repository_full_name:repo,parent_sha:parent,tree_sha:tree,message})).result.sha,
    updateRef:async (b,base,sha)=>(await tools.mcp__GitHub__update_ref({repository_full_name:repo,branch_name:b,sha,expected_sha:base,force:false})).result.success
  }
})(tools,repo);
  return {open:(branch="main",requested=[])=>L.open(T,branch,requested),openHot:(branch="main",requested=[])=>L.openHot(T,branch,requested),playerView:(branch="main")=>L.playerView(T,branch),reviewDue:({through,signals=[],expectedRevision,expectedCheckpoint},branch="main")=>L.reviewDue(T,branch,through,signals,expectedRevision,expectedCheckpoint),newsChannels:({expectedRevision,expectedCheckpoint,regions=[]},branch="main")=>L.newsChannels(T,branch,expectedRevision,expectedCheckpoint,regions),catalogue:({kind,scope={},expectedRevision,expectedCheckpoint},branch="main")=>L.catalogue(T,branch,kind,scope,expectedRevision,expectedCheckpoint),interfaces:()=>({...X.describe(profile),ruleset:K.describe(rules)}),ruleset:()=>K.describe(rules),mechanics:M,information:F,planActions:Y.plan,composeActions:(packet,spec)=>Y.compose(C,packet,spec),composeTurn:C.compose,commitTurn:(entry,branch="main")=>L.commitTurn(T,branch,entry),commitTurnHot:(entry,branch="main")=>L.commitTurnHot(T,branch,entry),queueBoundary:(id,reason,branch="main")=>L.queueBoundary(T,branch,id,reason),queuePendingProjection:(branch="main")=>L.queueBoundary(T,branch,null,"chat_handoff"),projectionStatus:(branch="main")=>L.projectionStatus(T,branch),historyPage:({after=0,limit=profile.history_page_size}={},branch="main")=>L.historyPage(T,branch,after,limit),planHistorySegments:(branch="main")=>L.planHistorySegments(T,branch),sealHistorySegments:(branch="main")=>L.sealHistorySegments(T,branch),compactHistory:(branch="main")=>L.compactHistory(T,branch),fingerprint:P.fingerprint,validateHead:P.validateHead,prepare:P.prepare,hash:P.hash,hashBlob:T.hashBlob};
})(tools,repo,profile,ruleFiles);
})
