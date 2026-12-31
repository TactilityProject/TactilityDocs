# Navigation

Tactility works with a touchscreen, a keyboard, a trackball, an encoder or a few buttons. This page explains how to get around with each of them.

## The screen

The screen has two parts:

- **Statusbar:** shows the time and status icons, like Wi-Fi and the battery. When the bar is too full, the icons that matter most stay: for example a critical battery before the Wi-Fi icon, and the buttons of the system bars before the icons.
- **App area:** the app that is running. The Launcher is the home screen.

There are two layouts. In the **split** layout, the statusbar is at the top and the buttons of the system bars, such as the page buttons, are in a bar at the bottom. In the **side** layout, used on wide screens, the statusbar becomes a strip on the left side of the screen (or the right, with **Align** in the Appearance settings), and the buttons move into that strip. Pick the layout in **Settings → Appearance**: **Auto** uses the side layout on wide landscape screens, and **Custom** lets you choose **Split** or **Side** for portrait and landscape yourself.

## Launcher

The Launcher shows your apps as a grid of tiles.

- **Tap a tile** to open the app.
- **Swipe left or right** on the grid to go to the next or previous page. In the side layout, where the page buttons point up and down, **swipe up or down** instead. A swipe that starts on a tile doesn't open it. The `<` and `>` buttons in the bar below the grid (or the up and down buttons in the strip) do the same, and the dots show which page you're on. The pages wrap around: after the last page comes the first.
- **The mode button** in the bar switches between your **apps** and the **settings**. Its icon shows the mode it switches to.
- **Long press** an app tile to show its quick actions (see below).

### Quick actions

A long press on an app tile shows a menu with:

