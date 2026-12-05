---
"stative": patch
"@fluxdown/core": patch
---

Release retired streaming subscriptions and descriptor captures, make teardown
safe during synchronous reentry, and preserve readable Core block snapshots after
destruction. Publish replacement plugins before releasing retired instances, even
if a retired plugin throws during cleanup.
