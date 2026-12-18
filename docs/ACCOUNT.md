# Account and sync (sign in with Google)

*Em português: [ACCOUNT.pt-BR.md](ACCOUNT.pt-BR.md).*

With the account connected, what the user picks on the site shows up in the manager on the computer, and what the manager installed shows up on the site. Everything lives in one file in the **app's hidden folder in the user's own Google Drive** (`appDataFolder`). There is no Specialist Agent server in between, no database of ours and no cost.

## What is saved

One `specialist-agent.json` file with:

- the items of My setup (and the ones that left it, so the removal applies on the other devices);
- each computer with the manager: name, system, manager version, a summary of the GPU and memory, and the list of what is installed and enabled;
- the skills prepared for Claude.ai on the "Na web" (On the web) screen.

When the person clicks **Fazer cópia agora** (Back up now) in the manager, the same folder also gets `specialist-agent-backup.json` files: the context controller's library and profiles, with the computer name and the date, without `env` values, `.env` files, or tokens and keys in known formats, and with the home folder replaced by `~`. The 5 newest copies of each computer are kept; **Restaurar uma cópia** (Restore a backup) shows the plan and asks before writing anything. The backup uses the same `drive.appdata` scope: nothing to add in the Google Cloud console. Rules in `docs/specs/manager/drive-backup-and-export.md`.

No password, conversation, personal file or browsing history. The `drive.appdata` scope only sees the app's own folder: Specialist Agent cannot see any other file in the Drive. The user deletes everything, the backups included, with the **Apagar meus dados do Drive** (Delete my data from Drive) button (site or manager) or at drive.google.com, Settings, Manage apps.

## Signing out and removing the access for good

The site and the manager use two clients of the same Google Cloud project. When Google revokes a token, it removes every scope the project was granted, for all its clients ([Google's token revocation](https://developers.google.com/identity/protocols/oauth2/web-server)): a revocation from the site would also end the manager's session on every computer, and the other way round. So:

- **Sair** (Sign out), on the site or in the manager, only forgets the session on that browser or computer. Nothing is sent to Google, and the other devices stay connected.
- Unchecking the Drive box on the Google screen, or the same box for the Drive share (`drive.file`), refuses the sign-in or the share and drops the token, without revoking it.
- **Apagar meus dados do Drive** is the only button that revokes. Its confirmation says it also disconnects the app from the Google account on every computer.
- To remove the app's access for good without deleting the data, open [myaccount.google.com/connections](https://myaccount.google.com/connections) (the Google account's third-party connections), choose Specialist Agent and remove the access. The site says this after **Sair**.

## Turn on sign-in (once, about 10 minutes, free)

Done on 2026-12-03: the project, both clients, the two client IDs in `data/config.json` and the `SA_GOOGLE_DESKTOP_SECRET` secret exist, and the app is published ("In production"). The site shows the button from its next publication, and the manager from the next version built by **Release**. The steps below stay as the record of how it was set up. While the fields are empty, the sign-in button does not show on the site or in the manager.

1. Open [console.cloud.google.com](https://console.cloud.google.com) with your Google account and create a project named **Specialist Agent**.
2. In **APIs & Services > Library**, search for **Google Drive API** and click **Enable**.
3. In **Google Auth Platform > Branding** (OAuth consent screen), fill in:
   - app name: Specialist Agent; support email: yours;
   - home page: `https://specialistagent.com.br`; privacy policy: `https://specialistagent.com.br/pt/privacy`; terms: `https://specialistagent.com.br/pt/terms`;
   - authorized domain: `specialistagent.com.br`.
4. In **Audience**, choose **External** and then **Publish app** (leaves testing mode). Since the app only asks for non-sensitive scopes, Google does not require app verification.
5. In **Data access**, add the scopes `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `.../auth/drive.appdata`. Do not add others (sending a pack through Drive adds `.../auth/drive.file`, below).
6. In **Clients**, create two:
   - **Web application** (the site): in **Authorized JavaScript origins**, put `https://specialistagent.com.br` and, to test on your computer, `http://localhost:4321`. No redirect URI is needed. Copy the **Client ID** to `data/config.json`, field `account.googleClientIdWeb`.
   - **Desktop app** (the manager): copy the **Client ID** to `account.googleClientIdDesktop`. The **client secret** does not go into the repository: create the secret `SA_GOOGLE_DESKTOP_SECRET` in GitHub, Settings, Secrets and variables, Actions, and paste it there. The **Release** Action puts the key inside the package at build time (for an installed app, Google does not treat this key as a real secret; the protection is PKCE).
7. Commit `data/config.json`. The site publishes by itself with the sign-in button, and the next manager version already ships with sign-in.

## Send and open a pack through Drive

"Salvar no Google Drive" (in Share, on My setup) and "Abrir um pack do Drive" (on `/packs` and `/pack`) stay hidden until all of the steps below are done (`docs/specs/site/drive-share.md` R1). They ask for `drive.file` only in the click, with a token kept only in the page's memory.

1. In the same Google Cloud project, **APIs & Services > Library**: search for **Google Picker API** and click **Enable** (the Drive API is already on).
2. **APIs & Services > Credentials > Create credentials > API key**. Restrict it: **Application restrictions > Websites** with `https://specialistagent.com.br/*` and `https://docs.google.com/*`; **API restrictions** with **Google Picker API** only. The key does not go into the repository: create the repository variable `SA_GOOGLE_PICKER_KEY` (GitHub, Settings, Secrets and variables, Actions, **Variables**) with it. The **Publish site** build reads it from there. It is a browser key: anyone can see it in the page, so the website restriction is what protects it.
3. Copy the **project number** (Google Cloud home, **Project info**; digits only) to `data/config.json`, field `account.googlePickerAppId`.
4. In **Google Auth Platform > Data access**, add the scope `.../auth/drive.file` (the same step as the context controller's Drive export). It is a non-sensitive scope.
5. Commit `data/config.json`. The next site publication shows the two buttons to whoever is signed in, and the privacy policy gets the `drive.file` line.

### Optional: name and logo on the Google screen

Without brand verification, the Google screen shows the domain instead of the name and logo. To show the name and logo, request brand verification in **Branding** (free): Google asks you to prove the domain is yours through [Google Search Console](https://search.google.com/search-console), with a TXT record in the domain's DNS, which is hosted at Hostinger.

## How it works inside

| Where | How it signs in | How long it lasts |
|---|---|---|
| Site | Google Identity Services (Google window, token model, no server). | The token lasts about 1 hour. While it lasts, the site keeps in step by itself: on open, when the tab comes back, 2 s after a change and every 2 minutes while the tab is visible; a check that finds nothing new costs one listing. After that, one click on **Sincronizar** (Sync) asks for another; if the user already authorized, the window opens and closes by itself. The site never opens the Google window without a click. |
| Manager | The system's default browser, returning to `http://127.0.0.1:<porta>` with PKCE (the way Google recommends for installed apps). | Until the user signs out. The refresh token stays in `~/.specialist-agent/account/`, in a file only the user can read (permission 600), as `gh` and `gcloud` do. |

The data is merged item by item: the last change wins, so the site and the manager can save in any order and on any device. The code is in `packages/sync` (with tests) and is the same on the site and in the manager.
