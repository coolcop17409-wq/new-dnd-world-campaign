"""Trusted campaign identity routing. Legacy lane implementation is intentionally gated."""
import re

LANES = {"atlas", "estates", "quests", "shops", "maintenance"}

def route(registry, campaign_id, lane, read):
    if not isinstance(campaign_id, str) or not re.fullmatch(r"[a-z][a-z0-9-]{1,47}", campaign_id):
        raise ValueError("invalid campaign identity")
    if registry.get("schema_version") != 1 or lane not in LANES:
        raise ValueError("invalid registry or lane")
    entry = registry.get("instances", {}).get(campaign_id)
    if not entry or entry.get("production_enabled") is not True:
        raise ValueError("campaign is not activated for specialist execution")
    # Existing scripts still have legacy owner paths. Fail closed for an
    # unported instance; do not let the worker silently process Valenthia.
    if entry.get("worker_scope") != "legacy_valenthia" or campaign_id != "valenthia":
        raise ValueError("specialist consumers not verified for this instance")
    expected = f"campaigns/{campaign_id}/profile.json"
    if entry.get("profile_path") != expected:
        raise ValueError("cross-instance profile route")
    profile, pin = read(expected)
    if not profile or profile.get("campaign_id") != campaign_id or not isinstance(pin, str) or not re.fullmatch(r"[a-f0-9]{40}", pin):
        raise ValueError("profile identity or pin mismatch")
    if profile.get("activation_path") != entry.get("activation_path") or profile.get("experience_path") != entry.get("experience_path"):
        raise ValueError("instance route differs from profile")
    return {"campaign_id": campaign_id, "profile_path": expected, "profile_blob": pin, "worker_scope": entry["worker_scope"]}
