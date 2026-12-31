/// A person's role in one wedding, and what it lets them do there.
///
/// One account per person; each wedding they belong to gives them one role,
/// so the same person can be wedding party at one wedding, a guest at another
/// and the couple at a third. The same table lives in backend/lib/roles.js and
/// firestore.rules: change all three together (docs/ROLES_AND_CHATS.md).
enum WeddingRole {
  couple('couple', 'Couple'),
  weddingParty('wedding_party', 'Wedding party'),
  guest('guest', 'Guest'),
  vendor('vendor', 'Vendor');

  const WeddingRole(this.wire, this.label);

  /// The value stored in Firestore and sent to the backend.
  final String wire;
  final String label;

  static WeddingRole? fromWire(String? value) {
    for (final r in WeddingRole.values) {
      if (r.wire == value) return r;
    }
    return null;
  }

  /// Add and remove people, change roles, see every chat.
  bool get canManagePeople => this == couple;

  /// Edit the wedding: its site and app details, guest list and RSVPs. The
  /// couple, including creators/admins the account that made it added.
  bool get canEditWedding => this == couple;

  /// The group chat for the couple and the wedding party.
  bool get canUsePartyChat => this == couple || this == weddingParty;

  /// A vendor's own thread with the couple. The couple see every vendor's.
  bool get hasVendorThread => this == vendor;

  bool get hasChats => canUsePartyChat || hasVendorThread || this == couple;

  /// How the app describes the person's place in a wedding.
  String get youAre => switch (this) {
        couple => "It's your wedding",
        weddingParty => "You're in the wedding party",
        guest => "You're a guest",
        vendor => "You're a vendor",
      };
}

/// The chat ids the rules and backend use.
class ChatIds {
  static const party = 'party';
  static String vendor(String vendorUid) => 'vendor_$vendorUid';
}

/// One wedding the signed-in person belongs to, as the switcher lists it.
class WeddingMembership {
  final String weddingId;
  final WeddingRole role;
  final bool isOwner;
  final String coupleName;
  final String appName;
  final String websiteSlug;
  final String weddingDate;

  /// The person's name in this wedding's chats.
  final String displayName;

  const WeddingMembership({
    required this.weddingId,
    required this.role,
    required this.isOwner,
    this.coupleName = '',
    this.appName = '',
    this.websiteSlug = '',
    this.weddingDate = '',
    this.displayName = '',
  });

  /// A couple who signed up but hasn't saved a wedding yet.
  factory WeddingMembership.newOwnWedding(String uid) =>
      WeddingMembership(weddingId: uid, role: WeddingRole.couple, isOwner: true);

  /// Null when the role is one this version of the app doesn't know.
  static WeddingMembership? fromJson(Map<String, dynamic> json) {
    final role = WeddingRole.fromWire(json['role'] as String?);
    final id = json['weddingId'] as String?;
    if (role == null || id == null || id.isEmpty) return null;
    return WeddingMembership(
      weddingId: id,
      role: role,
      isOwner: json['isOwner'] == true,
      coupleName: json['coupleName'] as String? ?? '',
      appName: json['appName'] as String? ?? '',
      websiteSlug: json['websiteSlug'] as String? ?? '',
      weddingDate: json['weddingDate'] as String? ?? '',
      displayName: json['displayName'] as String? ?? '',
    );
  }

  /// The same fields [fromJson] reads, for saving the list on the phone.
  Map<String, dynamic> toJson() => {
        'weddingId': weddingId,
        'role': role.wire,
        'isOwner': isOwner,
        'coupleName': coupleName,
        'appName': appName,
        'websiteSlug': websiteSlug,
        'weddingDate': weddingDate,
        'displayName': displayName,
      };

  String get title {
    if (coupleName.trim().isNotEmpty) return coupleName;
    if (appName.trim().isNotEmpty) return appName;
    return isOwner ? 'Your wedding' : 'A wedding';
  }

  DateTime? get date => DateTime.tryParse(weddingDate);
}
