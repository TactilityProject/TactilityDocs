# Mesh Backends

The mesh stack has three layers:

```
Apps                        <mesh/mesh.h> (app SDK)
mesh-module                 service, store, radio management, settings
  mesh-meshcore-module      MeshCore backend (Apache-2.0)
  mesh-meshtastic-module    Meshtastic backend (GPL-3.0)
TactilityKernel radio.h     radio drivers (SX1262, LR11x0, CC1101, ESP-NOW, mock)
```

See [Mesh](../app-development/mesh.md) for the app API, and [Radio](../driver-development/radio.md) for the driver layer.

## Licensing

`mesh-module` and `mesh-meshcore-module` are Apache-2.0. `mesh-meshtastic-module` is GPL-3.0, because it follows the Meshtastic protocol implementation closely.

To keep GPL code out of the app SDK:
- Only `<mesh/mesh.h>` is exported to apps. Its symbols are in `mesh-module`'s symbol table.
- `<mesh/backend.h>` is internal. Backend types and headers never cross into the SDK, and payloads cross as encoded bytes.
- Backends register at runtime, so `mesh-module` doesn't depend on any of them.

## The service

`mesh-module` runs the `tactility.mesh` service. It starts when the user enables mesh (`mesh_set_enabled()`), and owns:

- **One thread.** Every backend function runs on it, and backends call the `mesh_host_*()` functions only from those calls, so backends need no locking. The thread can't access files, as its stack is in external RAM: `create()` and `destroy()` run on the file operations task while the thread waits, and other backend functions access files with `mesh_host_run_file_work()`. API calls from apps that need backend state (e.g. `mesh_get_channels()`) are posted to the thread and waited for.
- **The radio.** The service claims a started radio that can send and receive LoRa or ESP-NOW with `radio_acquire(device, "mesh")`. The default is the first radio that isn't ESP-NOW, or the user's choice by device name. It applies the active backend's radio profile, and turns on listen-before-talk. A radio that starts later (e.g. after a hotplug probe) is picked up by the service tick.
- **The region.** A LoRa radio stays off while no region is set (`MESH_STATE_NO_REGION`). ESP-NOW doesn't need one. Tactility persists the region in `settings/radio.properties`, and applies it with `radio_set_region()` before the service starts. The kernel then rejects frequencies and power outside the region.
- **The airtime budget.** Transmissions are limited to the duty cycle of the region over a sliding hour.
- **The store.** See below. It is opened on the service thread when the service starts, as reading the messages takes seconds on a slow card. Until it is open, the messages and contacts report that storage is unavailable, not that they are empty.

Only one backend is active, because the protocols use different sync words and radio settings. Switching backends or radios turns the radio off, applies the new profile and turns it on again. Presets only apply while a LoRa radio is in use.

The radio profile that the service applies is the one of the backend's preset, with the user's radio settings on top (frequency, bandwidth, spreading factor, coding rate and power). The service limits the power to the limit of the region band that holds the channel, because the kernel rejects more. It validates user choices before it saves them: a setting or a preset whose channel isn't in one band of the region is refused (`ERROR_OUT_OF_RANGE` and `ERROR_NOT_SUPPORTED`), so the radio never ends in `MESH_STATE_ERROR` because of a choice that the service accepted. Outgoing messages of the previous backend that weren't sent become `MESH_DELIVERY_BLOCKED`, and resume when that backend is active again.

## Writing a backend

A backend is a kernel module that registers a `MeshBackendApi` in its module's `start()`:

```c
static const MeshBackendApi api = {
    .id = "example",
    .create = create,
    .destroy = destroy,
    .presets = NULL,
    .get_radio_profile = get_radio_profile,
    .on_start = on_start,
    .on_receive = on_receive,
    .on_tick = on_tick,
    .on_transmit_done = on_transmit_done,
    .send_text = send_text,
    .get_channels = NULL,
    .set_channel = NULL,
};

static error_t start(void) {
    return mesh_backend_register(&api);
}
```

