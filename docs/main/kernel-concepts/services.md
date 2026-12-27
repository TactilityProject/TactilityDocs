# Services

A service is a long-running part of the system that works in the background, independent of apps. For example:

| Service | Purpose |
|---|---|
| `tactility.statusbar` | Updates the statusbar icons (Wi-Fi, battery, SD card, etc.) |
| `development-server` | The development server (`development-module`): remote shell, file transfer, and installing and running apps over the network (see [Remote Access](../user-guide/remote-access.md)) |
| `tactility.sound` | Audio input and output, volume and mute |
| `tactility.rtctime` | Keeps the system time in sync with a real-time clock |
| `tactility.memorychecker` | Warns in the statusbar when memory gets low |
| `tactility.firmwareupdate` | Checks the CDN for firmware updates and installs them (see [Software Updates](../user-guide/software-updates.md)) |
| `tactility.wifi` | Connects to known Wi-Fi networks (`wifi-module`) |
| `tactility.bluetooth`, `tactility.bluetoothpairing` | Bluetooth (`bluetooth-module`) and pairing with devices |
| `tactility.mesh` | Mesh networking (`mesh-module`) |
| `tactility.location` | Location from GPS and other providers (`location-module`) |
| `tactility.gpstime` | Sets the system time from a GPS receiver |
| `tactility.autorotate` | Rotates the display with an IMU |
| `tactility.buttonactions` | Runs the actions of hardware buttons, like the power menu |
| `tactility.languagepack` | Downloads and installs the language pack of the chosen language |
| `tactility.apphub` | The App Hub (`app-hub-module`) |

The services of the firmware are in `Tactility/Source/service/`, and those of modules in the module's folder in `Modules/`. Some only run on devices that have the hardware, e.g. `tactility.gpstime` with a GPS receiver.

## Services and apps

Apps and services both run code, but they're different:
- An **app** is started by the user (or by another app), usually has a window, and runs on its own task until it returns from `main()`.
- A **service** is started by the system, usually at boot, has no window, and keeps running in the background. It has **no task of its own**: it reacts to events, timers or requests from apps.

## Defining a service

A service is described by a `ServiceManifest` (`<service/manifest.h>` in `service-module`):

```c
struct ServiceManifest {
    const char* id;                  // unique id, e.g. "tactility.sound"
    ServiceCreate create_service;    // allocates the service's data
    ServiceDestroy destroy_service;  // frees that data
    ServiceOnStart on_start;         // optional: starts the service's work
    ServiceOnStop on_stop;           // optional: stops it
};
```

- `create_service` allocates the service's own data, and `destroy_service` frees it. The data is passed to `on_start` and `on_stop`, and can be retrieved later with `service_instance_get_data()`.
- `on_start` starts the actual work: subscribing to events, creating a timer or a task, opening a server socket, etc. It returns `ERROR_NONE` when the service started.
- `on_stop` undoes everything `on_start` did.

Within the firmware, some services are written in C++: a class derived from `tt::service::Service` with `bool onStart(ServiceContext&)` and `void onStop(ServiceContext&)`, and a `tt::service::ServiceManifest` with an `id` and `createService = create<MyService>` (`Tactility/Include/Tactility/service/`).

## Lifecycle

Services are managed by the service manager (`<service/manager.h>`):

```c
service_manager_add(&my_service_manifest, true);  // register, and start it right away
service_manager_stop("my.service");
service_manager_start("my.service");
service_manager_remove("my.service");
```

- `service_manager_add()` registers the manifest. With `auto_start`, the service is also started. It returns `ERROR_INVALID_ARGUMENT` when the id is registered already.
- `service_manager_start()` creates the service's data and calls `on_start`. It returns `ERROR_INVALID_STATE` when the service runs already or is starting or stopping, and `ERROR_RESOURCE` when `on_start` failed. The data is destroyed then.
- `service_manager_stop()` calls `on_stop` and destroys the data. It returns `ERROR_NOT_FOUND` when the service is stopped, and `ERROR_INVALID_STATE` when it is still starting or another task is stopping it.
- `service_manager_remove()` returns `ERROR_INVALID_STATE` until the service is stopped and its data is destroyed.
- `service_manager_find_instance()` finds a running service, e.g. to call its functions. The instance is deleted when the service stops, so only use it when the service can't be stopped in the meantime. `service_manager_find_manifest()` finds a registered manifest.
- `service_manager_get_state()` returns `SERVICE_STATE_STARTING`, `SERVICE_STATE_STARTED`, `SERVICE_STATE_STOPPING` or `SERVICE_STATE_STOPPED`.

The system unregisters the services that an app leaves behind when it ends, before its code is unloaded. It doesn't call their `on_stop` and `destroy_service`, so an app stops and removes its services itself.

A started service emits `KERNEL_EVENT_SERVICE_STARTED`, and a stopped one `KERNEL_EVENT_SERVICE_STOPPED`, with the service's id (see [Event Design](events.md#system-events)).

The firmware registers most of its services at startup (`Tactility/Source/InitServices.cpp`). The services of the user interface, like the statusbar, start with LVGL (`Tactility/Source/lvgl/Lvgl.cpp`).

## Doing work in a service

As a service has no task of its own, `on_start` must return quickly. For the actual work:
- **Events:** create a task that waits on a `TaskEventGroup` with your subscriptions, as described in [Event Design](events.md).
- **Periodic work:** use a timer (`<tactility/concurrent/timer.h>`). Keep the timer callback short: it runs on the shared timer task, with a small stack.
- **Requests from apps:** offer functions that apps call. They run on the calling app's task, so protect the service's data with a mutex.

`on_stop` must stop all of it, and wait until any task of the service has finished, before the service's data is destroyed.

## Storage

Like apps, services get their own folders, in `<service/paths.h>`: `service_paths_get_user_data_directory()` for files the service writes, and `service_paths_get_assets_directory()` for read-only files. `service_paths_get_user_data_path()` and `service_paths_get_assets_path()` return the path of a file in those folders. All take the service's id.
