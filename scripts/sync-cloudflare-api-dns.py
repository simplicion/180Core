#!/usr/bin/env python3
"""
Idempotently points an API subdomain (default: api.180core.cloud) to the VPS IPv4
using a proxied Cloudflare A record, removing any stale CNAME or AAAA records.

Reads credentials strictly from environment variables:
  - VPS_HOST (target IPv4 address)
  - CLOUDFLARE_API_TOKEN OR (CLOUDFLARE_API_KEY + CLOUDFLARE_EMAIL)
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request


API_BASE = "https://api.cloudflare.com/client/v4"


def cf_headers():
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    api_key = os.environ.get("CLOUDFLARE_API_KEY", "").strip()
    email = os.environ.get("CLOUDFLARE_EMAIL", "").strip()

    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    elif api_key and email:
        headers["X-Auth-Email"] = email
        headers["X-Auth-Key"] = api_key
    else:
        raise RuntimeError("Missing Cloudflare credentials in environment.")
    return headers


def cf_request(method, path, payload=None):
    url = f"{API_BASE}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=cf_headers(), method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"success": False, "errors": [{"message": raw}]}


def main():
    vps_ip = os.environ.get("VPS_HOST", "").strip()
    domain = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get("API_DOMAIN", "api.180core.cloud")).strip()
    if not vps_ip:
        print("VPS_HOST is not set; skipping Cloudflare API DNS sync.")
        sys.exit(0)

    parts = domain.split(".")
    apex_zone = ".".join(parts[-2:]) if len(parts) >= 2 else domain

    _, z_body = cf_request("GET", f"/zones?name={urllib.parse.quote(apex_zone)}")
    zones = z_body.get("result") or []
    if not zones:
        raise RuntimeError(f"Cloudflare zone '{apex_zone}' not found.")
    zone_id = zones[0]["id"]

    _, r_body = cf_request("GET", f"/zones/{zone_id}/dns_records?name={urllib.parse.quote(domain)}")
    records = r_body.get("result") or []

    a_records = [r for r in records if r.get("type") == "A"]
    stale_records = [r for r in records if r.get("type") in ("CNAME", "AAAA")]

    for rec in stale_records:
        print(f"Removing stale {rec['type']} DNS record {rec['id']} ({rec.get('content')}) for {domain}...")
        status, res = cf_request("DELETE", f"/zones/{zone_id}/dns_records/{rec['id']}")
        if not res.get("success"):
            raise RuntimeError(f"Failed deleting {rec['type']} record {rec['id']}: HTTP {status} {res.get('errors')}")

    # Remove extra A records if more than one exists
    for extra in a_records[1:]:
        print(f"Removing duplicate A DNS record {extra['id']} ({extra.get('content')}) for {domain}...")
        cf_request("DELETE", f"/zones/{zone_id}/dns_records/{extra['id']}")

    payload = {"type": "A", "name": domain, "content": vps_ip, "ttl": 1, "proxied": True}
    if a_records:
        rec = a_records[0]
        if rec.get("content") == vps_ip and rec.get("proxied") is True:
            print(f"DNS A record for {domain} already points to {vps_ip} (proxied).")
            return
        print(f"Updating DNS A record for {domain}: {rec.get('content')} -> {vps_ip}...")
        status, res = cf_request("PUT", f"/zones/{zone_id}/dns_records/{rec['id']}", payload)
    else:
        print(f"Creating DNS A record for {domain} -> {vps_ip}...")
        status, res = cf_request("POST", f"/zones/{zone_id}/dns_records", payload)

    if not res.get("success"):
        raise RuntimeError(f"Cloudflare DNS sync failed for {domain}: HTTP {status} {res.get('errors')}")
    print(f"DNS A record synced for {domain} -> {vps_ip} (HTTP {status}, proxied=True).")


if __name__ == "__main__":
    main()
