# App Development - Sound

Apps play and record audio with the audio stream (`<tactility/drivers/audio_stream.h>`), a device of type `AUDIO_STREAM_TYPE` that every firmware with audio has. It uses one audio device (`AUDIO_CODEC_TYPE`) for input and one for output, and converts the sample rate of your stream to the one of the device.

The sound module (`<sound/sound.h>`) picks those devices and keeps the audio settings: see [Sound](../user-guide/configuration.md#sound) for what the user sets.

## Naming

- **Audio** is the kernel level: the device types and drivers that move samples, like `AUDIO_CODEC_TYPE`, `AUDIO_STREAM_TYPE`, `audio_codec_*()`, `audio_stream_*()` and `Drivers/audio-stream-module`.
- **Sound** is what is built on top of it: the sound module (`sound_*()`), the `tactility.sound` service and the Sound settings app. They pick the devices, keep the settings and handle the media keys.

## Using the sound module

The sound module is part of the SDK, but apps don't use it by default. Add it to `main/CMakeLists.txt`:

```cmake
tactility_component_register(SRCS ${SOURCE_FILES} REQUIRES sound-module)
```

## Devices

```c
#include <sound/sound.h>

static bool print_device(struct Device* device, void* context) {
    printf("%s\n", device->name);
    return true; // continue
}

// The connected devices that can play audio
sound_for_each_device(AUDIO_CODEC_DIR_OUTPUT, NULL, print_device);

// The device that the audio stream uses now
struct Device* active = sound_get_active_device(AUDIO_CODEC_DIR_OUTPUT);
if (active != NULL) {
    printf("Active: %s\n", active->name);
    device_put(active);
}
```

- `sound_get_default_device()` and `sound_set_default_device()` read and set the device that is used for a direction while it's connected, by name. An empty name picks a device automatically. Setting it saves it, and the audio stream switches to it right away. An open stream of that direction is closed then.
- `sound_get_switch_to_new_devices()` and `sound_set_switch_to_new_devices()` read and set whether a device that is connected later becomes the default device.
- `sound_get_device_settings()` returns the saved volume and mute of a device, and `sound_set_device_settings()` changes them. The sound service saves them when they change, so apps that change the volume use `audio_stream_set_volume()`.
- `sound_get_direction_enabled()` and `sound_set_direction_enabled()` read and set whether input or output is enabled.

The first call reads the settings file. Call the functions from your app's own task, not from the LVGL thread.

## Volume and media keys

- `sound_get_output_volume()`, `sound_set_output_volume()`, `sound_is_output_muted()` and `sound_set_output_muted()` read and change the volume and mute of the output. A change is saved for the active device.
- A media key or headset button requests a play/pause toggle, as does `sound_request_play_pause()`. A media app checks for it with `sound_consume_play_pause_request()` on its own task, and calls `sound_clear_play_pause_request()` when it opens, so that a press from before doesn't toggle it.

The `tactility_audio_*()` functions of `<tactility/audio_service.h>` are deprecated. The header is part of the sound module, so code that includes it keeps compiling with `REQUIRES sound-module`, with a deprecation warning, and apps that were built with them keep working.

## Playing audio

Find the audio stream device, open an output stream and write PCM samples to it. Do it on your app's own task, as `audio_stream_write()` waits up to the timeout for room in the stream. The audio stream is part of the kernel, so it needs no `REQUIRES`:

```c
#include <tactility/device.h>
#include <tactility/drivers/audio_stream.h>

static bool find_stream(struct Device* device, void* context) {
    *(struct Device**)context = device;
    return false; // stop at the first one
}

struct Device* stream = NULL;
device_for_each_of_type(&AUDIO_STREAM_TYPE, &stream, find_stream);

struct AudioStreamConfig config = {
    .sample_rate = 16000,
    .bits_per_sample = 16,
    .channels = 1,
};
int16_t samples[256] = { 0 }; // 16 bit mono PCM
AudioStreamHandle handle = NULL;
if (stream != NULL && audio_stream_open_output(stream, &config, &handle) == ERROR_NONE) {
    size_t written = 0;
    audio_stream_write(handle, samples, sizeof(samples), &written, portMAX_DELAY);
    audio_stream_close(handle);
}
```

- When the user switches off sound or the codec disconnects while a stream is open, reading and writing return an error, e.g. `ERROR_INVALID_STATE`. Stop then, and still call `audio_stream_close()`: your app owns the handle until it closes it.
- `audio_stream_open_output()` returns `ERROR_NOT_SUPPORTED` when there is no device that can play audio, and `ERROR_INVALID_STATE` when an output stream is open already.
- Recording works the same way, with `audio_stream_open_input()` and `audio_stream_read()`.
- The stream converts your sample rate to the one of the device.

## Audio stream functions

`audio_stream_get_codec()` returns the device that is used for a direction. Release it with `device_put()`. `audio_stream_set_preferred_codec()` sets the device that is used while it's started. The sound module calls the latter: apps use `sound_set_default_device()`, which also saves the choice.
