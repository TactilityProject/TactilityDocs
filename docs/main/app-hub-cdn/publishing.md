# App Hub CDN - Publishing

[TactilityAppPublisher](https://github.com/TactilityProject/TactilityAppPublisher) is a reusable GitHub workflow with a command line tool. A project only needs a small workflow of its own.

A project that published before Tactility 0.8.0 needs a few changes: see [Upgrading to Release Channels](upgrading.md).

## Requirements

- An `Apps/` folder with one folder per app, each with a `manifest.properties` (see [Fundamentals](../app-development/fundamentals.md#package-properties)).
- A `tt.py` in the root of the project.
- Every app has `description.short` (at most 32 characters) in its manifest.
- All apps belong to the same catalog: they target SDKs of the same channel and major version.
- The SDK version is set once in `tactility.properties` (`sdk.version=0.8.0`), or in every manifest with `target.sdk`. See [Release Channels](../release-channels.md#app-projects).

## Add it to a project

Create `.github/workflows/main.yml`:

```yaml
name: Main
on:
  push:
    branches: [main, beta, stable]
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  apps:
    uses: TactilityProject/TactilityAppPublisher/.github/workflows/publish.yml@main
    with:
      target: both          # s3, pages or both
    permissions:
      contents: read
      pages: write          # GitHub needs these two, also when target is s3
      id-token: write
    secrets: inherit        # S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, only for s3 or both
```

Pull requests build the apps and check their versions. Pushes to `beta` and `stable` also publish, to the catalog of the SDK they were built against (see [Catalogs](overview.md#catalogs)). `main` only builds by default. Add it to `publish_branches` to publish apps for Develop devices to `develop/<major>/`. The `-dev` SDK is replaced on every merge into the firmware, so build those apps again after a breaking change.

The SDK of apps without `target.sdk` is `sdk.version` of `tactility.properties` with the suffix of the branch: the branch that is pushed, or the branch that a pull request targets. `beta` builds against the newest beta SDK of the version, `stable` against the release, other branches against the `-dev` SDK. The workflow resolves it once with `tt sdk` and passes it to every build as `TT_SDK_CHANNEL`.

### Options

Set them under `with:`.

| Option | Default | |
|--------|---------|---|
| `target` | `s3` | `s3`, `pages` or `both` |
| `apps_dir` | `Apps` | The folder with the apps |
| `tt_path` | `tt.py` | The `tt.py` of the project, relative to its root |
| `esp_idf_version` | `v6.1` | The ESP-IDF version to build with |
| `publish_branches` | `beta stable` | The branches that publish, separated by spaces. Other branches, tags and pull requests only build. |
| `test_command` | | A command that tests the apps after they were built, run from the root of the repository in the build job of `test_platform`. Empty runs no tests. |
| `test_platform` | `linux-x86_64` | The platform whose build job runs `test_command` |
| `bucket`, `prefix` | `tactility`, `apps` | The bucket and folder, and the folder in the GitHub Pages site |
| `endpoint_url`, `region` | empty, `auto` | The S3 service, see below |

### Publish to an S3 compatible bucket

The `s3` target uploads with `boto3`, so it works with services that have an S3 compatible API, such as AWS S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, Wasabi, MinIO and Hetzner Object Storage.
**It has only been tested with Cloudflare R2.** Other services should work, but they have not been tried. Other storage APIs (Azure Blob, Bunny Storage and so on) are not supported.

Add these secrets to the repository:

- `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`: an access key with write access to the bucket

Set `endpoint_url` under `with:` to the endpoint of the service. Without it the upload goes to AWS S3. Set `region` when the service needs one (R2 uses `auto`, the default).

The secrets of the first version still work: `CDN_TOKEN_NAME` and `CDN_TOKEN_VALUE` are the access key, and when there is no endpoint, `CDN_ID` (the Cloudflare account id) gives the R2 endpoint `https://<CDN_ID>.r2.cloudflarestorage.com`.

The files go to `<prefix>/<catalog>/` in the bucket, e.g. `apps/beta/0.8/`. The packages, details and icons are uploaded first and the index files last, so a list never points at a file that isn't online yet. The bucket has to serve its files publicly, for example through a CDN or a public bucket URL.

The JSON files are uploaded with `Cache-Control: public, max-age=60`, so a CDN serves new lists within a minute. With the secrets `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_PURGE_CACHE_TOKEN` (an API token with the Zone > Cache Purge permission), the Cloudflare cache of the uploaded files is purged after the upload. Without them, or when the purge fails, the job only prints a warning.

### Publish to GitHub Pages

Set Settings > Pages > Source of the repository to "GitHub Actions". The site gets the files in `<prefix>/<catalog>/`, the same layout as the bucket. A deployment replaces the whole site, so it only has the catalog of the latest build: a push to `beta` removes the `stable` catalog and the other way around. Publish one branch to Pages (e.g. `publish_branches: stable`), or use a bucket.

### Versions of the publisher

The workflow and its actions are used at `@main`. A change of the publisher applies to every project that uses it. Fork the repository and change the `@main` of the workflow and its actions to pin a version.

## Run it locally

Use Python 3.11 or newer. Only the S3 upload needs `pip install boto3`. TactilityApps has the publisher as a git submodule, so run `git submodule update --init` there.

```
python apppublisher.py matrix [--apps-dir Apps] [--sdk-version <version>]
python apppublisher.py merge <folder with .app files> <output folder>
python apppublisher.py check-versions [base-ref] [--apps-dir Apps]
python apppublisher.py bump major|minor|patch [--apps-dir Apps]
python apppublisher.py release <folder with .app files> [--catalog-file catalog.txt]
python apppublisher.py publish s3 <folder> --catalog <catalog> [--endpoint-url <url>] [--region <region>]
python apppublisher.py publish pages <folder> --catalog <catalog> --out <site folder>
python apppublisher.py purge-cache <folder> --catalog <catalog> [--prefix apps] [--base-url https://cdn.tactilityproject.org]
```

| Command | |
|---------|---|
| `matrix` | Prints the GitHub Actions matrix: a build job per platform, with the apps of that platform. `--sdk-version` is the SDK of apps without `target.sdk`, for `target.platforms=all`. |
| `merge` | Merges the packages of an app that were built per platform into one package per app. The folder is searched recursively. It fails when the packages have different files at the same path. |
| `check-versions` | Fails when a changed app has no higher `version.code` or no other `version.name` than on the base ref |
| `bump` | Bumps `version.name` and raises `version.code` of every app |
| `release` | Renames the packages to `<id>-<version code>.app` and generates the catalog files next to them. It runs in a git repository, because it stores the commit hash. It writes the catalog folder of the apps (e.g. `beta/0.8`) to `catalog.txt` (`--catalog-file` changes where), which is empty when the apps aren't published. |
| `publish s3` | Uploads the folder to `<prefix>/<catalog>/` in the bucket. It fails without a catalog. It reads `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and optionally `S3_ENDPOINT_URL` from the environment. `--bucket`, `--prefix`, `--endpoint-url`, `--region` and `--index-only` are optional. |
| `publish pages` | Copies the folder to a site folder, ready for GitHub Pages |
| `purge-cache` | Purges the Cloudflare cache of the published files. It reads `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_PURGE_CACHE_TOKEN`, and never fails. |

To check the result by hand, release and publish to a site folder and serve it:

```
python apppublisher.py release release_files
python apppublisher.py publish pages release_files --catalog "$(cat catalog.txt)" --out site
python -m http.server --directory site
```

## Catalog data

The catalog takes everything from each package's `manifest.properties` and from the `icon.svg` and `icon_mono.svg` in the package. A package without icons is listed without one.

The publisher fails when `description.short` is missing or too long, when a translated name or short description is too long, when `requires.ram` isn't a whole number of megabytes with an `M` suffix (at most `255M`), when a package has no readable manifest, or when the apps belong to different catalogs.

## Using another host

Any host works that serves the files over HTTPS with a certificate that the device accepts:

- Serve `.json` files as `application/json` and `.svg` as `image/svg+xml`.
- Keep the packages of old versions online: a device with an older cached list can still install from it.
- Don't change a published file except for the lists. Raise the version code instead.

Users add the host as a repository in Settings → Software → App Hub Repositories. The official catalog's URL is compiled into the firmware.
