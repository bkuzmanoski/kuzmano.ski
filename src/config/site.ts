// Author
export const AUTHOR_NAME = "Brian Kuzmanoski";
export const AUTHOR_JOB_TITLE = "Software designer and engineer";
export const AUTHOR_LOCALITY = "Sydney";
export const AUTHOR_COUNTRY_CODE = "AU"; // ISO 3166-1 alpha-2.
export const LINKEDIN_PROFILE_URL = "https://www.linkedin.com/in/bkuzmanoski";
export const GITHUB_USERNAME = "bkuzmanoski";
export const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_USERNAME}`;
export const GITHUB_PROFILE_LINK_TEXT = `View my GitHub profile.`;
export const GITHUB_GISTS_URL = `https://gist.github.com/${GITHUB_USERNAME}`;
export const GITHUB_GIST_LINK_TEXT = "View GitHub Gist";

// Site identity
export const SITE_NAME = "kuzmano.ski";
export const SITE_URL = "https://kuzmano.ski";
export const SITE_DESCRIPTION =
  "Brian Kuzmanoski is a Sydney-based software designer and engineer with two decades of experience, available for product design and software engineering work.";
export const SITE_SOURCE_URL = `${GITHUB_PROFILE_URL}/kuzmano.ski`;
export const SITE_USE_CASES: ReadonlyArray<string> = [
  `Check ${AUTHOR_NAME}’s background and current availability for product design and software engineering work in Sydney or remotely.`,
  "Look up his work history, roles, and skills across engineering, technology consulting, and product design.",
  "Read case studies of shipped products for Apple platforms and the web, and notes on UI design and software development.",
];

// Localization
export const DOCUMENT_LANGUAGE = "en";
export const SITE_LOCATION = "Sydney, Australia";
export const SITE_LOCALE = "en-AU";
export const SITE_TIME_ZONE = "Australia/Sydney";

// Document metadata
export const OPEN_GRAPH_IMAGE = "/logo512.png";
export const CONTENT_SIGNAL = "ai-train=no, search=yes, ai-input=yes";
export const NOT_FOUND_DOCUMENT_TITLE = "Page not found (404)";

// Bot protection
export const TURNSTILE_SITE_KEY = "0x4AAAAAAG7iQ3j5XqAdKQii"; // Public. The matching secret key is a Worker secret (see `/README.md`).

// Feeds
export const FEED_MAX_ENTRIES = 20;
export const FEED_ICON = "/logo192.png";
export const FEED_LOGO = "/logo512.png";
