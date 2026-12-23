# kuzmano.ski

## Get Started

Use the Node.js version specified in `.nvmrc`.

```bash
npm install
cp .env.example .env
npm run dev
```

## Configuration

Edit `/src/config/site.ts` to change site-wide settings such as the author, site
URL, locale, and time zone.

## Content

Write each entry in MDX. Use `/content/_pages/*.mdx` for standalone pages and
`/content/<collection>/*.mdx` for collection entries. File and folder names must
be URL-safe and cannot start with a period.

Each MDX file starts with YAML frontmatter. The `title`, `description`, and
`date` fields are required. The `category` and `draft` fields are optional.

```yaml
title: Entry Title
description: Meta descriptions, feeds, and llms.txt use this text.
date: 1970-01-01
category: Category # Optional.
draft: false # Set to `true` to hide the entry on the deployed site (it will remain accessible via its URL).
```

### Standalone Pages

Create an MDX file in `/content/_pages`. The file name without `.mdx` is the
page's slug. In `/src/config/content.ts`, add the slug to one of two lists.

- Use `DESTINATION_PAGE_SLUGS` to show the page on the desktop and in the `Go`
  menu. Also add it to `DESTINATION_GROUPS` in `/src/config/navigation.ts`.
- Use `SUPPLEMENTARY_PAGE_SLUGS` to omit the page from both places and list it
  under `Optional` in `llms.txt`.

### Collections

1. Create a folder for the collection in `/content`.
2. In `/src/config/content.ts`, add the collection's title and description to
   `COLLECTIONS`. Use the folder name as the key.
3. Add the collection to `DESTINATION_GROUPS` in `/src/config/navigation.ts`.

### Styling

Styles in `/src/features/content/content-body.module.css` apply to all entries.

To style a single entry, create a matching CSS module alongside its MDX file:

```text
<entry>.mdx
<entry>.module.css
```

Use `.entry` to style the `<article>` element and `.title` to style its `<h1>`.

### Media

Store the cover image and icon alongside the MDX file. For embedded images and
videos, create a folder with the same base name as the MDX file.

| Path                                            | Purpose                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `/content/<collection>/<entry>.cover.{png,jpg}` | Cover image for Open Graph previews                                |
| `/content/<collection>/<entry>.icon.svg`        | Custom icon that replaces the document icon in the collection list |
| `/content/<collection>/<entry>/`                | Images and videos embedded in the entry                            |

In the MDX file, reference every image and video in the folder by name (for
example, `./<image>.png`). Video posters are the only exception.

Commit the original files. The build validates each file and includes a hash of
its contents in the URL.

#### Images

