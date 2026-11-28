# WordPress / any CMS

**Option A — script (recommended):** upload `fdl-widgets.iife.js` (or a single tool such as `tools/emergency-fund.iife.js`)
to your media library or theme folder, then add a *Custom HTML* block:

```html
<fdl-tool tool="emergency-fund" theme="light"></fdl-tool>
<script src="/wp-content/uploads/fdl/fdl-widgets.iife.js" defer></script>
```

**Option B — iframe:** upload the `dist/` folder to a subdomain you control (e.g. `tools.example.com/fdl/`), then:

```html
<iframe id="fdl-ef" title="Emergency fund calculator" loading="lazy"
  src="https://tools.example.com/fdl/iframe.html?tool=emergency-fund&parentOrigin=https://www.example.com"></iframe>
<script src="https://tools.example.com/fdl/fdl-iframe-host.js"></script>
<script>FDLIframe.autoResize(document.getElementById('fdl-ef'), 'https://tools.example.com');</script>
```

The iframe posts only its height, only to the exact `parentOrigin`. No user input ever leaves the iframe.
