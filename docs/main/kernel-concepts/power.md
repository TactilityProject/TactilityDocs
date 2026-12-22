# Power

`tactility/power.h` (TactilityKernel) changes the power state of the whole system: restart, power off and sleep. The hardware that performs an action is a power controller device. See ADR 0027 for the reasoning.

## Actions

| Action | What happens | Returns |
|---|---|---|
| `POWER_ACTION_RESTART` | Reboots a device, or starts Tactility again on a computer | Typically not |
| `POWER_ACTION_POWER_OFF` | Turns the system off | Typically not |
| `POWER_ACTION_SUSPEND` | Sleeps with the RAM kept, and resumes where it left off when a wake source is used | After waking up |
| `POWER_ACTION_LIGHT_SLEEP` | Pauses the CPU until a wake source is used or the wake time passed | After waking up |
| `POWER_ACTION_DEEP_SLEEP` | Sleeps with the RAM lost: waking up boots the system | Not |

```c
bool power_is_supported(enum PowerAction action);
bool power_is_supported_with_wake_time(enum PowerAction action);
error_t power_request(enum PowerAction action, uint32_t wake_after_ms);
enum PowerWakeCause power_get_wake_cause(void);
```

- `wake_after_ms` ends a sleep after that time. 0 wakes only from the other wake sources, like a button. RESTART and POWER_OFF ignore it.
- `power_is_supported()` tells whether an action can be performed without a wake time. Check `power_is_supported_with_wake_time()` before a sleep with a wake time.
- SUSPEND and LIGHT_SLEEP block the caller until the system woke up. Don't call them from the LVGL thread.
- `power_request()` returns:
  - `ERROR_NOT_SUPPORTED` when nothing can perform the action
  - `ERROR_RESOURCE_BUSY` while another action is in progress
  - `ERROR_OUT_OF_MEMORY` when the prepare event couldn't be delivered, so the action wasn't performed
  - the error of the last power controller when they all failed

```c
if (power_is_supported(POWER_ACTION_RESTART)) {
    power_request(POWER_ACTION_RESTART, 0);
}
```

## Wake cause

`power_get_wake_cause()` tells what ended the last sleep:

| Cause | Meaning |
|---|---|
| `POWER_WAKE_CAUSE_NONE` | The system didn't wake from a sleep: it started after a power on or reset, or hasn't slept since |
| `POWER_WAKE_CAUSE_TIMER` | The wake time passed |
| `POWER_WAKE_CAUSE_PIN` | A wake pin became active |
| `POWER_WAKE_CAUSE_OTHER` | A wake source that has no cause of its own |

After a DEEP_SLEEP, it is the cause of the wakeup that booted the system. After a SUSPEND or LIGHT_SLEEP, it is valid once `power_request()` returned. On ESP32, use it instead of `esp_sleep_get_wakeup_cause()`.

Apps with a UI usually start the `shutdown` app instead (`<Tactility/app/shutdown/Shutdown.h>`), which also shows a screen on displays that keep their image when the device is off.

## Events