- **Add to favourites** or **Remove from favourites**.
- **App info**, which opens the [app's details](#app-info).
- **Uninstall**, for apps that you installed. It asks first, then removes the app and its data. Apps that are part of the firmware can't be uninstalled.

Without a touchscreen, hold the trackball or the Enter key, or press `m`. Keyboards that only report a key once, like the one of the LilyGO T-Deck, can't tell a held key from a tap, so use `m` there.

### Favourites

Favourites get a badge and are shown first, before the other apps. Add or remove one with the [quick actions](#quick-actions), or press `f` on the focused tile.

Favourites are only for apps, not for settings.

### App info

App info shows the details of an app. Open it from the [quick actions](#quick-actions), or press `i` on the focused tile.

- **The header** shows the app's icon, name and version. Apps that are part of the firmware show the version of Tactility instead.
- **Open** starts the app. It is hidden when the app can't run on this device.
- **Clear data** deletes the settings and files that the app saved, after asking. It is disabled when the app has no data.
- **Uninstall** removes an app that you installed, and its data, after asking.
- **Notifications** turns the notifications of the app on or off. It only shows for apps that sent a notification before. It is the same setting as in [Settings → Notifications](notifications.md#choosing-who-may-notify).
- **Storage** shows how much space the app and its data use. For a package with several apps, the data of all of them is counted.
- **Compatibility** shows the SDK version that an installed app was built for, and the devices and the memory that it needs, when it has such requirements. A requirement that this device doesn't meet is shown in red. When the app can't run on this device, "Not compatible with this device" is shown below the buttons.
- **About** shows the app id, the version code, the package and where it is installed.

## System menu

There are two system menus: the **Settings** (quick toggles, volume and memory) and the **Notifications**. Only one of them is shown at a time. See [Notifications](notifications.md) for the second one.

To open them:
- **Swipe down** on the statusbar, or in the side layout and with floating windows, **swipe down from the top edge** of the screen. A swipe that starts in the **left half** of the screen opens the Settings, and one that starts in the **right half** opens the Notifications.
- **Tap** the status icons in the statusbar to open the Settings.
- **Press the notifications button** in the system bars to open the Notifications.

To close it:
- **Swipe up**, or **tap** outside of the menu.
- Press **Esc** on a keyboard.
- Without a touchscreen, select the close button.

Devices without a touchscreen have a close button in the top row, and the Settings have a power off button on its right. The menu is narrower on wide landscape screens.

### Settings

- **Toggles** for Wi-Fi, location (GPS or the approximate location from the IP address), Bluetooth and Mesh. It only shows the ones that your device has (Mesh appears once it's set up, see [Mesh Networking](mesh.md)). **Long press** a toggle to close the menu and open the settings of that feature.
- **Volume** and **brightness**, when the device has sound output and a backlight that can be dimmed. A speaker button mutes and unmutes (it's filled while the sound is on), and the **-** and **+** buttons change a level in steps of 10. When there is room for two rows, both are shown below each other. With less room, only the volume is shown. A slider is shown between the buttons when a touchscreen has room for one, and otherwise the level is shown as a percentage.
- **Memory**, on devices where it is useful. A ring shows how much internal RAM is free, and a second one shows the free PSRAM when the device has it. The number inside is the free amount, in kB, MB or GB, with at most 3 digits. The ring turns amber when memory is getting low and red when it is critical (below 64 kB and 32 kB of internal RAM, or below 20% and 10% of the PSRAM). On monochrome displays, a critical ring is shown inverted. The rings are in the middle of the top row, between the close and power off buttons, and are left out when there isn't room for them.
- If the toggles don't fit, they scroll vertically.

## Keyboard, trackball and buttons

Without touch, you move a **focus** between the items on the screen, and the selected item is highlighted.

| Key | Action |
|---|---|
| Arrow keys | Move between the tiles in the grid, and between buttons in a bar or toolbar |
| Enter | Open the focused app, or press the focused button |
| `f` | Add the focused app to the favourites, or remove it (in the Launcher's apps) |
| `m` | Show the [quick actions](#quick-actions) of the focused app (in the Launcher's apps) |
| `i` | Show the [App info](#app-info) of the focused app (in the Launcher's apps) |
| Esc | Close the system menu |
| Left and right arrows | Move between the close button and the power off button in the top row of the system menu, between the toggles, and between the buttons of the volume row |

- In the Launcher, the arrow keys move through the grid in rows and columns. At the edge of the grid, they move on to the buttons in the bar.
- In the side layout, the **right** arrow key moves from the strip on the left to the app.
- The status icons can also be focused: press **Enter** on them to open the system menu. In the side layout, moving down from the status icons goes to the icons of the [open apps](#open-apps), then the notifications button, the previous and next page buttons, and the main action button.
- A trackball moves the focus like the arrow keys, and pressing it works like Enter.
- Encoders and buttons that can only step forward and backward go through the items in order.

When an app is open, the close button in its toolbar returns you to the Launcher. To hide the app instead, tap its icon in the [system bar](#open-apps). On devices without touch, the close button is focused when the app opens.

## Open apps

The system bar shows an icon for every open window, and highlights the one that you see. Icons of minimized windows are faded.

- Tap an icon to show that window.
- Tap the highlighted icon to minimize its window. The app keeps running, and you see what was below it, such as the Launcher.
- When there isn't enough room for all icons, the last one opens a list of all open windows.

Some apps only open once, such as Mesh, App Hub and the settings apps: opening them again shows the window that is already open. Others open a new window each time, such as Files, Notes and Terminal.

Round screens don't show these icons.

## Floating windows

On most devices with a screen of 4 inch or larger, **Settings → Appearance → Windows** has two ways to show apps:

- **Full screen**: you see one app at a time.
- **Floating**: you see all open apps that aren't minimized, each in its own window. This is the default.

E-paper screens and screens with a low resolution always show one app at a time.

With **Floating**, **Open apps** sets how apps start: **Maximized**, so they fill the screen, or **In a window**. Maximized is the default on screens up to 5.5 inch. It doesn't change the apps that are open already.

With floating windows:

- Tap a window to put it on top. The keyboard and the page buttons work in the window on top.
- Drag the bar at the top of a window to move it.
- Drag an edge or a corner to resize a window. Press just outside of the window. An outline shows the new size until you let go.
- The maximize button (a square) next to the close button makes the window fill the screen. Press it again to go back to the previous size.
- Apps without a bar of their own, such as games, get one from the system, and open maximized.
- The page buttons and the main action of an app, such as the keyboard button of Terminal, are in the bar at the top of its window.
- On upright screens, the system bar is a taskbar at the bottom, with the start button, the open apps, the status icons and the time. On wide screens it stays a strip at the side, with the start button at the bottom.
- Tap the status icons, or swipe over the system bar, to open the system menu. You can also swipe down from the top edge of the screen, over open windows too: start at the very edge, as lower on the bar of a window you move that window.

### Start menu

The start button, with the Tactility logo, opens the start menu. It replaces the Launcher's grid.

- Pick a category to see its apps. **Favourites** shows your favourite apps. Categories without apps are left out.
- Type in the search field to find apps and settings. With a keyboard you can start typing right away.
- The gear button opens the **Settings** app, which lists all settings by subject.
- The power button opens the [system menu](#system-menu) with the power options.
- Long press an app, or press `m` while it has the focus, to show its [quick actions](#quick-actions).
- Tap outside of the menu or press **Esc** to close it.
