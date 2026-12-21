import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Lucide shapes, same set as the desktop app.

type IconProps = { size?: number; color?: string };

const base = (size: number, color: string, filled = false) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: filled ? color : 'none',
  stroke: filled ? 'none' : color,
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const LampIcon = ({ size = 16, color = '#fff' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z" />
  </Svg>
);

export const BeepIcon = ({ size = 16, color = '#fff' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6" />
  </Svg>
);

export const LinkIcon = ({ size = 12, color = '#9a9a9a' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
  </Svg>
);

export const BluetoothIcon = ({ size = 16, color = '#fff' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="m7 7 10 10-5 5V2l5 5L7 17" />
  </Svg>
);

export const BatteryIcon = ({ size = 18, color = '#fff' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Rect x={2} y={7} width={17} height={10} rx={2} />
    <Path d="M22 11v2M6 10v4M9.5 10v4M13 10v4" />
  </Svg>
);

export const MoonIcon = ({ size = 18, color = '#fff' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </Svg>
);

export const BoltIcon = ({ size = 18, color = '#000' }: IconProps) => (
  <Svg {...base(size, color, true)}>
    <Path d="M13 2 4 14h7l-1 8 9-12h-7z" />
  </Svg>
);

export const CogIcon = ({ size = 22, color = '#9a9a9a' }: IconProps) => (
  <Svg {...base(size, color)}>
    <Path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z" />
    <Circle cx={12} cy={12} r={3} />
  </Svg>
);
