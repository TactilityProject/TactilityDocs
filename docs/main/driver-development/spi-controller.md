# SPI Controller

An SPI controller (`SPI_CONTROLLER_TYPE`) is often shared by several devices on the same bus, such as a display and an SD card. Their drivers take turns on the bus by locking it.

Read the [Kernel Concepts](../kernel-concepts/driver.md) first for how [drivers](../kernel-concepts/driver.md), [devices](../kernel-concepts/device.md) and [modules](../kernel-concepts/module.md) work in general.

## SPI bus locking

A driver whose device sits on a shared SPI controller (parent device type `SPI_CONTROLLER_TYPE`) must lock the bus around its own bus access. Lock it for each logical operation, such as a whole `draw_bitmap()`, not for each transfer.

Drivers often use the SPI drivers of ESP-IDF, such as the `esp_lcd` SPI panel IO or `sdspi`. Their transfers bypass the Tactility SPI controller, so the controller can't lock the bus for them. The generic device type wrappers (`display.h`, `touch.h`, etc.) don't lock either: only the driver knows which of its calls use the bus (ADR 0016).

| Function | Purpose |
|---|---|
| `spi_controller_lock()`, `spi_controller_unlock()` | Lock and unlock the bus of an SPI controller device |
| `spi_controller_try_lock(device, timeout)` | Lock the bus, or return `ERROR_TIMEOUT` when it isn't free within `timeout` ticks |
| `spi_controller_lock_bus_of()`, `spi_controller_unlock_bus_of()` | Lock and unlock the bus of a device's parent. `spi_controller_lock_bus_of()` returns `ERROR_NONE` without locking when the parent isn't an SPI controller |

```c
if (spi_controller_lock_bus_of(device) == ERROR_NONE) {
    // one logical operation's worth of SPI transfers
    spi_controller_unlock_bus_of(device);
}
```
