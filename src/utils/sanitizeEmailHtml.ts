const allowedTags = new Set([
  'A', 'B', 'BLOCKQUOTE', 'BR', 'CAPTION', 'CODE', 'DD', 'DIV', 'DL', 'DT',
  'EM', 'H1', 'H2', 'H3', 'H4', 'HR', 'I', 'LI', 'OL', 'P', 'PRE', 'S',
  'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TABLE', 'TBODY', 'TD', 'TH',
  'THEAD', 'TR', 'U', 'UL'
]);

const forbiddenTags = new Set([
  'APPLET', 'BASE', 'BUTTON', 'EMBED', 'FORM', 'FRAME', 'FRAMESET', 'IFRAME',
  'IMG', 'INPUT', 'LINK', 'MATH', 'META', 'OBJECT', 'OPTION', 'PICTURE',
  'PORTAL', 'SCRIPT', 'SELECT', 'SOURCE', 'STYLE', 'SVG', 'TEMPLATE',
  'TEXTAREA', 'TRACK', 'VIDEO', 'AUDIO'
]);

const allowedAttributes = new Set(['align', 'colspan', 'dir', 'rowspan', 'title']);

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export const sanitizeEmailHtml = (html: string): string => {
  if (!html || typeof DOMParser === 'undefined') return escapeHtml(html || '');

  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const sanitizeChildren = (parent: Element) => {
      Array.from(parent.childNodes).forEach(node => {
        if (node.nodeType === Node.COMMENT_NODE) {
          node.remove();
          return;
        }
        if (!(node instanceof Element)) return;
        if (forbiddenTags.has(node.tagName)) {
          node.remove();
          return;
        }

        sanitizeChildren(node);
        if (!allowedTags.has(node.tagName)) {
          node.replaceWith(...Array.from(node.childNodes));
          return;
        }

        Array.from(node.attributes).forEach(attribute => {
          if (node.tagName === 'A' && attribute.name.toLowerCase() === 'href') {
            try {
              const url = new URL(attribute.value);
              if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
                node.removeAttribute(attribute.name);
              } else {
                node.setAttribute('href', url.href);
              }
            } catch {
              node.removeAttribute(attribute.name);
            }
            return;
          }
          if (!allowedAttributes.has(attribute.name.toLowerCase())) {
            node.removeAttribute(attribute.name);
          }
        });

        if (node.tagName === 'A' && node.hasAttribute('href')) {
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      });
    };

    sanitizeChildren(doc.body);
    return doc.body.innerHTML;
  } catch {
    return escapeHtml(html);
  }
};
