import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Hook partilhado de acessibilidade para modais e painéis:
 * - Fecha com a tecla Escape (exceto quando `disabled` está ativo)
 * - Guarda o elemento focado antes da abertura e restaura o foco ao fechar
 * - Move o foco inicial para dentro do contentor do modal se nenhum filho já estiver focado
 * - Retém a navegação Tab / Shift+Tab dentro do modal (focus trap)
 */
export default function useModalA11y(open, onClose, options = {}) {
  const { disabled = false, autoFocus = true } = options;
  const containerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(disabled);
  onCloseRef.current = onClose;
  disabledRef.current = disabled;

  useEffect(() => {
    if (!open) return undefined;
    const prevFocused = typeof document !== "undefined" ? document.activeElement : null;

    let rafId = null;
    if (autoFocus && typeof requestAnimationFrame !== "undefined") {
      rafId = requestAnimationFrame(() => {
        const el = containerRef.current;
        if (!el) return;
        if (el.contains(document.activeElement)) return;
        const focusable = el.querySelector(FOCUSABLE_SELECTOR);
        if (focusable && typeof focusable.focus === "function") {
          focusable.focus({ preventScroll: true });
        } else if (typeof el.focus === "function") {
          el.focus({ preventScroll: true });
        }
      });
    }

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !disabledRef.current) {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key === "Tab") {
        const el = containerRef.current;
        if (!el) return;
        const nodes = Array.from(el.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (node) => node.offsetParent !== null
        );
        if (nodes.length === 0) {
          e.preventDefault();
          el.focus?.({ preventScroll: true });
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !el.contains(document.activeElement)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (document.activeElement === last || !el.contains(document.activeElement)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      if (rafId !== null && typeof cancelAnimationFrame !== "undefined") {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener("keydown", handleKeyDown);
      if (prevFocused && typeof prevFocused.focus === "function" && document.contains(prevFocused)) {
        try {
          prevFocused.focus({ preventScroll: true });
        } catch {
          // Ignora se o elemento anterior já não for focável
        }
      }
    };
  }, [open, autoFocus]);

  return {
    containerRef,
    dialogProps: {
      ref: containerRef,
      role: "dialog",
      "aria-modal": "true",
      tabIndex: -1,
    },
  };
}
