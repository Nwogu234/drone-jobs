"use client";

import { useEffect, useRef } from "react";

/** Where the drone hovers relative to the pointer, like a balloon on a string. */
const REST_X = 26;
const REST_Y = -40;
/** Spring pull towards the rest point and how quickly the swing dies down. */
const STIFFNESS = 0.05;
const DAMPING = 0.8;

/**
 * A small drone tethered to the mouse pointer. It lags behind, swings and
 * settles, the way a balloon follows a child who is running with it.
 * Its light blinks when the visitor clicks. Decoration only: desktop pointers
 * only, off under reduced motion, and it never catches clicks.
 */
export default function CursorDrone() {
  const layerRef = useRef<SVGSVGElement>(null);
  const droneRef = useRef<SVGGElement>(null);
  const stringRef = useRef<SVGPathElement>(null);
  const signalRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const drone = droneRef.current;
    const string = stringRef.current;
    if (!layer || !drone || !string) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    const pointer = { x: 0, y: 0 };
    const pos = { x: 0, y: 0 };
    const vel = { x: 0, y: 0 };
    let frame = 0;
    let started = false;

    const draw = () => {
      // Lean into the direction of travel, and let the string sag a little.
      const tilt = Math.max(-28, Math.min(28, vel.x * 2.2));
      drone.setAttribute("transform", `translate(${pos.x} ${pos.y}) rotate(${tilt})`);
      const midX = (pointer.x + pos.x) / 2 - vel.x * 1.5;
      const midY = (pointer.y + pos.y) / 2 + 6;
      string.setAttribute("d", `M${pointer.x} ${pointer.y}Q${midX} ${midY} ${pos.x} ${pos.y + 5}`);
    };

    const tick = () => {
      const targetX = pointer.x + REST_X;
      const targetY = pointer.y + REST_Y;
      vel.x = (vel.x + (targetX - pos.x) * STIFFNESS) * DAMPING;
      vel.y = (vel.y + (targetY - pos.y) * STIFFNESS) * DAMPING;
      pos.x += vel.x;
      pos.y += vel.y;
      draw();
      const settled =
        Math.abs(vel.x) + Math.abs(vel.y) < 0.02 &&
        Math.abs(targetX - pos.x) + Math.abs(targetY - pos.y) < 0.2;
      frame = settled ? 0 : window.requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (!started) {
        // First sighting: start at the rest point instead of flying in from the corner.
        started = true;
        pos.x = pointer.x + REST_X;
        pos.y = pointer.y + REST_Y;
      }
      // Step out of the way over text people need to read or type: form fields and job tickets.
      const target = event.target instanceof Element ? event.target : null;
      layer.style.opacity = target?.closest("input, textarea, select, .ticket, [data-no-drone]") ? "0" : "1";
      if (!frame) frame = window.requestAnimationFrame(tick);
    };

    // A click makes the drone's light blink twice and sends out a ring, so the
    // visitor sees that the site registered what they did.
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !started) return;
      const signal = signalRef.current;
      if (!signal) return;
      signal.classList.remove("dj-click");
      // Reading the box restarts the animation when clicks come quickly.
      void signal.getBoundingClientRect();
      signal.classList.add("dj-click");
    };

    const onLeave = () => {
      layer.style.opacity = "0";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg
      ref={layerRef}
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed inset-0 z-[60] hidden h-full w-full transition-opacity duration-300 lg:block"
      style={{ opacity: 0 }}
    >
      <path
        ref={stringRef}
        fill="none"
        stroke="rgba(148, 163, 184, 0.55)"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <g ref={droneRef}>
        {/* Arms */}
        <path d="M-9 -6L9 6M9 -6L-9 6" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
        {/* Rotors */}
        <g fill="rgba(34, 211, 238, 0.14)" stroke="#22d3ee" strokeWidth="1.5">
          <circle cx="-9" cy="-6" r="5" />
          <circle cx="9" cy="-6" r="5" />
          <circle cx="-9" cy="6" r="5" />
          <circle cx="9" cy="6" r="5" />
        </g>
        {/* Body */}
        <rect x="-4.5" y="-4.5" width="9" height="9" rx="2.5" fill="#22d3ee" />
        <g ref={signalRef}>
          <circle className="dj-click-ring" cx="0" cy="0" r="16" fill="none" stroke="#6ee7b7" strokeWidth="1.5" opacity="0" />
          <circle className="dj-click-light" cx="0" cy="0" r="1.6" fill="#020617" />
        </g>
      </g>
    </svg>
  );
}
