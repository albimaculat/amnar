import {
  GATT,
  isTriggerName,
  TransportError,
  type BleLink,
  type BleTransport,
  type Channel,
  type TriggerInfo,
} from '@amnar/core';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, State, type Device } from 'react-native-ble-plx';
import { fromBase64, toBase64 } from './base64';

// BleTransport over react-native-ble-plx: bytes in, bytes out. @amnar/core builds the packets and
// runs the login. Needs a development build (not Expo Go) with the ble-plx config plugin.

const {
  controlService: CONTROL_SERVICE,
  control: CONTROL,
  status: STATUS,
  textService: TEXT_SERVICE,
  text: TEXT,
  textReply: TEXT_REPLY,
} = GATT;

let manager: BleManager | null = null;
const getManager = () => (manager ??= new BleManager());

/** Android 12+ asks for scan/connect at runtime; older versions need location for scanning. */
async function ensurePermissions() {
  if (Platform.OS !== 'android') return;
  const p = PermissionsAndroid.PERMISSIONS;
  const wanted =
    Platform.Version >= 31 ? [p.BLUETOOTH_SCAN, p.BLUETOOTH_CONNECT] : [p.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  if (wanted.some((perm) => result[perm] !== PermissionsAndroid.RESULTS.GRANTED)) {
    throw new TransportError('noPermission');
  }
}

/** Resolves once the radio is on; rejects if it is off or unavailable. */
async function poweredOn(m: BleManager) {
  const state = await m.state();
  if (state === State.PoweredOn) return;
  if (state !== State.Unknown && state !== State.Resetting) {
    throw new TransportError('bluetoothOff');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      sub.remove();
      reject(new TransportError('bluetoothTimeout'));
    }, 5000);
    const sub = m.onStateChange((s) => {
      if (s !== State.PoweredOn) return;
      clearTimeout(timer);
      sub.remove();
      resolve();
    }, true);
  });
}

function createLink(m: BleManager, device: Device): BleLink {
  const notify = new Set<(channel: Channel, bytes: Uint8Array) => void>();
  const gone = new Set<() => void>();
  const emit = (channel: Channel) => (error: unknown, c: { value: string | null } | null) => {
    if (error || !c?.value) return;
    const bytes = fromBase64(c.value);
    notify.forEach((cb) => cb(channel, bytes));
  };
  const subs = [
    device.monitorCharacteristicForService(CONTROL_SERVICE, STATUS, emit('status')),
    device.monitorCharacteristicForService(TEXT_SERVICE, TEXT_REPLY, emit('text')),
    m.onDeviceDisconnected(device.id, () => {
      subs.forEach((s) => s.remove());
      gone.forEach((cb) => cb());
    }),
  ];

  return {
    async writeControl(bytes) {
      await device.writeCharacteristicWithResponseForService(
        CONTROL_SERVICE,
        CONTROL,
        toBase64(bytes),
      );
    },
    async writeText(bytes) {
      await device.writeCharacteristicWithoutResponseForService(
        TEXT_SERVICE,
        TEXT,
        toBase64(bytes),
      );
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
      await m.cancelDeviceConnection(device.id).catch(() => {});
    },
  };
}

/** Devices from the last scan, by advertised name. */
const lastScan = new Map<string, Device>();

export const plxTransport: BleTransport = {
  async scan(seconds): Promise<TriggerInfo[]> {
    const m = getManager();
    await ensurePermissions();
    await poweredOn(m);
    lastScan.clear();
    await new Promise<void>((resolve, reject) => {
      m.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
        if (error) {
          m.stopDeviceScan();
          reject(error);
          return;
        }
        const name = device?.localName ?? device?.name;
        if (device && name && isTriggerName(name)) lastScan.set(name, device);
      });
      setTimeout(() => {
        m.stopDeviceScan();
        resolve();
      }, seconds * 1000);
    });
    return [...lastScan.entries()]
      .map(([name, d]) => ({ name, rssi: d.rssi }))
      .sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999));
  },

  async open(name) {
    const target = lastScan.get(name);
    if (!target) throw new TransportError('triggerGone', { name });
    const m = getManager();
    const device = await m.connectToDevice(target.id);
    await device.discoverAllServicesAndCharacteristics();
    return createLink(m, device);
  },
};
