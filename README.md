# Plugin Map

Explore Fishbiscuit’s live hex map of Pi Roam plugins from inside Pi Roam. Search the catalogue, filter by dependencies, and open a plugin’s source. **Use with your agent** opens a private Pi conversation beside the map and sends the current selection or search to it. The agent can also search the catalogue from other sessions.

## Install

On Pi Roam 1.10.0 or later, open **Global → Plugins → Add plugin** and paste:

```text
git:github.com/Fishbiscuit/pi-roam-plugin-map@v0.1.1
```

Or run:

```sh
pi-roam plugin install git:github.com/Fishbiscuit/pi-roam-plugin-map@v0.1.1
```

Then open **Home → Plugin Map**. Sign in as your Pi’s owner to use the map. The sidebar uses a model configured on your Pi. You can also download the release ZIP, unpack it, and add the resulting folder as a plugin source.

## Live data

The app reads the same [live catalogue](https://lab.fishbiscuit.me/pi-roam-map/catalogue.json) and hex layout as the [public map](https://lab.fishbiscuit.me/pi-roam-map/). The agent search tool reads the public catalogue and returns source links and dependencies. Choose plugins to install through Pi Roam’s normal installation flow.
