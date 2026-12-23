<p align="center">
  <img src="docs/images/banner.png" alt="Mission Control: tasks, finances and content in one window" width="820">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-13%2B-3b82f6" alt="macOS 13 or later">
  <img src="https://img.shields.io/badge/Electron-45-47848f" alt="Electron 45">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-45c49a" alt="MIT license"></a>
</p>

Mission Control is a personal dashboard for the Mac. It keeps your tasks, your money and your posts in one window, and stores them in a file on your computer. A web version of the same app runs on an iPhone, and the two can sync through your own GitHub account.

It is not related to the macOS feature of the same name.

## Features

- **Type a task the way you think it.** `send the invoice #finance fri !high` becomes a task with a tag, a due date and a priority.
- **Pick three things for today.** Daily focus shows how far you are.
- **See where the money is.** Free cash, savings and investments, monthly expenses, and a balance chart.
- **Move posts from idea to published.** A board for drafts, an editor with a character counter, and a button that splits a long text into a thread for X.
- **Do anything from the keyboard.** <kbd>⌘K</kbd> finds tasks, posts and commands.
- **Make it yours.** Five themes, or paste your own as JSON.
- **No account, no tracking.** The app goes online only if you turn on sync.

![Tasks: daily focus, quick input and the board](docs/images/tasks.png)

| Finances | Content |
| --- | --- |
| ![Finances: balance, investments and monthly expenses](docs/images/finances.png) | ![Content: checklist, post board and editor](docs/images/content.png) |

| iPhone: Overview | iPhone: Tasks | iPhone: Finances | iPhone: Content |
| --- | --- | --- | --- |
| <img src="docs/images/iphone-overview.png" alt="Overview on an iPhone-sized screen" width="200"> | <img src="docs/images/iphone-tasks.png" alt="Tasks on an iPhone-sized screen" width="200"> | <img src="docs/images/iphone-finances.png" alt="Finances on an iPhone-sized screen" width="200"> | <img src="docs/images/iphone-content.png" alt="Content on an iPhone-sized screen" width="200"> |

The screenshots show sample data.

## Install

There is no ready-made download yet, so you build the app yourself. You need:

