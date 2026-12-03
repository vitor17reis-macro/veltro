// ─── useDebounce ──────────────────────────────────────────────────────────────
// Adia a actualização de um valor até o utilizador parar de interagir.
// Usado internamente pelo AppContext no saveData (400ms).
import { useState, useEffect, useCallback, useRef } from "react";

export function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// ─── usePrevious ──────────────────────────────────────────────────────────────
// Guarda o valor anterior de qualquer variável React.
export function usePrevious(value) {
  const ref = useRef();
  useEffect(() => { ref.current = value; });
  return ref.current;
}

// ─── useLocalStorage ─────────────────────────────────────────────────────────
// Persiste estado no localStorage (fallback web quando Electron não está disponível).
export function useLocalStorage(key, initialValue) {
  const [storedValue, setStoredValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });
  const setValue = useCallback((value) => {
    try {
      const valueToStore = typeof value === "function" ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (e) {
      console.warn("useLocalStorage write failed:", e);
    }
  }, [key, storedValue]);
  return [storedValue, setValue];
}

// ─── useInterval ─────────────────────────────────────────────────────────────
// Executa uma função em intervalos regulares, com cleanup automático.
export function useInterval(callback, delay) {
  const savedCallback = useRef(callback);
  useEffect(() => { savedCallback.current = callback; }, [callback]);
  useEffect(() => {
    if (delay === null) return;
    const id = setInterval(() => savedCallback.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
}

// ─── useWindowSize ────────────────────────────────────────────────────────────
// Dimensões actuais da janela — útil para layouts responsivos no Electron.
export function useWindowSize() {
  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  useEffect(() => {
    const handler = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return size;
}
