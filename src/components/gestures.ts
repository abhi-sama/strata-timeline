import { type RefObject, useEffect, useRef } from 'react';

export interface ZoomGestureHandlers {
  /** A gesture began: stop anything that is still moving the row. */
  onGestureStart(): void;
  onPan(deltaX: number): void;
  /** `steps` is a change in zoom position, in stops: above 0 zooms out, below 0 zooms in. */
  onZoom(steps: number, anchorX: number): void;
  /** The gesture ended. `velocity` is in pixels per millisecond, 0 when the reader let go at rest. */
  onRelease(velocity: number): void;
}

interface GestureOptions {
  /** Dragging pans and two fingers pinch. Off where something else owns the pointer, leaving the wheel. */
  drag?: boolean;
}

type GestureEventLike = Event & { scale: number; clientX: number };

/** Zoom positions per pixel of wheel travel: two notches of a mouse wheel to a stop. */
const WHEEL_STEPS = 0.005;
/** A trackpad pinch arrives as small wheel deltas with the control key set. */
const PINCH_WHEEL_STEPS = 0.02;
/** Zoom positions per halving or doubling of the distance between two fingers. */
const PINCH_STEPS = 2.4;
/** How long the wheel has to be quiet before the gesture counts as over. */
const WHEEL_REST_MS = 170;

/** Pointer, wheel and pinch handling for a surface that pans sideways and zooms. */
export function useZoomGestures(
  ref: RefObject<HTMLElement | null>,
  handlers: ZoomGestureHandlers,
  { drag = true }: GestureOptions = {},
) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const pointers = new Map<number, { x: number; y: number; scrollsSummary: boolean }>();
    let dragging = false;
    let suppressClick = false;
    let startX = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let pinchDistance = 0;
    let pinchMiddle = 0;
    let gestureScale = 1;
    let wheelTimer: number | null = null;

    const localX = (clientX: number) => clientX - element.getBoundingClientRect().left;
    const pair = () => {
      const [a, b] = [...pointers.values()];
      return { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y), middle: (a!.x + b!.x) / 2 };
    };
    const beginDrag = () => {
      dragging = true;
      suppressClick = true;
      element.dataset.dragging = 'true';
      // A drag that began on text would otherwise leave a selection behind it.
      window.getSelection()?.removeAllRanges();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const scrollsSummary = Boolean((event.target as Element).closest('[data-card-scroll]'));
      if (scrollsSummary && event.pointerType !== 'touch') {
        suppressClick = false;
        return;
      }
      if (!drag) return;
      latest.current.onGestureStart();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, scrollsSummary });
      if (pointers.size === 1) {
        dragging = false;
        suppressClick = false;
        startX = lastX = event.clientX;
        lastTime = event.timeStamp;
        velocity = 0;
      } else if (pointers.size === 2) {
        const { distance, middle } = pair();
        pinchDistance = distance;
        pinchMiddle = middle;
        beginDrag();
        for (const id of pointers.keys()) element.setPointerCapture(id);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;

      if (pointers.size === 1) {
        if (!dragging) {
          // A single finger can scroll the selected summary natively. A pair still pinches the row.
          if (pointer.scrollsSummary) return;
          // A small movement is still a click or a tap.
          if (Math.abs(event.clientX - startX) < 5) return;
          beginDrag();
          element.setPointerCapture(event.pointerId);
        }
        const deltaX = event.clientX - lastX;
        const elapsed = Math.max(event.timeStamp - lastTime, 1);
        velocity = 0.7 * (deltaX / elapsed) + 0.3 * velocity;
        lastX = event.clientX;
        lastTime = event.timeStamp;
        latest.current.onPan(deltaX);
      } else if (pointers.size === 2) {
        const { distance, middle } = pair();
        if (pinchDistance > 0 && distance > 0) {
          latest.current.onZoom(-Math.log2(distance / pinchDistance) * PINCH_STEPS, localX(middle));
        }
        latest.current.onPan(middle - pinchMiddle);
        pinchDistance = distance;
        pinchMiddle = middle;
      }
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return;
      if (pointers.size === 1) {
        // One finger lifted from a pinch: carry on as a drag from where the other finger is.
        const [remaining] = [...pointers.values()];
        lastX = remaining!.x;
        lastTime = event.timeStamp;
        velocity = 0;
        return;
      }
      if (pointers.size > 0) return;
      if (dragging) {
        delete element.dataset.dragging;
        const recent = event.timeStamp - lastTime < 90;
        latest.current.onRelease(event.type === 'pointerup' && recent ? velocity : 0);
      }
      dragging = false;
    };

    // The click that ends a drag must not select the period under the pointer.
    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const restAfterWheel = () => {
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        wheelTimer = null;
        latest.current.onRelease(0);
      }, WHEEL_REST_MS);
    };

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && (event.target as Element).closest('[data-card-scroll]')) return;
      event.preventDefault();
      if (wheelTimer === null) latest.current.onGestureStart();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1;
      const deltaX = event.deltaX * unit;
      const deltaY = event.deltaY * unit;
      if (event.ctrlKey) {
        latest.current.onZoom(deltaY * PINCH_WHEEL_STEPS, localX(event.clientX));
      } else if (event.shiftKey || Math.abs(deltaX) > Math.abs(deltaY)) {
        latest.current.onPan(-(Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY));
      } else {
        latest.current.onZoom(deltaY * WHEEL_STEPS, localX(event.clientX));
      }
      restAfterWheel();
    };

    // Safari reports trackpad pinch through its own gesture events.
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      gestureScale = 1;
      latest.current.onGestureStart();
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      if (pointers.size > 0) return;
      const gesture = event as GestureEventLike;
      if (gesture.scale > 0) {
        latest.current.onZoom(-Math.log2(gesture.scale / gestureScale) * PINCH_STEPS, localX(gesture.clientX));
      }
      gestureScale = gesture.scale;
    };
    const onGestureEnd = (event: Event) => {
      event.preventDefault();
      if (pointers.size === 0) latest.current.onRelease(0);
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerEnd);
    element.addEventListener('pointercancel', onPointerEnd);
    element.addEventListener('click', onClickCapture, true);
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('gesturestart', onGestureStart);
    element.addEventListener('gesturechange', onGestureChange);
    element.addEventListener('gestureend', onGestureEnd);
    return () => {
      if (wheelTimer !== null) window.clearTimeout(wheelTimer);
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerEnd);
      element.removeEventListener('pointercancel', onPointerEnd);
      element.removeEventListener('click', onClickCapture, true);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('gesturestart', onGestureStart);
      element.removeEventListener('gesturechange', onGestureChange);
      element.removeEventListener('gestureend', onGestureEnd);
    };
  }, [ref, drag]);
}
