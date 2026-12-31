import 'package:flutter/material.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'wedding_event.dart';
import 'party_member.dart';
import 'registry_item.dart';
import 'story_section.dart';
import 'wedding_notification.dart';
import 'travel_places.dart';

/// The single source of truth for a wedding's configuration.
/// Fetched from (and written to) Firestore at runtime — no placeholders,
/// no code generation.
///
/// Mirrors the `weddingApps/{uid}` Firestore document written by the web
/// designer's `FormState` (src/types/FormState.ts / saveFormToFirestore.ts).
/// Field names here are chosen to match that document exactly so data
/// created on either platform renders correctly on both.
class WeddingConfig {
  // ── Identity ─────────────────────────────────────────────────────────────
  final String websiteSlug;
  final String appName;
  final String brideName;
  final String groomName;
  final String weddingDate; // ISO string e.g. "2026-11-15T16:00:00"
  final String weddingLocation;

  // ── Theming ───────────────────────────────────────────────────────────────
  final String selectedColor;     // hex string e.g. "#B0848B"
  final String selectedFont;      // "Serif" | "Sans" | "Script"
  final String selectedFontColor; // hex string
  final String backgroundImageUrl;

  // ── Feature flags ─────────────────────────────────────────────────────────
  final bool enableRSVP;
  final bool enableGallery;
  final bool enableItinerary;
  final bool enableWeddingParty;
  final bool enableStory;
  final bool enableRegistry;
  final bool enableTravel;
  final bool enableSettings;
  final bool enableSaveDate;

  // ── Misc display flags ───────────────────────────────────────────────────
  final bool enableCountdown;
  final bool isHomeScreen;
  final bool showRSVPButton;

  // ── Authentication ────────────────────────────────────────────────────────
  final bool enablePassword;
  final String appPassword;
  final bool enableAdminPassword;
  final String adminAppPassword;

  // ── RSVP ─────────────────────────────────────────────────────────────────
  final String rsvpSheetUrl;
  final String rsvpDeadline;

  // ── Gallery ───────────────────────────────────────────────────────────────
  final String galleryDriveUrl;

  // ── Save the Date ────────────────────────────────────────────────────────
  final String saveTheDateImageUrl;

  // ── Our Story ────────────────────────────────────────────────────────────
  final List<StorySection> storySections;

  // ── Content ───────────────────────────────────────────────────────────────
  final List<WeddingEvent> weddingEvents;
  final List<WeddingEvent> brideEvents;
  final List<WeddingEvent> groomEvents;

  final List<PartyMember> bridalParty;
  final List<PartyMember> groomParty;

  // Family (kept for the Our Family screen; web support is still to come).
  final List<FamilyMember> brideSideFamily;
  final List<FamilyMember> groomSideFamily;
  final List<FamilyMember> pets;

  final List<FaqItem> faqs;
  final List<ContactInfo> contactInfo;
  final List<RegistryItem> registries;

  // ── Travel / Accommodations ───────────────────────────────────────────────
  final List<String> hotelDetails;
  final List<String> venueDetails;

  /// Places picked on the website for hotel and venue entries, matched to
  /// entries by name (see travel_places.dart).
  final List<TravelPlace?> hotelPlaces;
  final List<TravelPlace?> venuePlaces;

  // ── Notifications ─────────────────────────────────────────────────────────
  final bool enableRSVPNotification;
  final bool enableEventNotification;
  final bool enablePlannerUpdates;
  final List<WeddingNotification> notifications;

  // ── Status ────────────────────────────────────────────────────────────────
  final bool isPublished;

