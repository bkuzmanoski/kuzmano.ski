// Imports only leaf modules because `/vite.config.ts` loads this module through `/build`.
import {
  AUTHOR_COUNTRY_CODE,
  AUTHOR_JOB_TITLE,
  AUTHOR_LOCALITY,
  AUTHOR_NAME,
  DOCUMENT_LANGUAGE,
  GITHUB_PROFILE_URL,
  LINKEDIN_PROFILE_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "#/config/site.ts";

// Schema.org JSON-LD, which `HeadContent` emits as `<script type="application/ld+json">` from a `script:ld+json` meta
// descriptor.

const SCHEMA_ORG_CONTEXT = "https://schema.org";

// Fragment identifiers that let other nodes reference the Person and WebSite defined by the root document.
const PERSON_ID = `${SITE_URL}/#person`;
const WEBSITE_ID = `${SITE_URL}/#website`;

const AUTHOR = { "@type": "Person", "@id": PERSON_ID, name: AUTHOR_NAME, url: SITE_URL };

/** Describes the site and its author, for the root document. */
export const SITE_STRUCTURED_DATA = {
  "@context": SCHEMA_ORG_CONTEXT,
  "@graph": [
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: DOCUMENT_LANGUAGE,
      author: { "@id": PERSON_ID },
    },
    {
      ...AUTHOR,
      description: SITE_DESCRIPTION,
      jobTitle: AUTHOR_JOB_TITLE,
      address: { "@type": "PostalAddress", addressLocality: AUTHOR_LOCALITY, addressCountry: AUTHOR_COUNTRY_CODE },
      sameAs: [LINKEDIN_PROFILE_URL, GITHUB_PROFILE_URL],
    },
  ],
};

export interface ArticleFacts {
  headline: string;
  description: string;
  /** ISO date, without a time so it does not depend on a time zone. */
  datePublished: string;
  url: string;
  image: string;
}

/** Describes a dated entry as an article by the site's author. */
export const articleStructuredDataOf = (article: ArticleFacts) => ({
  "@context": SCHEMA_ORG_CONTEXT,
  "@type": "Article",
  ...article,
  author: AUTHOR,
});
