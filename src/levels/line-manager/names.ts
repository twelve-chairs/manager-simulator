/** Fictional names for generated people, teams and projects. Any resemblance to real people is accidental. */
export const NAMES = {
  people: [
    'Ada Brennan', 'Bastian Okafor', 'Carmen Liu', 'Dario Novak', 'Elif Sandoval', 'Farah Lindqvist',
    'Gideon Achebe', 'Hana Moreau', 'Ilya Castellano', 'Jun Halvorsen', 'Kofi Delgado', 'Lena Varga',
    'Marek Osei', 'Nadia Fontaine', 'Omar Kowalczyk', 'Priya Lindgren', 'Quinn Abara', 'Rosa Tanaka',
    'Samir Holm', 'Talia Petrov', 'Uma Rinaldi', 'Viktor Mensah', 'Wen Albrecht', 'Ximena Dube',
    'Yusuf Marsh', 'Zofia Ibarra',
  ],
  teams: ['Checkout', 'Search', 'Payments', 'Onboarding', 'Platform'],
  projects: [
    'Cart rewrite', 'Ranking model', 'Billing migration', 'Mobile login', 'Audit trail',
    'Data export', 'Rate limiter', 'Settings redesign', 'Notification service', 'Report builder',
    'Feature flags', 'Inventory sync',
  ],
  /** Organization-scale work, for the projects, bets and priorities of groups and divisions. */
  programmes: [
    'Ledger consolidation', 'Identity overhaul', 'Data residency', 'Partner API', 'Edge caching', 'Fraud signals',
    'Pricing engine', 'Offline mode', 'Warehouse routing', 'Accessibility audit', 'Observability stack',
    'Subscription billing', 'Recommendation engine', 'Single sign-on', 'Event streaming', 'Localization',
    'Cost reporting', 'Storage tiering', 'Mobile wallet', 'Merchant portal',
  ],
  /** Fictional customer companies, for customer requests. */
  customers: [
    'Halden Freight', 'Corvel Health', 'Brightmoor Retail', 'Ostrava Bank', 'Pellucid Media', 'Tamsin Travel',
    'Quillfield Insurance', 'Norrland Energy',
  ],
} as const;
