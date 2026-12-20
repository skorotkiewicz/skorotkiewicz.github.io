---
title: "Change Firefox tabs back to square corners UPDATED"
date: 2026-10-28T04:24:05+02:00
year: "2026"
month: "2026/10"
# categories:
#   - Posts
tags:
  - browser
  - tabs
  - firefox
slug: change-firefox-tabs-back-to-square-corners
draft: false
---

How do I change the tabs back to square corners? 

Type `about:config` in the address bar, search for `browser.nova.enabled`, and double-click it to change its value to `false`.

https://support.mozilla.org/en-US/questions/1608888


=== UPDATE

How to disable the Nova design again following Firefox 162 update 

`nano /usr/lib/firefox/defaults/pref/autoconfig.js`

put 

```sh
//
pref("general.config.filename", "mozilla.cfg");
pref("general.config.obscure_value", 0);
```

`nano /usr/lib/firefox/mozilla.cfg`

```sh
//
unlockPref("browser.nova.enabled");
```

The first line has to be a comment, since Firefox ignores it, so keep the // on top.
