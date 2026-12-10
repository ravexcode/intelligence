import { useEffect } from "preact/hooks";

export const APP_NAME = "Intelligence";

/** Sets `<title>` to "<title> · Intelligence" while mounted and restores the previous one after. */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
