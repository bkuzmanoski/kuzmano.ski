import type { Experience } from "#/lib/experience/career-timeline.ts";

export const EXPERIENCE: Experience = {
  asOf: "2026-06",
  disciplines: [
    { id: "product-design", name: "Product Design", accentColor: "pink" },
    { id: "software-engineering", name: "Software Engineering", accentColor: "blue" },
    { id: "technology-consulting", name: "Technology Consulting", accentColor: "orange" },
  ],
  roles: [
    {
      title: "macOS Engineer",
      organization: "Traction",
      disciplines: ["software-engineering"],
      start: "2025-07",
      end: "2026-06",
      summary:
        "Sole engineer on Traction’s macOS app, an AI notetaker that detects meetings, transcribes calls in real time, and identifies speakers.",
      highlights: [
        "Built the native macOS app in Swift, SwiftUI, and AppKit, along with a React and TypeScript onboarding flow connecting it to Traction’s web platform.",
        "Wrote a real-time audio pipeline on Core Audio and Accelerate that keeps CPU and battery usage low during long meetings.",
        "Added live transcription and speaker identification with Apple’s on-device Speech and Foundation Models frameworks.",
        "Set up the release pipeline across alpha, development, and production channels, including automatic updates.",
      ],
    },
    {
      title: "Lead Product Designer",
      organization: "Loopit",
      disciplines: ["product-design"],
      start: "2024-06",
      end: "2025-01",
      summary: "Led product design for a car subscription platform used by carmakers and car dealerships.",
      highlights: [
        "Helped define the new app architecture and design system for Loopit 2.0, a major functional and usability upgrade to the platform.",
        "Designed back-office software for asset and bookings management alongside a white-labelled customer site for browsing and booking cars, including identity verification and payment integrations.",
        "Led stakeholder workshops with Porsche Cars North America—the new platform’s launch partner—to define requirements and design their car subscription offering end to end.",
      ],
    },
    {
      title: "Lead Product Designer",
      organization: "Kinesis",
      disciplines: ["product-design"],
      start: "2019-02",
      end: "2023-10",
      summary:
        "Sole designer on a collaborative urban analytics platform helping cities, property developers, and utilities model the impact of development and policy decisions.",
      highlights: [
        "Owned user research, interaction design, and UI design across the platform, working closely with engineers on front-end implementation.",
        "Designed live scenario modelling, letting planners map developments, compare alternatives, share visualisations with stakeholders, and adapt plans through delivery.",
        "Designed the Kinesis app marketplace, letting teams extend scenarios with contextual data and specialist models covering energy load profiles, transport accessibility, and emissions.",
      ],
    },
    {
      title: "Senior Product Designer",
      organization: "Ansarada",
      disciplines: ["product-design"],
      start: "2017-06",
      end: "2018-12",
      summary:
        "Lead designer on a ten-person team that built a new platform to help businesses prepare for capital raises and M&A.",
      highlights: [
        "Shipped an MVP in four months, onboarding early users alongside customer success and iterating on their feedback.",
        "Worked with the design system team to refresh Ansarada’s visual style and overhaul core components.",
        "Helped move Ansarada from one-off transactions towards recurring revenue; the company raised $24 million following launch.",
      ],
    },
    {
      title: "Senior UX Designer",
      organization: "CarsGuide",
      disciplines: ["product-design"],
      start: "2016-08",
      end: "2016-12",
      summary:
        "Designed responsive web templates and iOS and Android app features for a car marketplace and news site.",
      highlights: [
        "Redesigned onboarding for the iOS and Android apps, doubling the share of users who granted location access.",
        "Validated changes through A/B testing, balancing UX improvements against SEO, ad visibility, and page views per session.",
      ],
    },
    {
      title: "UX Designer",
      organization: "Data Republic",
      disciplines: ["product-design"],
      start: "2016-04",
      end: "2016-08",
      summary: "Designed the web interface for an open marketplace where organisations exchange data securely.",
      highlights: [
        "Interviewed data managers, analysts, and consultants to define the initial product scope.",
        "Turned a hands-on, assisted workflow into a self-serve marketplace, clearing the way for the platform’s public launch.",
      ],
    },
    {
      title: "Lead Designer",
      organization: "Big Picture Medical",
      disciplines: ["product-design"],
      start: "2015-06",
      end: "2016-04",
      summary:
        "Lead designer for a tele-ophthalmology service where kiosks scan patients’ eyes for remote review by specialists, later trialled across Australia and the UK.",
      highlights: [
        "Designed the iPad app for patient registration, the web-based scan review tool for specialists, and the eye health report sent to patients.",
        "Interviewed optometrists, orthoptists, and ophthalmologists to make clinical scan results clear to patients.",
      ],
    },
    {
      title: "UX Designer",
      organization: "Tigerspike",
      disciplines: ["product-design"],
      start: "2015-03",
      end: "2015-06",
      summary:
        "Led design on Tigerspike’s engagement with SAI Global, helping consolidate digital channels across its business units.",
      highlights: [
        "Ran workshops with 33 stakeholders across Australia, the UK, and the US to define a digital strategy and project roadmap.",
        "Defined the information architecture for a responsive website redesign consolidating thousands of pages of legacy content.",
      ],
    },
    {
      title: "Solution Architect & Data Team Lead",
      organization: "Transport for NSW",
      disciplines: ["technology-consulting"],
      start: "2013-09",
      end: "2014-08",
      summary:
        "Data solution architect on a major SAP implementation program, later leading a 23-person team of business analysts and developers from design into delivery. Defined the migration approach and governance processes for moving operational data off legacy systems.",
    },
    {
      title: "Technology Consultant",
      organization: "SAP Australia",
      disciplines: ["technology-consulting"],
      start: "2012-02",
      end: "2013-09",
      summary:
        "Consulted on data migration, integration, and governance for enterprise and government clients—including Australia Post, Origin Energy, and the Department of Human Services—and led data migration across 17 hospital and health services at Queensland Health.",
    },
    {
      title: "Solution Developer",
      organization: "Sandfield",
      disciplines: ["software-engineering"],
      start: "2011-06",
      end: "2011-12",
      summary:
        "Built bespoke web, desktop, and embedded software for retail, shipping, and logistics clients from requirements through delivery. Designed and developed the administration and monitoring app for Festival Payments, a platform for managing vending machines across New Zealand.",
    },
    {
      title: "Technology Consultant",
      organization: "Deloitte New Zealand",
      disciplines: ["technology-consulting"],
      start: "2010-02",
      end: "2011-06",
      summary:
        "Consulted on enterprise information management and systems integration for public-sector clients. Co-led HR and payroll data migration for over 8,000 employees during the merger of eight councils into Auckland Council.",
    },
    {
      title: "Software Developer",
      organization: "Perceptive",
      disciplines: ["software-engineering"],
      start: "2008-12",
      end: "2009-12",
      summary:
        "Designed and built web software for a customer experience agency. Single-handedly built version 1.0 of Customer Monitor—an NPS survey and analytics platform later used by hundreds of businesses across Australia and New Zealand—and an interactive dashboard for a quarterly national survey.",
    },
    {
      title: "Systems Developer",
      organization: "Electronic Ticketing Systems",
      disciplines: ["software-engineering"],
      start: "2007-11",
      end: "2008-03",
      summary:
        "Developed mobile device software for an integrated public transport ticketing system, covering encryption, GPS, text-to-speech, and over-the-air data transfer.",
    },
  ],
};
