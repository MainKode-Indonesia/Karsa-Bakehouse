// Security test specification verifying the Dirty Dozen payloads against firestore.rules.
// Intended for execution with @firebase/rules-unit-testing against the Firestore Emulator.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unverified Email Spoof on Admin Product Write', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Shadow Field Injection (isAdmin: true) on Customer Create', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-Tenant Order Creation (customerId !== auth.uid)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'State Shortcutting on Order Create (orderStatus: completed)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Negative Stock / Price Poisoning on Product', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Unauthorized Price Tampering During Stock Decrement', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Terminal State Reopening on Completed Order by Customer', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'PII Scraping List Query on customers Collection', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Cross-User Order Read Attempt', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Path Variable ID Poisoning with Invalid Characters', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Client Timestamp Forgery on createdAt', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Oversized Items Array (>30) or Notes String (>300 chars)', expected: 'PERMISSION_DENIED' },
] as const;
