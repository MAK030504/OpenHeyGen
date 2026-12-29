# Workspace checks

These signed-in screens were checked against public guides on December 29, 2026. The public dashboard illustration in the Video Agent guide was placed alongside production Chrome views at 1440 × 860 and 390 × 860. The guide illustrates a returning desktop user. For the narrow screen we checked whether each action stayed accessible. The current account dashboard and its exact phone layout were unavailable. Screenshots below show this app only. The checks cover the described controls and responsive layout. They do not establish a pixel match with a private account.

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
| Adding a file switched away from Agent | A typed brief or explicit Agent selection keeps pictures and documents with the planner. Files alone default to Script, where documents add scenes and pictures become backgrounds. |
| Reload could lose the chosen voice or switch editing modes | Choices stay with the current tab. Chrome verified a voice override, brand, portrait shape and script after reload. A missing selected avatar no longer picks another person silently. |
| The phone offered creation shortcuts without the dashboard composer | A collapsible script and brief composer now follows both creation shortcuts and precedes recent work and template ideas. |
| Saved work could be hard to identify after creation | Tests open the exact saved project from Recent creations, switch between projects and exports and exercise empty desktop searches. |

On a returning desktop, the guide places three columns of tools directly under the prompt box. An extra recent-projects panel pushed those tools down by a full row here. The grid now starts immediately below the composer and measures 912 pixels across at 1440. The searchable project list follows it. The smaller first-run dashboard still includes onboarding and a shortcut for creating the first project. The phone uses two large creation controls, a collapsible composer and a drawer.

The fixture uses the generated apple as a fictional presenter and a local test brand. No account, portrait or external provider is involved. Home attachments accept JPEG, PNG, WebP, plain text, Markdown, SRT and VTT. Imported video, slide or PDF processing belongs to the respective tools. Attached files stay in memory until handoff. A reload clears them.

```sh
npm run test -- apps/web/src/shell/shell.test.tsx apps/web/src/test/landing-agent.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/workspace.browser.mjs --workers=1
```

## Navigation

The same guide shows Home, avatars, brands, tools and projects in the rail. Its second panel places dated work directly under the create action. The [first video guide](https://help.heygen.com/en/articles/11049837-create-your-first-video-in-our-studio) describes opening the editor. The app also has local search and model settings. On phones the drawer makes room for the agent shortcut and keeps brands in the menu. The public images do not show the open search dialog or all keyboard states. The checks below exercise those actions in this app.

| State | 1440 | 390 |
| --- | --- | --- |
| Tools and navigation | [Desktop](screens/nav-apps-1440.jpg) | [Drawer](screens/nav-apps-390.jpg) |
| Create a video or translate | [Desktop](screens/nav-create-1440.jpg) | [Phone](screens/nav-create-390.jpg) |
| Search pages | [Desktop](screens/nav-search-1440.jpg) | [Phone](screens/nav-search-390.jpg) |

* Extra shortcuts pushed dated work down. The shortcuts now appear only on an empty desktop. Returning users see their latest work directly after the create action.
* The open panel lost keyboard focus after a reload with reduced motion. Its descendants now skip the inherited visibility transition. Chrome checks both directions and remembers the choice through a reload.
* Escape followed immediately by a shortcut could dismiss a newly reopened dialog. The browser tests close and reopen Create and Search, verify focus return and use the keyboard for selection.
* The phone drawer stays open on the first page of a section so the other tools remain reachable. Selecting a secondary destination closes it. The navigation checks also open a new portrait project and verify that the editor mounts.

```sh
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/navigation.browser.mjs --workers=1
```
