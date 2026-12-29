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

## Scene planner

The [public planning guide](https://help.heygen.com/en/articles/12402907-how-to-get-started-with-video-agent) shows the brief and the options for continuing it. We compared its two illustrations side by side with Chrome at both sizes. The guide shows a desktop dialog. The planner here is a separate workspace, so you can edit the storyboard and conversation on the same page. The screenshots use this studio’s own media and text.

| State | 1440 | 390 |
| --- | --- | --- |
| Brief and options | [Desktop](screens/agent-start-1440.jpg) | [Phone](screens/agent-start-390.jpg) |
| Restored scenes | [Desktop](screens/agent-board-1440.jpg) | [Phone](screens/agent-board-390.jpg) |

* The guide keeps the brief and presenter controls together. Inspiration used to push the entire composer below the fold on a phone. The phone now starts with the script, presenter, voice, shape and submission controls. It opens style options below them. Desktop keeps the inspiration column and its expand control.
* Brand and attachments previously required side menus. They now sit together with writing instructions. Instructions are only used by a selected writer. They stay out of a word-for-word script.
* A tab reload could restore text alone and lose media. **Save draft** now stores an independent copy with the script, conversation, attached documents and pictures, scene art and selected settings on this device. Browser storage can be cleared. Without an explicit save, the active tab still keeps only a text draft. **Saved drafts** restores or deletes a saved copy. Opening a draft replaces the current unsaved edits. Opening a storyboard in Studio creates a new project every time.
* **Chat** asks for the intended audience. You can revise one scene without a writer by typing its number followed by a colon and the replacement line. **New chat** clears the previous files and undo history. Check the saved drafts before changing conversations.
* Reference analysis uses six sampled frames from up to the first 12 seconds of a browser-decodable clip, up to 250 MB. It measures shape, runtime, average color and broad motion. The source video stays out of the saved draft and Studio project. Chrome read the locally produced [postcard](local-runs/postcard.mp4), then verified the color and shape on the saved scene.

The tests check script and picture retention, instructions, undo, ordering, chat revisions, independent Studio copies, deletion, and an upgrade from the earlier browser database format. They do not establish real writer or illustration inference.

```sh
npm run test -- apps/web/src/test/landing-agent.test.tsx apps/web/src/pages/agent/style.test.ts packages/studio-core/test/store.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/agent.browser.mjs --workers=1
```