  const WeddingConfig({
    required this.websiteSlug,
    required this.appName,
    required this.brideName,
    required this.groomName,
    required this.weddingDate,
    required this.weddingLocation,
    required this.selectedColor,
    required this.selectedFont,
    required this.selectedFontColor,
    required this.backgroundImageUrl,
    required this.enableRSVP,
    required this.enableGallery,
    required this.enableItinerary,
    required this.enableWeddingParty,
    required this.enableStory,
    required this.enableRegistry,
    required this.enableTravel,
    required this.enableSettings,
    required this.enableSaveDate,
    required this.enableCountdown,
    required this.isHomeScreen,
    required this.showRSVPButton,
    required this.enablePassword,
    required this.appPassword,
    required this.enableAdminPassword,
    required this.adminAppPassword,
    required this.rsvpSheetUrl,
    required this.rsvpDeadline,
    required this.galleryDriveUrl,
    required this.saveTheDateImageUrl,
    required this.storySections,
    required this.weddingEvents,
    required this.brideEvents,
    required this.groomEvents,
    required this.bridalParty,
    required this.groomParty,
    required this.brideSideFamily,
    required this.groomSideFamily,
    required this.pets,
    required this.faqs,
    required this.contactInfo,
    required this.registries,
    required this.hotelDetails,
    required this.venueDetails,
    this.hotelPlaces = const [],
    this.venuePlaces = const [],
    required this.enableRSVPNotification,
    required this.enableEventNotification,
    required this.enablePlannerUpdates,
    required this.notifications,
    required this.isPublished,
  });

  /// A blank config to seed the builder for a couple who just signed up
  /// and hasn't saved anything yet.
  factory WeddingConfig.blank() => const WeddingConfig(
        websiteSlug: '',
        appName: '',
        brideName: '',
        groomName: '',
        weddingDate: '',
        weddingLocation: '',
        selectedColor: '#B0848B',
        selectedFont: 'Serif',
        selectedFontColor: '#000000',
        backgroundImageUrl: '',
        enableRSVP: true,
        enableGallery: false,
        enableItinerary: true,
        enableWeddingParty: false,
        enableStory: false,
        enableRegistry: false,
        enableTravel: false,
        enableSettings: true,
        enableSaveDate: true,
        enableCountdown: true,
        isHomeScreen: true,
        showRSVPButton: true,
        enablePassword: false,
        appPassword: '',
        enableAdminPassword: false,
        adminAppPassword: '',
        rsvpSheetUrl: '',
        rsvpDeadline: '',
        galleryDriveUrl: '',
        saveTheDateImageUrl: '',
        storySections: [],
        weddingEvents: [],
        brideEvents: [],
        groomEvents: [],
        bridalParty: [],
        groomParty: [],
        brideSideFamily: [],
        groomSideFamily: [],
        pets: [],
        faqs: [],
        contactInfo: [],
        registries: [],
        hotelDetails: [],
        venueDetails: [],
        enableRSVPNotification: false,
        enableEventNotification: false,
        enablePlannerUpdates: false,
        notifications: [],
        isPublished: false,
      );

  // ── Derived helpers ───────────────────────────────────────────────────────

  /// Parses the primary accent color from hex string. Falls back to pink.
  Color get primaryColor {
    try {
      final hex = selectedColor.replaceAll('#', '');
      return Color(int.parse('FF$hex', radix: 16));
    } catch (_) {
      return Colors.pinkAccent;
    }
  }

  /// Parses the font color from hex string. Falls back to black.
  Color get fontColor {
    try {
      final hex = selectedFontColor.replaceAll('#', '');
      return Color(int.parse('FF$hex', radix: 16));
    } catch (_) {
      return Colors.black;
    }
  }

  /// Parses wedding date to DateTime. Returns null if invalid.
  bool get hasFamily =>
      brideSideFamily.isNotEmpty || groomSideFamily.isNotEmpty || pets.isNotEmpty;

  /// Travel is on and has at least one venue or hotel to show.
  bool get hasTravel =>
      enableTravel && [...venueDetails, ...hotelDetails].any((e) => e.trim().isNotEmpty);

  DateTime? get weddingDateTime {
    try {
      return DateTime.parse(weddingDate);
    } catch (_) {
      return null;
    }
  }

  /// Display-friendly couple name e.g. "Sarah & James"
  String get coupleName => '$brideName & $groomName';

  // ── Firestore deserialization ─────────────────────────────────────────────

