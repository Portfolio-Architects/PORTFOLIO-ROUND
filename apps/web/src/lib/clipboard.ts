/**
 * Copies plain text to the user's clipboard using the modern Async Clipboard API
 * with a type-safe legacy textarea fallback for in-app WebViews or restricted contexts.
 */
function copyWithTextareaFallback(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const textarea = document.createElement('textarea');
  try {
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const legacyExec = Reflect.get(document, 'execCommand');
    if (typeof legacyExec === 'function') {
      return Boolean((legacyExec as (commandId: string) => boolean).call(document, 'copy'));
    }
    return false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy (e.g. in-app WebView or non-HTTPS dev)
    }
  }
  return copyWithTextareaFallback(text);
}
