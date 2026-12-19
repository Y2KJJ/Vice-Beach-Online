import { useRef, type TouchEvent } from 'react';
import type { ViceBeachEngine } from '../game/ViceBeachEngine';

interface MobileControlsProps {
  engineRef: { current: ViceBeachEngine | null };
  inVehicle: boolean;
  scale: number;
  opacity: number;
  onOpenModal: (type: 'pause' | 'map' | 'inventory' | 'wheel') => void;
}

export function MobileControls({ engineRef, inVehicle, scale, opacity, onOpenModal }: MobileControlsProps) {
  const knobRef = useRef<HTMLDivElement>(null);
  const joyZoneRef = useRef<HTMLDivElement>(null);
  const joyIdRef = useRef<number | null>(null);
  const lookRef = useRef<{ id: number | null; x: number; y: number }>({ id: null, x: 0, y: 0 });

  const updateJoy = (clientX: number, clientY: number) => {
    const zone = joyZoneRef.current;
    const eng = engineRef.current;
    if (!zone || !eng) return;
    const rect = zone.getBoundingClientRect();
    const dx = Math.max(-44, Math.min(44, clientX - (rect.left + rect.width / 2)));
    const dy = Math.max(-44, Math.min(44, clientY - (rect.top + rect.height / 2)));
    eng.touch.joyX = dx / 44;
    eng.touch.joyY = dy / 44;
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  };

  const onJoyStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    joyIdRef.current = t.identifier;
    updateJoy(t.clientX, t.clientY);
  };

  const onJoyMove = (e: TouchEvent<HTMLDivElement>) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === joyIdRef.current) {
        updateJoy(t.clientX, t.clientY);
      }
    }
  };

  const onJoyEnd = () => {
    joyIdRef.current = null;
    if (engineRef.current) {
      engineRef.current.touch.joyX = 0;
      engineRef.current.touch.joyY = 0;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  const onLookStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    lookRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  };

  const onLookMove = (e: TouchEvent<HTMLDivElement>) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === lookRef.current.id) {
        engineRef.current?.rotateCameraByDelta(
          (t.clientX - lookRef.current.x) * 0.006,
          (t.clientY - lookRef.current.y) * 0.005
        );
        lookRef.current.x = t.clientX;
        lookRef.current.y = t.clientY;
      }
    }
  };

  const onLookEnd = () => {
    lookRef.current.id = null;
  };

  const btnBase =
    'pointer-events-auto rounded-full border border-cyan-400/70 bg-slate-950/75 text-white text-[11px] font-bold flex items-center justify-center active:bg-pink-600/80 touch-none select-none';
  const btnStyle = { transform: `scale(${scale})`, opacity };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Right-side look drag area */}
      <div
        className="fixed right-0 top-20 w-[48%] h-[58%] pointer-events-auto touch-none"
        onTouchStart={onLookStart}
        onTouchMove={onLookMove}
        onTouchEnd={onLookEnd}
        onTouchCancel={onLookEnd}
      />

      {!inVehicle ? (
        <>
          {/* Virtual Joystick */}
          <div
            ref={joyZoneRef}
            onTouchStart={onJoyStart}
            onTouchMove={onJoyMove}
            onTouchEnd={onJoyEnd}
            onTouchCancel={onJoyEnd}
            className="fixed left-5 bottom-44 w-28 h-28 rounded-full border-2 border-white/30 bg-white/10 flex items-center justify-center pointer-events-auto touch-none"
            style={{ opacity }}
          >
            <div ref={knobRef} className="w-12 h-12 rounded-full bg-cyan-400/80 pointer-events-none" />
          </div>

          <button
            type="button"
            className={`${btnBase} fixed left-7 bottom-[300px] w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.sprint = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.sprint = false; }}
          >
            RUN
          </button>

          <button
            type="button"
            className={`${btnBase} fixed right-6 bottom-36 w-[72px] h-[72px] border-pink-500`}
            style={btnStyle}
            onTouchStart={() => {
              if (engineRef.current) {
                engineRef.current.touch.firing = true;
                engineRef.current.performAttack();
              }
            }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.firing = false; }}
            onTouchCancel={() => { if (engineRef.current) engineRef.current.touch.firing = false; }}
          >
            FIRE
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-28 bottom-40 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => engineRef.current?.setAiming(true)}
            onTouchEnd={() => engineRef.current?.setAiming(false)}
          >
            AIM
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-6 bottom-56 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.jump = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.jump = false; }}
          >
            JMP
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-24 bottom-60 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.crouch = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.crouch = false; }}
          >
            DCK
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-28 bottom-24 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => engineRef.current?.tryInteract()}
          >
            USE
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-6 bottom-16 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => onOpenModal('wheel')}
          >
            GUN
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-44 bottom-28 w-11 h-11`}
            style={btnStyle}
            onTouchStart={() => engineRef.current?.reloadWeapon()}
          >
            RLD
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className={`${btnBase} fixed left-5 bottom-44 w-14 h-14 text-base`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.steer = 1; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.steer = 0; }}
          >
            L
          </button>
          <button
            type="button"
            className={`${btnBase} fixed left-24 bottom-44 w-14 h-14 text-base`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.steer = -1; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.steer = 0; }}
          >
            R
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-6 bottom-32 w-16 h-16 border-emerald-400`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.gas = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.gas = false; }}
          >
            GAS
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-24 bottom-32 w-14 h-14 border-rose-500`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.brake = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.brake = false; }}
          >
            BRK
          </button>
          <button
            type="button"
            className={`${btnBase} fixed right-7 bottom-52 w-12 h-12`}
            style={btnStyle}
            onTouchStart={() => { if (engineRef.current) engineRef.current.touch.hb = true; }}
            onTouchEnd={() => { if (engineRef.current) engineRef.current.touch.hb = false; }}
          >
            HB
          </button>
        </>
      )}

      {/* Shared Utility Buttons */}
      <button
        type="button"
        className={`${btnBase} fixed right-44 bottom-44 w-12 h-12`}
        style={btnStyle}
        onTouchStart={() => engineRef.current?.tryEnterOrExitVehicle()}
      >
        CAR
      </button>
      <button
        type="button"
        className={`${btnBase} fixed left-44 bottom-4 w-11 h-11`}
        style={btnStyle}
        onTouchStart={() => onOpenModal('map')}
      >
        MAP
      </button>
      <button
        type="button"
        className={`${btnBase} fixed left-56 bottom-4 w-11 h-11`}
        style={btnStyle}
        onTouchStart={() => onOpenModal('inventory')}
      >
        BAG
      </button>
      <button
        type="button"
        className={`${btnBase} fixed left-[272px] bottom-4 w-11 h-11`}
        style={btnStyle}
        onTouchStart={() => engineRef.current?.toggleCamera()}
      >
        CAM
      </button>
      <button
        type="button"
        className={`${btnBase} fixed right-56 top-3 w-11 h-11`}
        style={btnStyle}
        onTouchStart={() => onOpenModal('pause')}
      >
        MENU
      </button>
    </div>
  );
}
