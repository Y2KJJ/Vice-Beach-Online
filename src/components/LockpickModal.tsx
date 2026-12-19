import { useEffect, useRef, useState } from 'react';
import { Lock, Unlock, X } from 'lucide-react';

interface LockpickModalProps {
  open: boolean;
  label: string;
  onSuccess: () => void;
  onClose: () => void;
}

const TOTAL_PINS = 3;
// Generous sweet-spot centers & widths so the minigame feels fun and approachable!
const ZONES: Array<{ start: number; end: number }> = [
  { start: 38, end: 64 },
  { start: 54, end: 78 },
  { start: 26, end: 50 },
];

export function LockpickModal({ open, label, onSuccess, onClose }: LockpickModalProps) {
  const [pinIndex, setPinIndex] = useState(0);
  const [pos, setPos] = useState(10);
  const [feedback, setFeedback] = useState<'idle' | 'hit' | 'miss'>('idle');
  const [done, setDone] = useState(false);

  const dirRef = useRef(1);
  const posRef = useRef(10);
  const pinRef = useRef(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setPinIndex(0);
    setPos(10);
    setFeedback('idle');
    setDone(false);
    dirRef.current = 1;
    posRef.current = 10;
    pinRef.current = 0;
    doneRef.current = false;

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!doneRef.current) {
        const speed = 78 + pinRef.current * 24;
        posRef.current += dirRef.current * speed * dt;
        if (posRef.current >= 96) {
          posRef.current = 96;
          dirRef.current = -1;
        } else if (posRef.current <= 4) {
          posRef.current = 4;
          dirRef.current = 1;
        }
        setPos(posRef.current);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const attemptLock = () => {
    if (!open || doneRef.current) return;
    const z = ZONES[pinRef.current];
    if (posRef.current >= z.start && posRef.current <= z.end) {
      setFeedback('hit');
      const next = pinRef.current + 1;
      if (next >= TOTAL_PINS) {
        doneRef.current = true;
        setDone(true);
        setPinIndex(TOTAL_PINS);
        window.setTimeout(() => onSuccess(), 450);
      } else {
        pinRef.current = next;
        setPinIndex(next);
        posRef.current = next % 2 === 0 ? 8 : 92;
        dirRef.current = next % 2 === 0 ? 1 : -1;
        window.setTimeout(() => setFeedback('idle'), 240);
      }
    } else {
      setFeedback('miss');
      window.setTimeout(() => setFeedback('idle'), 280);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        attemptLock();
      } else if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const zone = ZONES[Math.min(pinIndex, TOTAL_PINS - 1)];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 pointer-events-auto">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/70 bg-[#12101f] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {done ? (
              <Unlock className="w-5 h-5 text-emerald-400" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400" />
            )}
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">{label}</h2>
              <p className="text-xs text-slate-400">
                {done ? 'Safe cracked! Grabbing cash...' : 'Press SPACE or tap LOCK PIN in the green zone'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            aria-label="Cancel lockpick"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Pin Indicators */}
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-3 rounded-full border transition-colors ${
                i < pinIndex
                  ? 'bg-emerald-500 border-emerald-300'
                  : i === pinIndex
                    ? 'bg-amber-400/40 border-amber-300'
                    : 'bg-slate-800 border-slate-700'
              }`}
            />
          ))}
        </div>

        {/* Sliding Tumbler Track */}
        <div
          className={`relative h-14 rounded-xl border-2 overflow-hidden bg-slate-950 transition-colors ${
            feedback === 'hit'
              ? 'border-emerald-400'
              : feedback === 'miss'
                ? 'border-rose-500'
                : 'border-slate-700'
          }`}
        >
          <div
            className="absolute top-0 bottom-0 bg-emerald-500/35 border-x-2 border-emerald-400"
            style={{ left: `${zone.start}%`, width: `${zone.end - zone.start}%` }}
          />
          <div
            className="absolute top-1 bottom-1 w-3 -ml-1.5 rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
            style={{ left: `${pos}%` }}
          />
        </div>

        <button
          type="button"
          onClick={attemptLock}
          disabled={done}
          className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-emerald-600 text-sm font-bold text-slate-950 disabled:text-white transition-colors"
        >
          {done ? 'UNLOCKED!' : `LOCK PIN (${pinIndex + 1}/${TOTAL_PINS})`}
        </button>
      </div>
    </div>
  );
}
