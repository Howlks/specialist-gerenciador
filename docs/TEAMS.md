# Specialist Agent for teams

*Em português: [TEAMS.pt-BR.md](TEAMS.pt-BR.md).*

Two things for a team, both free and with no server of ours: a **private catalog**, with your own skills, plugins and connectors next to the public ones, and a **policy**, which says what may be installed. Both work in the terminal, in the MCP connector and in the manager window, which follows the policy of the computer and does not know the one of a project folder.

## Private catalog

Create a Git repository (private or not) with a `catalog.json` at its root:

```
team-catalog/
  catalog.json      the items and packs (the only file Specialist Agent reads)
  README.md         for the people of the team
```

<!-- example: catalog -->
```json
{
  "version": 1,
  "items": [
    {
      "id": "acme-review",
      "name": "Acme code review",
      "repo": "acme/review-skill",
      "kind": "skill",
      "env": ["ccpc"],
      "sub": "Reviews a change with the rules of our team",
      "what": "Reads the change and points out what does not follow our guide.",
      "i": { "t": "skilldir", "url": "https://github.com/acme/review-skill", "dir": "acme-review" }
    },
    {
      "id": "acme-tickets",
      "name": "Acme tickets",
      "repo": "acme/tickets-mcp",
      "kind": "mcp",
      "env": ["ccpc"],
      "sub": "Lets the AI read our tickets",
      "i": { "t": "cmd", "c": ["claude mcp add --scope user acme-tickets -- npx -y @acme/tickets-mcp@1.2.0"] }
    }
  ],
  "packs": [
    { "id": "acme-start", "name": "Acme: first day", "goal": "What everyone here uses", "mods": ["acme-review", "acme-tickets", "context7"] }
  ]
}
```

A pack can mix your items with public ones (`context7` above). Then, on each computer:

```
specialist-agent private add https://github.com/acme/team-catalog
specialist-agent install combo:acme-start
specialist-agent private update
specialist-agent private remove
```

- **Access is your own Git's.** No password or token is read or kept. On GitHub, run `gh auth login` and then `gh auth setup-git` once.
- **Your items stay on your computer.** They never go into share codes, links, reports or the Drive backup. The MCP connector hides them from the AI too, unless you add the catalog with `--connector`.
- **They never pass for a public item.** They are marked as private, have no analysis seal, and cannot use the id, the name or the repository of a public one.
- **Nobody at Specialist Agent reads them.** Installing one runs what your repository says. The plan always shows the commands first and asks.
- If something in the file is wrong, the whole private catalog is left out, the reason is shown and the public one keeps working.

`kind` is `skill`, `plugin`, `mod`, `mcp`, `app`, `lib` or `cli`. `env` is where it works: `chat`, `ccweb`, `ccpc` (Claude Code on the computer) or `app`. `i` says how to install: `skilldir` clones a skill's repository into the skills folder, and `cmd` runs commands in order.

## Policy

Put a `specialist-policy.json` at the root of the project's repository. For a whole computer, use `~/.specialist-agent/policy.json`. With both, both apply.

<!-- example: policy -->
```json
{
  "version": 1,
  "allowed": { "items": ["acme-review", "acme-tickets", "context7"], "owners": ["anthropics"] },
  "forbidden": { "items": [], "owners": ["some-owner"] },
  "required": ["acme-review"]
}
```

- `allowed`: when present, only these items and owners install. Leave it out to restrict nothing.
- `forbidden`: always wins over `allowed`.
- `required`: what everyone must have. Nothing installs on its own: the check says what is missing.
- `owners` are GitHub owners. An item listed under one owner and installed from another needs both. An item of the private catalog needs its id.

With a refused item, the whole request stops and nothing is installed. Profiles and the library follow the policy too: they do not turn on a forbidden item or stash a required one, and `remove` does not take a required one out. `rules install` and `rules remove` follow it by the name of the rule. The message says which file decided. A connector is also recognised by what it runs, so a forbidden one does not come back under another name, by another runner or at another version. The policy guides a team, it is not a wall: a local copy of the program or a script that starts it still gets through. A policy file with a mistake also stops every install until it is fixed. `specialist-agent analyze https://github.com/<owner>/<repository>` also says when the policy refuses that repository, before you try to install it.

### Check and audit

| Command | What it does |
|---|---|
| `specialist-agent policy` | compares this computer with the policy: missing, disabled, forbidden and installed |
| `specialist-agent policy --json` | the same, as an audit file |
| `specialist-agent project --check` | checks the project's `specialist.json` against the policy, without reading the computer |
| `specialist-agent project --check --json` | the same, for CI |

They only read, and exit with 1 when something does not follow the policy. In GitHub Actions:

```yaml
- run: npx -y specialist-agent project --check --json > policy-audit.json
```

A project that lists private items in `specialist.json` needs `private add <url> --yes` before the check, with Git access to that repository.

The policy is a rule of the team, not a lock: whoever can edit the file can change it. Protect it with the review rules of your repository.
