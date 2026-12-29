# OpenHeyGen screen map

[29 December creator workflow checks](creator-workflows.md) cover homepage file and script import, a searchable video tools directory, noise reduction and pause trimming, direct MP4 and WebM export, timed caption editing, webcam portraits, grouped avatar looks, Studio quiz editing, standalone interactive playback, timed dubbing and Colab media import.

[Public layout measurements, controls and outstanding routes](public-screen-inventory.md)

28 December 2026 · [Module plan](reuse-research.md) · [Sources](reuse-sources.md) · [Execution options](runtime-options.md)

Use this alongside the product plan. The layouts in the diagrams are proposed arrangements. The observation columns describe public views or official screenshots. Actions, error handling and handoffs are design requirements for this project, not claims that a competitor handles each edge case. Use independent branding and cleared assets. No signed-in visual match has been certified.

## Public comparison on 29 December 2026

Chrome compared the live public pages and a production build at 1440 × 860 and 390 × 860. Remote video streams were blocked during the layout pass. The [57 local routes and screen states](local-screen-check.md) and [creator checks](creator-workflows.md) record separate visual and interaction coverage. All 556 automated checks passed, including 29 Playwright tests in Chrome.

| Public page | Local route | Observed difference and local behavior |
| --- | --- | --- |
| [Homepage](https://www.heygen.com/) | `#/` | The heading starts around y=210 on desktop. The mobile gallery precedes the composer and shows neighboring slides. A soft diagonal gradient runs behind the translucent composer. Each of eight starters has three scripted scenes and editable titles, using five original pictures. Local examples use still images. The menus open Studio, tools, agent setup and permission controls. Local providers replace the commercial model catalog. |
| [AI Studio](https://www.heygen.com/ai-studio) | `#/platform/ai-studio` | Editable sample narration, scene previews and an independent Studio copy. The mobile script stacks above the canvas. |
| [Video Agent](https://www.heygen.com/video-agent) | `#/platform/video-agent` | Two-column desktop form and stacked mobile form. Empty input uses the visible example. Counts reflect the current browser profile. |
| [Avatars](https://www.heygen.com/avatars) | `#/platform/avatars` | The ribbon and mobile heading follow the public hierarchy. The local catalog offers selectable illustrations and consented uploads. |
| [Computer](https://www.heygen.com/heygen-computer) | `#/platform/mcp` | Client tabs, prompt builder, optional downloadable stdio MCP tool, JSON transfer and Studio preview. Hosted connections and automatic rendering remain separate. |
| [Identity Vault](https://www.heygen.com/identity-vault) | `#/platform/identity-vault` | Local portrait permissions, associated projects, withdrawal and reconfirmation. No biometric verification or cross-account protection. |
| [Speech Cleanup](https://www.heygen.com/apps/ai-speech-cleanup) | `#/apps/ai-speech-cleanup` | Breadcrumbs, two-column intro with a waveform and a stacked phone view. The file picker opens a local cut editor. Retakes use manual ranges and video cuts can be visible. |
| [PPT/PDF to Video](https://help.heygen.com/en/articles/13007313-ppt-pdf-to-video) | `#/slides`, `#/slides?write=1` | Source choices lead to per-slide editing and reordering. Heading, body, narration and shape layers open in Studio. PDF artwork stays fixed. |
| [Research](https://www.heygen.com/research) | `#/platform/research` | Original engineering notes with an actual MP4 and WebM encoding check in place of a commercial publication archive. |

## Model choice

[AI Sources](creator-workflows.md#choose-a-model) at `#/settings` offers automatic selection and manual overrides, with task-specific browser links. The desktop launcher can identify a compatible installed image model. Technical connection settings live under **Advanced**.

## Local illustration animation

The [Talking Avatar tool](creator-workflows.md#animate-an-illustrated-presenter) at `#/tool/talking-avatar` uses a two-column recording and preview layout that stacks on phones. The 12 bundled presenters support audio-driven cartoon mouths, blinking and Studio editing. A portrait upload still requires a separate talking-photo source for facial motion.

## Presenter workflow

```text
Home → brief / avatar / reference → agent plan → scene editor → preview → generate
   └→ existing project                                      └→ watch / export
Editor
Title | aspect | brand | undo                               Preview | Generate
Script + voice       | stage with selected layer              | tool inspector
                     | play · scene thumbnails · add scene    | tool rail
```

The public entry was checked in a desktop browser. The other observations come from frames in the linked official guides. They include light and dark themes and multiple interface generations. The current commercial account layout may differ.

| Screen | What the reference shows | Interaction and handoff to implement |
|---|---|---|
| [Public creation](https://www.heygen.com/) | White centered hero and wide composer. Attachment, avatar, framing and automatic selection controls line up underneath. Cyan action on the right, video example below. | Let a person start a brief before choosing a provider. Carry it into the project without submitting it externally. |
| [Home](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) | Left navigation with a primary create action and asset shortcuts, agent input centered near top, recent video tiles below. | Resume a draft, open a completed video, or create a project from the composer. Show a useful first-run example if empty. |
| [Agent](https://help.heygen.com/en/articles/12402907-how-to-get-started-with-video-agent) | A different shell with narrow product rail, recent conversations, new action and avatar/model/context chips in the composer. | Associate files and instructions with one conversation. Review the plan and hand scenes into Studio with stable IDs. |
| [Presenter picker](https://help.heygen.com/en/articles/10034438-how-to-get-started-with-photo-avatars) | Asset subsection, personal and public tabs, wide search, grid/list controls and New Avatar above the catalog. | Separate owned assets and licensed samples. Collect permission before identity processing. Keep voice and appearance independently editable. |
| [Studio](https://help.heygen.com/en/articles/11049837-create-your-first-video-in-our-studio) | Thin top bar, large script column left, centered landscape preview, vertical tools right. Playhead, scene thumbnails and plus tile occupy the lower strip. | Editing a scene updates its own preview. Reorder without losing narration. Duplicate with independent edits. Preview must work before costly generation. |
| [Script](https://help.heygen.com/en/articles/11381771-how-to-write-scripts-in-the-ai-studio) | Stacked speaker blocks pair small thumbnails and voice selectors with editable narration. Selected scene highlighted below. | Link cursor, active scene and voice. Preview one segment, insert a pause and flag stale audio only for changed lines. |
| [Presenter and voice inspector](https://help.heygen.com/en/articles/11202248-using-voices-in-the-ai-studio) | Right panel between stage and icon strip. Avatar, voice, motion engine, background, crop shape, radius and zoom stack vertically. | Selecting a layer changes the inspector. Preserve framing across a voice change and retain the previous take on failure. |
| [Media](https://help.heygen.com/en/articles/7951425-add-media-in-ai-studio) | Dark variant with the portrait stage centered in the available space and timeline along its lower edge. | Add a local asset, transform and trim it, choose fit or fill, and confirm duration and cropping survive export. |
| [Captions](https://help.heygen.com/en/articles/8305536-how-to-use-captions) | Caption settings beside a vertical preview within the editor shell. | Toggle burn-in separately from subtitle download. Verify line wraps, timing and safe areas after a ratio change. |
| [Screen recording](https://help.heygen.com/en/articles/14251628-how-to-use-screen-recorder-in-ai-studio) | Floating recording status and controls over the editor preview. | Request permission only at start. Stop capture on cancel or tab close, review the recording, insert it as a timed layer. |
| [Templates](https://help.heygen.com/en/articles/13466178-how-to-use-templates-in-heygen-to-streamline-video-creation) | Brand subnavigation, search field, category tabs, large creation tile and sample thumbnails. | Clone to an independent project. Validate missing media and required variables before generation. |
| [Brand system](https://help.heygen.com/en/articles/9889198-how-to-create-a-brand-system) | Secondary list beside a grid of logo and palette cards. Creation view uses category tabs with visual themes. | Preview changes, scope to project or workspace, preserve the kit version used by a previous render. |
| [Brand permissions](https://help.heygen.com/en/articles/8830251-how-to-use-brand-glossary) | Settings sidebar with governance selected, default brand, policy choices and separate permission rows. | Govern who edits terms and applies styles. Show a read-only state when editing is restricted. |
| [Translate, empty](https://help.heygen.com/en/articles/10029081-how-to-get-started-with-video-translation) | Centered upload zone, project choice, URL entry below, history on the left and glossary access above. | Import a permitted source, validate format, preview duration and choose a target language. |
| [Translate, loaded](https://help.heygen.com/en/articles/10029081-how-to-get-started-with-video-translation) | Source language, destination and engine in a row above a large player. Advanced settings and script review sit below. | Review timed segments, correct names, approve dubbing and optional lip pass separately. Save each locale as a new version. |
| [Shared workspace](https://help.heygen.com/en/articles/13540469-single-editor-mode-collaborate-on-video-projects-in-real-time) | Member table and role/status columns, invite action, space list and visibility toggles. | Resolve edit ownership, preserve unsent changes if access is revoked, allow a review-only link where hosted. |
| [LiveAvatar](https://help.heygen.com/en/articles/10035615-how-to-get-started-with-liveavatar) | Separate minimal console with avatars, contexts and developers at left. A plus card starts creation. | Pair a permitted identity with a context and test room. Handle microphone denial, interruption, reconnect and explicit end. |

## Completion states to design

These are proposed controls for the parts hidden behind accounts. Use [the main route and stub inventory](reuse-research.md) and [local screen map](architecture/screen-map.md) for detailed implementation status.

| View | Layout and required behavior |
|---|---|
| Generation review | Thumbnail, title, destination and format above a list of changed scenes. Identify the engine, transferred assets, missing rights, projected spend and available cancellation before start. |
| Progress and history | Per-scene status, job log, preview and retry. Only retry a billed operation after resolving the previous job ID. |
| Watch and share | Player, captions, downloads and revision selector on the left. Link scope, time-coded comments, reactions and analytics on the right when a service exists. Keep file export usable offline. |
| Batch and integrations | Template variables beside data columns with row previews and errors. Start valid rows deliberately, report partial success and export a results manifest. |
| Interactive output | Scene graph beside a player with clickable choices. Test branches, keyboard focus and fallback to linear video. Interactive behavior needs a player bundle. |

## Screen review checklist

- Compare desktop and narrow layouts using the same fixture. Record viewport, product version, account role, entry action, screenshot reference and expected destination. Keep a separate row per modal and tab.
- Test a fresh project, a restored project, missing permissions, missing models, active work, partial failure, cancel, reconnect and export. Keep input edits across recoverable errors.
- On a narrow viewport, collapse secondary navigation and inspectors before shrinking the primary preview. Preserve keyboard order, named controls, visible focus and status announcements.
- Track layout, actions, persisted data, output quality and rights independently. Mark an inaccessible state unverified. A visible control alone cannot close a workflow gap.

## Browser review on 28 December 2026

The [desktop contact sheet](screens/map1440.png) and [phone contact sheet](screens/map390.png) record a clean local workspace in Chrome at 1440 × 860 and 390 × 860 CSS pixels. Both use reduced resolution captures. The pass covered the landing page and all 26 entries in the web feature registry. None produced a page exception or horizontal overflow at the document level. The screenshots show initial views only.

| Area | Routes opened |
|---|---|
| Entry and presenters | Landing, home, avatar, avatars, voices |
| Brand | brand, templates, glossary |
| Projects | projects, videos, trash, watch without a video ID |
| Creation and sources | apps, settings without a runner, translate, agent, creative, slides, batch |
| Module pages | integrations, podcast, cinematic, card, remix, upscale, interactive, clipping |

The [revised desktop Home](screens/latest-home.png) follows the Home guide’s dark Create action in the left panel, centered composer and recent creations below. The local app retains the separate icon rail, Sources control, light gradient, onboarding and independent brand colors. The [revised phone Home](screens/latest-phone.png) uses a drawer and presents creation shortcuts above recent items. These captures supersede Home in the contact sheets.

In a separate 1440 × 870 run, switching Agent to Script and submitting two paragraphs opened two scenes. Elements → Title → Animate this layer → Rise opened the [motion inspector](screens/motion.png). The script, canvas, right tool rail and bottom timeline follow the Studio guide. The [1.5× preview](screens/active.png) advanced the playhead. [Reloading](screens/restored.png) retained the draft and both thumbnails. The title begins hidden during its entrance. At [390 × 860](screens/editor-phone.png), the script view opens separately.

The browser pass used a silent draft without a presenter. Audio synchronization, production rendering, connected accounts, paid generation and the full set of dialogs remain unverified in this pass. Public guide frames do not establish pixel parity with the current signed-in service. See [unfinished controls](todo.md) for the implementation backlog.
