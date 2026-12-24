# Event Design

Tactility's components tell each other about changes with events: an app is asked to close, Wi-Fi connects, a GPS fix arrives, the time changes. This page explains how events are delivered, and why Tactility prefers **subscriptions that you poll** over **callbacks**.

## The problem with callbacks

With a callback, the component that has news calls your function directly. That's simple, but your code then runs at the wrong place and time:

- **On someone else's task, with someone else's stack.** The callback runs on the task that emitted the event: a driver task, a timer task, the LVGL task or the system event task. Their stacks are small (for example 3 KB for ESP-IDF's system event task, and 5 KB for the FreeRTOS timer task) and shared by everything that runs there. A callback that uses a bit too much stack, e.g. a buffer on the stack, a `printf()` or a few nested calls, overflows it. That crashes the system in a place that has nothing to do with the cause, which is hard to debug.
- **Sometimes in an interrupt.** Then almost nothing is allowed: no blocking, no allocations, no logging.
- **It blocks the emitter.** While your callback runs, the emitting task can't do anything else. A slow callback delays other subscribers, input handling or rendering.
- **Deadlocks.** The emitter often holds a lock while calling you. If your callback takes a lock that another task holds while it waits for the emitter's lock, both tasks wait forever.
- **Lifetime.** A callback can still be running, or be about to run, while your object is being destroyed. Making that safe takes careful synchronization in every subscriber.

## Subscriptions

Instead, Tactility's event sources queue events for each subscriber, and wake the subscriber's own task. The subscriber handles them on its own task, with its own stack, whenever it's ready:

1. Create a `TaskEventGroup` for your task (`<tactility/concurrent/task_event_group.h>`).
2. Subscribe to one or more event sources with it. Each subscription claims its own bit in the group.
3. Wait for any bit with `task_event_group_wait_any()`.
4. Poll every subscription until it's empty, and handle the events.

```c
struct TaskEventGroup event_group = {0};
task_event_group_construct(&event_group);

struct AppEventSubscription app_sub = {0};
check(app_event_subscribe(&app_sub, &event_group) == ERROR_NONE);

struct EventSubscription* wifi_sub = NULL;
check(event_subscribe_queue(wifi_event_channel(), wifi_device, &event_group, WIFI_EVENT_QUEUE_CAPACITY, &wifi_sub) == ERROR_NONE);

bool should_close = false;
while (!should_close) {
    task_event_group_wait_any(&event_group, NULL, portMAX_DELAY);

    struct AppEvent app_event;
    while (app_event_poll(&app_sub, &app_event) == ERROR_NONE) {
        if (app_event.type == APP_EVENT_CLOSE) {
            should_close = true;
        }
    }

    struct WifiEvent wifi_event;
    while (event_poll(wifi_sub, NULL, &wifi_event, sizeof(wifi_event), NULL) == ERROR_NONE) {
        // Handle the Wi-Fi event on our own task
    }
}

event_unsubscribe(wifi_sub);
check(app_event_unsubscribe(&app_sub) == ERROR_NONE);
task_event_group_destruct(&event_group);
```

This way:
- One task waits for many sources with a single blocking call.
- The emitter only queues the event and sets a bit, so it never waits for subscribers.
- Your code runs on your task, with the stack size you chose, and can block, allocate, log and take locks.
- Unsubscribing removes the queue: no event arrives afterwards.

The kernel allocates the subscriptions of event channels. The structs of the other subscriptions (e.g. `struct AppEventSubscription`) are owned by the caller, and must stay alive, at the same address, until they're unsubscribed.

### Event sources

| Events | Subscribe | Poll |
|---|---|---|
| App lifecycle and results | `app_event_subscribe()` | `app_event_poll()` |
| Event channels of the kernel: system, device, driver, Wi-Fi, Bluetooth, input and radio events, see [Event channels](#event-channels) | `event_subscribe_queue()` | `event_poll()` |
| App streams (another app's output) | `app_stream_subscribe()` | `app_stream_read()` |

### Queue sizes

Each subscription has a small queue. For event channels you choose its depth, and headers define one that suits most subscribers, e.g. `WIFI_EVENT_QUEUE_CAPACITY`. When a subscriber doesn't keep up, events for it are dropped. So:
- Drain every subscription completely after each wake-up: one wake-up can mean several events.
- Don't do slow work between waking up and polling. Poll first, then process.
- Don't rely on getting every intermediate state: read the current state from the source when you need it to be accurate.

## Event channels

An event channel (`<tactility/event.h>`) carries the events of one kind, e.g. one type of system event. A channel takes two kinds of subscriptions, and both return a handle (`struct EventSubscription*`) that the kernel allocates:

- `event_subscribe_queue()` copies each event into a queue of the depth that you choose, and signals a bit of your `TaskEventGroup`. Read the events with `event_poll()`. When the queue is full, the oldest event is dropped, and `event_take_lost()` returns `true` once. A depth of 1 keeps only the latest event. The event group can be `NULL` when you only poll, e.g. in a game loop.
- `event_subscribe_callback()` calls a function on the task that emits the event, before `event_emit()` returns. Use it only when every single event matters before the emitter continues, e.g. to prepare hardware for a sleep.

Both take a source to filter on (e.g. a device), or `NULL` for the events of all sources.

```c
struct EventSubscription* network_sub = NULL;
check(event_subscribe_queue(system_event_channel(KERNEL_EVENT_NETWORK_CONNECTED), NULL, &event_group, 1, &network_sub) == ERROR_NONE);

// After a wake-up
struct NetworkConnectedEvent connected;
while (event_poll(network_sub, NULL, &connected, sizeof(connected), NULL) == ERROR_NONE) {
    // The network connected
}

event_unsubscribe(network_sub);
```

`event_unsubscribe()` waits until no other task runs the callback of the subscription, so the context can be freed as soon as it returns. A callback can unsubscribe itself: it doesn't wait for the call that it is in. It can also unsubscribe another callback of the same event, which then isn't called anymore. Don't wait in a callback for a task that unsubscribes it, or both wait forever.

A component that emits events defines a channel statically with a name and the size of its largest event, and calls `event_emit()`:

```c
static struct EventChannel key_channel = { .name = "keys", .max_size = sizeof(struct KeyEvent), .internal = NULL };

event_emit(&key_channel, device, &key_event, sizeof(key_event));
```

### Channels of devices

The source of these events is the device. A subscription can be made before the device starts, and stays valid when it stops and starts again.

| Channel | Event |
|---|---|
| `wifi_event_channel()` | `struct WifiEvent` |
| `bluetooth_event_channel()` | `struct BtEvent`, except `BT_EVENT_PEER_FOUND` |
| `bluetooth_peer_found_event_channel()` | `struct BtPeerRecord`, for each peer that a scan finds |
| `keyboard_event_channel()` | `struct KeyboardKeyData`. Poll with `keyboard_poll_event()`, which also reads keyboards that don't push their keys |
| `button_event_channel()` | `struct ButtonEvent` |
| `gamepad_event_channel()` | `struct GamepadEvent`, for buttons and hats |
| `gamepad_axes_event_channel()` | `struct GamepadAxesEvent`, with all axes. A depth of 1 gives the latest values |
| `radio_state_event_channel()`, `radio_rx_event_channel()`, `radio_tx_event_channel()` | `struct RadioStateEvent`, `struct RadioRxEvent`, `struct RadioTxEvent` |
| `midi_event_channel()` | `struct MidiEvent`, for messages other than SysEx |
| `midi_sysex_event_channel()` | `struct MidiSysexEvent`, a chunk of a SysEx message |

Scan results and axes have their own channels because they come often: they can't push other events out of a queue. The order between two channels isn't kept, so read the found peers when you handle `BT_EVENT_SCAN_FINISHED`.

Callbacks on these channels run on the task of the driver. They must not block or call the device.

The older functions per device type, such as `wifi_event_subscribe()`, `bluetooth_event_subscribe()`, `keyboard_subscribe()` and `gamepad_subscribe()`, are deprecated. They still work, on the same channels.

## System events

System events (`<tactility/system_event.h>`) are emitted by the kernel and the system for changes that concern everyone. Each type has its own channel, `system_event_channel(type)`, and `system_event_emit()` emits on it. The source of a system event is `NULL`.

| Event | Data |
|---|---|
| `KERNEL_EVENT_BOOT_COMPLETED` | None |
| `KERNEL_EVENT_NETWORK_CONNECTED` | `struct NetworkConnectedEvent` (device, IPv4 address, gateway) |
| `KERNEL_EVENT_NETWORK_DISCONNECTED` | `struct NetworkDisconnectedEvent` (device) |
| `KERNEL_EVENT_FILE_SYSTEM_MOUNTED` | `struct FileSystemMountedEvent` |
| `KERNEL_EVENT_FILE_SYSTEM_UNMOUNTED` | `struct FileSystemUnmountedEvent` |
| `KERNEL_EVENT_SERVICE_STARTED` | `struct ServiceStartedEvent` (service id) |
| `KERNEL_EVENT_SERVICE_STOPPED` | `struct ServiceStoppedEvent` (service id) |
| `KERNEL_EVENT_TIME_CHANGED` | None. Emitted when the system time is set (NTP, RTC or by hand) |
| `KERNEL_EVENT_LOCATION_TIME` | `struct LocationTimeEvent`. At most once per minute while a satellite provider has a fix |
| `KERNEL_EVENT_POWER_PREPARE` | `struct PowerEvent`, see [Power](power.md#events) |
| `KERNEL_EVENT_POWER_RESUMED` | `struct PowerEvent`, see [Power](power.md#events) |

`system_event_callback_add()`, `system_event_subscribe()`, `system_event_poll()`, `system_event_get_data()` and the functions that remove their subscriptions are deprecated. They still work, on the same channels.

## When callbacks are still used

Some APIs still take a callback, where nothing else is practical: LVGL's widget events (which run on the LVGL task, with the LVGL lock held), interrupt handlers, timers and callback subscriptions of event channels. When you write one:
- Keep it short, and use little stack.
- Don't block, and don't take locks that might be held while the emitter waits for you.
- Hand the actual work over to your own task: set a bit in a `TaskEventGroup` (`task_event_group_signal()` is interrupt-safe) or queue a message, and let the task do the rest.

## When you emit events

When you write a component that others need to hear from (a driver, a service), emit its events on an [event channel](#event-channels). Drivers use the function of their device type, e.g. `wifi_event_emit()`, `bluetooth_event_emit()` or `keyboard_emit_key()`. Components that keep their own subscriber list follow these rules:
- Claim a bit for each subscription with `task_event_group_claim_bit()`, and release it with `task_event_group_release_bit()` when it unsubscribes.
- Queue events per subscriber by value, and signal the subscriber's bit with `task_event_group_signal()`.
- Never wait for a subscriber: when its queue is full, drop the event for that subscriber.
- Protect the subscriber list with a mutex, but never call into subscriber code while holding it.
