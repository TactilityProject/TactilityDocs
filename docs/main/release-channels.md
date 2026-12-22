# Release Channels

Tactility firmware and apps are released on channels. A change moves through them in steps, so it is tested before it reaches everyone, and app developers can update their apps before a breaking change reaches Stable.

## Firmware

Code moves down through three branches of the [Tactility](https://github.com/TactilityProject/Tactility) repository. Each branch is published on its own channel, and a fourth channel takes test builds:

| Channel | Branch | Version | Content | Updated |
|---|---|---|---|---|
| Stable | `stable` | `0.8.0` | Official releases | Every 1 to 2 weeks |
| Beta | `beta` | `0.8.0-beta.N` | The next release, for testing | Every 1 to 2 weeks |
| Develop | `main` | `0.8.0-dev` | All merged work, including breaking changes | On every merge |
| Snapshot | pull requests | `0.8.0-snapshot` | Builds of work in progress, published by hand | Now and then |

- Changes are merged into `main`. The maintainer promotes `main` to `beta`, and `beta` to `stable`, with merge commits. A change reaches Stable one to four weeks after it is merged.
- Fixes are made where they are needed (usually on `beta`, on `stable` when urgent) and merged down right away: `stable` into `beta`, `beta` into `main`.
- Each channel has a folder of the same name on the CDN (`firmware/<channel>/`).
- A device follows the channel of its firmware, unless the user picks another one in [Software Updates](user-guide/software-updates.md#update-channels).

### Versions

`version.txt` holds the version of the next stable release, without a suffix (e.g. `0.8.0`). CI adds the suffix of the branch: `-dev` on `main`, `-snapshot` on pull requests, `-beta.N` on `beta` (one more than the highest existing beta tag), none on `stable`. It also tags the builds of `beta` and `stable` (`v0.8.0-beta.1`, `v0.8.0`).

- Once a version has a beta, `main` moves to the next minor version (e.g. `0.9.0`) before the first change that breaks apps or modules, and at the latest right before the stable release. After that, `beta` only takes fixes until the stable release.
- From 1.0.0 on, the first breaking change of a release bumps the major version. Before 1.0.0, a minor version can contain breaking changes.
- Patch versions (`0.8.1`) only exist on `stable`, for fixes. They don't change the SDK.

A build that isn't made by CI is a local build: version `<version.txt>-snapshot`, channel Snapshot. System Info shows where a build comes from: a branch, a pull request or a local build.

### SDKs

Every published build of `beta` and `stable` comes with its own SDK, which is never replaced. The `-dev` SDK of `main` is replaced on every merge. `sdk/<version>-beta.json` on the CDN names the newest beta SDK of a version.

## Apps

The App Hub reads a catalog that belongs to the branch and version that the firmware was built for, not to the update channel:

| Firmware | Catalog |
|---|---|
| A release (`0.8.0`, `2.1.0`) | `apps/stable/<major>/` |
| A beta (`0.8.0-beta.N`) | `apps/beta/<major>/` |
| A build of `main` (`0.8.0-dev`) | `apps/develop/<major>/` |
| A snapshot of a pull request (`0.8.0-snapshot`) | The catalog of the branch that the pull request targets, `develop` for branches other than `beta` and `stable` |
| A local build (`0.8.0-snapshot`) | The catalog of the branch that your git branch started from: `main` (`develop`), `beta` or `stable` |

`<major>` is the major version, or the major and minor version before 1.0.0 (`apps/stable/0.8/`, `apps/beta/2/`). Apps in the `develop` catalog are built against the `-dev` SDK, which is replaced on every merge. An app or module that was built before a breaking change can fail or crash on newer `-dev` firmware until it's built and installed again. When `main` moves to the next version (e.g. `0.9.0-dev`), its catalog (`apps/develop/0.9/`) stays empty until the apps are built for that version.

Catalogs of older versions stay online, so devices that don't update keep a working App Hub.

### App projects

[TactilityApps](https://github.com/TactilityProject/TactilityApps) has the same three branches as the firmware, and is promoted together with it:

| Branch | SDK | Catalog |
|---|---|---|
| `main` | `0.8.0-dev` | `apps/develop/0.8/` |
| `beta` | The newest beta SDK (`0.8.0-beta.N`) | `apps/beta/0.8/` |
| `stable` | `0.8.0` | `apps/stable/0.8/` |

- The SDK version is set once in `tactility.properties` in the root of the project (`sdk.version=0.8.0`), without a suffix. App manifests don't set `target.sdk`: [tt](app-development/tt.md#how-it-works) adds the suffix of the branch.
- Apps are adapted to breaking changes on `main` as soon as they land in the firmware.
- When the firmware is promoted to `stable`, the apps are promoted and published first. The stable firmware is only published after an approval, so the catalog exists when devices update.
- `version.code` of an app is never lower on a higher branch (`main` ≥ `beta` ≥ `stable`). On a conflict when merging down, keep the higher one.
- `sdk.version` on `main` moves to the next version after `version.txt` of the firmware did, once the CDN has the `-dev` SDK of that version.

[TactilityAppPublisher](app-hub-cdn/publishing.md) builds and publishes the catalogs. See [Upgrading to release channels](app-hub-cdn/upgrading.md) to move a project to this setup.

### Compatibility

An installed app is compatible when its `target.sdk` has the major version of the firmware (major and minor before 1.0.0) and isn't newer. The patch version doesn't count: an app built for `0.8.1` runs on `0.8.0`. The SDK version is the contract: a change that breaks apps or modules needs a new major version (minor before 1.0.0).

An app built for another SDK version still starts. The Launcher shows it greyed out with a warning badge. [Kernel modules](app-development/modules.md#when-modules-are-loaded) are stricter: they only load when the package is compatible.

When a switch of channel moves the firmware to another major version, the dialog that reports the firmware update asks to update the apps in the App Hub. The App Hub then offers the catalog build of each app that was built for another SDK version, even when its version code is lower.

## Summary of a release cycle

1. A breaking change is merged into `main`, and `version.txt` becomes `2.0.0`. Develop and the `2.0.0-dev` SDK update on every merge. TactilityApps `main` sets `sdk.version=2.0.0`, adapts the apps and publishes to `apps/develop/2/`.
2. `main` is promoted to `beta` as `v2.0.0-beta.1`, with its SDK. TactilityApps `main` is promoted to `beta` and publishes to `apps/beta/2/`.
3. Fixes on `beta` are published as `v2.0.0-beta.2` and so on, and merged down into `main`.
4. `beta` is promoted to `stable`: CI tags `v2.0.0` and publishes the `2.0.0` SDK. The firmware waits for an approval.
5. TactilityApps `beta` is promoted to `stable` and publishes to `apps/stable/2/`.
6. The firmware is approved and published on Stable. Devices update and find their apps in `apps/stable/2/`.

`main` moves to `2.1.0`, and TactilityApps `main` to `sdk.version=2.1.0`, between steps 2 and 6: before the first change that breaks apps or modules, and before step 4 at the latest.