`power_request()` emits system events (see [Event Design](events.md#system-events)) with a `struct PowerEvent`:

```c
struct PowerEvent {
    enum PowerAction action;
    enum PowerWakeCause wake_cause; // for KERNEL_EVENT_POWER_RESUMED, otherwise POWER_WAKE_CAUSE_NONE
};
```


1. `KERNEL_EVENT_POWER_PREPARE`, synchronously, before the action. Drivers prepare their hardware, e.g. a display that keeps showing its last frame after the CPU stopped blanks itself.
2. `KERNEL_EVENT_POWER_RESUMED` after a SUSPEND or LIGHT_SLEEP returned, and after any action failed. Drivers restore what they changed on the prepare event.

A driver that changes its hardware on `KERNEL_EVENT_POWER_PREPARE` restores it on `KERNEL_EVENT_POWER_RESUMED`. Both events carry the action, so a driver can act on the ones it cares about only:

```c
static void on_power_prepare(const void* source, const void* data, size_t size, void* context) {
    const struct PowerEvent* power = (const struct PowerEvent*)data;
    if (power->action != POWER_ACTION_DEEP_SLEEP) {
        return;
    }
    // Put the panel to sleep
}

// In start_device(), with the subscription kept in the driver data
event_subscribe_callback(system_event_channel(KERNEL_EVENT_POWER_PREPARE), NULL, on_power_prepare, device, &internal->power_prepare_subscription);

// In stop_device()
event_unsubscribe(internal->power_prepare_subscription);
```

No events are emitted when the action isn't supported. When the prepare event can't be delivered, the action is cancelled: drivers that didn't get to prepare must not lose power.

## Power controllers

A power controller is a device of type `POWER_CONTROLLER_TYPE` (`tactility/drivers/power_controller.h`):

```c
struct PowerControllerApi {
    bool (*supports)(struct Device* device, enum PowerAction action);
    error_t (*request)(struct Device* device, enum PowerAction action, uint32_t wake_after_ms);
    uint32_t (*get_wake_sources)(struct Device* device, enum PowerAction action); // optional
    enum PowerWakeCause (*get_wake_cause)(struct Device* device); // optional
};
```

- `power_request()` tries the ready controllers that support the action, in the order of the devices, until one succeeds.
- For a sleep, it only uses controllers that can end it: with `POWER_WAKE_SOURCE_TIMER` when `wake_after_ms` isn't 0, and with another wake source (`POWER_WAKE_SOURCE_PIN` or `POWER_WAKE_SOURCE_OTHER`) when it is 0.
- `get_wake_sources()` returns the `PowerWakeSource` flags of a supported sleep. `NULL` means `POWER_WAKE_SOURCE_TIMER | POWER_WAKE_SOURCE_OTHER`.
- `get_wake_cause()` returns what ended the last sleep of this controller. `NULL` means `POWER_WAKE_CAUSE_NONE`.
- It holds a reference to the device but no lock while it calls these functions.
- `request()` returns `ERROR_NOT_SUPPORTED` for an action that it can't handle.

A chip with more functions adds a power controller as a child device next to its other children, e.g. a PMIC next to its power supply. The power supply then returns false from `supports_power_off()`.

| Controller | Actions |
|---|---|
| `espressif,esp32-power` | RESTART. Added by `platform-esp32` to every ESP32 device. |
| `espressif,esp32-sleep` | SUSPEND, LIGHT_SLEEP and DEEP_SLEEP. Every ESP32 board has one (`sleep0`), see below |
| PMICs (AXP192, AXP2101, BQ25896, SY6970, M5PM1) and board power drivers | POWER_OFF |
| `gpio-power-off` | POWER_OFF, by asserting a request line of a power controller chip |
| `tactility,linux-power` | RESTART and POWER_OFF, and SUSPEND in kiosk mode when the kernel can suspend to RAM. See [Linux Desktop](../os-development/linux-desktop.md). |

## ESP32 sleep and wake sources

Every ESP32 board has a `sleep0` node (`espressif,esp32-sleep`) from the `.dtsi` file of its MCU (see [Devicetree](devicetree.md#includes-and-overrides)). Without wake pins, it only sleeps with a wake time. A board adds the pins that wake it:

```dts
&sleep0 {
    wakeup-gpios = <&gpio0 6 GPIO_FLAG_ACTIVE_LOW>;
};
```

- **Deep sleep**: the pins are EXT1 wake sources (EXT0 for an active-low pin on the ESP32). Waking up boots the system.
- **Suspend and light sleep**: the pins are GPIO wake sources. The interrupt type of the pin's owner is restored after waking, and its interrupt is enabled again when it had one, so the owner must accept an interrupt after a sleep.
- A nonzero `wake_after_ms` adds a timer wake source.
- Before sleeping, the driver waits up to 2 seconds until the pins are released, as an active pin wakes the system right away.

The pins:

- must be RTC capable pins of the ESP32 itself, not of an IO expander
- must share the same active level. The ESP32 supports only one active-low pin.
- aren't acquired, so another driver (e.g. the button on the same pin) owns them while the system is awake

## Deprecated APIs

These keep working, and are marked deprecated with `__attribute__((deprecated))`:

| Deprecated | Use |
|---|---|
| `system_restart()`, `system_restart_is_supported()` | `power_request(POWER_ACTION_RESTART, 0)`, `power_is_supported(POWER_ACTION_RESTART)` |
| `system_restart_set_function()` | A power controller that supports RESTART |
| `sleep_controller_deep_sleep()`, `SLEEP_CONTROLLER_TYPE` | `power_request(POWER_ACTION_DEEP_SLEEP, 0)`, a power controller |
| `power_supply_power_off()`, `power_supply_supports_power_off()` | `power_request(POWER_ACTION_POWER_OFF, 0)`, a power controller |
| `KERNEL_EVENT_DEEP_SLEEP_PREPARE` | `KERNEL_EVENT_POWER_PREPARE` with `POWER_ACTION_DEEP_SLEEP` |

When no power controller performed the action, `power_request()` falls back to them: power supplies for POWER_OFF, sleep controllers for DEEP_SLEEP without a wake time, and the function of `system_restart_set_function()` for RESTART.
