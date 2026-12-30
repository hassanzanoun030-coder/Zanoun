import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

export const SubHeaderAddButtonContext = createContext<HTMLDivElement | null | undefined>(undefined);

type SubHeaderAddButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

const SubHeaderAddButton: React.FC<SubHeaderAddButtonProps> = ({ className, ...props }) => {
  const host = useContext(SubHeaderAddButtonContext);
  const resolvedClassName = className?.split(/\s+/).includes('fc-filter-add-button')
    ? className
    : ['fc-filter-add-button', className].filter(Boolean).join(' ');
  const button = <button {...props} className={resolvedClassName} />;

  if (host === undefined) return button;
  return host ? createPortal(button, host) : null;
};

export default SubHeaderAddButton;
