# Examples

Ready-to-use configuration, batch URL list, and REST API client examples for **Bloodstream Download Engine (`bdle`, [https://bdle.stream](https://bdle.stream))**.

## Files

- `bloodstream.conf`: Example configuration file loaded from `$XDG_CONFIG_HOME/bloodstream/config` or `~/.config/bloodstream/config`.
- `urls.txt`: Sample placeholder URL list showing direct media and stream entries.
- `api-client.sh`: Minimal `curl` script querying `/api/health`, `/api/inspect`, and `/api/jobs` on a running `bloodstream serve` instance.

## Quick Run

Start the local server:

```sh
bloodstream serve --host 127.0.0.1 --port 7474 --web-dir site --out-dir ./downloads
```

Query the API:

```sh
sh examples/api-client.sh http://127.0.0.1:7474 https://example.com/sample.mp4
```

Install the example config:

```sh
mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/bloodstream"
cp examples/bloodstream.conf "${XDG_CONFIG_HOME:-$HOME/.config}/bloodstream/config"
```
