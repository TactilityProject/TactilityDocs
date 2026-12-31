# App Development - Fundamentals

Tactility has 2 types of apps: internal ones and external ones. The main logic is the same, but internal apps have access to more functionality. External apps can either be a plain binary (an `.elf` file, or an `.so` file on the simulator), or they can be packaged together with assets into an `.app` archive.

Functions and variables in an app's binary are referred to as "symbols". When you build an app, it contains all the symbols
of that app itself, but you're likely also using external dependencies such as libc or a kernel module (e.g. `lvgl-module`, `app-module`).

The app refers to these symbols, but they don't actually exist inside its binary. When the app is loaded onto a device, a Tactility subsystem maps these symbols from the main firmware into the app. This mechanism is comparable to attaching a dynamically linked library where Tactility is the one facilitating the "library" functions.

## Device Firmware

The device firmware contains the main operating system, including symbol mappings for apps:

It exposes a limited set of functions to the apps. It stores a map that ties a function pointer to a function name. Function names are stripped by the ESP-IDF build system, so we have to manually map them. Each [kernel module](../kernel-concepts/module.md) declares its own symbol table (a `ModuleSymbol` array built with `DEFINE_MODULE_SYMBOL`), which is hard-wired into the firmware - see [Symbols](symbols.md) for how to add one.

## TactilitySDK

TactilitySDK exposes symbol interfaces/names to the apps:

It includes headers for `app-module`, `lvgl-module`, TactilityKernel and more. It exposes this functionality to apps. Linking with the app happens dynamically, so its symbols are not embedded statically into the app.

### SDK modules

An app gets the headers of TactilityKernel and `app-module` by default. List every other module that it uses in the `REQUIRES` of `tactility_component_register()` in `main/CMakeLists.txt`, e.g. `lvgl-module` and `lvgl-window-manager-module` for an app with a window:

```cmake
tactility_component_register(
    SRCS ${SOURCE_FILES}
    REQUIRES lvgl-module lvgl-window-manager-module
)
```

Without it, the build doesn't find the module's headers.

## App Packages

