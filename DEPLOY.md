# Parallax on Sprites 2

**Operator runbook.** The [December 31 test](evidence/CHECKS.md) used the [private feed](GATEWAY.md#private-feed) on two temporary Sprites. The direct GitHub OAuth setup below has only been tested with simulated replies. Remote steps can incur charges or change access. Review the account, cost ceiling, uploads, connector and visibility before acting. No remote command is part of installation.

## 1. Local rehearsal

From the reviewed `parallax/` directory, use Node.js 22+ and a POSIX shell.

```sh
sh deploy/install.sh
node tools/replay.mjs
node tools/audit.mjs
node tools/smoke.mjs
```

For a visible local copy, `sh deploy/start.sh --watch` serves the file on loopback at port 8080. Set `PORT=0` for a free port. Stop with Ctrl+C. Only `--sprite` enables real discovery and listens on all interfaces. Run that mode only on the approved Sprite.

Choose **one** path in a dedicated, reviewed GitHub repository. Publish only the extracted source tree after separate approval. The watched path must be an ordinary file on the default branch. GitHub’s OAuth scopes may be broader than necessary, especially for private repositories. Use only a reviewed grant with effective read permissions appropriate for this data. Stop if the consent screen exceeds the approved scope.

| Trial | Initial contents of `data/observations.csv` | Second version | Proof sequence |
| --- | --- | --- | --- |
| Single file | Stock full file, identical to `data/recorded.csv` | Unchanged | `full → denied → full` |
| Demonstrate withdrawal | In a separate reviewed feed repository, place the **bytes** of `data/first-nine.csv` at the watched path | Replace with the exact full file after the denial | `first → denied → restored → restored` |

The second path requires explicit approval for both feed versions. Keep the source archive and the reviewed public source unchanged. The nine rows are the first three tiles of the same measurement. Never present them as a separate experiment. Verify the bytes locally with `git hash-object data/first-nine.csv` and `git hash-object data/recorded.csv`.

- First nine pairs · `055a40d05e33969fa350347c7600bc0adb0b1f93`
- Full 24 pairs · `96c62642e06202a2dc88b58011300e9540489a23`

## 2. Create privately only after cost approval

Use the authorized operator’s [flyctl](https://docs.fly.io/sprites/quickstart) v0.5.39+ session and confirm the organization [creates Sprites 2](https://docs.fly.io/sprites/sprites-2/overview). Never put operator tokens in the archive or Sprite. Verify admin access and current usage. Check names, labels, matching [grants](https://docs.fly.io/sprites/sprites-2/internal-network) and existing connector policies, including wildcard grants. A grant from `sprite_public_internet` can expose the long address separately. Use a clean organization or stop on a conflict. No organization-wide configuration change is needed here.

Run the operator commands in one terminal, replacing all examples. Require unused Sprite and release names and a unique label. `APPROVED_USD` is an explicitly approved dollar amount. A [spend limit](https://docs.fly.io/sprites/sprites-2/spend-limits) uses list price before credits, resets each calendar month **UTC**, can lag about five minutes and excludes cold storage and storage egress. Recheck across January 1 UTC. Do not assume free operation.

```sh
ORG=my-org
SPRITE=parallax-review-01
LABEL=parallax-read-01
RELEASE=parallax-r2
fly version
fly sprites list -o "$ORG"
fly sprites grants list -o "$ORG"
```

[Create without starting](https://docs.fly.io/flyctl/cmd/fly_sprites_create). Read back the limit and [private settings](https://docs.fly.io/flyctl/cmd/fly_sprites_config_update) before first exec.

```sh
: "${APPROVED_USD:?set approved monthly dollar limit first}"
fly sprites create -o "$ORG" "$SPRITE" --no-start --skip-console
fly sprites spend-limit set -o "$ORG" "$SPRITE" "$APPROVED_USD"
fly sprites spend-limit -o "$ORG" "$SPRITE"
fly sprites config update -o "$ORG" "$SPRITE" --url-auth sprite --private-access admins
fly sprites config update -o "$ORG" "$SPRITE" --label "$LABEL"
fly sprites config -o "$ORG" "$SPRITE"
fly sprites grants list -o "$ORG"
fly sprites services list -o "$ORG" "$SPRITE"
```

Confirm no existing `http` service or matching public grant. This next check can wake the Sprite. Use [exec without local forwarding](https://docs.fly.io/flyctl/cmd/fly_sprites_exec).

```sh
fly sprites exec -o "$ORG" -s "$SPRITE" --no-port-forward -- sh -ec '
  node --version
  command -v sprite-env
  command -v sha256sum
  test -w /home/sprite
'
```

Require Node 22+, the indicated utilities and a writable home. Stop if the image needs changes.

## 3. Transfer one reviewed archive and build on the Sprite

From the folder containing the tarball, compare the checksum with the independently reviewed release record. Verify the archive has one `parallax/` root, only regular files, no traversal and no private materials. [Files pushed by flyctl can belong to root](https://docs.fly.io/sprites/sprites-2/ssh). Check readability before extraction. Never reuse an existing remote filename or release directory.

```sh
shasum -a 256 -c parallax.sha256
tar -tvzf parallax.tar.gz
SHA=$(shasum -a 256 parallax.tar.gz | awk '{print $1}')
fly sprites exec -o "$ORG" -s "$SPRITE" --no-port-forward -- sh -ec '
  test ! -e "/tmp/$1.tar.gz"
  test ! -e "/home/sprite/$1"
' sh "$RELEASE"
fly sprites file push -o "$ORG" -s "$SPRITE" ./parallax.tar.gz "/tmp/$RELEASE.tar.gz"
fly sprites exec -o "$ORG" -s "$SPRITE" --no-port-forward --timeout 2m -- sh -ec '
  cd /home/sprite
  archive="/tmp/$1.tar.gz"
  test -r "$archive"
  printf "%s  %s\n" "$2" "$archive" | sha256sum -c -
  mkdir "$1"
  tar -xzf "$archive" -C "$1"
  cd "$1/parallax"
  sha256sum -c SHA256SUMS
  node build.mjs
  sha256sum -c SHA256SUMS
  sh deploy/install.sh
  node tools/audit.mjs
  node tools/replay.mjs
' sh "$RELEASE" "${SHA:?missing local digest}"
```

Record the real time, build output and matching digest. The last command is still simulated, even inside a Sprite.

## 4. Grant one reviewed GitHub path

For the optional [private feed](GATEWAY.md#private-feed), replace this section with its Custom API setup and include the additional provider setting in step 5. A private feed trial needs a separate service and its own authorization and budget checks.

Use a separate GitHub OAuth connector. Keep access denied until the administrator verifies account, effective privileges and scope. Use the unique Sprite label, no allow-all grant, and the exact file path below. [Endpoint filters](https://docs.fly.io/sprites/concepts/connectors) constrain paths, not HTTP methods. Review OAuth rights separately. Check the authorized Sprite list again after any label change or fork.

Endpoint limits currently require the [connector update API](https://docs.fly.io/sprites/api/2026-12-01/connectors/update-a-connector). An authorized admin outside the Sprite can review the dedicated connection’s existing policy and issue `PUT https://api.sprites.dev/v1/oauth/connections/{id}` with `Sprites-Api-Version: 2026-12-01` and JSON content type. Replace the example label and repo. Do not overwrite any shared policy.

```json
{"access_policy":{"sprite_labels":["parallax-read-01"],"allowed_endpoints":["/repos/owner/sky-demo/contents/data/observations.csv"]}}
```

Read the policy back. Run [discovery](https://docs.fly.io/sprites/sprites-2/connectors) privately and confirm the right account, a connected match, and the expected base URL ending in the approved ID. Keep discovery output private.

```sh
fly sprites connectors find github -o "$ORG" -s "$SPRITE" --json
```

Set `REPO` to the approved `owner/name` and `CONNECTION_ID` to its ID. No access token belongs in these values. See [the precise contract](GATEWAY.md).

## 5. Start and check a fresh read

[Registration](https://docs.fly.io/flyctl/cmd/fly_sprites_services_register) can replace a service. Begin with one read per process start. The default [suspend behavior](https://docs.fly.io/sprites/concepts/lifecycle) can preserve memory, so a wake is insufficient proof of a new read. Optional refresh every 60–3600 seconds while awake requires cost approval. Repeated browser polling can keep the Sprite awake.

```sh
fly sprites services register -o "$ORG" -s "$SPRITE" http \
  --cwd "/home/sprite/$RELEASE/parallax" --port 8080 --protocol http --restart on-failure \
  --env PORT=8080 --env "PARALLAX_REPO=${REPO:?required}" \
  --env "PARALLAX_CONNECTION_ID=${CONNECTION_ID:?required}" \
  --env PARALLAX_REFRESH_SECONDS=0 -- sh deploy/start.sh --sprite
fly sprites services status -o "$ORG" "$SPRITE" http
fly sprites url -o "$ORG" "$SPRITE"
parallax_check() {
  fly sprites exec -o "$ORG" -s "$SPRITE" --no-port-forward --timeout 30s \
    --dir "/home/sprite/$RELEASE/parallax" -- node tools/proof.mjs "$@"
}
```

Run `parallax_check full` or `parallax_check first` according to the chosen trial. The [proof script](tools/proof.mjs) checks only loopback endpoints. Require a successful exit and a fresh `checkedAt` within five minutes. Check the Fly dashboard for real connector usage and match it to the time and expected blob. Open the private app as an admin and inspect Watchlist, 3px and the server review.

For **both** [Sprite addresses](https://docs.fly.io/sprites/concepts/services), use the printed short origin and `https://http--SPRITE--default--ORG.sprites.app`. Set `SHORT_URL` and `LONG_URL` to the actual reviewed origins with no trailing slash. Expect two 401s. No cookies or redirect following.

```sh
for origin in "${SHORT_URL:?required}" "${LONG_URL:?required}"; do
  curl -q -sS -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' "$origin/healthz"
done
```

## 6. Denial, recovery and rollback

While private, with separate authorization, have the administrator withdraw only this grant. Restart explicitly. Set `LAST` to the **exact** UTC `checkedAt` from the previous successful proof. Repeat that assignment after every check. Wait for service readiness after each restart. A control-plane acknowledgment alone proves nothing.

```sh
fly sprites services restart -o "$ORG" "$SPRITE" http
parallax_check denied "${LAST:?previous checkedAt required}"
```

Require a new timestamp, error `RESTRICTED` or `DENIED` and HTTP 503 with no evidence. A provider 403 alone cannot establish the cause. Check the administrative policy. For the staged trial only, update the approved feed to the full file while access is withdrawn. Restore precisely the prior approved policy. Restart again, update `LAST` from the denial, then use **one** command below.

```sh
fly sprites services restart -o "$ORG" "$SPRITE" http
# Single-file trial
parallax_check full "${LAST:?denial timestamp required}"
# Staged trial instead
# parallax_check restored "${LAST:?denial timestamp required}"
```

For the staged trial, require 24 pairs, one withdrawn rule and both known blob IDs. Restart once more and repeat `parallax_check restored "$LAST"` with the latest time. Require the same history after a new read. In both trials require the 50% default to say Revise with 30.44% at 3px. A lost checkpoint fails the staged check.

On any mismatch or exposure, stop, restore privacy, check grants and have the admin revoke the dedicated connector permission. Review logs privately.

```sh
fly sprites config update -o "$ORG" "$SPRITE" --url-auth sprite --private-access admins
fly sprites services stop -o "$ORG" "$SPRITE" http
fly sprites grants list -o "$ORG"
fly sprites logs -o "$ORG" "$SPRITE" --service http --no-tail
fly sprites spend-limit -o "$ORG" "$SPRITE"
```

Runtime state in `.parallax/last.json` includes both CSVs, repository, connection ID and blob IDs. Keep it private. For damaged state use a new verified release directory. To roll back, recheck a previous verified release and the current GitHub data, then register its directory privately. A code rollback does not restore repository contents.

## 7. Publication is separate

A public recording can show a verified private run. The offline tour cannot establish live integration. If explicitly approved for public interactive access, review both CSVs, all rules, costs, public grants and visibility first. Changing `--url-auth` to `public` affects both main addresses. Check both anonymously, including `/healthz`, `/snapshot`, `/claims` and `/review`. Revert on any discrepancy. A code release, media upload, policy change or resource deletion each needs its own authorization.
