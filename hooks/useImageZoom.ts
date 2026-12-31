import React, { useRef, useState } from 'react';

type Point = { x: number; y: number };
type Pan = Point;

type Gesture =
  | { type: 'drag'; pointerId: number; point: Point }
  | {
      type: 'pinch';
      pointerIds: [number, number];
      distance: number;
      zoom: number;
      pan: Pan;
      center: Point;
      bounds: DOMRect;
    };

interface UseImageZoomOptions {
  minZoom?: number;
  maxZoom?: number;
  wheelStep?: number;
}

export const useImageZoom = ({ minZoom = 1, maxZoom = 5, wheelStep = 1.2 }: UseImageZoomOptions = {}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);

  const onWheel: React.WheelEventHandler<HTMLDivElement> = (event) => {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const cursorX = event.clientX - bounds.left - bounds.width / 2;
    const cursorY = event.clientY - bounds.top - bounds.height / 2;
    const nextZoom = Math.min(maxZoom, Math.max(minZoom, zoom * (event.deltaY < 0 ? wheelStep : 1 / wheelStep)));
    const ratio = nextZoom / zoom;

    setZoom(nextZoom);
    setPan(nextZoom <= 1 ? { x: 0, y: 0 } : {
      x: cursorX - (cursorX - pan.x) * ratio,
      y: cursorY - (cursorY - pan.y) * ratio
    });
  };

  const onPointerDown: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || (event.target as HTMLElement).closest('button')) return;

    if (event.pointerType === 'touch') {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      event.currentTarget.setPointerCapture(event.pointerId);
      const activePointers = pointers.current.size === 2 ? Array.from(pointers.current.entries()) : [];

      if (activePointers.length === 2) {
        const [[firstId, first], [secondId, second]] = activePointers;
        const distance = Math.hypot(second.x - first.x, second.y - first.y);
        if (distance > 0) {
          gesture.current = {
            type: 'pinch',
            pointerIds: [firstId, secondId],
            distance,
            zoom,
            pan,
            center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
            bounds: event.currentTarget.getBoundingClientRect()
          };
          setIsDragging(true);
          return;
        }
      }
      if (pointers.current.size > 2) return;
    }

    if (zoom <= 1) return;
    if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { type: 'drag', pointerId: event.pointerId, point: { x: event.clientX, y: event.clientY } };
    setIsDragging(true);
  };

  const onPointerMove: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (pointers.current.has(event.pointerId)) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    const activeGesture = gesture.current;
    if (!activeGesture) return;

    if (activeGesture.type === 'pinch') {
      const first = pointers.current.get(activeGesture.pointerIds[0]);
      const second = pointers.current.get(activeGesture.pointerIds[1]);
      if (!first || !second) return;

      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const nextZoom = Math.min(maxZoom, Math.max(minZoom, activeGesture.zoom * distance / activeGesture.distance));
      const ratio = nextZoom / activeGesture.zoom;
      const originX = activeGesture.center.x - activeGesture.bounds.left - activeGesture.bounds.width / 2;
      const originY = activeGesture.center.y - activeGesture.bounds.top - activeGesture.bounds.height / 2;
      const centerX = center.x - activeGesture.bounds.left - activeGesture.bounds.width / 2;
      const centerY = center.y - activeGesture.bounds.top - activeGesture.bounds.height / 2;

      setZoom(nextZoom);
      setPan(nextZoom <= 1 ? { x: 0, y: 0 } : {
        x: centerX - (originX - activeGesture.pan.x) * ratio,
        y: centerY - (originY - activeGesture.pan.y) * ratio
      });
      return;
    }

    if (activeGesture.pointerId !== event.pointerId) return;
    setPan((current) => ({
      x: current.x + event.clientX - activeGesture.point.x,
      y: current.y + event.clientY - activeGesture.point.y
    }));
    gesture.current = { ...activeGesture, point: { x: event.clientX, y: event.clientY } };
  };

  const onPointerUp: React.PointerEventHandler<HTMLDivElement> = (event) => {
    const activeGesture = gesture.current;
    const wasPinching = activeGesture?.type === 'pinch' && activeGesture.pointerIds.includes(event.pointerId);
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (activeGesture?.type === 'pinch' && !wasPinching) return;

    if (wasPinching) {
      const remainingPointer = Array.from(pointers.current.entries())[0];
      if (remainingPointer && zoom > 1) {
        gesture.current = {
          type: 'drag',
          pointerId: remainingPointer[0],
          point: remainingPointer[1]
        };
        setIsDragging(true);
      } else {
        gesture.current = null;
        setIsDragging(false);
      }
      return;
    }

    if (activeGesture?.type === 'drag' && activeGesture.pointerId === event.pointerId) {
      gesture.current = null;
      setIsDragging(false);
    }
  };

  return { zoom, pan, isDragging, onWheel, onPointerDown, onPointerMove, onPointerUp };
};
