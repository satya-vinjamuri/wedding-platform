// Roles a person can hold in a wedding, and what each lets them do.
//
// One account per person. Each wedding they belong to gives them exactly one
// role there, so the same person can be wedding party at one wedding, a guest
// at another and the couple at a third. The same table lives in
// mobile/lib/models/wedding_role.dart and in firestore.rules: change all three
// together (see docs/ROLES_AND_CHATS.md).

const ROLES = ['couple', 'wedding_party', 'guest', 'vendor'];

const ROLE_LABELS = {
  couple: 'Couple',
  wedding_party: 'Wedding party',
  guest: 'Guest',
  vendor: 'Vendor',
};

function isRole(value) {
  return ROLES.includes(value);
}

// The couple add, remove and change people, and see every chat.
function canManagePeople(role) {
  return role === 'couple';
}

// The couple edit the wedding: its site and app details, the guest list and
// RSVPs. That includes any creator/admin the couple add (role 'couple'), not
// only the account that made the wedding.
function canEditWedding(role) {
  return role === 'couple';
}

// The person's role in a wedding, or null. The account that made the wedding
// (its id is that account's uid) is the couple even without a member record.
async function roleInWedding(db, weddingId, uid) {
  if (!weddingId || !uid) return null;
  if (weddingId === uid) return 'couple';
  const snap = await db.collection('weddingApps').doc(weddingId).collection('members').doc(uid).get();
  return snap.exists ? snap.data().role || null : null;
}

// The group chat for the couple and the wedding party. Vendors and guests
// are not in it.
const PARTY_CHAT_ID = 'party';

function canUsePartyChat(role) {
  return role === 'couple' || role === 'wedding_party';
}

// Each vendor has one thread with the couple, and sees only their own.
function vendorChatId(vendorUid) {
  return `vendor_${vendorUid}`;
}

module.exports = {
  ROLES,
  ROLE_LABELS,
  isRole,
  canManagePeople,
  canEditWedding,
  roleInWedding,
  canUsePartyChat,
  PARTY_CHAT_ID,
  vendorChatId,
};
