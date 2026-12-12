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
error_t power_request(enum PowerAction action, uint32_t wake_after_ms);
```

- `wake_after_ms` ends a sleep after that time. 0 wakes only from the wake sources. RESTART and POWER_OFF ignore it.
- SUSPEND and LIGHT_SLEEP block the caller until the system woke up. Don't call them from the LVGL thread.
- `power_request()` returns:
  - `ERROR_NOT_SUPPORTED` when nothing can perform the action
  - `ERROR_RESOURCE_BUSY` while another action is in progress
  - the error of the last power controller when they all failed

```c
if (power_is_supported(POWER_ACTION_RESTART)) {
    power_request(POWER_ACTION_RESTART, 0);
}
```

Apps with a UI usually start the `shutdown` app instead (`<Tactility/app/shutdown/Shutdown.h>`), which also shows a screen on displays that keep their image when the device is off.

## Events

`power_request()` emits system events (see [Event Design](events.md)) with a `struct PowerEvent { enum PowerAction action; }`:

1. `KERNEL_EVENT_POWER_PREPARE`, synchronously, before the action. Drivers prepare their hardware, e.g. a display that keeps showing its last frame after the CPU stopped blanks itself.
2. `KERNEL_EVENT_POWER_RESUMED` after a SUSPEND or LIGHT_SLEEP returned, and after any action failed. Drivers restore what they changed on the prepare event.

A driver that changes its hardware on `KERNEL_EVENT_POWER_PREPARE` restores it on `KERNEL_EVENT_POWER_RESUMED`. Both events carry the action, so a driver can act on the ones it cares about only:

```c
static void on_power_prepare(struct SystemEvent* event, void* context) {
    const struct PowerEvent* power = (const struct PowerEvent*)event->data;
    if (power->action != POWER_ACTION_DEEP_SLEEP) {
        return;
    }
    // Put the panel to sleep
}
```

No events are emitted when the action isn't supported. When the prepare event can't be delivered, the action is cancelled: drivers that didn't get to prepare must not lose power.

## Power controllers

A power controller is a device of type `POWER_CONTROLLER_TYPE` (`tactility/drivers/power_controller.h`):

```c
struct PowerControllerApi {
    bool (*supports)(struct Device* device, enum PowerAction action);
    error_t (*request)(struct Device* device, enum PowerAction action, uint32_t wake_after_ms);
};
```

- `power_request()` tries the ready controllers that support the action, in the order of the devices, until one succeeds.
- It holds a reference to the device but no lock while it calls `supports()` and `request()`.
- `request()` returns `ERROR_NOT_SUPPORTED` for an action or a wake time that it can't handle. A controller that can't wake on a timer rejects a nonzero `wake_after_ms`.

A chip with more functions adds a power controller as a child device next to its other children, e.g. a PMIC next to its power supply. The power supply then returns false from `supports_power_off()`.

| Controller | Actions |
|---|---|
| `espressif,esp32-power` | RESTART. Added by `platform-esp32` to every ESP32 device. |
| `espressif,esp32-sleep` | SUSPEND, LIGHT_SLEEP and DEEP_SLEEP, see below |
| PMICs (AXP192, AXP2101, BQ25896, SY6970, M5PM1) and board power drivers | POWER_OFF |
| `gpio-power-off` | POWER_OFF, by asserting a request line of a power controller chip |
| `tactility,linux-power` | RESTART and POWER_OFF, and SUSPEND in kiosk mode when the kernel can suspend to RAM. See [Linux Desktop](../os-development/linux-desktop.md). |

## ESP32 sleep and wake sources

An ESP32 device sleeps when its devicetree has an `espressif,esp32-sleep` node with the pins that wake it:

```dts
sleep {
    compatible = "espressif,esp32-sleep";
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
