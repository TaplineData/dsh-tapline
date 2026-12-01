<img src="assets/tapline-icon-256.png" alt="Tapline" width="64" height="64">

# Tapline for DeepSeek Harness

Web search and public platform data for DeepSeek Harness through the [Tapline API](https://tapline.sh).

The plugin adds two things:

- A `tapline` search provider for Harness's built-in `web_search` tool. It returns Brave Search results through `GET /v1/brave-search/search`.
- Six tools that read public data, one for each platform:

| Tool | Platform | Examples of endpoints |
| --- | --- | --- |
| `tapline_youtube` | YouTube | search, video metadata, subtitles, comments, channels, playlists |
| `tapline_google_maps` | Google Maps | place search, place details, reviews, photos, directions |
| `tapline_tiktok` | TikTok | profiles, videos, transcripts, comments, hashtag search |
| `tapline_instagram` | Instagram | profiles, posts, reels, comments |
| `tapline_x` | X | profiles, user posts, single posts, communities, trends |
| `tapline_linkedin` | LinkedIn | profiles, companies, posts, jobs |

Each tool takes an `endpoint` (one of that platform's GET paths) and its `params`, and returns the JSON body without its empty fields. The model gets at most 20,000 characters per call: for a list, the first whole items that fit; otherwise the start of the JSON. A note says what was cut. The tool description lists every endpoint with its parameters. The [endpoint reference](https://api.tapline.sh/openapi.json) has the full list and the fields.

## Off until you set a key

Without `TAPLINE_API_KEY`, the plugin changes nothing: the `tapline_*` tools are not offered to the model, and `web_search` keeps the provider it has today. The plugin does not change Harness's default search provider; you select Tapline for `web_search` yourself (see below).

## Install

Requires DeepSeek Harness 0.2.2-rc.5 or later (below 0.4) and Node.js 22.12 or later. Install into the profile you use, then restart Harness:

```sh
npx @deepseek-ai/dsh plugin --profile web add github:TaplineData/dsh-tapline
npx @deepseek-ai/dsh web
```

Profiles are separate: `web`, `tui` and `headless` each need their own install. Replace `web` with the profile you run.

## Set the key

Get a key at [tapline.sh](https://tapline.sh). Then do one of these:

- Set `TAPLINE_API_KEY` in the environment Harness starts in:

  ```sh
  TAPLINE_API_KEY=... npx @deepseek-ai/dsh web
  ```

- Store it in Harness's credentials file, `$DSH_HOME/.credentials.yaml` (keep it at `chmod 600`):

  ```yaml
  version: 1
  refs:
    TAPLINE_API_KEY: <your key>
  ```

The key is read on every call, so a stored key applies without a restart.

Each call spends credits. The endpoint reference lists the cost of each call. The balance check (`/v1/account/credits`) is free.

## Use Tapline for `web_search`

With the key set, select the `tapline` provider. Add this to your profile's `cordis.patch.yml` (`$DSH_HOME/profiles/<profile>/cordis.patch.yml`):

```yaml
- id: web
  config:
    searchProvider: tapline
    fetchProvider: http
```

A config patch replaces the row's whole config object, so keep any other field your profile sets on `web` (the shipped profiles set `fetchProvider: http`). `DSH_WEB_SEARCH_PROVIDER=tapline` in the environment does the same.

To go back, remove the `searchProvider` line, or the key.

## Privacy

Search queries and tool parameters are sent to Tapline. Every request sends the key in the `X-API-Key` header and identifies the plugin with the user agent `dsh-tapline/<version>`. Results are external content, and Harness marks search results as untrusted data for the model.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No `tapline_*` tools | No key was found. Set `TAPLINE_API_KEY` in the environment or the credentials file. |
| `WEB_PROVIDER_CONFIGURED_MISSING` | The plugin is not installed in this profile. Install it into the profile you run, and restart Harness. |
| `web_search` still uses another provider | The `web` row does not set `searchProvider: tapline`. Check the composed profile with `npx @deepseek-ai/dsh --profile web --dump-config`. |
| `Tapline HTTP 401` | The key is wrong or revoked. |
| `Tapline HTTP 402` | The account has no credits left. |

## Development

```sh
npm ci
npm test                                  # offline: real Harness tool runtime and web seam, mocked API
TAPLINE_API_KEY=... npm run test:live     # real Tapline API; spends credits
```

The code is plain JavaScript and needs no build step.

## Contact

hello@tapline.sh

## License

MIT
