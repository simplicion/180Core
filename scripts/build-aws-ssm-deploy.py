#!/usr/bin/env python3
"""Builds the AWS SSM AWS-RunShellScript parameter JSON for deploying 180core-backend on EC2.

Secrets stay in AWS SSM Parameter Store (/180core/prod/*) and are fetched directly
inside the EC2 instance using its IMDSv2 IAM instance profile—never passed in
SSM SendCommand parameters.
"""
import json
import os
import shlex
import sys


def main() -> None:
    out_path = sys.argv[1] if len(sys.argv) > 1 else "ssm-params.json"
    gh_actor = shlex.quote(os.environ.get("GH_ACTOR", ""))
    gh_token = shlex.quote(os.environ.get("GH_TOKEN", ""))
    aws_region = shlex.quote(os.environ.get("AWS_REGION", "ap-south-1"))

    script = f"""#!/usr/bin/env bash
set -euo pipefail
set +x

if [ -n {gh_token} ]; then
  printf '%s' {gh_token} | docker login ghcr.io -u {gh_actor} --password-stdin >/dev/null 2>&1 || true
fi

docker pull ghcr.io/simplicion/180core-core-backend:latest
docker network create 180core-net 2>/dev/null || true

AWS_REGION={aws_region} python3 - <<'PYFETCH'
import os
import boto3

ssm = boto3.client("ssm", region_name=os.environ.get("AWS_REGION", "ap-south-1"))

def fetch(name: str, dest: str) -> None:
    val = ssm.get_parameter(Name=name, WithDecryption=True)["Parameter"]["Value"]
    with open(dest, "w", encoding="utf-8") as f:
        f.write(val)
    os.chmod(dest, 0o600)

os.makedirs("/opt/180core/keys", exist_ok=True)
fetch("/180core/prod/env", "/opt/180core/.env")
fetch("/180core/prod/oauth_rsa_key", "/opt/180core/keys/oauth-rsa-key.json")
PYFETCH

docker run --rm --network 180core-net \\
  --env-file /opt/180core/.env \\
  --entrypoint sh \\
  ghcr.io/simplicion/180core-core-backend:latest \\
  -c 'cd /app && npx prisma db push --schema=packages/db-180core/prisma/schema.prisma --skip-generate'

docker rm -f 180core-backend 2>/dev/null || true
docker run -d --name 180core-backend --restart always \\
  --network 180core-net \\
  --memory=2048m --memory-swap=2560m \\
  -p 127.0.0.1:4003:4003 \\
  --env-file /opt/180core/.env \\
  -e NODE_OPTIONS="--max-old-space-size=1536" \\
  -e OAUTH_KEY_FILE_PATH=/app/packages/keys/oauth-rsa-key.json \\
  -v /opt/180core/keys:/app/packages/keys \\
  ghcr.io/simplicion/180core-core-backend:latest

for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:4003/health >/dev/null 2>&1; then
    echo "Backend healthy after ${{i}}s"
    curl -sf http://127.0.0.1:4003/health && echo ""
    exit 0
  fi
  sleep 1
done

docker logs --tail 40 180core-backend || true
exit 1
"""

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"commands": [script]}, f)


if __name__ == "__main__":
    main()
