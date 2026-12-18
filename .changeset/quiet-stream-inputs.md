---
"@fluxdown/react-hooks": patch
"@fluxdown/react-base": patch
"fluxdown": patch
---

Harden React streaming and StrictMode lifecycle: own core and slot resources per document with single-commit lazy initialization, commit-phase batched input sync, full state teardown with FinalizationRegistry fallback for aborted mounts/hydrations, React 19 Activity recovery, commit-safe hooks (`useLatestFn`, `useDeferredUnmount`, `useMemoValue`, `useStateValue`), and FIFO exception-isolated store notifications.
