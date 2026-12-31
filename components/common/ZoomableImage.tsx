import React from 'react';
import { useImageZoom } from '../../hooks/useImageZoom';

interface ZoomableImageProps {
  src?: string | null;
  alt: string;
  className: string;
  imageClassName?: string;
  minZoom?: number;
  wheelStep?: number;
  showZoomIndicator?: boolean;
  stopWheelPropagation?: boolean;
  title?: string;
  children?: React.ReactNode;
}

export const ZoomableImage: React.FC<ZoomableImageProps> = ({
  ...props
}) => <ZoomableImageFrame key={props.src ?? 'empty'} {...props} />;

const ZoomableImageFrame: React.FC<ZoomableImageProps> = ({
  src,
  alt,
  className,
  imageClassName = 'h-full w-full select-none object-contain',
  minZoom = 1,
  wheelStep = 1.2,
  showZoomIndicator = false,
  stopWheelPropagation = false,
  title,
  children
}) => {
  const imageZoom = useImageZoom({ minZoom, wheelStep });

  return (
    <div
      className={`${className} ${src ? imageZoom.zoom > 1 ? (imageZoom.isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in' : ''}`}
      onWheel={(event) => {
        if (stopWheelPropagation) event.stopPropagation();
        imageZoom.onWheel(event);
      }}
      onPointerDown={imageZoom.onPointerDown}
      onPointerMove={imageZoom.onPointerMove}
      onPointerUp={imageZoom.onPointerUp}
      onPointerCancel={imageZoom.onPointerUp}
      onDragStart={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
      title={title}
      style={{ touchAction: 'none' }}
    >
      {src && (
        <img
          src={src}
          alt={alt}
          className={imageClassName}
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          style={{
            transform: `translate3d(${imageZoom.pan.x}px, ${imageZoom.pan.y}px, 0) scale(${imageZoom.zoom})`,
            transformOrigin: 'center center',
            transition: imageZoom.isDragging ? 'none' : 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform'
          }}
        />
      )}
      {showZoomIndicator && src && imageZoom.zoom !== 1 && (
        <span className="absolute bottom-3 left-3 rounded-lg bg-slate-900/75 px-2 py-1 text-xs font-bold text-white" aria-live="polite">
          {Math.round(imageZoom.zoom * 100)}%
        </span>
      )}
      {children}
    </div>
  );
};
