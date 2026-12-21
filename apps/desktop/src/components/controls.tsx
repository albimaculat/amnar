import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type FaderProps = {
  /** 0 = bottom, 1 = top; null hides the cap (group off). */
  level: number | null;
  onLevel: (level: number) => void;
  /** Fraction of the rail below the head's minimum power, hatched. */
  below?: number;
  color?: string;
  muted?: boolean;
  ticks?: ReactNode;
  className?: string;
  title?: string;
};

/** Vertical fader: press anywhere on it and drag. */
export function Fader({
  level,
  onLevel,
  below = 0,
  color,
  muted,
  ticks,
  className = '',
  title,
}: FaderProps) {
  const ref = useRef<HTMLDivElement>(null);
  const fromEvent = (clientY: number) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? clamp01((r.bottom - clientY) / r.height) : 0;
  };
  const style: CSSProperties = { '--fader-color': muted ? '#333' : color };
  return (
    <div
      ref={ref}
      className={`fader ${className}`}
      style={style}
      title={title}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onLevel(fromEvent(e.clientY));
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onLevel(fromEvent(e.clientY));
      }}
    >
      <div className="fader-rail" />
      {below > 0 && <div className="fader-below" style={{ height: `${below * 100}%` }} />}
      {level !== null && !muted && (
        <div className="fader-fill" style={{ height: `${level * 100}%` }} />
      )}
      {level !== null && <div className="fader-cap" style={{ bottom: `${level * 100}%` }} />}
      {ticks}
    </div>
  );
}

export const Tick = ({ at, children }: { at: number; children: ReactNode }) => (
  <span className="fader-tick" style={{ bottom: `${at * 100}%` }}>
    {children}
  </span>
);

type ScrubProps = {
  text: string;
  className?: string;
  /** Called with whole steps of 6 px; right is positive. Omit to disable scrubbing. */
  onScrub?: (steps: number) => void;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** Text placed in the field when editing starts. */
  editText: string;
  onCommit: (text: string) => void;
};

/** Number you drag sideways (Adobe style) or double-click to type into. */
export function ScrubValue({
  text,
  className = '',
  onScrub,
  editing,
  onEditingChange,
  editText,
  onCommit,
}: ScrubProps) {
  const drag = useRef<{ x: number; steps: number } | null>(null);
  if (editing) {
    return (
      <EditField
        initial={editText}
        className={className}
        onDone={(value) => {
          if (value !== null) onCommit(value);
          onEditingChange(false);
        }}
      />
    );
  }
  return (
    <span
      className={`num ${onScrub ? 'scrub' : ''} ${className}`}
      onDoubleClick={() => onScrub && onEditingChange(true)}
      onPointerDown={(e) => {
        if (!onScrub) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, steps: 0 };
        document.body.classList.add('scrubbing');
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !onScrub) return;
        const steps = Math.trunc((e.clientX - d.x) / 6) - d.steps;
        if (steps) {
          d.steps += steps;
          onScrub(steps);
        }
      }}
      onPointerUp={() => {
        drag.current = null;
        document.body.classList.remove('scrubbing');
      }}
    >
      {text}
    </span>
  );
}

/** Inline text field: Enter or blur commits, Escape cancels (reports null). */
export function EditField({
  initial,
  className = '',
  placeholder,
  onDone,
}: {
  initial: string;
  className?: string;
  placeholder?: string;
  onDone: (value: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      ref={ref}
      className={`edit-field num ${className}`}
      value={value}
      placeholder={placeholder}
      spellCheck={false}
      size={Math.max(4, value.length + 1)}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(value);
        if (e.key === 'Escape') finish(null);
      }}
      onBlur={() => finish(value)}
    />
  );
}

/** Equal-width segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={`seg ${className}`} role="group">
      {options.map((o) => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