When you embed a PNG or JPEG with Markdown or an `<img>` element, the build
wraps the image in a `<picture>` element. The browser can then use the
[generated AVIF and WebP versions](#generated-media) or fall back to the
original image.

The build skips this step for other formats, images already inside a
`<picture>`, and `<img>` elements with a `srcSet` or a spread attribute.

You can optimize PNG and JPEG files in place with this command:

```bash
npm run optimize-image <image|directory> ... # Requires jpegoptim, jpegtran, and oxipng
```

#### Videos

Use H.264 video in an MP4 file. Save the poster image alongside the video:

```text
<video>.mp4
<video>.poster.png
```

Embed the video with a `<video>` element. Give it a descriptive `aria-label`:

```mdx
<video src="./<video>.mp4" controls aria-label="A video" />
```

In the Markdown version of the entry, the poster links to the video file. The
video's `aria-label` supplies the poster's alternative text.

Before committing, run `encode-video` to encode the videos and generate posters:

```bash
npm run encode-video <video|directory> ... # Requires ffmpeg
```

By default, the script uses the first frame as the poster. To use the frame _n_
seconds into the video instead, pass a whole number to `--poster-time`:

```bash
npm run encode-video -- --poster-time <n> <video>
```

You can rerun the script on a folder. It skips MP4 files that already have a
poster and pass the build checks. With `--crf`, `--width`, or `--poster-time`,
the script re-encodes the video from its source. With `--force`, it also
re-encodes MP4 files that have no separate source file. This second lossy
encoding pass reduces image quality.

#### Generated Media

`/media` contains the AVIF and WebP versions described in [Images](#images) and
a WebP version of each video poster.

The dev server generates missing files on demand. A pre-commit hook stages the
changes to `/media` required by the content you've staged. The build fails if
the files in `/media` do not match the content.

Run `prepare-media` to check and update the generated files manually:

```bash
npm run prepare-media
```

#### Site Assets

Components and stylesheets import images directly from `/src/assets/images`. The
content media pipeline skips these files.

Use `convert-image` to save AVIF and WebP versions alongside a PNG or JPEG file:

```bash
npm run convert-image <image> ...
```

If you serve the original PNG or JPEG, you can optimize it in place with
[`optimize-image`](#images).

The build generates the favicon, app icons, and web app manifest from
`/src/assets/images/logo.svg` and the color palette in `/src/styles.css`.

### Code Blocks

To link a code block to a GitHub Gist, add `gist=<id>` after the language:

````md
```swift gist=00000000000000000000000000000000
// ...
```
````

### Blocks and Inline Content

Leave a blank line between a Markdown paragraph and a JSX block. Otherwise, MDX
treats the JSX as part of the paragraph. Inside a `<figure>`, leave a blank line
between children.

For Prettier to wrap prose inside elements such as `<blockquote>`,
`<figcaption>`, and `<Aside>`, put each opening and closing tag on its own line:

```mdx
<figure>
  ![Alt text](./image.png)

  <figcaption>
    A caption.
  </figcaption>
</figure>
```

Inside `<ImageRow>` and `<ImageGallery>`, leave a blank line between children so
Prettier keeps each one on its own line:

```mdx
<ImageRow>
  ![First image](./first.png)

  [![Second image](./second.png)](/page)
</ImageRow>
```

The build rejects blocks inside paragraphs and other elements or components that
accept only inline content. To allow a component inside a paragraph, mark it
`renders: "inline"`.

### Other Representations

#### Markdown

The home page, published entries, and collection indexes are also available as
Markdown:

```text
/index.md # The root path, with the same contents as `/llms.txt`.
/<page>.md
/<collection>/<entry>.md
/<collection>.md # An index of published entries.
```

To request Markdown from an HTML route, rank `text/markdown` at least as high as
`text/html` in the `Accept` header.

#### Atom Feed

The site publishes one Atom feed for each collection and one for the whole site.

Use `data-feed-omit` to exclude an element from feeds or `data-feed-text` to
replace it with alternative text.

## APIs

### Contact

The contact form uses Cloudflare Email Sending in production. It requires a
verified destination address:

1. Enable
   [Email Sending](https://dash.cloudflare.com/?to=/:account/email-service/sending)
   for the domain.
2. In the domain's `Settings`, turn off `Email preview` to prevent Cloudflare
   from storing message previews.
3. Add and verify a
   [destination address](https://dash.cloudflare.com/?to=/:account/email-service/routing/destination-addresses).
4. Save the verified address as a Worker secret:

   ```bash
   npx wrangler secret put CONTACT_EMAIL_ADDRESS
   ```

For local development, set `CONTACT_EMAIL_ADDRESS` in `.env`. The dev server
writes messages to `.wrangler/tmp/email/`.

### GitHub

The `ContributionGraph` component fetches the contribution calendar for the
account specified by `GITHUB_USERNAME` in `/src/config/site.ts`. It requires a
GitHub personal access token:

1. Create a fine-grained
   [personal access token](https://github.com/settings/personal-access-tokens/new)
   with read-only access to public repositories. Leave all additional
   permissions unset.
2. For production, save the token as a Worker secret:

   ```bash
   npx wrangler secret put GITHUB_TOKEN
   ```

For local development, set `GITHUB_TOKEN` in `.env`.

A link to the GitHub profile replaces the graph when the calendar cannot be
read, and in feeds and Markdown. To omit the link, set the `noFallbackLink`
prop.

### Waitlist

The `Waitlist` component lets visitors join a waitlist from an entry. To save
sign-ups in Notion, the Worker needs an access token and a data source ID:

1. Create a Notion database with the following properties:

   | Property                  | Type         |
   | ------------------------- | ------------ |
   | `List`                    | Text         |
   | `Email`                   | Title        |
   | `Source`                  | URL          |
   | `Created time` (optional) | Created time |

2. Create a [Notion connection](https://app.notion.com/developers/connections)
   with the `Read content` and `Insert content` capabilities. Give the
   connection access to the database.
3. Replace `<NOTION_TOKEN>` with the connection's access token and run the
   following command to list the available data sources:

   ```bash
   curl -s -X POST https://api.notion.com/v1/search \
     -H "Authorization: Bearer <NOTION_TOKEN>" \
     -H "Notion-Version: 2026-03-11" \
     -H "Content-Type: application/json" \
     -d '{ "filter": { "property": "object", "value": "data_source" } }' \
     | jq '.results[] | {id, name: .title[0].plain_text, database: .parent.database_id}'
   ```

   Find the waitlist in the results and copy the data source ID from the `id`
   field.

4. For production, save the connection's access token and the production data
   source ID as Worker secrets:

   ```bash
   npx wrangler secret put NOTION_TOKEN
   npx wrangler secret put WAITLIST_DATA_SOURCE_ID
   ```

For local development, set `NOTION_TOKEN` and `WAITLIST_DATA_SOURCE_ID` in
`.env`. Use the development data source ID.

### Bot Protection

The site uses
[Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) to
check for bots before fetching the contact email address, sending a message, or
adding someone to a waitlist.

The contact form fetches the email address in the background. It displays the
address only if the check passes without asking the visitor to interact.

When a visitor submits the contact form or a waitlist form, the site opens an
alert if Turnstile requires interaction. If the check fails, is blocked, or is
unavailable, the site treats the submission as unverified.

Each form accepts up to 20 unverified submissions per day. The limit resets at
midnight UTC. To change the limit, edit `UNVERIFIED_SUBMISSIONS_PER_DAY` in
`/src/server/admission.ts`.

For production, configure a Turnstile widget:

1. Create a widget named `Contact and waitlist forms` in `Managed` mode. Turn
   off pre-clearance and set the domain as the only hostname.
2. Set `TURNSTILE_SITE_KEY` in `/src/config/site.ts` to the widget's site key.
3. Save the widget's secret key as a Worker secret:

   ```bash
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```

For local development, copy the Turnstile test keys from `.env.example` to
`.env`. Without them, the contact form does not show the site's email address.

With the default test keys, the Turnstile check passes silently. To simulate a
failed check or a prompt for user interaction, switch test keys in `.env`. Leave
one site key and one secret key uncommented, then restart the dev server.

The dev server enforces the daily limit on unverified submissions described
above. Restarting the server resets the counts for both forms.

### Rate Limits

Set the rate limits for the contact and waitlist APIs in `wrangler.jsonc`.

For production, configure a rate limit for client error reports in
[Security → Security rules](https://dash.cloudflare.com/?to=/:account/:zone/security/security-rules):

1. Create a rate limiting rule named `Rate limit client error reports`. Use this
   expression to match requests to the error reporting endpoint:

   ```text
   (http.request.method eq "POST" and http.request.uri.path eq "/api/client-errors")
   ```

2. Allow up to 60 requests per IP address in a 10-second window. Set the action
   to `Block` and the duration to `10 seconds`.
3. Set the execution order to `First` and deploy the rule.

## Caching

The build generates a `_headers` file that marks content-hashed files under
`/assets/` and `/media/` as `immutable` for one year.

Cloudflare also applies these rules to 404 responses. During a deployment, an
edge location may return a 404 before it receives a new file.

For production, configure a
[Cloudflare response header transform rule](https://dash.cloudflare.com/?to=/:account/:zone/rules/transform-rules/modify-response-header)
to prevent browsers from caching these errors:

1. Create a rule named `Prevent caching of asset and media 404s`. Use this
   expression to match 404 responses for files under `/assets/` or `/media/`:

   ```text
   (http.response.code eq 404 and (starts_with(http.request.uri.path, "/assets/") or starts_with(http.request.uri.path, "/media/")))
   ```

2. Set the action to `Set static` and the `Cache-Control` header to `no-store`.

## Deployment

When you push to `main`, GitHub Actions deploys the site to Cloudflare after the
checks pass.

For a manual deployment, run these commands from the project root:

```bash
npx wrangler login
npm run build
npx wrangler deploy
```

## Logs

The `observability` settings in `wrangler.jsonc` enable Workers Logs. The Worker
logs each failure as an object with an `event` property.

View production logs in the Worker's `Observability` tab in the Cloudflare
dashboard or stream them with `npx wrangler tail`.

### Error Monitors

For production, create two
[threshold monitors](https://dash.cloudflare.com/?to=/:account/notifications/custom):

| Monitor name         | Additional filters                         |
| -------------------- | ------------------------------------------ |
| `Worker errors`      | `level = error`                            |
| `HTTP 5xx responses` | `httpStatus >= 500` and `httpStatus < 600` |

1. For each monitor, count rows in `Workers Logs` where `scriptName` matches the
   Worker's `name` in `wrangler.jsonc`. Apply the monitor's additional filters
   from the table.
2. Trigger an alert when the five-minute average exceeds zero. Leave `Run every`
   set to `Automatic`.
3. Set `Repeat notification after` to `1h`, add an email recipient, and save the
   monitor.

## Web Analytics

For production, add the site's domain to
[Cloudflare Web Analytics](https://dash.cloudflare.com/?to=/:account/web-analytics)
and choose automatic setup.

### Weekly Digest

1. Open
   [Notifications](https://dash.cloudflare.com/?to=/:account/notifications/cloudflare).
   Under `Cloudflare updates`, create a `Web Analytics Metrics Update`
   notification.
2. Name the notification `Weekly analytics` and add an email recipient.
