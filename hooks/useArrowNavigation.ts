import { useEffect, RefObject } from 'react';

/**
 * Hook to enable arrow key navigation between focusable elements.
 * Supports basic sequential navigation and grid-based navigation if data-row/data-col attributes are present.
 */
export const useArrowNavigation = (containerRef: RefObject<HTMLElement | null>, enabled: boolean = true) => {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement as HTMLElement;
      if (!activeElement || !containerRef.current?.contains(activeElement)) return;

      // List of keys we handle
      const navKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'];
      if (!navKeys.includes(e.key)) return;

      // Special handling for Autocomplete suggestions - if they are open, let them handle arrows
      // We check if the active element has a parent with a certain class or if it's an input with suggestions
      // In our app, AutocompleteInput handles its own arrows when suggestions are open.
      // We can check if the event was already handled or if we should skip.
      if (e.defaultPrevented) return;

      const focusableElements = Array.from(
        containerRef.current.querySelectorAll(
          'input:not([disabled]):not([readonly]), select:not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly]), [tabindex="0"]:not([disabled])'
        )
      ) as HTMLElement[];

      const currentIndex = focusableElements.indexOf(activeElement);
      if (currentIndex === -1) return;

      const currentRow = activeElement.getAttribute('data-row');
      const currentCol = activeElement.getAttribute('data-col');

      let nextElement: HTMLElement | null = null;

      if (currentRow !== null && currentCol !== null) {
        // Grid-based navigation
        const row = parseInt(currentRow);
        const col = currentCol;

        if (e.key === 'ArrowDown' || e.key === 'Enter') {
          nextElement = containerRef.current.querySelector(`[data-row="${row + 1}"][data-col="${col}"]`) as HTMLElement;
          // If not found, try next focusable
          if (!nextElement && e.key === 'Enter') nextElement = focusableElements[currentIndex + 1];
        } else if (e.key === 'ArrowUp') {
          nextElement = containerRef.current.querySelector(`[data-row="${row - 1}"][data-col="${col}"]`) as HTMLElement;
        } else if (e.key === 'ArrowRight') {
          // Only move if cursor is at the end of input
          if (activeElement instanceof HTMLInputElement) {
            if (activeElement.selectionStart === activeElement.value.length) {
              nextElement = focusableElements[currentIndex + 1];
            }
          } else {
            nextElement = focusableElements[currentIndex + 1];
          }
        } else if (e.key === 'ArrowLeft') {
          // Only move if cursor is at the beginning of input
          if (activeElement instanceof HTMLInputElement) {
            if (activeElement.selectionStart === 0) {
              nextElement = focusableElements[currentIndex - 1];
            }
          } else {
            nextElement = focusableElements[currentIndex - 1];
          }
        }
      } else {
        // Sequential navigation
        if (e.key === 'ArrowDown' || e.key === 'Enter') {
          nextElement = focusableElements[currentIndex + 1];
        } else if (e.key === 'ArrowUp') {
          nextElement = focusableElements[currentIndex - 1];
        } else if (e.key === 'ArrowRight') {
          if (activeElement instanceof HTMLInputElement && activeElement.selectionStart === activeElement.value.length) {
            nextElement = focusableElements[currentIndex + 1];
          }
        } else if (e.key === 'ArrowLeft') {
          if (activeElement instanceof HTMLInputElement && activeElement.selectionStart === 0) {
            nextElement = focusableElements[currentIndex - 1];
          }
        }
      }

      if (nextElement) {
        e.preventDefault();
        nextElement.focus();
        if (nextElement instanceof HTMLInputElement) {
          nextElement.select();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [containerRef, enabled]);
};
