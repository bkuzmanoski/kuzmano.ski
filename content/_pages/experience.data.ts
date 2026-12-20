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
        "Designed and built Traction’s macOS app, an AI notetaker that transcribes meetings without a bot joining the call. I was the app’s sole engineer.",
      highlights: [
        "Built the native interface in SwiftUI and AppKit, and the onboarding flow in React and TypeScript.",
        "Developed a real-time audio pipeline using Core Audio and Accelerate, keeping CPU and battery usage low during long meetings.",
        "Built a filter to remove duplicate speech from transcripts when the microphone picked up other participants through the computer’s speakers.",
        "Integrated on-device transcription and speaker identification using Apple’s Speech and Foundation Models frameworks.",
        "Automated code signing, notarisation, packaging, and distribution across three release channels, including in-app updates.",
      ],
    },
    {
      title: "Lead Product Designer",
      organization: "Loopit",
      disciplines: ["product-design"],
      start: "2024-06",
      end: "2025-01",
      summary: "Led product design for a car subscription platform used by manufacturers and dealerships.",
      highlights: [
        "Defined the new information architecture and design system for Loopit 2.0.",
        "Designed tools for managing vehicles and bookings, alongside a customer-facing website for browsing cars, verifying identity, and arranging payment.",
        "Worked with Porsche Cars North America, Loopit 2.0’s launch partner, to design its car subscription service.",
      ],
    },
    {
      title: "Lead Product Designer",
      organization: "Kinesis",
      disciplines: ["product-design"],
      start: "2019-02",
      end: "2023-10",
      summary:
        "Sole designer at Kinesis, where urban planners, property developers, and utilities modelled the impact of proposed developments and policy changes.",
      highlights: [
        "Conducted user research, designed the interface, and worked closely with engineers on its implementation.",
        "Designed tools for mapping proposed developments, comparing scenarios, and sharing the results with collaborators.",
        "Designed a marketplace for specialist modelling tools, including energy demand, transport accessibility, and emissions models.",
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
        "Launched the first version in four months. Worked alongside the customer success team to onboard early users and refine the product.",
        "Worked with the design system team to refresh Ansarada’s visual style and overhaul core components.",
        "Ansarada used the platform to help prepare for its own $24 million capital raise.",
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
        "Redesigned mobile app onboarding, doubling the share of users who granted location access.",
        "A/B tested design changes to measure their effect on search traffic, ad visibility, and page views per session.",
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
        "Designed a self-service marketplace where customers could explore datasets without one-on-one help from Data Republic staff.",
      ],
    },
    {
      title: "Lead Designer",
      organization: "Big Picture Medical",
      disciplines: ["product-design"],
      start: "2015-06",
      end: "2016-04",
      summary:
        "Led design for an eye screening service trialled in Australia and the UK. Patients had their eyes scanned at a kiosk and a specialist reviewed the results remotely.",
      highlights: [
        "Designed the iPad app for patient registration, the web-based scan review tool for specialists, and the eye health report sent to patients.",
        "Worked with eye care specialists to explain scan results to patients, including how urgently they needed to seek treatment.",
      ],
    },
    {
      title: "UX Designer",
      organization: "Tigerspike",
      disciplines: ["product-design"],
      start: "2015-03",
      end: "2015-06",
      summary:
        "Led the redesign of SAI Global’s website, bringing together thousands of pages of content from across its business units.",
      highlights: [
        "Ran workshops with 33 stakeholders across Australia, the UK, and the US to define a digital strategy and project roadmap.",
        "Designed an information architecture that allowed existing content to be migrated in stages.",
      ],
    },
    {
      title: "Solution Architect & Data Team Lead",
      organization: "Transport for NSW",
      disciplines: ["technology-consulting"],
      start: "2013-09",
      end: "2014-08",
      summary:
        "Defined how operational data would be migrated from legacy systems to SAP. Later led the team of 23 business analysts and developers responsible for the migration.",
    },
    {
      title: "Technology Consultant",
      organization: "SAP Australia",
      disciplines: ["technology-consulting"],
      start: "2012-02",
      end: "2013-09",
      summary:
        "Advised government and enterprise clients on data migration, integration, and governance. Led data migration across 17 hospital and health services at Queensland Health.",
    },
    {
      title: "Solution Developer",
      organization: "Sandfield",
      disciplines: ["software-engineering"],
      start: "2011-06",
      end: "2011-12",
      summary:
        "Built web, desktop, and embedded software for retail and logistics clients, including a system for monitoring vending machines across New Zealand.",
    },
    {
      title: "Technology Consultant",
      organization: "Deloitte New Zealand",
      disciplines: ["technology-consulting"],
      start: "2010-02",
      end: "2011-06",
      summary:
        "Co-led the migration of HR and payroll data for more than 8,000 employees when eight councils merged to form Auckland Council.",
    },
    {
      title: "Software Developer",
      organization: "Perceptive",
      disciplines: ["software-engineering"],
      start: "2008-12",
      end: "2009-12",
      summary:
        "Designed and built the first version of Customer Monitor, a customer feedback platform later used by hundreds of businesses across Australia and New Zealand. Also built an interactive dashboard for a quarterly national survey.",
    },
    {
      title: "Systems Developer",
      organization: "Electronic Ticketing Systems",
      disciplines: ["software-engineering"],
      start: "2007-11",
      end: "2008-03",
      summary:
        "Developed software for mobile ticketing devices, including GPS, encryption, text-to-speech, and over-the-air data transfer.",
    },
  ],
};
