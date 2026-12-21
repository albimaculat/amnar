import {
  GATT,
  TransportError,
  type BleLink,
  type BleTransport,
  type Channel,
  type TriggerInfo,
} from '@amnar/core';

// BleTransport over the Web Bluetooth API (Chrome, Edge, Opera; not Safari or Firefox).
// Bytes in, bytes out: @amnar/core builds the packets and runs the login.
//
// Browsers do not scan silently. `scan()` opens the browser's device chooser, so call it from a
// user gesture (a click), and it returns the one trigger the user picked.

/** Name prefixes of Godox triggers, as advertised (`GDBA-1A2B`, `GDBH-E1D5`, `Ami-...`). */
const NAME_PREFIXES = ['GD', 'Ami'];

/** Devices picked in this page, by advertised name. */
const picked = new Map<string, BluetoothDevice>();

function bluetooth(): Bluetooth {
  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    throw new TransportError('unsupported');
  }
  return navigator.bluetooth;
}

const bytesOf = (view: DataView) => new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

async function createLink(device: BluetoothDevice): Promise<BleLink> {
  const server = device.gatt;
  if (!server) throw new TransportError('unsupported');
  const gatt = await server.connect();
  const controlService = await gatt.getPrimaryService(GATT.controlService);
  const textService = await gatt.getPrimaryService(GATT.textService);
  const control = await controlService.getCharacteristic(GATT.control);
  const text = await textService.getCharacteristic(GATT.text);
  const status = await controlService.getCharacteristic(GATT.status);
  const textReply = await textService.getCharacteristic(GATT.textReply);

  const notify = new Set<(channel: Channel, bytes: Uint8Array) => void>();
  const gone = new Set<() => void>();
  const forward = (channel: Channel, characteristic: BluetoothRemoteGATTCharacteristic) => () => {
    const value = characteristic.value;
    if (value) notify.forEach((cb) => cb(channel, bytesOf(value)));
  };
  const onStatus = forward('status', status);
  const onText = forward('text', textReply);
  status.addEventListener('characteristicvaluechanged', onStatus);
  textReply.addEventListener('characteristicvaluechanged', onText);
  await status.startNotifications();
  await textReply.startNotifications();

  const onGone = () => {
    status.removeEventListener('characteristicvaluechanged', onStatus);
    textReply.removeEventListener('characteristicvaluechanged', onText);
    device.removeEventListener('gattserverdisconnected', onGone);
    gone.forEach((cb) => cb());
  };
  device.addEventListener('gattserverdisconnected', onGone);

  return {
    async writeControl(bytes) {
      await control.writeValueWithResponse(Uint8Array.from(bytes));
    },
    async writeText(bytes) {
      await text.writeValueWithoutResponse(Uint8Array.from(bytes));
    },
    onNotification(cb) {
      notify.add(cb);
      return () => notify.delete(cb);
    },
    onDisconnected(cb) {
      gone.add(cb);
      return () => gone.delete(cb);
    },
    async close() {
      if (device.gatt?.connected) device.gatt.disconnect();
    },
  };
}

/**
 * Web Bluetooth transport. `scan` shows the browser chooser filtered to Godox triggers (call it
 * from a click); `open` connects to the trigger picked there.
 *
 * ```ts
 * const [trigger] = await webBluetoothTransport.scan(0);
 * const client = await TriggerClient.login(await webBluetoothTransport.open(trigger.name), '000000');
 * ```
 */
export const webBluetoothTransport: BleTransport = {
  async scan(): Promise<TriggerInfo[]> {
    let device: BluetoothDevice;
    try {
      device = await bluetooth().requestDevice({
        filters: NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
        optionalServices: [GATT.controlService, GATT.textService],
      });
    } catch (e) {
      // The user closed the chooser: no trigger, not an error.
      if (e instanceof DOMException && e.name === 'NotFoundError') return [];
      throw e;
    }
    const name = device.name ?? device.id;
    picked.set(name, device);
    return [{ name, rssi: null }];
  },

  async open(name) {
    const device = picked.get(name);
    if (!device) throw new TransportError('triggerGone', { name });
    return createLink(device);
  },
};

/** True when this browser exposes Web Bluetooth (it may still be turned off). */
export const isWebBluetoothSupported = () =>
  typeof navigator !== 'undefined' && navigator.bluetooth !== undefined;