Apps are usually distributed as a package: a file with an `.app` extension. This is a tar file that contains:
- The package manifest (`manifest.properties`): metadata such as the package id, its version and the apps it contains (see [Manifest.properties](#manifestproperties))
- The binaries, one per app, per module and per target platform, under `bin/<platform>/<binary>.elf` (e.g. `bin/esp32s3/helloworld.elf`). Builds for Linux (the simulator and [Linux Desktop](../user-guide/linux-desktop.md)) use `.so` instead of `.elf`, under `bin/linux-x86_64/` or `bin/linux-aarch64/`.
- An optional `assets/` folder
- An optional icon for the launcher: `icon.svg` and `icon_mono.svg` (see [Icons](#icons))

A package can contain more than one app. For example, a game and its settings app can be installed and updated together.

A package that has binaries must have the ones for the platform of the device. Otherwise, installing is refused (the App Hub shows "Not compatible with this device"), whatever `target.platforms` says. An empty `bin/<platform>/` folder doesn't count.

A package can also contain kernel modules, for functionality that runs in the background and that apps can use. See [Modules in a Package](modules.md).

App executables only contain the symbols defined by its own source files. All other symbols must be present in the main firmware **and** exposed explicitly by a kernel module's symbol table.

Some notable behaviours:
- Every app instance gets its own dedicated task for its entire lifetime; starting an app never asks another app to give up its task, so multiple instances (of the same or different apps) can run at once.
- Apps are started with `app_start_with_context()` (see [Starting apps](#starting-apps)), and close themselves by simply returning from their `main()` function.
- An app can start another app as a modal child and receive its result back.
- An app can be started with parameters (`argc`/`argv`, passed to its `main()`).

## Apps starting apps

Let's look at a scenario where an app launches another app for a result:

1. `first` app starts `second` with itself as the parent (see [App results](#app-results)): `second` app starts, `first`'s window is buried.
2. `second` app returns from `main()`: its task exits.
3. `first` app receives an `APP_EVENT_RESULT` event with `second`'s return value, and calls `app_manager_stop()` on `second`'s instance id to fully reap it.

## Writing a Hello World app

An app is a C (or C++) program with a `main(int argc, char* argv[])` entry point, modelled on a regular C program's `main()`.
A very basic one has a `main()` that prints and returns:

```c
#include <stdio.h>

int main(int argc, char* argv[]) {
    printf("Hello, world!\n");
    return 0;
}
```

There should also be a `main/CMakeLists.txt`, which registers the app's sources with the SDK. This app only uses libc, so it needs no `REQUIRES` (see [SDK modules](#sdk-modules)):

```cmake
include("$ENV{TACTILITY_SDK_PATH}/TactilitySDK.cmake")

file(GLOB_RECURSE SOURCE_FILES Source/*.c*)
tactility_component_register(SRCS ${SOURCE_FILES})
```

And a `manifest.properties` (see [Manifest.properties](#manifestproperties) below for details):

```properties
manifest.version=0.3
target.sdk=0.9.0
target.platforms=esp32,esp32s3,esp32p4,esp32s31
id=tactility.helloworld
version.name=0.1.0
version.code=1
name=Hello World
app.0.id=tactility.helloworld
app.0.name=Hello World
app.0.binary=helloworld
```

This app returns immediately after printing, so it starts and closes itself right away. It never blocks or reacts to events. See [Apps with events](#apps-with-events) below for a long-running app that stays open.

## Apps with events

A long-running app blocks on a `TaskEventGroup` instead of returning immediately. This is a caller-owned event group (no heap allocation) that lets a task wait on several independent event sources. It doesn't only wait for events about its own lifecycle, but also from other systems such as `wifi_event`. It waits with a single blocking call, instead of a separate wait per source. Each event source claims its own bit in the group when you subscribe to it (`app_event_subscribe()`, `event_subscribe_queue()`, etc.), and `task_event_group_wait_any()` wakes as soon as any claimed bit is signalled. After waking, drain each source you subscribed to with its own poll function (`app_event_poll()`, `event_poll()`, etc.). A single wake can mean multiple sources have events waiting.

Below is the minimal shape - an app with no window at all (e.g. a background/headless app). See [Writing an app with a window](#writing-an-app-with-a-window) below for the common case of an app with a UI.

```c
#include <app/event.h>

#include <tactility/check.h>

int main(int argc, char* argv[]) {
    struct TaskEventGroup event_group = {0};
    task_event_group_construct(&event_group);

    struct AppEventSubscription sub = {0};
    check(app_event_subscribe(&sub, &event_group) == ERROR_NONE);

    bool should_close = false;
    while (!should_close) {
        task_event_group_wait_any(&event_group, NULL, portMAX_DELAY);

        struct AppEvent event;
        while (app_event_poll(&sub, &event) == ERROR_NONE) {
            if (event.type == APP_EVENT_CLOSE) {
                should_close = true;
                break;
            }
        }
    }

    check(app_event_unsubscribe(&sub) == ERROR_NONE);
    task_event_group_destruct(&event_group);

    return 0;
}
```

## Signals

Apps get POSIX signals (`<app/signal.h>`). The pid of a signal is the `AppInstanceId` of the app instance, which `getpid()` returns. `kill(pid, sig)` and `app_signal_send(app_instance_id, sig)` send a signal. `raise(sig)` only signals the calling app instance, never the device.

An app with an event subscription (`app_event_subscribe()`) gets the signals as events. Its `signal()` handlers aren't used:
- `SIGTERM` arrives as `APP_EVENT_CLOSE`.
- Any other signal arrives as `APP_EVENT_SIGNAL`, with the signal number in `event.signal.sig`.

```c
#include <signal.h>

if (event.type == APP_EVENT_SIGNAL && event.signal.sig == SIGINT) {
    should_close = true;
}
```

Other apps get the signal on their own task at their next libc call: their `signal()` handlers run, or the app ends (as `exit(128 + sig)`) for a signal without a handler that ends a program. A blocking read, write, poll or sleep returns -1 with `errno` `EINTR`.

### Ctrl+C

The shell sends `SIGINT` to the app that it runs when the user presses Ctrl+C, and drops the key. This follows the `ISIG` flag of the app's terminal input, which is set by default. An app that reads Ctrl+C as a key (an editor or a game) clears `ISIG` on its stdin:

```c
#include <termios.h>
#include <unistd.h>

struct termios settings;
if (tcgetattr(STDIN_FILENO, &settings) == 0) {
    settings.c_lflag &= ~ISIG;
    tcsetattr(STDIN_FILENO, TCSANOW, &settings);
}
```

It then reads Ctrl+C as the character `0x03`. A program that runs other apps and forwards keys to them sends `SIGINT` for Ctrl+C when `app_signal_is_isig_set()` is true for that app.

Ctrl+C also ends the script that runs the app, with status 130, unless the app read keys after Ctrl+C. Scripts also end when their terminal is closed (`SIGHUP`) or on `SIGTERM`, and pass these signals on to the app that they run.

## FreeRTOS functions

`vTaskDelete(NULL)` and `pthread_exit()` on the app's own task (the one that runs `main()`) end the app with status 0, like `exit(0)`.

## Crashes

`abort()`, a failed `assert()`, a failed `check()`, a failed `new` and an error for which the C++ standard library would throw an exception (e.g. `std::vector::at()` with a wrong index) on the app's own task (the one that runs `main()`) end only the app, like `exit(134)`. On any other task, such as LVGL event callbacks or tasks that the app created, and in functions that the window manager calls, such as `create_widgets`, they restart the device, like any other crash in app code (for example a null pointer access). After such a crash, the boot menu names the app and offers [safe mode](../user-guide/safe-mode.md).

## What the system cleans up

When an app ends, also through `exit()`, `abort()` or a signal, the system removes what it left behind: its windows and dialogs, its overlay, its event subscriptions, its kernel, FreeRTOS and LVGL timers, and its tasks. Tasks get a second to end by themselves and are deleted after that. A task that holds a mutex gets another second to release it. A warning in the log says what was left behind.

Clean up in your app anyway. The system doesn't cover LVGL animations, `lv_async_call()`, widgets that you put on the top layers of LVGL, locks that a deleted task held, or subscriptions made with deprecated functions such as `wifi_event_subscribe()`. Memory and files are only released with `app.<index>.cleanup=true`.

## Writing an app with a window

Most apps show a UI, and follow the same shape as [Apps with events](#apps-with-events) above, with one addition: opening a window and building its widgets.

1. Looks up its own instance id with `app_scheduler_current_app_id()`.
2. Subscribes to app-lifecycle events with `app_event_subscribe()`.
3. Opens its window with `window_manager_open()`.
4. Blocks in a loop on `task_event_group_wait_any()`. After every wake-up it builds the widgets if the window is empty (`window_manager_begin()` and `window_manager_end()`), and drains events with `app_event_poll()`, until it sees `APP_EVENT_CLOSE`.
5. Tears down (`window_manager_close()`, `app_event_unsubscribe()`) and returns.

```c
#include <app/event.h>
#include <app/manager.h>
#include <app/scheduler.h>

#include <lvgl_window_manager/window_manager.h>

#include <tactility/check.h>

#include <lvgl.h>

static void create_widgets(lv_obj_t* parent, AppInstanceId app_instance_id) {
    lv_obj_t* toolbar = window_manager_toolbar_create(parent, app_instance_id, "Title");
    lv_obj_align(toolbar, LV_ALIGN_TOP_MID, 0, 0);

    lv_obj_t* label = lv_label_create(parent);
    lv_label_set_text(label, "Hello, world!");
    lv_obj_align(label, LV_ALIGN_CENTER, 0, 0);
}

int main(int argc, char* argv[]) {
    AppInstanceId app_instance_id = app_scheduler_current_app_id();

    struct TaskEventGroup event_group = {0};
    task_event_group_construct(&event_group);

    struct AppEventSubscription sub = {0};
    check(app_event_subscribe(&sub, &event_group) == ERROR_NONE);

    WindowId window = 0;
    // Without a window the app has no way to close, so it ends
    bool should_close = window_manager_open(app_instance_id, &event_group, &window, NULL) != ERROR_NONE;
    while (!should_close) {
        task_event_group_wait_any(&event_group, NULL, portMAX_DELAY);

        struct WindowContent content;
        if (window_manager_begin(window, &content)) {
            // The window is empty the first time, and after another app covered it
            if (content.is_new) {
                create_widgets(content.root, app_instance_id);
            }
            window_manager_end(window);
        }

        struct AppEvent event;
        while (app_event_poll(&sub, &event) == ERROR_NONE) {
            if (event.type == APP_EVENT_CLOSE) {
                should_close = true;
                break;
            }
        }
    }

    window_manager_close(window);
    check(app_event_unsubscribe(&sub) == ERROR_NONE);
    task_event_group_destruct(&event_group);

    return 0;
}
```

The window manager deletes the window's widgets when another window covers it, and your app builds them again when it comes back. See [Windows](ui.md#windows) for the details. Anything that uses the widgets, such as an `lv_timer`, must stop when they're deleted (e.g. from an `LV_EVENT_DELETE` callback on one of the widgets), not only when `main()` ends.

## Developing with the simulator

The [simulator](../os-development/simulator.md) runs Tactility on your computer (Linux, or WSL on Windows). Building and testing an app there is much faster than flashing and testing on a device, and it's easier to debug.

1. Add the platform of your computer to the app's `target.platforms` in `manifest.properties`: `linux-x86_64` or `linux-aarch64`.
2. Start the simulator with `./tt simulator`, which downloads the simulator of your app's SDK version, and turn on the development server in its Settings app (Settings -> Development).
3. Build, install and run the app on the simulator, just like on a device, with `localhost` as the host:
   ```bash
   ./tt app bir --host localhost --architecture linux-x86_64
   ```

Test on a real device before releasing your app, as some things only exist there or behave differently on hardware, such as a device's specific drivers, its memory limits and its display.

## Manifest.properties

The `manifest.properties` file describes the package and the apps in it. It uses flat dot-notation, with one `key=value` pair per line:

```properties
manifest.version=0.3
target.sdk=0.9.0
target.platforms=esp32,esp32s3,esp32p4,esp32s31
id=tactility.helloworld
version.name=0.1.0
version.code=1
name=Hello World
description=Shows a greeting
app.0.id=tactility.helloworld
app.0.name=Hello World
app.0.binary=helloworld
```

### Package properties

- `manifest.version`: required manifest format version: `0.3`
- `target.sdk`: version of the Tactility SDK that the package is built for (e.g. `0.9.0`). Required, unless the project sets it in `tactility.properties` (see [The tt Tool](tt.md#sdk-version-of-a-project)): `tt` then adds it to the built package. An installed app runs on firmware with the same major version (major and minor before 1.0.0) that isn't older, ignoring the patch version (see [Release Channels](../release-channels.md#compatibility)).
- `target.platforms`: required comma-separated list of the platforms to build for: `esp32`, `esp32s3`, `esp32p4`, `esp32s31` and, for the simulator and [Linux Desktop](../user-guide/linux-desktop.md), `linux-x86_64` and `linux-aarch64`. `all` stands for every platform that the SDK is installed for. The value has at most 64 characters, so use `all` rather than listing every platform
- `id`: required package id (e.g. `tactility.helloworld`)
- `version.name`: required version text (e.g. `0.1.0`)
- `version.code`: required version number, which must increase with every release
- `name`, `description`: optional package name and description, for app stores
- `description.short`: a description of at most 32 characters, which App Hub shows in its list. Required to publish the package to an [App Hub CDN](../app-hub-cdn/overview.md)
- `requires.device.id`: optional comma-separated list of device ids (matching folder names under `Devices/`) this package is restricted to
- `requires.ram`: optional minimum amount of RAM, in whole megabytes with an `M` suffix (e.g. `2M`)

### Module properties

A package can have modules (see [Modules in a Package](modules.md)). Each one has a `module.<index>.` property, numbered from `0` without gaps:

- `module.<index>.binary`: required name of the module's binary, without extension. It's installed as `bin/<platform>/<binary>.elf`.

A package needs at least one app or one module.

### App properties

Each app in the package has an `app.<index>.` block, numbered from `0` without gaps:

- `app.<index>.id`: required app id. For a package with a single app, this is usually the same as the package id.
- `app.<index>.name`: required app name, as shown in the launcher
- `app.<index>.binary`: required name of the app's binary, without extension. It's installed as `bin/<platform>/<binary>.elf`.
- `app.<index>.stack.depth`: optional stack depth in words for the app's task, at most 65535. Without it, the app gets the scheduler's default, which is conservative. Set it if your app needs more.
- `app.<index>.hidden`: optional boolean that hides the app from the launcher, the Settings app and the shell commands, e.g. for an app that's only started by another app. Defaults to `false`.
- `app.<index>.headless`: optional boolean for apps without a window. They can be started when no UI is available. A headless app is listed as a shell command instead of in the launcher. Defaults to `false`.
- `app.<index>.extensions`: optional comma-separated list of the file extensions that the app opens, without dots, e.g. `txt,md`. Case is ignored. Each extension has at most 15 letters and digits, and the whole list at most 63 characters. Requires manifest version `0.3`. See [Opening files](#opening-files).
- `app.<index>.singleInstance`: optional boolean that makes opening the app show its running window instead of starting another instance. Defaults to `false`. See [Single instance](#single-instance).
- `app.<index>.category`: optional group of the app in the start menu: `games`, `network`, `media`, `productivity`, `tools`, `development`, `electronics` (for things wired to the board, such as an I2C scanner), `system` or `other`. Defaults to `other`, which is also used when the firmware doesn't know the value.
- `app.<index>.cleanup`: optional boolean that makes Tactility also release the memory, open files and directories that the app leaked when it ends. It doesn't cover sockets, `dup()` or LVGL objects. Don't use it when the app hands memory or files over to the system, as they would be released twice. Defaults to `false`.

### Single instance

By default, every time that the user opens an app, a new instance starts with a window of its own. With `app.<index>.singleInstance=true`, opening an app that is running shows its window instead.

A single instance is generally a good pick when:

- The app holds a radio, port or audio device, e.g. Camera, Serial Console, NFC Tool or Audio Recorder. A second instance can't use the hardware while the first one has it, or both disturb each other.
- The app shows one set of data, e.g. Calendar, Todo List, Weather or a settings app. A second instance shows the same data, and changes in one window can overwrite those of the other.

Keep the default when every window has a subject of its own, e.g. a file, a folder, a chat or a shell session: Files, Notes, Terminal and Image Viewer.

The property applies to apps that the user opens, e.g. from the launcher. The shell and `app_start_with_context()` still start another instance, so an app that holds hardware must handle that the hardware is in use. An app that opens another app for the user can call `window_manager_start_app()`, which follows the property.

### Translated names

The names and descriptions can have translations, with the locale as a suffix (`de` or `de-DE`):

```properties
app.0.name=Hello World
app.0.name.de=Hallo Welt
name.de=Hallo Welt
description.de=Zeigt einen Gruß
description.short.de=Zeigt einen Gruß
```

- `app.<index>.name.<locale>`: the app name that the launcher shows in that language. The exact locale is used first, then the language. Requires manifest version `0.3`.
- `name.<locale>`, `description.<locale>` and `description.short.<locale>`: the package texts in that language, for App Hub. They have the same limits as the English texts.

See [Localisation](localisation.md) for the texts in your code.

### Binaries and older manifests

In a package with more than one binary, each binary is built from its own subdirectory, named after its `app.<index>.binary` or `module.<index>.binary`.

The older `0.2` manifest format, with a single app described by `app.id`, `app.name`, `app.version.name` and `app.version.code`, is still supported.

## Starting apps

`app-module` starts apps in two steps, via `app/start.h`:
1. Create an `AppStartContext`, e.g. with `app_start_context_from_id()` for an installed app.
2. Optionally configure it, then start it with `app_start_with_context()`.

```c
#include <app/start.h>

struct AppStartContext context;
if (app_start_context_from_id("tactility.helloworld", &context) == ERROR_NONE) {
    AppInstanceId instance_id = 0;
    app_start_with_context(&context, &instance_id);
}
```

The context can be configured before starting:
- `app_start_context_set_arguments_ext(&context, argc, argv)` or `app_start_context_set_arguments(&context, arguments)`: parameters for the app's `main()`. The strings only need to stay alive for the duration of `app_start_with_context()`, which makes its own copy.
- `app_start_context_set_parent(&context, parent_instance_id)`: start the app as a modal child that reports its result back (see [App results](#app-results)).
- `app_start_context_set_streams(&context, bindings, count)`: capture the app's output (see [Receiving more than an int32_t](#receiving-more-than-an-int32_t)).
- `app_start_context_set_environment(&context, environment)`: environment variables, as a `NULL`-terminated array of `KEY=VALUE` strings.
- `app_start_context_set_stack(&context, stack)`: override the task's stack configuration.

Plain binaries that aren't installed are started with `app_start_context_for_location()` instead.

The older `app_start()`, `app_start_for_result()`, `app_start_with_streams()` and `app_start_for_result_with_streams()` functions of `app/start.h`, and the `app_execute*()` functions of `app/execute.h`, are deprecated.

## Opening files

An app that lists extensions in `app.<index>.extensions` handles files with those extensions. The extensions are registered when the app is installed, and when Tactility starts. The Files app then shows these files and opens them with the app.

The app receives the path of the file as its only argument, in `argv[0]`:

```c
int main(int argc, char* argv[]) {
    if (argc > 0) {
        printf("Opening %s\n", argv[0]);
    }
    // ...
}
```

To open a file with the app that handles it, call `app_start_file()` from `app/start.h`. It returns `ERROR_NOT_FOUND` when no app handles the extension:

```c
#include <app/start.h>

AppInstanceId instance_id = 0;
if (app_start_file("/sdcard/notes/todo.txt", &instance_id) == ERROR_NOT_FOUND) {
    // No app opens .txt files
}
```

`app_manager_find_file_handler()` from `app/manager.h` only looks up the app id, without starting it. When several apps handle the same extension, the app with the lowest app id is used.

An app can also change its extensions while it runs, with `app_manager_set_file_extensions(app_id, "txt,md")`. It replaces the registered list, and an empty string removes it. The change lasts until the app is removed or Tactility restarts, when the manifest applies again.

## App results

An app can be started as a modal child that reports back to its parent, by setting the parent on its start context:

```c
struct AppStartContext context;
if (app_start_context_from_id(child_id, &context) == ERROR_NONE) {
    app_start_context_set_parent(&context, app_instance_id);
    AppInstanceId child_instance_id = 0;
    app_start_with_context(&context, &child_instance_id);
}
```

When the child's `main()` returns, its parent receives an `APP_EVENT_RESULT` event carrying the child's return value. By convention: `0` = Ok, `1` = Cancelled, `2` = Error.

## Receive a result from an app

The parent app receives an `APP_EVENT_RESULT` event through its own `app_event_poll()` loop (the same one draining `APP_EVENT_CLOSE`):

```c
struct AppEvent event;
while (app_event_poll(&sub, &event) == ERROR_NONE) {
    if (event.type == APP_EVENT_RESULT) {
        int32_t result = event.result.result;
        // ...
        app_manager_stop(event.result.launch_id);
    }
}
```

`event.result.launch_id` is the child's instance id. After handling the result, call `app_manager_stop()` on it to fully reap the child.

### Receiving more than an `int32_t`

`event.result.result` only carries a single `int32_t`. If the child needs to hand back more - picked text, a file path - bind one or more `struct AppStreamBinding`s to the start context. They redirect the child's own `stdout` (or another fd) into an `AppStream` you own, for the whole lifetime of the child's task:

```c
#include <app/stream.h>

struct AppStream stream = {0};
uint8_t buffer[256];
struct AppStreamBinding binding = {
    .producer_fd = STDOUT_FILENO,
    .stream = &stream,
    .buffer = buffer,
    .buffer_capacity = sizeof(buffer),
    .event_group = &event_group,
    .alias_fd = -1, // no second fd: must be set explicitly, as 0 is stdin
};

struct AppStartContext context;
if (app_start_context_from_id(child_id, &context) == ERROR_NONE) {
    app_start_context_set_parent(&context, app_instance_id);
    app_start_context_set_streams(&context, &binding, 1);
    AppInstanceId child_instance_id = 0;
    app_start_with_context(&context, &child_instance_id);
}
```

The binding is set up before the child starts, so anything the child `printf()`s (or `write()`s) to `stdout` during its run is captured into `stream` instead of reaching the console. Once `APP_EVENT_RESULT` arrives, read whatever was captured, then unsubscribe:

```c
if (event.type == APP_EVENT_RESULT) {
    if (event.result.result == 0) { // Ok
        char destination[sizeof(buffer)];
        size_t length = app_stream_read(&stream, destination, sizeof(destination));
        // destination[0..length) now holds whatever the child wrote to its own stdout
    }
    app_stream_unsubscribe(&stream);
}
```

Call `app_stream_unsubscribe()` exactly once, regardless of the result - on a non-`Ok` result there's nothing to read, but the stream still needs releasing.

## System dialogs

The dialog apps are deprecated and will be removed. Use the window manager's [dialogs](ui.md#dialogs) instead: they show over your own window, with a result function, and don't need a child app.

| Deprecated app | Replacement |
|---|---|
| `tactility.alertdialog` | `window_manager_alert_dialog()` |
| `tactility.inputdialog` | `window_manager_input_dialog()` |
| `tactility.selectiondialog` | `window_manager_selection_dialog()` |
| `tactility.fileselection` | `window_manager_file_dialog()` (see [File dialog](ui.md#file-dialog)) |

## Icons

A package can have an icon that the launcher shows in the Apps tab. Put the SVG files next to `manifest.properties` in the project root:

```
HelloWorld/
├── manifest.properties
├── icon.svg          (optional, colour icon)
├── icon_mono.svg     (optional, single colour icon for monochrome displays)
└── ...
```

`tt app build` copies them to the root of the `.app` package. Nothing in `manifest.properties` refers to them: they are found by name.

- `icon.svg` is the colour icon. It keeps its own colours.
- `icon_mono.svg` is for monochrome displays and the monochrome theme. Only its shape counts: the launcher paints it in the theme's icon colour and keeps its transparency, so draw it in a single colour on a transparent background. Don't add a background tile: it would turn into one solid block.

The launcher picks the variant that matches the theme, and uses the other one when that file is missing or can't be read. A colour icon on a monochrome theme isn't tinted. A mono icon on a colour theme is painted in the theme's icon colour. Without either file, the app gets the default icon.

Some things to know:
- The icon is one picture for the whole package, so all the apps in a package share it.
- It's scaled to fit a square, with the aspect ratio kept and centered. Draw it on a square canvas (e.g. `viewBox="0 0 96 96"`).
- Paths, basic shapes, strokes, transforms and gradients work. Text, filters and masks don't. Convert text to paths in your drawing tool.
- Keep the file small. It is parsed when the launcher starts, and the result is kept in memory.
- A newly installed or removed package updates the launcher without a restart.

The [Material Symbols](https://fonts.google.com/icons) icons are a good source for single colour icons. Download them as SVG. For design guidelines, see [Icons](icons.md).

## Assets

The files of the optional `assets/` folder in the project root are packaged with the app. See [Storage and Settings](storage.md#your-apps-folders) for how to find them, and for the folder where your app writes its own files.
