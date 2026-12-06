#!/usr/bin/env python3
"""Generate only the private staging auth configuration for an explicit new D1 ID."""
import sys
import uuid
from pathlib import Path

FORBIDDEN_IDS = {
    "c980888d-62d1-4e9c-9bc2-fb2ba1901885",
    "e6a4b1f4-e31d-4ff9-bdd8-1816d24de3ca",
    "3693f2cc-0c18-49bd-8133-16cb07d651cf",
}
def config(database_id):
    value = str(uuid.UUID(database_id))
    if value in FORBIDDEN_IDS:
        raise ValueError("Refusing production or existing phone-test database ID")
    return f'''name = "sssrobotics-staging-auth"
main = "backend-worker.js"
compatibility_date = "2026-12-04"
compatibility_flags = ["nodejs_compat"]
workers_dev = false
preview_urls = false

[vars]
STAGING_ONLY = "true"

[[d1_databases]]
binding = "DB"
database_name = "sssrobotics-staging-members"
database_id = "{value}"
'''

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 prepare_backend.py NEW_STAGING_D1_ID")
    target = Path(__file__).resolve().parent / "wrangler.auth.toml"
    target.write_text(config(sys.argv[1]), encoding="utf-8")
    print(f"Created {target.name}; no Cloudflare resource changed.")
