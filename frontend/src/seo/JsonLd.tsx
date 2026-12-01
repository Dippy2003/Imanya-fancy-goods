import { useEffect, type FC } from 'react';

interface JsonLdProps {
  /** Unique id so the same block is replaced, not duplicated, on re-render. */
  id: string;
  data: Record<string, unknown> | null;
}

/** Injects a schema.org JSON-LD block into <head> and removes it when the page unmounts. */
export const JsonLd: FC<JsonLdProps> = ({ id, data }) => {
  const json = data ? JSON.stringify(data).replace(/</g, '\\u003c') : null;

  useEffect(() => {
    if (!json) return;
    const elId = `jsonld-${id}`;
    let el = document.getElementById(elId) as HTMLScriptElement | null;
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = elId;
      document.head.appendChild(el);
    }
    el.textContent = json;
    return () => {
      el?.remove();
    };
  }, [id, json]);

  return null;
};