- a Mac with Apple silicon and macOS 13 or later
- [Node.js](https://nodejs.org/en/download) 22.13 or later, which includes npm
- Git. If your Mac does not have it, run `xcode-select --install`
- about 1 GB of free space

Then run these commands in Terminal:

```sh
git clone https://github.com/ugenyng/MissionControl.git
cd MissionControl
npm ci
npm run dist
open dist/*.dmg
```

The first build downloads about 150 MB, so its time depends on your connection. On a fast one it takes less than a minute.

The last command opens a window. Drag Mission Control to Applications in it, then start the app from there. You can delete the `MissionControl` folder later, but keep it if you want to update.

To update, quit the app, run `git pull` and repeat the last three commands. Your data stays in place.

To try the app without installing it, run `npm start` after `npm ci`. The first start downloads Electron, about 130 MB, and shows no progress while it does. It uses the same data folder as the installed app.

## Use

### First steps

The app starts empty. There is no account to create and nothing to set up.

1. Press <kbd>N</kbd> and add a task.
2. In **Tasks**, star up to three tasks. They become your daily goals, and **Overview** shows how many are done.
3. Open **Finances** and press **Base numbers** to enter your balance and savings.
4. Open **Content** and add your first idea for a post.

### Quick input

Press <kbd>N</kbd>, type a task and press Return. These words can go anywhere in the line:

| You type | You get |
| --- | --- |
| `#tag` | A tag. `#finance`, `#dev`, `#blog` and similar tags also choose the category. |
| `today`, `tomorrow`, `day after tomorrow` | That day |
| `next mon`, `next week` | That day of the next week. Without a day, Monday. |
| `+3d`, `+2w`, `in 3 days`, `in a week` | That many days or weeks from now |
| `Aug 25`, `25 August`, `25.08`, `2027-08-25` | That date, this year or the next one |
| `!high`, `!low` | Priority. Without it, the priority is medium. |

A weekday such as `fri` counts at the end of the line or after `on`, `by` or `this`, so "Black Friday campaign" stays as it is. Russian words such as `завтра`, `пт` and `!высокий` work too.

### Shortcuts

| Key | Action |
| --- | --- |
| <kbd>⌘K</kbd> | Command palette |
| <kbd>1</kbd> to <kbd>4</kbd> | Switch between sections |
| <kbd>N</kbd> or <kbd>⌘N</kbd> | New task |
| <kbd>/</kbd> or <kbd>⌘F</kbd> | Search tasks |
| <kbd>⌘S</kbd> / <kbd>⌘O</kbd> | Export / import a backup |

![Command palette with results for "gpu"](docs/images/palette.png)

### On an iPhone

The web app is the `src` folder. It has to be on a web address that uses HTTPS.

1. Upload the `src` folder to a static hosting service. For example, drag it onto [Netlify Drop](https://app.netlify.com/drop) and sign in to keep the address. A free account is enough.
2. Open the address in Safari on the iPhone.
3. Choose **Share > Add to Home Screen**.

After the first visit the app also opens offline.

Your data is not part of that folder. It stays in the browser of the phone, so the public address shows an empty app to everyone else.

## Sync

Sync is off until you set it up. It keeps one copy of your data in a secret Gist, a small file in your GitHub account.

1. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with the account permission **Gists: read and write** and nothing else. A classic token with only the `gist` scope works too.
2. In the app, open **Sync**, paste the token and press **Connect**.
3. Do the same on the other device. It finds the Gist by itself.

If both devices changed, the newer version replaces the older one as a whole. The older one is kept as a safety copy: in the `snapshots` folder on the Mac, or behind **Sync > Download safety copy** in the web app. If two devices send changes in the same moment, one of them can be lost, so avoid editing on both at once.

## Privacy

- **Your data** is a plain JSON file on your Mac. The app sends no analytics and makes no network requests while sync is off.
- **A secret Gist is not private.** It is not listed or searchable, but anyone who has its link can read it, and so can GitHub. The data in it is not encrypted. Do not turn on sync if that is a problem for your finances.
- **The token on the Mac** is encrypted with a key from the macOS Keychain and stored in `sync.json`, apart from your data.
- **The token in the web app** is stored in the browser without encryption, because a web page has no access to the Keychain. Give it its own token, and host the app on an address that you do not share with other sites.
- **The token is never written** to the Gist, a backup or an exported file. Tests check this.
- **Disconnect** removes the token from the device. The Gist stays in your account until you delete it.

## Your data

Everything is in `~/Library/Application Support/Mission Control/`. **Mission Control > Show Data in Finder** opens it.

| File | What it is |
| --- | --- |
| `mission-control.json` | Your data |
| `backups/` | One copy per day, the last 20 days of use |
| `snapshots/` | Safety copies made before data is replaced, the last 10 |
| `sync.json` | Sync settings and the encrypted token |

The other files in this folder belong to Electron, the framework that runs the app. They are caches and window data.

If the data file is damaged, the app sets it aside and opens the newest backup.

To try the app with separate data, set another folder:

```sh
MISSION_CONTROL_DATA_DIR=/tmp/mission-control npm start
```

## Limitations

- The build is for Apple silicon. Intel Macs, Windows and Linux are not tested.
- The app is not notarized by Apple. A copy that you build yourself opens normally, but a copy sent to another Mac shows a security warning. After you rebuild the app, macOS may ask again for access to the Keychain.
- Amounts are in US dollars only, and you enter them by hand. There is no bank connection.
- The balance and the income forecast are simple sums, not financial advice.
- The app does not post anything. You copy the text yourself.
- There are no reminders or notifications.

## Development

```sh
npm start             # run the app
npm run lint          # ESLint
npm test              # unit tests
npm run test:app      # tests that drive the real app, with a pretend GitHub
npm run screenshots   # retake the pictures in docs/images
npm run icons         # redraw the icons and the banner from docs/logo/logo.svg
npm run dist          # build the .dmg
```

The tests use temporary folders and never touch your data. The app has no runtime dependencies: `src` is plain JavaScript, HTML and CSS, `main.js` is the Electron part, and `lib/storage.js` writes the files.

If you change a file in `src`, raise the version in `package.json` and `src/sw.js`, so that phones load the new one.

## History

Mission Control has been in development since August 2026. The public repository starts from a clean copy made in December 2026, so earlier commits are not here.

## License

[MIT](LICENSE) © 2026 [Yevhenii Zubov](https://lucianforseti.vercel.app)
