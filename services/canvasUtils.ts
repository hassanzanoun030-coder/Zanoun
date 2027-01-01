
/**
 * Robustly replaces unsupported CSS color functions (oklch, oklab, color-mix)
 * with resolved rgb/rgba values using a canvas context.
 * This is necessary because html2canvas 1.4.1 does not support these modern CSS color functions.
 */
export const fixOklchColors = (clonedDoc: Document, root: HTMLElement = clonedDoc.body) => {
  const canvas = clonedDoc.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const clonedWindow = clonedDoc.defaultView;
  if (!ctx || !clonedWindow) return;

  const resolveColor = (colorStr: string): string => {
    if (!colorStr || !/oklch|oklab|color-mix|lab|lch/i.test(colorStr)) return colorStr;
    
    try {
      ctx.fillStyle = 'rgba(0,0,0,0)'; // Reset
      ctx.fillStyle = colorStr;
      const resolved = ctx.fillStyle;
      
      // If the browser resolved it to something else (usually rgb/rgba/hex), return that
      if (resolved && !/oklch|oklab|color-mix|lab|lch/i.test(resolved)) {
        return resolved;
      }

      // If we are here, the browser couldn't resolve it or it's still in an unsupported format
      // We'll try one more trick: using a temporary element
      const temp = clonedDoc.createElement('div');
      temp.style.color = colorStr;
      clonedDoc.body.appendChild(temp);
      const style = clonedWindow.getComputedStyle(temp).color;
      clonedDoc.body.removeChild(temp);
      
      if (style && !/oklch|oklab|color-mix|lab|lch/i.test(style)) {
        return style;
      }
    } catch (e) {
      // Ignore conversion errors
    }
    
    // If we still can't resolve it, return a safe fallback to prevent html2canvas from crashing
    // Better a transparent/black pixel than a failed screenshot
    return 'rgba(0,0,0,0)';
  };

  const functions = ['oklch', 'oklab', 'color-mix', 'lab', 'lch'];

  /**
   * Manually parses text to find and replace color functions, handling nested parentheses correctly.
   */
  const processText = (text: string): string => {
    if (!text || !/oklch|oklab|color-mix|lab|lch/i.test(text)) return text;
    
    let result = text;
    // Sort functions by length descending to avoid partial matches (e.g., 'lab' matching inside 'oklab')
    const sortedFunctions = [...functions].sort((a, b) => b.length - a.length);
    
    sortedFunctions.forEach(fn => {
      let searchPos = 0;
      while (true) {
        // Use regex to find the function name followed by optional whitespace and an open parenthesis
        // Ensure it's not preceded by 'ok' if we're looking for 'lab' or 'lch'
        const regex = new RegExp((fn === 'lab' || fn === 'lch' ? '(?<!ok)' : '') + fn + '\\s*\\(', 'i');
        const searchString = result.substring(searchPos);
        const match = searchString.match(regex);
        
        if (!match || match.index === undefined) break;
        
        const startIdx = searchPos + match.index;
        const openParenIdx = startIdx + match[0].indexOf('(');
        
        let depth = 0;
        let endIdx = -1;
        for (let i = openParenIdx; i < result.length; i++) {
          if (result[i] === '(') depth++;
          else if (result[i] === ')') {
            depth--;
            if (depth === 0) {
              endIdx = i;
              break;
            }
          }
        }
        
        if (endIdx !== -1) {
          const fullMatch = result.substring(startIdx, endIdx + 1);
          const resolved = resolveColor(fullMatch);
          result = result.substring(0, startIdx) + resolved + result.substring(endIdx + 1);
          searchPos = startIdx + resolved.length;
        } else {
          searchPos = startIdx + match[0].length;
        }
      }
    });
    return result;
  };

  // 2. Fix all elements in the cloned document by "baking" computed styles into inline styles
  // This is the most aggressive but effective way to handle unsupported CSS features in html2canvas.
  const elements = [root, ...Array.from(root.querySelectorAll('*'))];
  
  // List of properties that often cause issues or are essential for layout/visuals
  // We don't want to bake EVERY property as it might be too slow, but we need enough.
  const essentialProps = [
    'position', 'display', 'flex', 'flex-direction', 'justify-content', 'align-items',
    'width', 'height', 'margin', 'padding', 'border', 'background', 'color',
    'font-family', 'font-size', 'font-weight', 'line-height', 'text-align',
    'box-shadow', 'border-radius', 'opacity', 'visibility', 'z-index',
    'top', 'left', 'right', 'bottom', 'transform', 'overflow', 'box-sizing'
  ];

  elements.forEach(el => {
    const htmlEl = el as HTMLElement;
    if (htmlEl.tagName === 'SCRIPT' || htmlEl.tagName === 'STYLE' || htmlEl.tagName === 'LINK') return;

    try {
      const computedStyle = clonedWindow.getComputedStyle(htmlEl);
      let inlineStyle = '';
      let hasModernColor = false;
      
      // Only iterate through properties that might contain colors
      const colorProps = [
        'color', 'background-color', 'background-image', 'border-color', 
        'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
        'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke'
      ];

      colorProps.forEach(prop => {
        const value = computedStyle.getPropertyValue(prop);
        if (value && /oklch|oklab|color-mix|lab|lch/i.test(value)) {
          hasModernColor = true;
          const resolvedValue = processText(value);
          inlineStyle += `${prop}: ${resolvedValue} !important; `;
        }
      });
      
      // If the element has modern colors, we bake them into inline styles
      if (hasModernColor) {
        // Also bake essential layout properties to ensure it stays in place
        const layoutProps = ['display', 'position', 'width', 'height', 'margin', 'padding', 'flex', 'grid'];
        layoutProps.forEach(prop => {
          const value = computedStyle.getPropertyValue(prop);
          if (value) inlineStyle += `${prop}: ${value} !important; `;
        });
        
        htmlEl.style.cssText += inlineStyle;
      }
      
      // Arabic text shaping fix: html2canvas often breaks Arabic ligatures if letter-spacing is applied
      // or if it doesn't correctly handle RTL text shaping.
      if (htmlEl.innerText && /[\u0600-\u06FF]/.test(htmlEl.innerText)) {
        htmlEl.style.letterSpacing = 'normal';
        htmlEl.style.textRendering = 'optimizeLegibility';
        htmlEl.style.fontFeatureSettings = '"kern" 0';
      }
    } catch (e) {
      // Ignore errors for individual elements
    }
  });

  // 3. We keep stylesheets now, but we'll try to remove only the ones that cause issues
  // if we can identify them. For now, let's just NOT remove all of them,
  // as baking only color-affected elements means we still need the rest of the CSS.
  // Instead, we'll just let html2canvas handle it.
};

export const html2canvasWithFix = async (element: HTMLElement, options: any = {}) => {
  const { default: html2canvas } = await import('html2canvas');
  const originalOnClone = options.onclone;
  const captureId = element.dataset.pdfId;
  
  return html2canvas(element, {
    ...options,
    onclone: (clonedDoc) => {
      const captureRoot = captureId
        ? clonedDoc.querySelector<HTMLElement>(`[data-pdf-id="${captureId}"]`)
        : null;
      fixOklchColors(clonedDoc, captureRoot ?? clonedDoc.body);
      if (originalOnClone) {
        originalOnClone(clonedDoc);
      }
    }
  });
};
