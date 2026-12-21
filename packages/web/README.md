# @amnar/web

Web Bluetooth transport for [`@amnar/core`](https://www.npmjs.com/package/@amnar/core): control
Godox X-system flashes through an X2T, XPro II or X3 Pro trigger from Chrome or Edge.

Web Bluetooth is not available in Safari or Firefox. The page must be served over HTTPS (or
`localhost`).

## Install

```sh
npm install @amnar/core @amnar/web
```

## Use

```ts
import { TriggerClient } from '@amnar/core';
import { isWebBluetoothSupported, webBluetoothTransport } from '@amnar/web';

button.onclick = async () => {
  if (!isWebBluetoothSupported()) return alert('Use Chrome or Edge');
  // Browsers do not scan silently: this opens the device chooser, filtered to Godox triggers.
  const [trigger] = await webBluetoothTransport.scan(0);
  if (!trigger) return; // chooser closed
  const client = await TriggerClient.login(
    await webBluetoothTransport.open(trigger.name),
    '000000',
  );
  await client.testFire();
};
```

`scan()` must run inside a user gesture (a click). It returns the one trigger the user picked.

Turn Bluetooth on in the trigger's menu first, and disconnect it from any phone: a connected
trigger does not show up.

MIT licensed. Not affiliated with Godox.
