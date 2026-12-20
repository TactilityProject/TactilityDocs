# Module

A module is a collection of [drivers](driver.md) or other functionality that can be loaded and unloaded at runtime. Modules can also export symbols for apps (see [Symbols](../app-development/symbols.md)).

```c
struct Module {
    const char* name;
    error_t (*start)(void);
    error_t (*stop)(void);
    struct Driver* const* drivers;
    const struct ModuleSymbol* symbols;
    struct ModuleInternal* internal;
};
```

There are many types of modules:
- Platform modules: Found in `Platforms/`. These contain platform drivers and optionally initialization code for the platform.
- Device modules: Found in `Devices/`. These contain device-specific drivers and optionally initialization code for a device.
- Other modules: Modules that contain specific features are found in `Modules/` (e.g. LVGL)
- The `kernel` module: registers the drivers of `TactilityKernel` and exports its symbols. `kernel_init()` starts it first.

`drivers` is an optional NULL-terminated array of driver pointers. `module_start()` calls `start` first, and then constructs and adds each driver in order. When `start` fails, no driver is added. `module_stop()` removes and destructs the drivers in reverse order, and then calls `stop`. This is the preferred way to register a module's drivers. Only reach for manual `driver_construct_add()`/`driver_remove_destruct()` calls inside `start`/`stop` for drivers that need conditional or dynamic setup.

For example:

```c
Driver* const platform_esp32_drivers[] = {
    &esp32_gpio_driver,
    &esp32_i2c_driver,
    NULL
};

struct Module platform_module = {
    .name = "platform-esp32",
    .start = NULL,
    .stop = NULL,
    .drivers = platform_esp32_drivers,
    .symbols = NULL,
    .internal = NULL
};
```

The lifecycle is as follows:

```plantuml
@startuml
[*] --> module_construct : module is created (internal fields initialized)
module_construct --> module_add : module is added and becomes discoverable
module_add --> module_start : module is started and becomes usable
module_start --> module_stop : module is stopped and is not usable anymore
module_stop --> module_remove : module is removed and stops being discoverable
module_remove --> module_destruct : module memory is cleaned up
module_destruct --> [*]
skinparam ranksep 25
skinparam padding 2
@enduml
```

Example:

```c
// Allocate memory (creates internal data)
check(module_construct(&hal_device_module) == ERROR_NONE);
// Register the module
check(module_add(&hal_device_module) == ERROR_NONE);
// Activate the module
check(module_start(&hal_device_module) == ERROR_NONE);

// The module is now active

// Stop the module. This can fail when the module is in use (see below)
check(module_stop(&hal_device_module) == ERROR_NONE);
// Deregister the module
check(module_remove(&hal_device_module) == ERROR_NONE);
// Deallocate memory (destroys internal data)
check(module_destruct(&hal_device_module) == ERROR_NONE);
```

There are shortcuts for these steps:

- `module_construct_add_start()` constructs, adds and starts a module.
- `module_ensure_added()` constructs and adds a module when needed, without starting it. Its symbols can be resolved from then on.
- `module_ensure_started()` does whatever is still needed to start a module.
- `module_ensure_destructed()` stops, removes and destructs a module.
- `module_is_started()` tells whether a module is started.

At boot, the firmware adds all its modules first, and then starts them. Some start later, when what they depend on is ready, such as the modules of services and `lvgl-module`. When a module fails to add or start, the error is logged with the module's name and the system stops.

## Resolving symbols

`module_resolve_symbol()` looks up a symbol in the `symbols` table of one module. `module_resolve_symbol_global()` looks in all modules. Both work for a module that was added with `module_add()`, also when it hasn't started yet. This is what lets the modules and apps of an [app package](../app-development/modules.md), that load early during boot, find the symbols of firmware modules that are added already but start later. A module that isn't added yet can't be found.

Calling a function of a module that hasn't started is up to the caller: its code is there, but its state isn't set up yet.

## References

A reference keeps a module from being stopped, removed or destructed. It matters for modules that are loaded at runtime, the [modules from an app package](../app-development/modules.md): their binary is unloaded when the package is uninstalled, and code that still points into it would crash. Hold a reference for as long as you use the functions or data of such a module.

Built-in modules are linked into the firmware, so their code is always in memory. Code that calls their functions directly doesn't need a reference. They can still be stopped, and it is up to the code that stops them to deal with their users (for example, the Terminal app stops LVGL on purpose).

There are two kinds of references:

- A use reference keeps a module running. `module_get()` takes one on a started module and `module_put()` releases it. `module_resolve_symbol_global_get()` resolves a symbol and takes the reference in the same step, so the module can't stop in between.
- A code reference only keeps a module added, so its code stays in memory. It doesn't keep the module running. `module_get_code()` takes one on an added module and `module_put_code()` releases it. `module_resolve_symbol_global_get_code()` resolves a symbol and takes a code reference in the same step.

The ELF loader of the ESP32 takes a code reference on every module whose symbols an app or a package module uses, built-in modules included, and releases them when that binary is unloaded. So an app can stop a built-in module it was linked against on purpose, e.g. to take over the device it drives, and start it again later. Modules from packages are the exception: there a code reference also keeps the module running, so the user can't stop it from Kernel settings while an app uses it. You only call `module_get()` and `module_put()` yourself when you look up functions at runtime, like an app that must start without the module it needs.

`module_stop()` returns `ERROR_RESOURCE_BUSY` and leaves the module running when:
- something holds a use reference on it, also when the module hasn't started,
- it came from a package and something holds a code reference on it, or
- one of its [drivers](driver.md) is bound to a device.

The check and the refusal of new references or binds are one atomic step. Nothing can use the module in between, and a refused stop doesn't leave a driver removed.

A module that hasn't started, or has stopped, is still added, so its symbols can still be resolved and referenced. `module_remove()` therefore also returns `ERROR_RESOURCE_BUSY` while a use or code reference is held, and the module stays added. `module_ensure_destructed()` fails with the same error.

## Modules from packages

A [package](../app-development/modules.md) can contain modules. They are marked as external, which `module_is_external()` returns. `module_set_external()` sets the flag on a constructed module, until it is destructed. The modules of the firmware are never external.
