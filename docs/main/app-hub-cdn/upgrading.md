# App Hub CDN - Upgrading to Release Channels

Tactility moved to [release channels](../release-channels.md) with version 0.8.0. The App Hub of the new firmware reads its apps from a catalog per channel and version, and [TactilityAppPublisher](publishing.md) publishes to those catalogs. This guide moves an app project that uses the publisher to the new setup.

## What changed

| | Before | Now |
|---|---|---|
| Catalog folder | `apps/<sdk version>/` (e.g. `apps/0.8.0/`) | `apps/<channel>/<major>/` (e.g. `apps/beta/0.8/`) |
| What publishes | Pushes to `main` (`publish_ref`) | Pushes to `beta` and `stable` (`publish_branches`) |
| Which SDK publishes | Any, the suffix was dropped | Only release and beta SDKs. Apps built against a `-dev` SDK are never published. |
| SDK version | `target.sdk` in every manifest | `sdk.version` in `tactility.properties`, with the suffix of the branch (optional) |

The catalog follows from the SDK the apps were built against:

| SDK | Catalog |
|---|---|
| `0.8.0` | `apps/stable/0.8/` |
| `0.8.0-beta.2` | `apps/beta/0.8/` |
| `2.1.0` | `apps/stable/2/` |
| `0.8.0-dev` | None |

All apps of one build must belong to the same catalog.

Firmware before 0.8.0 keeps reading the old folders (`apps/0.8.0/`), which the publisher no longer updates. They stay online, so devices with older firmware keep their apps. Users of other repositories need nothing new: the firmware adds the catalog folder to the repository's address, as before.

The publisher is used at `@main`, so these changes already apply to your project. Until you upgrade, a push to `main` builds the apps but no longer publishes them.

## Choose a setup

- **Channels (recommended):** the branches `main`, `beta` and `stable`, like the firmware and TactilityApps. Your apps are on Beta before a release reaches Stable, and you can adapt them to breaking changes in time.
- **One branch:** keep `target.sdk` in the manifests and publish from `main`. Only set `target.sdk` to a release or beta SDK (`0.8.0` or `0.8.0-beta.2`), never to `-dev`. The catalog follows from that version.

## Upgrade with channels

### Steps

- [ ] Update `tt.py` to 1.5.0 or newer
- [ ] Update the `TactilityAppPublisher` submodule to the latest commit, if your project has one
- [ ] Add `tactility.properties` with `sdk.version`, and remove `target.sdk` from the manifests
- [ ] Bump the version of every app
- [ ] `.github/workflows/main.yml`: build `main`, `beta` and `stable`, and remove `publish_ref`
- [ ] Merge into `main`, and check that it builds against the `-dev` SDK and doesn't publish
- [ ] When the firmware has a beta SDK of your version: create `beta` from `main`, and check `apps/beta/<major>/`
- [ ] When the firmware has a stable release of your version: create `stable` from `beta`, and check `apps/stable/<major>/`
- [ ] Protect `beta` and `stable`

The sections below explain each step.

### 1. Update tt and the publisher

The project's `tt.py` needs version 1.5.0 or newer, which reads `tactility.properties`. Run `./tt update-self` in the project, or copy `tt.py`, `tt` and `tt.ps1` from the [Tactility repository](https://github.com/TactilityProject/Tactility).

If your project has the publisher as a git submodule (TactilityApps has it in `TactilityAppPublisher/`), update it to the latest commit and commit the new pointer:

```bash
git submodule update --init --remote TactilityAppPublisher
git add TactilityAppPublisher
```

CI doesn't use the submodule: the workflow runs the publisher at `@main`. The submodule is for running its tools locally, such as `bump` and `check-versions` below, so they match what CI runs.

### 2. Set the SDK version once

Create `tactility.properties` in the root of the project, with the version of the next stable release without a suffix:

```properties
sdk.version=0.8.0
```

Remove `target.sdk` from every `manifest.properties`:

