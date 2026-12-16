Gemini via agy is the only signed-in, headless prompt option confirmed by local status and help. Grok accepts headless prompts. Muse has no verified prompt CLI.
Grok sign-in is unknown. Muse exposes a Chrome host. No end-to-end Hermes handoff or publishing access was verified for any of the three.

# Alienware platform scout, 2026-12-16

Codex (GPT-6) · Tool Evaluator · date app and OnlineRecycle

## Local sign-in

All eight resolved on PATH. Versions came from `--version`. Sign-in refers to the named program only. No prompt, login, post or upload was attempted.

- Hermes 0.23.4 — yes for the two providers below, according to individual `hermes auth status <provider>` checks.
- Grok 1.0.70 — unknown. Neither `grok --help` nor `grok login --help` advertised a sign-in check.
- Gemini 0.65.0 — unknown. No status or whoami in CLI help.
- agy 1.5.32 — yes. `agy login --status` returned 0.
- Codex 0.177.3 — yes. `codex login status`.
- Claude 2.1.325 — yes. `claude auth status`.
- OpenClaw 2026.11.2 — unknown. `openclaw models status --json` failed with invalid configuration. Channel health cannot establish model sign-in.
- Freebuff 0.2.36 — unknown. Help offers login and doctor, with no sign-in status or whoami.

## What Hermes can hand off

`hermes auth list` listed three providers. Individual status checks gave **yes** for `ollama-cloud` and `opencode-zen`, **no** for `openrouter`. Separate checks gave **no** for `xai`, `gemini`, `google-gemini-cli`, `anthropic` and `openai-codex`. A local CLI session does not establish a Hermes provider login.

The [wheel adapter](../router/adapters/hermes.ts) copies a prompt over SCP and runs `hermes -z --query-file <remotePromptPath>` over SSH. Local PATH and local sign-ins therefore prove nothing about that worker. For a local OPSis process, these are candidate child commands from installed help. Run under the same Windows account with hidden process creation, redirected output and no interactive input. The [runner](../router/adapters/agy.ts) uses `windowsHide: true`. No delegation was exercised.

- Grok — `grok.exe --single "say hi"`. Help says “Single-turn prompt. Prints the response to stdout and exits”.
- Gemini — `agy.exe --print "say hi"` or `gemini.cmd --prompt "say hi"` from a hidden command shell. Prefer agy based on its status.
- Muse — no supported command shape found. Do not dispatch a prompt to the browser host.

## Publishing evidence

**X.** Neither X-specific reading nor posting as the account was established for this CLI. Installed help says “Disable web search and web fetch tools” for `--disable-web-search`. The [CLI reference](https://docs.grok.com/build/cli/reference) documents that flag. The separate [X Search tool](https://docs.grok.com/developers/tools/x-search) supports “keyword search, semantic search, user search, and thread fetch on X”. That API capability does not prove the CLI has it. No X publish command appeared in help. [Create Post](https://docs.x.com/x-api/posts/create-post) requires a separate user-authorized write request to `POST /2/tweets`.

**Meta.** PATH, Program Files, local Programs, Windows app aliases, npm, WinGet, Scoop and local bin name checks found no plain `muse`, `meta`, `meta-ai`, `metaai` or `meta-muse` command. Windows lists `Facebook.Muse` 6.22.0.0 with only `MuseChromeHost.exe` as an execution alias. PATH also contains `fcc-muse.exe`. Its name alone does not establish a Meta CLI. Neither executable was launched.

- [Facebook Page feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/) accepts `POST /{page-id}/feed` with Page authorization, including `pages_manage_posts`.
- [Instagram professional accounts](https://developers.facebook.com/documentation/instagram-platform/content-publishing) use `POST /{ig-id}/media` then `POST /{ig-id}/media_publish` once the container is ready. Instagram Login requires `instagram_business_content_publish`. Facebook Login uses `instagram_content_publish`. Account grants remain unknown.

**YouTube.** Neither CLI showed an upload command. No tracked TypeScript, MJS, Python or PowerShell file matched the literal `youtube.upload`. Missing proof includes an uploader bound to the target channel, a project with YouTube Data API v3 enabled, an OAuth client and channel consent for an accepted scope such as `youtube.upload`. Their presence outside the repo is unknown. See [OAuth setup](https://developers.google.com/youtube/v3/guides/authentication) and [videos.insert](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert). Keep uploads private. The [agent standard](../../docs/standards/AGENT-STANDARD.md) reserves publication for Josh, which conflicts with hands-free publication.

## Automation rules

- [Meta spam standard](https://transparency.meta.com/policies/community-standards/spam/) bars high-frequency posting “either manually or automatically, at very high frequencies.” Wording checked in the [archived standard](https://github.com/OpenTermsArchive/vlopses-au-versions/blob/main/Facebook/Community%20Guidelines.md) because the live policy page was unavailable. [Instagram](https://developers.facebook.com/documentation/instagram-platform/content-publishing) caps API publishing at 100 posts per rolling 24 hours.
- [X automation rules](https://help.x.com/en/rules-and-policies/x-automation) — “You may not automatically post about trending topics on X, or use automation to attempt to influence or manipulate trending topics.”
- [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies) — “you must not automate or trigger views, uploads, comments, likes, dislikes, or other actions without the user's prior specific and express consent”.
