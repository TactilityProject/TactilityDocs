# App Hub CDN - Overview

The App Hub app finds, installs and updates apps from an online catalog. The catalog is a set of static files on a CDN or a web server. You don't write these files yourself: [TactilityAppPublisher](https://github.com/TactilityProject/TactilityAppPublisher) builds your apps, generates the catalog from the packages and publishes it.

It publishes to:

- an S3 compatible bucket, such as Cloudflare R2
- GitHub Pages
- or both

[TactilityApps](https://github.com/TactilityProject/TactilityApps) uses it for the official catalog. It's a good example of a project that uses it.

- [Publishing](publishing.md): add the publisher to your project, its options and its commands

## What it does

For a project with an `Apps/` folder (one folder per app, each with a `manifest.properties`) and a `tt.py`, the publisher:

1. Checks on pull requests that every changed app has a higher `version.code` and another `version.name`.
2. Builds every app with `tt app build`.
3. Bundles the packages and generates the catalog files. All apps must belong to the same catalog.
4. Publishes the files when something is pushed to the `beta` or `stable` branch.

## Catalogs

The firmware reads the catalog of its own version (see [Release Channels](../release-channels.md#apps)): `stable/<major>/` for a release, `beta/<major>/` for a beta or `-dev` build. `<major>` is the major version, or major and minor before 1.0.0. The publisher picks the catalog from the SDK that the apps were built against:

| SDK | Catalog |
|---|---|
| `0.8.0` | `stable/0.8/` |
| `0.8.0-beta.2` | `beta/0.8/` |
| `2.1.0` | `stable/2/` |
| `0.8.0-dev` | None: apps built against a `-dev` SDK aren't published, as that SDK is replaced on every merge |

The official catalogs are at `https://cdn.tactilityproject.org/apps/<channel>/<major>/`. Firmware before 0.8.0 reads `apps/<version>/` (e.g. `apps/0.8.0/`), which is no longer updated.

Users add other catalogs in Settings → Software → App Hub Repositories (see [Software Updates](../user-guide/software-updates.md#app-hub-repositories)). A repository's address is the folder that has the catalog folders, for example `https://example.com/apps`.

- [Upgrading to Release Channels](upgrading.md): move a project from the old layout