| Function | Purpose |
|---|---|
| `create(host)` | Create the backend state when the backend becomes active. `host` is valid until `destroy()`. Runs on the file operations task |
| `destroy(backend)` | Free the state, when another backend becomes active or the service stops. Runs on the file operations task |
| `presets` | Optional `NULL`-terminated list of preset names. Index 0 is the default |
| `get_preset_region(preset, current, region)` | Optional. The region that a preset needs when it sets its own frequency, like the MeshCore country presets. Return `current` when it fits or the preset doesn't depend on the region, and `ERROR_NOT_SUPPORTED` when no region allows it. It can be called from any thread, so don't use the backend state |
| `get_preset_network(preset, network)` | Optional. The network parameters of a preset: the path hash size and the name of the region scope (empty for none). Same thread rule as `get_preset_region()` |
| `get_radio_profile(backend, region, modulation, preset, profile)` | The parameters for a region and modulation: frequency, bandwidth, spreading factor, coding rate, sync word, preamble and power for LoRa, or the `channel` and power for ESP-NOW. `ERROR_NOT_SUPPORTED` for an unsupported region, modulation or preset, including a preset whose channel doesn't fit the region. Return it for `RADIO_MODULATION_ESPNOW` only when the protocol has an ESP-NOW transport. `backend` is `NULL` when the service only asks what a backend that isn't active would run with, so it has to work without state. A backend that needs its state to choose the frequency can only give its defaults then |
| `on_start(backend)` | The radio is on with the backend's profile, e.g. to send an advert |
| `on_receive(backend, data, length, rssi, snr)` | A frame was received. Return `false` when it couldn't be read, so apps see it as `MESH_FRAME_UNREADABLE` |
| `on_tick(backend)` | Called about once per second, for timers like adverts and acknowledgement timeouts |
| `send_text(backend, seq, to, channel, text)` | Encode a message and transmit it (see [Transmitting](#transmitting)) |
| `on_transmit_done(backend, result)` | The transmission that the backend started with `mesh_host_transmit_now()` ended: done, channel busy or failed |
| `cancel_send(backend, seq)` | Optional. The message `seq` was cancelled, so it must not be sent (again) |
| `send_advert(backend, route)` | Optional. Announce this node now |
| `send_raw(backend, data, length)` | Optional. Transmit a frame that the caller of `mesh_raw_send()` encoded |
| `request_telemetry(backend, node)` | Optional, required for `MESH_FEATURE_TELEMETRY`. Ask a node for its telemetry, and report the answer with `mesh_host_telemetry_received()` |
| `get_tx_queue_info(backend, length, duty_cycle_blocked)` | Optional. The frames that wait to be transmitted, for `mesh_get_info()` |
| `get_channel_uri(backend, index, uri, size)` | Optional. A URI to share a channel |
| `features` | The `MeshFeature` values that the backend supports, combined (see `mesh_supports()`) |
| `get_channels`, `set_channel`, `remove_channel` | Optional channel support. `remove_channel` returns `ERROR_INVALID_ARGUMENT` for a channel that the backend can't do without, e.g. Meshtastic's primary channel |
| `get_contact_uri(backend, contact, name, uri, size)` | Optional. A URI for a QR code of a contact, or of this node when `contact` is `NULL` |
| `is_valid_contact_address(backend, address)` | Optional. Whether an address can belong to a contact, e.g. a public key of the right length |
| `on_node_name_changed(backend)` | Optional. Announce the new name |

The host functions report back to the service:

| Function | Purpose |
|---|---|
| `mesh_host_transmit_now(host, data, length)` | Start transmitting a frame now. `ERROR_INVALID_STATE` while another transmission is ongoing, `ERROR_NOT_ALLOWED` when the frame doesn't fit the duty cycle |
| `mesh_host_message_transmitted(host, seq, transmitted)` | Report that the frame of message `seq` was transmitted (`SENT`) or failed (`FAILED`) |
| `mesh_host_schedule_tick(host, delay_ms)` | Ask for an `on_tick()` call after `delay_ms`, for timing finer than the regular tick |
| `mesh_host_is_transmitting()`, `mesh_host_fits_duty_cycle()`, `mesh_host_get_airtime_ms()` | For scheduling: whether a transmission is ongoing, whether a frame fits the duty cycle now, and the airtime of a frame |
| `mesh_host_receive_text(host, from, channel, name, text, rssi, snr, sender_time)` | Store an incoming message |
| `mesh_host_set_delivery(host, seq, delivery)` | Update an outgoing message, e.g. `DELIVERED` when acknowledged, `FAILED` when an acknowledgement times out |
| `mesh_host_set_retry()`, `mesh_host_set_repeats()` | Show the retry attempt of a message, and how often it was heard repeated |
| `mesh_host_for_each_contact()` | Visit the saved contacts |
| `mesh_host_run_file_work(host, work, context)` | Run `work` on the file operations task and wait for it |
| `mesh_host_node_heard(...)`, `mesh_host_advert_heard(...)` | Update the node list. An advert also shows up as an event in apps |
| `mesh_host_get_data_path(host, child, path, size)` | A path in the backend's own data folder, e.g. for its identity and channels |
| `mesh_host_get_node_name(host, name, size)` | The name this node announces |
| `mesh_host_get_network(host, network)` | The network parameters that the backend runs with: the preset's values with the user's settings applied. The scope is empty for none |

### Transmitting

The backend decides when its frames are sent. It starts a transmission with `mesh_host_transmit_now()`, and the host calls `on_transmit_done()` when it ended. The host refuses frames that exceed the duty cycle of the region. After `MESH_TRANSMIT_CHANNEL_BUSY` the backend tries again after `MESH_CHANNEL_BUSY_RETRY_DELAY_MS`, until `mesh_host_get_channel_busy_limit_ms()` passed, and then gives up with `mesh_host_frame_dropped()`.

A backend without scheduling of its own uses the transmit queue of `<mesh/tx_queue.h>`. It sends frames in order as soon as the radio is free and the duty cycle allows, retries a busy channel, and reports messages with `mesh_host_message_transmitted()`. A backend that sends messages again itself passes an `on_done` callback to `mesh_tx_queue_create()` and reports them instead:

- `mesh_tx_queue_create()` in `create()` and `mesh_tx_queue_destroy()` in `destroy()`
- `mesh_tx_queue_add()` (or `mesh_tx_queue_add_tagged()`) to queue a frame, with 0 as `seq` for frames that don't belong to a message
- `mesh_tx_queue_pump()` from `on_tick()`, and `mesh_tx_queue_on_transmit_done()` from `on_transmit_done()`
- `mesh_tx_queue_cancel()` from `cancel_send()`

Guidelines:
- Allocate the backend state and its containers in PSRAM: `tt::newObject()` and the `tt::std` containers (`TactilityCpp/`).
- Every outgoing direct message that waits for an acknowledgement should end as `DELIVERED` or `FAILED`.
- Add the module to `Tactility/CMakeLists.txt`, add it to `LATER_MODULES` in `InitModules.cpp` and start it in `InitServices.cpp`, and give it a test target in `Tests/CMakeLists.txt`.

## Settings

The settings of the service are in `settings.properties` in its user data folder. The enabled state, the selected backend, the node name and the radio are global. The preset and the radio and network settings are stored per backend, with the backend id as a prefix (e.g. `meshcore.preset`, `meshcore.frequency`, `meshcore.regionScope`). A backend that isn't selected keeps its settings.

- Selecting a preset clears the radio and network settings of that backend.
- Settings written before they were stored per backend have no prefix. They are moved once to the backend that was selected when they are first read, and no other backend reads the unprefixed keys.
- A setter saves first, and only then updates its cache and reconfigures the radio. A failed save returns an error and leaves things as they were.
- Each backend has an update mutex that a setter holds from reading the settings to committing them, so two updates of one backend can't overwrite each other. It is taken before the global lock, and the global lock isn't held during the file save. Saves of the file are serialized with a file lock, because saving rewrites the whole file.
- A settings file that can't be read isn't cached, so the next read tries again.

## Contact paths

A backend that can route over chosen repeaters sets `MESH_FEATURE_CONTACT_PATHS` and implements `set_contact_path`, `get_contact_path` and `reset_contact_path`. The service validates the hops (at least 1, a hash size of 1 to 4 bytes) before it calls the backend, and returns `ERROR_NOT_SUPPORTED` to apps for backends without them. A path that the user set is marked `manual` and isn't replaced by a learned one.

## Contact removal and pinned keys

A backend can set `on_contact_removed` to be told, on the service thread, when the user removes a contact. The Meshtastic backend uses it as the explicit reset of a pinned public key: the first key a node announces is kept, and a different key for the same node is ignored until the contact is removed.

`mesh_host_is_contact()` tells a backend whether a node is a saved contact. The Meshtastic backend uses it to keep the keys of saved contacts out of the cache limit, so only keys of nodes that were merely heard are evicted (least recently used first).

When a direct message arrives that can't be authenticated because the sender's key is unknown, the Meshtastic backend asks that node for its NodeInfo, and doesn't mark the message as seen, so a retransmission is handled once the key is known. An outgoing direct message without a known key waits for the NodeInfo in the same way. It is never encrypted with the key of a channel, and incoming ones that are get ignored. A NodeInfo that asks for an answer and is addressed to the node is answered with a NodeInfo of its own, which doesn't ask for an answer again. An answer is sent at most every 30 seconds per node.

## Notifications

The service raises a notification for a new message through the [notification module](../app-development/notifications.md), as the service `tactility.mesh`. It shows the total of unread messages of all channels and contacts, is sticky, and opens the Mesh app when tapped. It doesn't appear while the Mesh app is open, and it is removed when mesh is turned off or the backend changes. The service counts unread messages per conversation as they arrive, so the total never needs a scan of the store. The counts and the choice per conversation are kept in the service's `settings.properties`, so they survive a restart. Counts are saved on the file operations task, and the files are read once when the service starts, without the global lock.

## Contacts and conversations

The service keeps the contacts of each backend in `backends/<id>/contacts.bin` and adds a node when it sends a direct message. Backends only validate addresses and build URIs. The store tags each record with its peer hash or the id of its channel, so `mesh_conversation_get()` reads one conversation without scanning the text.

## Channels and conversations

The messages, unread count and notification setting of a channel are stored by an id: a hash of its name. The index only identifies a channel while it exists, as another channel can get it later. A backend whose channel with index 0 can't be left sets `MESH_FEATURE_FIXED_PRIMARY_CHANNEL`, so that channel keeps its id when its name changes. The service reads the list with `get_channels()` when the backend starts, and after a successful `set_channel()` or `remove_channel()`. A backend without `get_channels()` has its conversations stored by index. A message is only sent on the channel index that it was written for: when another channel has taken that index before it was sent, it fails.

Earlier versions stored them by index. The service gives these messages and settings the id of the channel that has the index when the backend starts for the first time.

## ESP-NOW

The ESP-NOW radio device is a driver of `platform-esp32` (`Platforms/platform-esp32/source/drivers/espnow/`). It uses the native ESP-NOW API, or the esp_hosted bridge on boards with a Wi-Fi co-processor, and shares the Wi-Fi radio with the other Wi-Fi users. It supports `RADIO_MODULATION_ESPNOW`, broadcasts unencrypted frames, and selects the Wi-Fi channel with `RADIO_PARAMETER_CHANNEL`. A MeshCore frame travels as one ESP-NOW packet, up to the 250 byte limit of ESP-NOW v1.

Transmissions count as sent once the Wi-Fi stack accepts them, as it reports no completion. Mesh doesn't apply a duty cycle to ESP-NOW. It estimates its airtime from the frame size.

## The store

Every backend has its own messages and contacts, in its own folder `backends/<id>/` of the service's data folder (next to the files that the backend keeps itself, like its identity and channels). Only the storage of the selected backend is open, so a backend never sees the data of another one. The service opens it when the backend is selected, also while the radio is off, and closes the previous one. Messages that waited for a backend to come back (`MESH_DELIVERY_BLOCKED`) stay in its own store.

Earlier versions kept one `store/` and one `contacts.bin` for all backends, with the backend in each record. At the first start the service moves those records to the folder of their backend and removes the shared files, and keeps them when something went wrong, to try again at the next start.

The messages of a backend are stored in `backends/<id>/store` as an append-only log:

- Records are buffered in RAM (PSRAM when available, 8 kB) and flushed every 30 seconds, or when the buffer is mostly full.
- The log is split into segments of 32 kB. The oldest segment is deleted when there are more than 16.
- A message is one record, and a delivery change is a small record that refers to it. The index is rebuilt at boot by scanning the segments.
- After a power loss during a flush, the last segment can end with a partial record. The scan stops there, and new records go to a new segment, so they aren't lost.

Records are stored as plain text, and the node list isn't stored.

## Build inclusion

The mesh stack is built into the firmware of every device. It only starts when the user turns mesh on, and `mesh_is_available()` reports whether a radio exists. The simulator has a `mock,radio` device that delivers transmissions to other mock radios in the process.

## Testing

The service, store and protocols have doctest suites in each module's `tests/` folder. The service tests use a loopback backend and two mock radios: one for the service and one that plays the remote node. Besides messaging they cover the validation of presets and settings against the region, the per-backend settings and the migration of older settings.

The backend suites check that every preset can be used in a region that it selects (MeshCore) or is refused (Meshtastic), and that the transport code of a MeshCore region scope matches an independent calculation of the algorithm in the MeshCore firmware.
