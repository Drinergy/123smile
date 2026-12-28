import { useSyncExternalStore } from "react";

/** False until the page's scripts run. A form sent before that reloads the page and loses what they entered. */
export const useReady = () => useSyncExternalStore(() => () => {}, () => true, () => false);