  factory WeddingConfig.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>? ?? {};
    return WeddingConfig.fromMap(data);
  }

  factory WeddingConfig.fromMap(Map<String, dynamic> data) {
    // Helper: safely parse a list of maps
    List<T> parseList<T>(
      String key,
      T Function(Map<String, dynamic>) fromMap,
    ) {
      final raw = data[key];
      if (raw == null) return [];
      if (raw is List) {
        return raw
            .whereType<Map>()
            .map((e) => fromMap(Map<String, dynamic>.from(e)))
            .toList();
      }
      return [];
    }

    List<String> parseStringList(String key) {
      final raw = data[key];
      if (raw is List) {
        return raw.whereType<String>().toList();
      }
      return [];
    }

    // Wedding party has a nested structure: weddingParty.bride / weddingParty.groom
    final partyRaw = data['weddingParty'] as Map<String, dynamic>? ?? {};
    final bridalList = (partyRaw['bride'] as List? ?? [])
        .whereType<Map>()
        .map((e) => PartyMember.fromMap(Map<String, dynamic>.from(e)))
        .toList();
    final groomList = (partyRaw['groom'] as List? ?? [])
        .whereType<Map>()
        .map((e) => PartyMember.fromMap(Map<String, dynamic>.from(e)))
        .toList();

    return WeddingConfig(
      websiteSlug: data['websiteSlug'] as String? ?? '',
      appName: data['appName'] as String? ?? 'Our Wedding',
      brideName: data['brideName'] as String? ?? '',
      groomName: data['groomName'] as String? ?? '',
      weddingDate: data['weddingDate'] as String? ?? '',
      weddingLocation: data['weddingLocation'] as String? ?? '',
      selectedColor: data['selectedColor'] as String? ?? '#B0848B',
      selectedFont: data['selectedFont'] as String? ?? 'Serif',
      selectedFontColor: data['selectedFontColor'] as String? ?? '#000000',
      backgroundImageUrl: data['backgroundImageUrl'] as String? ?? '',
      enableRSVP: data['enableRSVP'] as bool? ?? true,
      enableGallery: data['enableGallery'] as bool? ?? false,
      enableItinerary: data['enableItinerary'] as bool? ?? true,
      enableWeddingParty: data['enableWeddingParty'] as bool? ?? false,
      enableStory: data['enableStory'] as bool? ?? false,
      enableRegistry: data['enableRegistry'] as bool? ?? false,
      enableTravel: data['enableTravel'] as bool? ?? false,
      enableSettings: data['enableSettings'] as bool? ?? true,
      enableSaveDate: data['enableSaveDate'] as bool? ?? true,
      enableCountdown: data['enableCountdown'] as bool? ?? true,
      isHomeScreen: data['isHomeScreen'] as bool? ?? true,
      showRSVPButton: data['showRSVPButton'] as bool? ?? true,
      enablePassword: data['enablePassword'] as bool? ?? false,
      appPassword: data['appPassword'] as String? ?? '',
      enableAdminPassword: data['enableAdminPassword'] as bool? ?? false,
      adminAppPassword: data['adminAppPassword'] as String? ?? '',
      rsvpSheetUrl: data['rsvpSheetUrl'] as String? ?? '',
      rsvpDeadline: data['rsvpDeadline'] as String? ?? '',
      galleryDriveUrl: data['galleryDriveUrl'] as String? ?? '',
      saveTheDateImageUrl: data['saveTheDateImageUrl'] as String? ?? '',
      storySections: parseList('storySections', StorySection.fromMap),
      weddingEvents: parseList('weddingEvents', WeddingEvent.fromMap),
      brideEvents: parseList('brideEvents', WeddingEvent.fromMap),
      groomEvents: parseList('groomEvents', WeddingEvent.fromMap),
      bridalParty: bridalList,
      groomParty: groomList,
      brideSideFamily: parseList(
        'brideSideFamily',
        (m) => FamilyMember.fromMap(m, side: 'bride'),
      ),
      groomSideFamily: parseList(
        'groomSideFamily',
        (m) => FamilyMember.fromMap(m, side: 'groom'),
      ),
      pets: parseList('pets', (m) => FamilyMember.fromMap(m, side: 'pet')),
      faqs: parseList('faqs', FaqItem.fromMap),
      contactInfo: parseList('contactInfo', ContactInfo.fromMap),
      registries: parseList('registries', RegistryItem.fromMap),
      hotelDetails: parseStringList('hotelDetails'),
      venueDetails: parseStringList('venueDetails'),
      hotelPlaces: parseTravelPlaces(data['hotelPlaces']),
      venuePlaces: parseTravelPlaces(data['venuePlaces']),
      enableRSVPNotification: data['enableRSVPNotification'] as bool? ?? false,
      enableEventNotification: data['enableEventNotification'] as bool? ?? false,
      enablePlannerUpdates: data['enablePlannerUpdates'] as bool? ?? false,
      notifications: parseList('notifications', WeddingNotification.fromMap),
      // Same rule as the website and backend: an explicit isPublished wins;
      // weddings saved before that flag existed are live once completed.
      isPublished: data['isPublished'] is bool
          ? data['isPublished'] as bool
          : (data['formCompleted'] == true || data['isSubmitted'] == true),
    );
  }

  // ── Firestore serialization ───────────────────────────────────────────────

  /// Converts back to a Firestore-writable map. Used by `WeddingConfigWriter`
  /// for full-document saves. Field names/shape match `saveFormToFirestore.ts`
  /// exactly (including the nested `weddingParty.bride`/`.groom` structure)
  /// so writes from the app are indistinguishable from writes made on web.
  Map<String, dynamic> toMap() {
    return {
      'websiteSlug': websiteSlug,
      'appName': appName,
      'brideName': brideName,
      'groomName': groomName,
      'weddingDate': weddingDate,
      'weddingLocation': weddingLocation,
      'selectedColor': selectedColor,
      'selectedFont': selectedFont,
      'selectedFontColor': selectedFontColor,
      'backgroundImageUrl': backgroundImageUrl,
      'enableRSVP': enableRSVP,
      'enableGallery': enableGallery,
      'enableItinerary': enableItinerary,
      'enableWeddingParty': enableWeddingParty,
      'enableStory': enableStory,
      'enableRegistry': enableRegistry,
      'enableTravel': enableTravel,
      'enableSettings': enableSettings,
      'enableSaveDate': enableSaveDate,
      'enableCountdown': enableCountdown,
      'isHomeScreen': isHomeScreen,
      'showRSVPButton': showRSVPButton,
      'enablePassword': enablePassword,
      'appPassword': appPassword,
      'enableAdminPassword': enableAdminPassword,
      'adminAppPassword': adminAppPassword,
      'rsvpSheetUrl': rsvpSheetUrl,
      'rsvpDeadline': rsvpDeadline,
      'galleryDriveUrl': galleryDriveUrl,
      'saveTheDateImageUrl': saveTheDateImageUrl,
      'storySections': storySections.map((e) => e.toMap()).toList(),
      'weddingEvents': weddingEvents.map((e) => e.toMap()).toList(),
      'brideEvents': brideEvents.map((e) => e.toMap()).toList(),
      'groomEvents': groomEvents.map((e) => e.toMap()).toList(),
      'weddingParty': {
        'bride': bridalParty.map((e) => e.toMap()).toList(),
        'groom': groomParty.map((e) => e.toMap()).toList(),
      },
      'brideSideFamily': brideSideFamily.map((e) => e.toMap()).toList(),
      'groomSideFamily': groomSideFamily.map((e) => e.toMap()).toList(),
      'pets': pets.map((e) => e.toMap()).toList(),
      'faqs': faqs.map((e) => e.toMap()).toList(),
      'contactInfo': contactInfo.map((e) => e.toMap()).toList(),
      'registries': registries.map((e) => e.toMap()).toList(),
      'hotelDetails': hotelDetails,
      'venueDetails': venueDetails,
      'hotelPlaces': hotelPlaces,
      'venuePlaces': venuePlaces,
      'enableRSVPNotification': enableRSVPNotification,
      'enableEventNotification': enableEventNotification,
      'enablePlannerUpdates': enablePlannerUpdates,
      'notifications': notifications.map((e) => e.toMap()).toList(),
      'isPublished': isPublished,
    };
  }

  WeddingConfig copyWith({
    String? websiteSlug,
    String? appName,
    String? brideName,
    String? groomName,
    String? weddingDate,
    String? weddingLocation,
    String? selectedColor,
    String? selectedFont,
    String? selectedFontColor,
    String? backgroundImageUrl,
    bool? enableRSVP,
    bool? enableGallery,
    bool? enableItinerary,
    bool? enableWeddingParty,
    bool? enableStory,
    bool? enableRegistry,
    bool? enableTravel,
    bool? enableSettings,
    bool? enableSaveDate,
    bool? enableCountdown,
    bool? isHomeScreen,
    bool? showRSVPButton,
    bool? enablePassword,
    String? appPassword,
    bool? enableAdminPassword,
    String? adminAppPassword,
    String? rsvpSheetUrl,
    String? rsvpDeadline,
    String? galleryDriveUrl,
    String? saveTheDateImageUrl,
    List<StorySection>? storySections,
    List<WeddingEvent>? weddingEvents,
    List<WeddingEvent>? brideEvents,
    List<WeddingEvent>? groomEvents,
    List<PartyMember>? bridalParty,
    List<PartyMember>? groomParty,
    List<FamilyMember>? brideSideFamily,
    List<FamilyMember>? groomSideFamily,
    List<FamilyMember>? pets,
    List<FaqItem>? faqs,
    List<ContactInfo>? contactInfo,
    List<RegistryItem>? registries,
    List<String>? hotelDetails,
    List<String>? venueDetails,
    List<TravelPlace?>? hotelPlaces,
    List<TravelPlace?>? venuePlaces,
    bool? enableRSVPNotification,
    bool? enableEventNotification,
    bool? enablePlannerUpdates,
    List<WeddingNotification>? notifications,
    bool? isPublished,
  }) {
    return WeddingConfig(
      websiteSlug: websiteSlug ?? this.websiteSlug,
      appName: appName ?? this.appName,
      brideName: brideName ?? this.brideName,
      groomName: groomName ?? this.groomName,
      weddingDate: weddingDate ?? this.weddingDate,
      weddingLocation: weddingLocation ?? this.weddingLocation,
      selectedColor: selectedColor ?? this.selectedColor,
      selectedFont: selectedFont ?? this.selectedFont,
      selectedFontColor: selectedFontColor ?? this.selectedFontColor,
      backgroundImageUrl: backgroundImageUrl ?? this.backgroundImageUrl,
      enableRSVP: enableRSVP ?? this.enableRSVP,
      enableGallery: enableGallery ?? this.enableGallery,
      enableItinerary: enableItinerary ?? this.enableItinerary,
      enableWeddingParty: enableWeddingParty ?? this.enableWeddingParty,
      enableStory: enableStory ?? this.enableStory,
      enableRegistry: enableRegistry ?? this.enableRegistry,
      enableTravel: enableTravel ?? this.enableTravel,
      enableSettings: enableSettings ?? this.enableSettings,
      enableSaveDate: enableSaveDate ?? this.enableSaveDate,
      enableCountdown: enableCountdown ?? this.enableCountdown,
      isHomeScreen: isHomeScreen ?? this.isHomeScreen,
      showRSVPButton: showRSVPButton ?? this.showRSVPButton,
      enablePassword: enablePassword ?? this.enablePassword,
      appPassword: appPassword ?? this.appPassword,
      enableAdminPassword: enableAdminPassword ?? this.enableAdminPassword,
      adminAppPassword: adminAppPassword ?? this.adminAppPassword,
      rsvpSheetUrl: rsvpSheetUrl ?? this.rsvpSheetUrl,
      rsvpDeadline: rsvpDeadline ?? this.rsvpDeadline,
      galleryDriveUrl: galleryDriveUrl ?? this.galleryDriveUrl,
      saveTheDateImageUrl: saveTheDateImageUrl ?? this.saveTheDateImageUrl,
      storySections: storySections ?? this.storySections,
      weddingEvents: weddingEvents ?? this.weddingEvents,
      brideEvents: brideEvents ?? this.brideEvents,
      groomEvents: groomEvents ?? this.groomEvents,
      bridalParty: bridalParty ?? this.bridalParty,
      groomParty: groomParty ?? this.groomParty,
      brideSideFamily: brideSideFamily ?? this.brideSideFamily,
      groomSideFamily: groomSideFamily ?? this.groomSideFamily,
      pets: pets ?? this.pets,
      faqs: faqs ?? this.faqs,
      contactInfo: contactInfo ?? this.contactInfo,
      registries: registries ?? this.registries,
      hotelDetails: hotelDetails ?? this.hotelDetails,
      venueDetails: venueDetails ?? this.venueDetails,
      hotelPlaces: hotelPlaces ?? this.hotelPlaces,
      venuePlaces: venuePlaces ?? this.venuePlaces,
      enableRSVPNotification: enableRSVPNotification ?? this.enableRSVPNotification,
      enableEventNotification: enableEventNotification ?? this.enableEventNotification,
      enablePlannerUpdates: enablePlannerUpdates ?? this.enablePlannerUpdates,
      notifications: notifications ?? this.notifications,
      isPublished: isPublished ?? this.isPublished,
    );
  }
}
