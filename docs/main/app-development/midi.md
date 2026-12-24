# App Development - MIDI

A MIDI port is a device of type `MIDI_TYPE` (`<tactility/drivers/midi.h>`). It receives messages, sends messages or both, and works the same for every connection:

| Connection | The port exists while |
|---|---|
| A USB MIDI device on the USB host | the device is connected |
| Tactility as a USB MIDI device | a computer is connected, after `usb_midi_device_start()` (`<tactility/drivers/usb_midi_device.h>`) |
| Tactility as a Bluetooth LE MIDI device | a computer or phone uses it, after `bluetooth_midi_start()` (`<tactility/drivers/bluetooth_midi.h>`) |

Find a port with `device_get_first_active_by_type(&MIDI_TYPE, &port)`, or all ports with `device_for_each_of_type()`. Subscribe to `device_event_channel()` to notice ports that appear and disappear (see [Event Design](../kernel-concepts/events.md)).

`midi_get_info()` tells whether a port has `MIDI_CAPABILITY_INPUT` and `MIDI_CAPABILITY_OUTPUT`, and how many cables it has. Cables are the separate inputs and outputs of a USB MIDI interface. Most ports only have cable 0.

## Receiving

```c
struct EventSubscription* subscription = NULL;
if (event_subscribe_queue(midi_event_channel(), port, &group, MIDI_EVENT_QUEUE_CAPACITY, &subscription) != ERROR_NONE) {
    return;
}

// When the bit of the subscription is set in the event group
struct MidiEvent event;
while (event_poll(subscription, NULL, &event, sizeof(event), NULL) == ERROR_NONE) {
    if ((event.status & 0xF0) == 0x90 && event.data2 > 0) {
        note_on(event.status & 0x0F, event.data1, event.data2);
    }
}
```

- Pass `NULL` instead of the port to receive from all ports.
- Many instruments send a note on with velocity 0 instead of a note off.
- Active Sensing messages are left out.

SysEx messages have a channel of their own, `midi_sysex_event_channel()`, as they can have any length. They arrive in chunks of up to `MIDI_SYSEX_CHUNK_SIZE` bytes. Start a new message at a chunk with `MIDI_SYSEX_FLAG_FIRST`, and use it after a chunk with `MIDI_SYSEX_FLAG_LAST`. Discard the message when `event_take_lost()` returns true.

## Sending

```c
const uint8_t note_on[] = { 0x90, 60, 100 };
error_t error = midi_send(port, 0, note_on, sizeof(note_on));
```

- The data has one or more complete messages. A SysEx message goes from `0xF0` to `0xF7`.
- `midi_send()` can block for up to half a second, or longer for a long SysEx message, when the other side doesn't read. Call it from your app's own task: not from the LVGL thread, and not from a callback of an event channel.
- To forward messages from one port to another, subscribe with a queue and send from your own task.

`bluetooth_midi_send()` and `usb_midi_device_send()` are deprecated.
