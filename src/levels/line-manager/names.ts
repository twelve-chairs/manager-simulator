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
  /** Names for the teams, groups and divisions the upper levels add: the first team's, and enough more that a run
   * reaching VP, which never reuses a name it has had, names them all without numbering. */
  units: [
    'Checkout', 'Search', 'Payments', 'Onboarding', 'Platform',
    'Identity', 'Growth', 'Messaging', 'Analytics', 'Mobile', 'Developer tools', 'Fulfilment', 'Marketplace', 'Storage', 'Trust and safety',
  ],
  projects: [
    'Cart rewrite', 'Ranking model', 'Billing migration', 'Passwordless login', 'Audit trail',
    'Data export', 'Rate limiter', 'Settings redesign', 'Notification service', 'Report builder',
    'Feature flags', 'Inventory sync',
  ],
  /** Organization-scale work, for the projects, bets and priorities of groups and divisions. */
  programmes: [
    'Ledger consolidation', 'Account overhaul', 'Data residency', 'Partner API', 'Edge caching', 'Fraud signals',
    'Pricing engine', 'Offline mode', 'Warehouse routing', 'Accessibility audit', 'Observability stack',
    'Subscription billing', 'Recommendation engine', 'Single sign-on', 'Event streaming', 'Localization',
    'Cost reporting', 'Archive tiering', 'Digital wallet', 'Merchant portal',
  ],
  /** Fictional customer companies, for customer requests. */
  customers: [
    'Halden Freight', 'Corvel Health', 'Brightmoor Retail', 'Ostrava Bank', 'Pellucid Media', 'Tamsin Travel',
    'Quillfield Insurance', 'Norrland Energy',
  ],
} as const;
