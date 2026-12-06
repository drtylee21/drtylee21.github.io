# Claude Board: live Claude list + morning email — setup guide

How the pieces fit together:

```
Chrome on your Mac                Private GitHub repo               Your devices / inbox
┌─────────────────────┐  once a  ┌──────────────────────┐          ┌──────────────────────────┐
│ Claude Board Feed   │ ───────► │ claude-board-data    │ ◄──────► │ Board (Android + Mac)    │
│ (reads titles/dates │   day    │  feed.json  (list)   │          │ drtylee21.github.io/     │
│  from claude.ai)    │          │  board.json (board)  │ ───────► │ dashboard/               │
└─────────────────────┘          └──────────────────────┘  08:15   │ Morning email (Gmail)    │
                                                            SGT    └──────────────────────────┘
```

## One-time setup (about 15 minutes)

### 1. Create the private data repository
1. Go to <https://github.com/new>.
2. Repository name: `claude-board-data`.
3. Choose **Private**.
4. Tick **Add a README file**, so the repository isn't empty.
5. Click **Create repository**.

### 2. Let the morning email read it
1. Go to <https://github.com/apps/claude/installations/select_target> and choose your account.
2. Under **Repository access**, add `claude-board-data` (or keep "All repositories"), then **Save**.

### 3. Create a GitHub token with minimal rights
1. Go to <https://github.com/settings/personal-access-tokens/new> (a *fine-grained* token).
2. **Token name:** `Claude Board`. **Expiration:** 1 year (note the date; you'll repeat this step then).
3. **Repository access:** *Only select repositories* → `claude-board-data`.
4. **Permissions → Repository permissions → Contents:** *Read and write*. Leave everything else as it is.
5. Click **Generate token** and copy it (it starts with `github_pat_`). You'll paste it in steps 5 and 6.
   Keep it private. It can only touch `claude-board-data`, nothing else in your account.

### 4. Install the extension in Chrome on your Mac
1. Download the code: <https://github.com/drtylee21/drtylee21.github.io> → green **Code** button → **Download ZIP**, then unzip it.
2. Move the `extension` folder somewhere permanent, e.g. `Documents/Claude Board Feed`. Chrome runs it from there, so don't delete it.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked**, and choose that folder.
4. Click the puzzle-piece icon in Chrome's toolbar and pin **Claude Board Feed**.

It also works in Edge, Brave and Arc. It does not work in Safari or inside the Claude desktop app.

### 5. Connect the extension
1. Make sure you're logged in to <https://claude.ai> in Chrome.
2. Click the **Claude Board Feed** icon.
3. Data repository: `drtylee21/claude-board-data`. GitHub token: paste it.
4. Click **Sync now**. After a few seconds the dot turns green: "Sent N chats and projects."
   - Red "not accepted": open a claude.ai tab in Chrome, log in, and press **Sync now** again.

### 6. Connect the board on each device (phone and Mac)
1. Open <https://drtylee21.github.io/dashboard/> (or the installed app).
2. Tap the **gear** icon.
3. Data repository: `drtylee21/claude-board-data`. Token: paste the same token.
4. Tap **Save & sync now**.
5. A **New from Claude** section appears with chats and projects you used in the last 14 days. For each one:
   - **Track** puts it on your active board.
   - **Not now** puts it in the inactive pile.
   - **Skip** hides it. It comes back if you work on it again in Claude.

### 7. The morning email
A scheduled task in Claude emails you the board every day at **08:15 Singapore time**. It is sent through your own Gmail, from you to you. It lists Focus, Active (with next steps and anything untouched for 7+ days), New from Claude, and the inactive pile. If your Mac hasn't sent a fresh list for more than 36 hours, the email says so at the top.

## Day to day
- Keep Chrome running on your Mac (it can be in the background). Each day, the first time Chrome is running and online after 06:00, the extension sends the list once.
- If the Mac is off or asleep until after 08:15, that morning's email uses the previous list, and says when it's from.
- Everything you decide on the board (active, inactive, pinned, notes, renamed titles) is kept. The daily list only adds new items and refreshes Claude's titles and dates.

## Safeguards
- **Read-only:** the extension only reads three list addresses on claude.ai. It never sends, edits, deletes or renames anything.
- **Titles and dates only:** it never reads what's inside your chats, not even Claude's chat summaries.
- **Once a day:** one run per day after 06:00, at most 3 tries if something fails, 2 hours apart.
- **Minimal access:** the extension can only reach `claude.ai` and `api.github.com`. The token can only reach `claude-board-data`.
- **Private storage:** the data lives in a private repository that only your GitHub login (and the Claude GitHub App you allowed) can open.
- **Your login stays in Chrome:** your claude.ai login is never copied anywhere.
- **Stops if claude.ai changes:** if claude.ai's answers stop looking as expected, the extension stops and shows "needs update" instead of guessing.
- **Unofficial:** it relies on claude.ai's internal lists, which aren't meant for outside tools, so it can break without warning. Check Anthropic's terms if you want to be certain it's allowed for your account.

## Turning it off
- **Pause:** click the extension icon → tick **Pause daily sync**.
- **Remove completely:**
  1. Delete the extension at `chrome://extensions`.
  2. Delete the token at <https://github.com/settings/personal-access-tokens>.
  3. Delete the `claude-board-data` repository (Settings → Delete).
  4. Ask Claude to delete the "Claude Board morning email" scheduled task.

## Troubleshooting
| What you see | What to do |
|---|---|
| Extension: "claude.ai did not accept the request" | Log in to claude.ai in Chrome, keep a tab open, press **Sync now**. |
| Extension: "needs update" | claude.ai changed. Ask Claude to update the extension, then replace the folder and click ↻ on `chrome://extensions`. |
| Extension or board: 401 / 403 | The token expired or lacks Contents read & write on `claude-board-data`. Make a new one (step 3) and paste it in both places. |
| Board: "Data repository not found" | Check the spelling `drtylee21/claude-board-data`, and that the token includes that repository. |
| Email says "couldn't build today's summary" | Usually step 1 or 2 isn't done yet. The email names the failing step. |
