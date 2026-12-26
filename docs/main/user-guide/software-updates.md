# Software Updates

Tactility can update itself over Wi-Fi. Open **Settings → Software** to check for updates, install them and choose an update channel.

## Devices that can update themselves

A device installs updates itself when its partition table has two app slots: devices with 16 MB of flash and no internal data partition, and devices with 32 MB of flash. Other devices are updated with the [Web Installer](installing-firmware.md#web-installer). Their Software app has no update card, so they can't check for updates or pick a channel there. When an update is found, a notification says which version to install from install.tactilityproject.org. Once you clear it, it isn't shown again for the same version.

## Checking for updates

The update card at the top of the Software app shows the status on the left, and a button on the right:

| Status | Button | |
|---|---|---|
| Up to date | Check | The installed version and its date are below the status |
| Up to date | Checking... | A check is running |
| Up to date | Check | "Couldn't check for updates." is below the status when the last check failed |
| Update available | Update | The version and the build date of the update are below the status |
| Update available | Updating... | The update is being installed |
| Update installed | Restart | The update runs after a restart |

Tactility also checks by itself when Wi-Fi connects and when the Software app opens, unless it checked less than 10 minutes ago.

When an update is found, a notification from **Software** says so. Tap it to open the Software app. It stays until the update is installed, or until there is no update anymore. This applies to devices that can update themselves.

## Installing an update

Press **Update** and confirm. The update is downloaded and written next to the running firmware:
- **Preparing update...** while it connects and erases the space for the update
- **Installing: 42%** while it downloads and writes the update

You can leave the Software app while it installs. The update continues in the background, and the app shows the progress again when you open it.

When the update is installed, the app offers to restart. The update runs from the next start. Keep the device powered on until the update is installed.

After an update, the Setup app can run again when it changed, starting with your current settings. When your language pack doesn't match the new firmware, a notification offers the new pack (see [Languages](configuration.md#languages)).

The running firmware isn't touched until the restart:
- When the download or the writing fails, the device keeps its current firmware. Press **Update** to try again.
- When the new firmware doesn't finish starting (for example it crashes), the device goes back to the previous firmware at the next restart. A dialog then says "The new firmware failed to start, so the previous firmware was restored."

### When an update can't be installed

| Message | Meaning |
|---|---|
| The update couldn't be installed. | The download failed or didn't match. The app checks again, and tries once more by itself when the download didn't match. Press **Update** to try again. |
| This update needs a full install with the web flasher. | The update was built for another partition table, or it doesn't fit. Install it with the [Web Installer](installing-firmware.md#web-installer). |
| Incompatible update: "Install this update from install.tactilityproject.org" | The update doesn't fit the device. Install it with the [Web Installer](https://install.tactilityproject.org). |

## Update channels

The update channel decides which builds you get (see [Release Channels](../release-channels.md)):

| Channel | Builds | Updated |
|---|---|---|
| Stable | Official releases. Use this for daily use. | Every 1 to 2 weeks |
| Beta | The next release, for testing | Every 1 to 2 weeks |
| Develop | All merged changes, for developers. Can contain breaking changes. | On every change |
| Snapshot | Test builds of unfinished changes, for developers. Can be unstable. | Now and then |

The channel starts as the channel of the installed firmware. A firmware that you built yourself is on the Snapshot channel.

Press the button next to **Update channel** to choose another one. After a switch, the build of the new channel is offered whenever it differs from the installed firmware, also when it is older. Within the same channel, only newer builds are offered.

A channel only has builds after its first release. Until then, the app tells you that it isn't available yet, and you can use Develop.

### Channels before 0.8.0

Tactility 0.8.0 renamed the channels. A device moves to the new channel with its next update, and keeps getting the same builds:

| Before | Now |
|---|---|
| Main | Stable |
| Beta | Develop |
| Develop | Snapshot |

If you picked the channel yourself, the dialog after the update tells you its new name.

### Apps after a channel switch

The App Hub shows the apps for the installed firmware, see [Release Channels](../release-channels.md#apps). Develop and Snapshot can have changes that those apps don't support yet.

When a switch of channel moves the firmware to another version that apps aren't built for, the dialog after the update asks you to update your apps in App Hub. App Hub then offers the matching build of those apps as an update.

## App Hub Repositories

The repositories card of the Software app (the second card, or the only one on devices that can't update themselves) shows the number of App Hub repositories. Press its button to open **App Hub Repositories**, which lists the catalogs that App Hub installs apps from:

- The switch next to a repository turns it on or off. The official Tactility repository can be turned off, but not removed.
- The **+** button adds a repository. Its address starts with `https://`. Apps from other repositories aren't checked by the Tactility project, so only add repositories that you trust.
- The trash button removes a repository.

A repository that can't be reached shows a message in this list. App Hub keeps the apps of its last download, and still updates the apps of the other repositories.

See [App Hub CDN](../app-hub-cdn/overview.md) to host a repository.
