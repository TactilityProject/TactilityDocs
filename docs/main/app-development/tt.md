# The tt Tool

`tt` is the command-line tool for app development. It builds apps, installs and runs them on a device, copies files, opens a remote shell and shows the device's display.

## Installing tt

Download [tt.zip](https://cdn.tactilityproject.org/sdk/tt.zip) and extract it into your project's root folder. It contains:

| File | Purpose |
|---|---|
| `tt.py` | The tool itself (needs Python 3) |
| `tt` | Runs `tt.py` on Linux and macOS: `./tt` |
| `tt.ps1` | Runs `tt.py` in Windows PowerShell: `.\tt` |

On Windows, PowerShell only runs scripts that its execution policy allows. If `.\tt` is blocked, unblock the downloaded script once with `Unblock-File .\tt.ps1`, or run `py tt.py` instead (e.g. `py tt.py app build`). From `cmd.exe`, always use `py tt.py`.

The first remote command (`shell`, `push`, `pull`, `screenshot`, `automatron`, `remote`, or installing and running apps) creates the computer's certificate, which needs the Python package `cryptography`: `pip install cryptography`.

If you still use `tactility.py`: run `python tactility.py updateself`, then run `python tactility.py` once more. It installs `tt` next to it, and from then on it only refers to `tt`.

## How it works

`tt` itself is small. Every command, except the built-in `host` and `sdk`, runs a tool that belongs to the TactilitySDK that your app targets:

1. `tt` picks the SDK version, in this order:
   1. `target.sdk` from `manifest.properties` in the current folder, or else from the first `Apps/*/manifest.properties` or `apps/*/manifest.properties`. A manifest without `target.sdk` takes `sdk.version` of `tactility.properties` in its folder or a parent folder, with the suffix of the git branch (see [SDK version of a project](#sdk-version-of-a-project)). A project always decides: when one is found, the other sources are not read or asked.
   2. The version that you set with `tt sdk <version>`, stored in `.tactility/sdk_version` in the current folder.
   3. The Tactility version of the device that you set with `tt host`. `tt` asks the device for it (see [Choosing the device](tt.md#choosing-the-device)). For a `-snapshot` build, it uses the `-dev` SDK of that version.
   4. A question for the SDK version. The answer is stored in `.tactility/sdk_version`, so it's asked once per folder.
2. It downloads that SDK version's tools, and the SDK for each of the manifest's `target.platforms` (every platform of the SDK for `target.platforms=all`), into `~/.tactility/sdk/<version>/`. This only happens once per version.
3. It runs the command with that version's tools.

So an app always uses tools that match its SDK, and different apps can target different SDK versions.

## Commands

Run `tt help` in an app folder to list the commands of its SDK.

Commands that don't depend on an app (`shell`, `push`, `pull`, `screenshot`, `automatron`, `remote`, `simulator`, `icon-studio`, `host`, `sdk`, `app create` and `app install <file>`) also work outside an app folder. They use the SDK version from `tt sdk` or from the device.

| Command | Purpose |
|---|---|
| `tt app <action>` | Build, install, run and uninstall the app (see below) |
| `tt shell` | Open a shell on the device |
| `tt shell <command>` | Run a command on the device, e.g. `tt shell ls /sdcard`. `tt shell log` shows the system log live |
| `tt push <local path> <device path>` | Copy a file to the device |
| `tt pull <device path> [local path]` | Copy a file from the device |
| `tt screenshot [local path]` | Save a screenshot of the device's screen as a PNG file. Without a path, it's saved as `screenshot-<yyyy-mm-dd>.png` |
| `tt automatron [tests]` | Run UI tests on the device and report the results (see [UI Tests](ui-tests.md)) |
| `tt remote` | Show the device's display in a window and control it with the keyboard and touch (see [Viewing the display](../user-guide/remote-access.md#viewing-the-display)). Needs Flet, like `tt ui` |
| `tt simulator` | Download the simulator of the SDK version for your computer (Linux) and run it. A newer build is downloaded when there is one, and the simulator's user data is kept |
| `tt icon-studio` | Open a window to make `icon.svg` and `icon_mono.svg` from one SVG glyph, e.g. from Material Symbols (see [Icons](icons.md)). Needs Flet, like `tt ui` |
| `tt host [hostname]` | Show or set the device that the remote commands use. Built in: it needs no SDK |
| `tt sdk [version]` | Show the SDK version and where it comes from, or set the version to use outside an app project. Built in: it needs no SDK |
| `tt ui` | Open a window to build, install and run the apps in `Apps/`. Needs Flet 1.0 or newer with its desktop client: `pip install "flet[desktop]"`. The first start downloads the client from GitHub (about 20 to 55 MB). On Linux, its file dialogs need `zenity` |
| `tt update-self` | Update `tt` itself |
| `tt update-sdk` | Download a newer build of the SDK that the app targets: its tools and its platforms together |

`tt` checks for updates every 30 minutes and tells you when to run `tt update-self` or `tt update-sdk`. It never replaces an installed SDK by itself, so your builds only change when you choose to update. When an app needs a platform that isn't installed yet, and its SDK version was published again since you installed it, `tt` asks you to run `tt update-sdk` first, so the tools and all platforms stay from the same build.

### tt app

| Action | Purpose |
|---|---|
| `build` | Build the app and create its package in `build/<package id>.app` |
| `create` | Create a new app or module project in the current folder (see [Starting a new app](tt.md#starting-a-new-app)) |
| `install` | Install the package on the device |
| `install <file>.app` | Install an existing app package on the device. This needs no app project |
| `run` | Start the app on the device. A package with only modules has no app to start |
| `uninstall` | Remove the app from the device |
| `bir` (or `brrr`) | Build, install and run. A package with only modules is not run |
| `translations` | Write `translations/messages.pot` with the texts of the `tr()` and `trc()` calls (see [Localisation](localisation.md)) |
| `clean` | Remove the build folders |

Options:

| Option | Purpose |
|---|---|
| `-a`, `--architecture <platform>` | Build only this platform, e.g. `esp32s3` or `linux-aarch64`. Without it, all of the manifest's `target.platforms` are built. Platforms that your computer can't build are skipped with a warning, e.g. ESP32 platforms when ESP-IDF isn't activated |
| `-p`, `--path <folder>` | The app's folder, when it isn't the current folder |
| `-h`, `--host <hostname>` | The device to use |
| `--skip-build` | Skip the compiler steps |
| `--no-ccache` | Don't reuse the compiled ESP-IDF and SDK objects of other app builds |
| `--verbose` | Show more output |

The commands `shell`, `push` and `pull` also take `-h`, `--host <hostname>`, and `-p`, `--port <port>` for the port of the development server. Under `tt app`, `-p` is `--path`.

## Building for Linux

The platforms `linux-x86_64` and `linux-aarch64` are for the simulator and for [Linux Desktop](../user-guide/linux-desktop.md). Their binaries are shared objects (`.so`) that the running Tactility loads.

```bash
./tt app build --architecture linux-aarch64
```

`tt` builds a platform with the compiler of your computer when your computer has that platform. The other Linux platform is built in a container (podman or docker must be installed): the SDK of `linux-aarch64` contains the recipe of the container in its `Toolchain/` folder. `tt` creates the container image once per SDK version (`tactility-sdk-<platform>:<version>`), then mounts your app and the SDK into it, and builds as your user. The binary is built against the libraries of Debian 12, so it runs on Debian 12 and newer.

Install and run these apps like the apps for the simulator, with the host of the computer that runs Tactility (see [Developing with the simulator](fundamentals.md#developing-with-the-simulator)).

## Starting a new app

Run `tt app create` in an empty folder:

```bash
./tt app create
```

The SDK version comes from `tt sdk` or from the device (see [How it works](tt.md#how-it-works)), so run `./tt sdk <version>` first if you have no device. Every question shows its default in brackets, and Enter accepts it:

| Question | Default |
|---|---|
| Project type (gui, terminal or module) | `gui` |
| Package id | `example.helloworld` |
| App id | `helloworld` |
| App name | `Hello World` |

The project types are:
- `gui`: an app with a window, that shows "Hello, world!" and a toolbar.
- `terminal`: a headless app that prints "Hello, world!" to its output and runs as a shell command.
- `module`: a [kernel module](modules.md) that prints "Module started" and "Module stopped". It has no app, so the app id and app name aren't asked.

`tt app create` fills in your answers in the project templates that come with the tools of the SDK version (`NewProject/` in `tools.zip`, see [Releases](../os-development/releases.md)). It refuses to run when the folder already has a `manifest.properties` or `main/`. The root `CMakeLists.txt` is created by the first build.

## Choosing the device

Commands that talk to a device need its host name or IP address (shown in the device's Development app, see [Remote Access](../user-guide/remote-access.md)). Either pass it with `-h`, or store it once:

```bash
./tt host 192.168.1.123
./tt app bir -a esp32s3
```

`tt host` stores the host in `.tactility/device_host` in the current folder, not globally. `tt host` without an argument shows it, or `none`.

After storing the host, `tt host <hostname>` asks the device for its manufacturer, name, id and Tactility version, and prints them. That needs the device's development server to be enabled. When the device answers, its Tactility version is also the SDK version that `tt` uses outside an app project (see [How it works](tt.md#how-it-works)).

## SDK version of a project

A project with several apps sets the SDK version once, in `tactility.properties` in its root, without a suffix:

```properties
sdk.version=0.9.0
```

Its manifests leave out `target.sdk`. `tt` adds the suffix of the git branch, so the branches follow the [release channels](../release-channels.md#app-projects):

| Branch | SDK |
|---|---|
| `stable` | `0.9.0` |
| `beta` | The newest published beta SDK of the version (`0.9.0-beta.N`), which `sdk/0.9.0-beta.json` on the CDN names |
| `main` and other branches | `0.9.0-dev` |

`TT_SDK_CHANNEL` (`develop`, `beta` or `stable`) overrides the branch, for example in CI. The built package contains the full version as `target.sdk`. A manifest that sets `target.sdk` keeps it.

## Choosing the SDK version outside an app

Outside an app project, `tt sdk <version>` stores the SDK version in `.tactility/sdk_version` in the current folder. It beats the version of the device. `tt sdk` without an argument shows the version in use and where it comes from: the project, the local setting or the device. An SDK version in a project's `manifest.properties` always wins, and `tt sdk` then says that the stored version isn't used.

## Using a local SDK

To build against an SDK that you built yourself (see [Building TactilitySDK locally](symbols.md#building-tactilitysdk-locally)), point `TACTILITY_SDK_PATH` to its `release` folder:

```bash
export TACTILITY_SDK_PATH=/path/to/Tactility/release
./tt app build -a esp32s3
```

When `TACTILITY_SDK_PATH` is set, `tt` uses the SDK and tools from there and downloads nothing. It says so on every command. The folder must have the same layout as `~/.tactility`:

```
release/
└── sdk/<version>/
    ├── tools/
    └── platform-<platform>/TactilitySDK/
```
