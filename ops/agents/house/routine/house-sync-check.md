# Daily agent-file check

Once daily on Alienware, use a current dream-online main checkout. Confirm both
inbox\queued and inbox\running exist under %USERPROFILE%\antigravity\.fable-kitchen.
Run in PowerShell from the checkout root.

```powershell
$inbox = Join-Path $env:USERPROFILE 'antigravity\.fable-kitchen\inbox'
node ops/agents/house-sync.mjs check-all --inbox $inbox --write-tickets
```

Omit --write-tickets to preview. Report the output and read house-sync-status.json
in the kitchen. Exit 1 means a repository failed its check, even if a ticket already
exists. Investigate fetch or GitHub errors before retrying. Never queue by hand.
