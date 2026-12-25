# Affiliate programs: owner guide

How to turn a program on, add a product or take one down. The rules the site follows are in [specs/site/recommended.md](specs/site/recommended.md), and what visitors are told is on the transparency page.

Everything is in `data/affiliates.json`. An affiliate id is public (it is in every link), so it can be in the repository. Passwords, tax data, bank data and API keys never go there.

## Turn a program on

1. Join at the address in `signup`. Read `notes` first: they are the restrictions that matter.
2. Put what the program gave you in `affiliateId`. The form depends on `link`:

| `link` | What goes in `affiliateId` | Example of the result |
|---|---|---|
| an address with `{id}` (Runpod) | only the code | `https://runpod.io?ref=<code>` |
| `?tag={id}` (Amazon) | only the tag | the product's address with `tag=<tag>` |
| `{id}` (all the others) | the whole https link | that link |

3. Run `npm run data`. It stops and says what is wrong if the id has the wrong form.
4. Open a pull request. After the merge, the button on the site becomes an affiliate link, the notice shows next to it, and `/support` lists it. A cloud GPU id also turns on the offer in the manager, from its next daily feed.
5. On the live site, click the link once to check that it opens the right page. Never buy through your own link: every program here forbids it.

To turn a program off, make `affiliateId` empty again, or set `status` to `closed` if the program ended.

## Read a proposal

Anyone can propose a product with the form ["Suggest a product · Sugerir um produto"](https://github.com/Howlks/specialist-gerenciador/issues/new?template=suggest-product.yml), which `/recommended` links to. It opens an issue with the `product` label. A proposal changes nothing by itself and never adds an affiliate link: no robot reads it. Open the official page yourself, not a link with somebody's code, check the relation the person declared, and follow "Add a product" only if you would recommend it with no commission.

## Add a product

1. The product must help this audience, and you must be able to say why and what its drawback is. A commission is not a reason.
2. If its program is new, add it to `programs` from the official page, never from a list on another site: `commission` and `countries` as the page says, `source` with the address and `checkedAt` with the day.
3. Add it to `products`, with `what`, `who`, `why` and `watch` in Portuguese and English. Never write a price: the build refuses the field.
4. Relate it only to what really needs it:
   - `items`, `packs` and `categories` take catalog ids; `vram` takes the GPU memory from which it makes sense.
   - `when: "wont-run"` shows it only when the item does not run well on the visitor's computer; `"always"` shows it always.
   - With none of them, it shows only on `/recommended`.
5. `withoutId`: `plain` when the recommendation helps even if it pays nothing, `hide` when it is only a search in a store.
6. `ptOnly: true` for what is sold only in Brazil.
7. Run `npm run data` and `npm run check -- web`.

The order on the site is alphabetical and no field changes it.

## Limits that apply to every program

- Affiliate links live only on the site and in the manager. Never in an issue, discussion, comment, commit, README, newsletter or e-mail.
- No paid ads with the links: most programs here forbid it or restrict it.
- No coupon, logo or banner without the program's permission.
- Amazon: no price, no link in computer software or offline, no shortener. The sentence it asks for shows by itself when the tag is filled in. The account closes without three sales, none of them yours, in the first 180 days, so join when the site already has visitors.
- Commission is income of the person who receives it. Ask an accountant how to declare it, above all what comes from abroad.

## Courses

A course by a creator of the catalog goes in `data/creator-courses.json`, with `"affiliate": true` when the link is yours ([CURATION.md](CURATION.md), "Creator courses"). Hotmart works this way: each course has its own affiliate link, so there is no single id to fill in here.

## Checked and left out

Read on 2026-12-24:

| Program | Why |
|---|---|
| HeyGen | Asks for 5,000 followers and original video, and refuses promotion only by site |
| Lovable | Asks for 10,000 followers or 10,000 visitors a month |
| Udemy, Canva, Mercado Livre, Vultr | The official page did not open for an automatic reading, so the terms are not confirmed |

## Twice a year

Open the `source` of each program, compare it with `commission` and `notes`, and update `checkedAt`. Take the program down if the product became unsafe or misleading.
