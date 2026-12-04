---
"@eventuras/scribo-markdown": patch
---

The README's links to the other packages and to `RELEASE.md` are full GitHub URLs. They were relative to the repository root, so they were broken on npm, where the README is shown from the package folder.
