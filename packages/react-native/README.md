# @amnar/react-native

React Native Bluetooth transport for [`@amnar/core`](https://www.npmjs.com/package/@amnar/core),
on [react-native-ble-plx](https://github.com/dotintent/react-native-ble-plx): control Godox
X-system flashes through an X2T, XPro II or X3 Pro trigger from iOS and Android.

## Install

```sh
npx expo install react-native-ble-plx
npm install @amnar/core @amnar/react-native
```

ble-plx has native code, so it needs a development build (not Expo Go). With Expo, add its config
plugin to `app.json`:

```json
{
  "plugins": [
    [
      "react-native-ble-plx",
      {
        "isBackgroundEnabled": false,
        "modes": [],
        "bluetoothAlwaysPermission": "This app talks to your Godox flash trigger over Bluetooth."
      }
    ]
  ]
}
```

## Use

```ts
import { TriggerClient } from '@amnar/core';
import { plxTransport } from '@amnar/react-native';

const [trigger] = await plxTransport.scan(4); // seconds; strongest signal first
const client = await TriggerClient.login(await plxTransport.open(trigger.name), '000000');
await client.testFire();
```

On Android the transport asks for the Bluetooth (or, before Android 12, location) permission
before scanning.

MIT licensed. Not affiliated with Godox.