```bash
sed -i.bak '/^target\.sdk=/d' Apps/*/manifest.properties && rm Apps/*/manifest.properties.bak
```

`tt` now picks the SDK by the git branch: `0.8.0-dev` on `main` and other branches, the newest published `0.8.0-beta.N` on `beta`, and `0.8.0` on `stable`. `TT_SDK_CHANNEL` (`develop`, `beta` or `stable`) overrides the branch. `./tt sdk` shows the version that `tt` uses. The built package still contains the full `target.sdk`.

The `-dev` SDK needs the tools of the 0.8.0 SDK or newer: older tools don't fill in a missing `target.sdk`.

### 3. Bump the app versions

Removing `target.sdk` changes every manifest, so the version check of the pull request fails for every app. Bump them all:

```bash
python TactilityAppPublisher/apppublisher.py bump patch
```

### 4. Update the workflow

Change `.github/workflows/main.yml` in two places:

- Add `beta` and `stable` to the branches of `push`, so they are built and published.
- Remove `publish_ref` from `with:` if you set it. It no longer exists, and GitHub rejects the workflow with an unknown input. The default of its replacement, `publish_branches: beta stable`, is what you want.

```diff
 name: Main
 on:
   push:
-    branches: [main]
+    branches: [main, beta, stable]
   pull_request:
     types: [opened, synchronize, reopened]

 jobs:
   apps:
     uses: TactilityProject/TactilityAppPublisher/.github/workflows/publish.yml@main
     with:
       target: s3
-      publish_ref: refs/heads/main
     permissions:
       contents: read
       pages: write
       id-token: write
     secrets: inherit
```

The rest of the workflow stays the same.

Pull requests build against the SDK of the branch they target. Pushes to `beta` and `stable` publish, other branches only build.

Merge this into `main`. The run should log `SDK 0.8.0-dev (channel develop)`, build every app, log "Catalog: none" in the Bundle job and skip the publish jobs.

### 5. Create the branches

1. Wait until the firmware has published a beta SDK of your `sdk.version` (`https://cdn.tactilityproject.org/sdk/0.8.0-beta.json` exists). Before that, builds on `beta` fail.
2. Create `beta` from `main`. Its run builds against `0.8.0-beta.N` and publishes to `apps/beta/0.8/`.
3. Create `stable` from `beta` when the firmware has a stable release of the version. Its run publishes to `apps/stable/0.8/`.
4. Protect `beta` and `stable` in the repository settings: every push to them is published.

### 6. Keep up with releases

- Make changes on `main`, and promote `main` to `beta` and `beta` to `stable` with merge commits, like the firmware.
- Merge fixes on `beta` or `stable` down right away. On a `version.code` conflict, keep the higher one.
- After a stable release of the firmware, set `sdk.version` on `main` to the next version, like `version.txt` of the firmware.

## Upgrade with one branch

1. Set `target.sdk` in every manifest to a published release or beta SDK, e.g. `0.8.0-beta.1`.
2. Publish from `main`:

   ```yaml
   with:
     target: s3
     publish_branches: main
   ```

3. Change `target.sdk` when you move to a newer SDK. A beta SDK publishes to `apps/beta/<major>/`, a release to `apps/stable/<major>/`.

## Other changes

- **GitHub Pages:** a deployment replaces the whole site, so the site only holds the catalog of the latest build. A push to `beta` removes the `stable` catalog and the other way around. Publish one branch to Pages, e.g. `publish_branches: stable`, or use an S3 bucket for both.
- **Tags:** only branch pushes publish. A tag named `beta` or `stable` doesn't.
- **Command line:** `release` writes the catalog folder to `catalog.txt` (`--catalog-file`) instead of the SDK version to `sdk_version.txt`, and is empty when the apps aren't published. `publish s3`, `publish pages` and `purge-cache` take `--catalog <folder>` instead of `--sdk <version>`. `matrix` takes `--sdk-version` for apps without `target.sdk`.
