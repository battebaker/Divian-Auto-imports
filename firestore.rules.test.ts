/**
 * Adversarial verification test suite covering Dirty Dozen payloads against Firestore Rules.
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when emulator is active.
 */

export const DIRTY_DOZEN_SECURITY_CASES = [
  {
    name: '01. Unauthenticated vehicle injection denied',
    operation: 'create',
    path: '/vehicles/veh-rogue',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Non-admin vehicle creation denied',
    operation: 'create',
    path: '/vehicles/veh-buyer',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Unverified admin email spoofing denied',
    operation: 'create',
    path: '/spareParts/part-spoof',
    auth: {uid: 'spoof-uid', email: 'battebaker1@gmail.com', email_verified: false},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Shadow field injection denied on sourcingRequests',
    operation: 'create',
    path: '/sourcingRequests/SRC-9999',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    payloadExtra: {isVerifiedAdmin: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Identity spoofing ownerId mismatch denied',
    operation: 'create',
    path: '/sourcingRequests/SRC-8888',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    ownerIdOverride: 'buyer-2',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Cross-user exportOrders PII read denied',
    operation: 'get',
    path: '/exportOrders/DAI-2026-1042',
    auth: {uid: 'buyer-2', email: 'other@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Unauthenticated shipment list scraping denied',
    operation: 'list',
    path: '/shipments',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Document ID poisoning rejected by isValidId',
    operation: 'create',
    path: `/sourcingRequests/${'x'.repeat(200)}`,
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Terminal status mutation denied for non-admin',
    operation: 'update',
    path: '/sourcingRequests/SRC-COMPLETED',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Milestone shortcutting on shipment creation denied',
    operation: 'create',
    path: '/shipments/DAI-2026-9001',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    payloadOverride: {status: 'Arrived at Destination Port', milestoneStep: 5},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Timestamp forgery rejected by request.time equality',
    operation: 'create',
    path: '/exportOrders/DAI-2026-9002',
    auth: {uid: 'buyer-1', email: 'buyer@example.com', email_verified: true},
    payloadOverride: {createdAt: '2020-01-01T00:00:00Z'},
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Oversized image payload (>350KB) rejected',
    operation: 'create',
    path: '/spareParts/part-heavy',
    auth: {uid: 'admin-1', email: 'battebaker1@gmail.com', email_verified: true},
    payloadOverride: {imageSrc: 'x'.repeat(400000)},
    expected: 'PERMISSION_DENIED',
  },
];
