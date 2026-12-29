# Workspace checks

These signed-in screens were checked against public guides on December 29, 2026. The reference was the documented flow alongside a production Chrome view at 1440 × 860 and 390 × 860. The account dashboard and its exact dimensions were unavailable. The help articles loaded, but their embedded image CDN timed out. Screenshots below show this app only. The checks cover the described controls and responsive layout. They do not establish a pixel match with a private account.

## Home

The [agent guide](https://help.heygen.com/en/articles/12402907-how-to-get-started-with-video-agent) describes opening the planner from Home, choosing a presenter and a voice and attaching source material. The [brand guide](https://help.heygen.com/en/articles/9889198-how-to-create-a-brand-system) also places brand selection in the add menu of the prompt box. The [Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) informed the script handoff.

| State | 1440 | 390 |
| --- | --- | --- |
| New browser | [Desktop](screens/home-fresh-1440.jpg) | [Phone](screens/home-fresh-390.jpg) |
| Script, avatar, voice, brand, document and picture | [Desktop](screens/home-ready-1440.jpg) | [Phone](screens/home-ready-390.jpg) |
| Return from Studio | [Desktop](screens/home-returning-1440.jpg) | [Phone](screens/home-returning-390.jpg) |

| Difference found | Resolution and test |
| --- | --- |
| Brand selection was only a chip | The plus menu opens the same brand list. The selected brand reaches the saved project. |
| Adding a file switched away from Agent | Pictures and supported text documents now travel to Agent in memory. In Script mode documents add scenes and pictures become backgrounds. |
| Reload could lose the chosen voice or switch editing modes | Choices stay with the current tab. Chrome verified a voice override, brand, portrait shape and script after reload. A missing selected avatar no longer picks another person silently. |
| The phone offered creation shortcuts without the dashboard composer | A collapsible script and brief composer now follows both creation shortcuts and precedes recent work and template ideas. |
| Saved work could be hard to identify after creation | Tests open the exact saved project from Recent creations, switch between projects and exports and exercise empty desktop searches. |

The fixture uses the generated apple as a fictional presenter and a local test brand. No account, portrait or external provider is involved. Home attachments accept JPEG, PNG, WebP, plain text, Markdown, SRT and VTT. Imported video, slide or PDF processing belongs to the respective tools. Attached files stay in memory until handoff. A reload clears them.

```sh
npm run test -- apps/web/src/shell/shell.test.tsx apps/web/src/test/landing-agent.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/workspace.browser.mjs --workers=1
```
